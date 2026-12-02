const mongoose = require('mongoose');
const HtmlProject = require('../models/HtmlProject');
const assets = require('../services/htmlAssets');
const logger = require('../utils/logger');

const MB = 1024 * 1024;
const formatMB = bytes => `${Math.round((bytes / MB) * 10) / 10}MB`;

// 返回给学生的素材信息（不含磁盘文件名）
const assetView = a => ({ name: a.name, kind: a.kind, mime: a.mime, size: a.size, uploadedAt: a.uploadedAt });
const activeAssets = project => (project.assets || []).filter(a => !a.deleted);
const listPayload = project => ({
    assets: activeAssets(project).map(assetView),
    usage: { bytes: project.assetBytes || 0, limit: assets.LIMITS.projectBytes, files: activeAssets(project).length, maxFiles: assets.LIMITS.projectFiles }
});

/** 学生自己的网页（只取素材相关字段）；不存在或不是自己的返回 null */
function findOwnProject(req) {
    if (!mongoose.isValidObjectId(req.params.id)) return Promise.resolve(null);
    return HtmlProject.findOne({ _id: req.params.id, creator: req.user.id }).select('assets assetBytes linkedAssignment');
}

// 列出网页的素材
exports.listAssets = async (req, res) => {
    try {
        const project = await findOwnProject(req);
        if (!project) return res.status(404).json({ success: false, message: '网页不存在' });
        res.json({ success: true, data: listPayload(project) });
    } catch (error) {
        logger.error('List HTML assets error:', error);
        res.status(500).json({ success: false, message: '获取素材失败' });
    }
};

// 上传一个素材：按文件内容判断类型，检查大小和总量，重名时自动改名
exports.uploadAsset = async (req, res) => {
    let written = null;
    try {
        if (!req.file || !req.file.buffer) return res.status(400).json({ success: false, message: '没有收到文件' });
        const project = await findOwnProject(req);
        if (!project) return res.status(404).json({ success: false, message: '网页不存在' });

        const type = assets.detectType(req.file.buffer);
        if (!type) return res.status(400).json({ success: false, message: `不支持这种文件，只能上传${assets.ACCEPT_TEXT}` });
        const size = req.file.size || req.file.buffer.length;
        const kindLimit = assets.LIMITS[type.kind];
        if (size > kindLimit) {
            return res.status(400).json({ success: false, message: `${assets.KIND_LABEL[type.kind]}不能超过 ${formatMB(kindLimit)}，这个文件有 ${formatMB(size)}` });
        }

        // multer 按 latin1 解码文件名，中文名需要转回 UTF-8
        const originalName = Buffer.from(req.file.originalname || '', 'latin1').toString('utf8');
        const storedName = assets.storedNameFor(type);
        await assets.writeAsset(project._id, storedName, req.file.buffer);
        written = storedName;

        // 同时上传多个文件时可能抢同一个名字：条件更新失败就重新取名再试
        let current = project;
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const active = activeAssets(current);
            if (active.length >= assets.LIMITS.projectFiles) {
                throw Object.assign(new Error(), { status: 400, message: `每个网页最多 ${assets.LIMITS.projectFiles} 个素材，请先删除不用的` });
            }
            if ((current.assetBytes || 0) + size > assets.LIMITS.projectBytes) {
                throw Object.assign(new Error(), { status: 400, message: `这个网页的素材已用 ${formatMB(current.assetBytes || 0)}，总共不能超过 ${formatMB(assets.LIMITS.projectBytes)}` });
            }
            const entry = {
                name: assets.uniqueName(assets.assetNameFor(originalName, type), active.map(a => a.name)),
                storedName,
                kind: type.kind,
                mime: type.mime,
                size,
                uploadedAt: new Date(),
                deleted: false
            };
            const updated = await HtmlProject.findOneAndUpdate(
                {
                    _id: project._id,
                    creator: req.user.id,
                    assets: { $not: { $elemMatch: { name: entry.name, deleted: false } } },
                    $or: [{ assetBytes: { $lte: assets.LIMITS.projectBytes - size } }, { assetBytes: { $exists: false } }]
                },
                { $push: { assets: entry }, $inc: { assetBytes: size } },
                { new: true, projection: 'assets assetBytes' }
            );
            if (updated) {
                written = null;
                return res.status(201).json({ success: true, data: { asset: assetView(entry), ...listPayload(updated) } });
            }
            current = await findOwnProject(req);
            if (!current) throw Object.assign(new Error(), { status: 404, message: '网页不存在' });
        }
        throw Object.assign(new Error(), { status: 409, message: '上传的文件太多，请稍后再试' });
    } catch (error) {
        if (written) await assets.removeAsset(req.params.id, written).catch(() => {});
        if (error.status) return res.status(error.status).json({ success: false, message: error.message });
        logger.error('Upload HTML asset error:', error);
        res.status(500).json({ success: false, message: '上传失败' });
    }
};

// 删除素材：提交过作业的网页只标记删除（保留文件，批阅时仍能显示），否则直接删除文件
exports.deleteAsset = async (req, res) => {
    try {
        const project = await findOwnProject(req);
        if (!project) return res.status(404).json({ success: false, message: '网页不存在' });
        const name = req.params.name;
        const asset = activeAssets(project).find(a => a.name === name);
        if (!asset) return res.status(404).json({ success: false, message: '素材不存在' });

        if (project.linkedAssignment && project.linkedAssignment.submittedAt) {
            await HtmlProject.updateOne(
                { _id: project._id },
                { $set: { 'assets.$[a].deleted': true } },
                { arrayFilters: [{ 'a.storedName': asset.storedName }] }
            );
        } else {
            const result = await HtmlProject.updateOne(
                { _id: project._id, 'assets.storedName': asset.storedName },
                { $pull: { assets: { storedName: asset.storedName } }, $inc: { assetBytes: -asset.size } }
            );
            if (result.modifiedCount) await assets.removeAsset(project._id, asset.storedName);
        }
        const updated = await findOwnProject(req);
        res.json({ success: true, data: listPayload(updated || project) });
    } catch (error) {
        logger.error('Delete HTML asset error:', error);
        res.status(500).json({ success: false, message: '删除素材失败' });
    }
};

/**
 * 网页中引用的素材文件。<img>、<video> 发请求时带不上登录信息，所以不需要登录，
 * 知道网页 ID 和素材名即可访问。为防止文件被当成网页执行，固定类型并加 sandbox。
 */
exports.serveAsset = async (req, res) => {
    try {
        const { id, name } = req.params;
        if (!mongoose.isValidObjectId(id) || typeof name !== 'string') return res.status(404).end();
        const project = await HtmlProject.findById(id).select('assets');
        const asset = project && assets.findAssetByName(project.assets, name);
        if (!asset) return res.status(404).end();

        res.set({
            'Content-Type': asset.mime,
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox",
            'Cross-Origin-Resource-Policy': 'cross-origin',
            // 每次都向服务器确认（文件没变时返回 304），学生替换素材后预览马上更新
            'Cache-Control': 'no-cache'
        });
        res.sendFile(asset.storedName, { root: assets.projectDir(id), dotfiles: 'deny', cacheControl: false }, (err) => {
            if (err && !res.headersSent) res.status(err.status || 404).end();
        });
    } catch (error) {
        logger.error('Serve HTML asset error:', error);
        if (!res.headersSent) res.status(500).end();
    }
};
