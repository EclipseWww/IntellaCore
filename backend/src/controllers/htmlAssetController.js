const mongoose = require('mongoose');
const HtmlProject = require('../models/HtmlProject');
const HtmlActivityAsset = require('../models/HtmlActivityAsset');
const Lesson = require('../models/Lesson');
const assets = require('../services/htmlAssets');
const assetCleanup = require('../services/htmlAssetCleanup');
const teachingAccess = require('../services/teachingAccess');
const logger = require('../utils/logger');

const MB = 1024 * 1024;
const formatMB = bytes => `${Math.round((bytes / MB) * 10) / 10}MB`;

// 返回给学生的素材信息（不含磁盘文件名）
const assetView = a => ({ name: a.name, kind: a.kind, mime: a.mime, size: a.size, uploadedAt: a.uploadedAt });
const activeAssets = project => (project.assets || []).filter(a => !a.deleted);
const sumSize = list => list.reduce((total, a) => total + (a.size || 0), 0);

/** 网页所属 HTML 活动中教师上传的公共素材（未删除的）；不在活动里的网页没有 */
async function sharedAssetsOf(project) {
    const link = project && project.linkedAssignment;
    if (!link || !link.lesson || !link.activityId) return [];
    return HtmlActivityAsset.find({ lesson: link.lesson, activityId: String(link.activityId), deleted: false })
        .sort({ uploadedAt: 1 }).lean();
}

/** 素材列表和用量：老师提供的公共素材也计入学生的额度 */
const listPayload = (project, shared = []) => ({
    assets: activeAssets(project).map(assetView),
    shared: shared.map(assetView),
    usage: {
        bytes: (project.assetBytes || 0) + sumSize(shared),
        limit: assets.LIMITS.projectBytes,
        files: activeAssets(project).length + shared.length,
        maxFiles: assets.LIMITS.projectFiles,
        sharedBytes: sumSize(shared),
        sharedFiles: shared.length
    }
});

/** 学生自己的网页（只取素材相关字段）；不存在或不是自己的返回 null */
function findOwnProject(req) {
    if (!mongoose.isValidObjectId(req.params.id)) return Promise.resolve(null);
    return HtmlProject.findOne({ _id: req.params.id, creator: req.user.id }).select('assets assetBytes linkedAssignment');
}

const fail = (status, message) => Object.assign(new Error(message), { status });

/** 检查上传的文件：返回类型、大小和原文件名，不合格时抛出 400 */
function checkUpload(req) {
    if (!req.file || !req.file.buffer) throw fail(400, '没有收到文件');
    const type = assets.detectType(req.file.buffer);
    if (!type) throw fail(400, `不支持这种文件，只能上传${assets.ACCEPT_TEXT}`);
    const size = req.file.size || req.file.buffer.length;
    const kindLimit = assets.LIMITS[type.kind];
    if (size > kindLimit) {
        throw fail(400, `${assets.KIND_LABEL[type.kind]}不能超过 ${formatMB(kindLimit)}，这个文件有 ${formatMB(size)}`);
    }
    // multer 按 latin1 解码文件名，中文名需要转回 UTF-8
    const originalName = Buffer.from(req.file.originalname || '', 'latin1').toString('utf8');
    return { type, size, originalName };
}

// 列出网页的素材
exports.listAssets = async (req, res) => {
    try {
        const project = await findOwnProject(req);
        if (!project) return res.status(404).json({ success: false, message: '网页不存在' });
        res.json({ success: true, data: listPayload(project, await sharedAssetsOf(project)) });
    } catch (error) {
        logger.error('List HTML assets error:', error);
        res.status(500).json({ success: false, message: '获取素材失败' });
    }
};

// 上传一个素材：按文件内容判断类型，检查大小和总量（含老师提供的公共素材），重名时自动改名
exports.uploadAsset = async (req, res) => {
    let written = null;
    try {
        const project = await findOwnProject(req);
        if (!project) return res.status(404).json({ success: false, message: '网页不存在' });
        const { type, size, originalName } = checkUpload(req);

        const storedName = assets.storedNameFor(type);
        await assets.writeAsset(project._id, storedName, req.file.buffer);
        written = storedName;

        // 同时上传多个文件时可能抢同一个名字：条件更新失败就重新取名再试
        let current = project;
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const shared = await sharedAssetsOf(current);
            const sharedBytes = sumSize(shared);
            const active = activeAssets(current);
            if (active.length + shared.length >= assets.LIMITS.projectFiles) {
                throw fail(400, `每个网页最多 ${assets.LIMITS.projectFiles} 个素材${shared.length ? `（含老师提供的 ${shared.length} 个）` : ''}，请先删除不用的`);
            }
            const used = (current.assetBytes || 0) + sharedBytes;
            if (used + size > assets.LIMITS.projectBytes) {
                throw fail(400, `这个网页的素材已用 ${formatMB(used)}${sharedBytes ? `（含老师提供的 ${formatMB(sharedBytes)}）` : ''}，总共不能超过 ${formatMB(assets.LIMITS.projectBytes)}`);
            }
            const entry = {
                // 不和自己的素材、老师提供的素材重名
                name: assets.uniqueName(assets.assetNameFor(originalName, type), [...active, ...shared].map(a => a.name)),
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
                    $or: [{ assetBytes: { $lte: assets.LIMITS.projectBytes - sharedBytes - size } }, { assetBytes: { $exists: false } }]
                },
                { $push: { assets: entry }, $inc: { assetBytes: size } },
                { new: true, projection: 'assets assetBytes linkedAssignment' }
            );
            if (updated) {
                written = null;
                return res.status(201).json({ success: true, data: { asset: assetView(entry), ...listPayload(updated, shared) } });
            }
            current = await findOwnProject(req);
            if (!current) throw fail(404, '网页不存在');
        }
        throw fail(409, '上传的文件太多，请稍后再试');
    } catch (error) {
        if (written) await assets.removeAsset(req.params.id, written).catch(() => {});
        if (error.status) return res.status(error.status).json({ success: false, message: error.message });
        logger.error('Upload HTML asset error:', error);
        res.status(500).json({ success: false, message: '上传失败' });
    }
};

// 删除素材：提交的作业还在用的只标记删除（保留文件，批阅时仍能显示），否则直接删除文件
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
            await assetCleanup.pruneProjectAssets(project._id);
        } else {
            const result = await HtmlProject.updateOne(
                { _id: project._id, 'assets.storedName': asset.storedName },
                { $pull: { assets: { storedName: asset.storedName } }, $inc: { assetBytes: -asset.size } }
            );
            if (result.modifiedCount) await assets.removeAsset(project._id, asset.storedName);
        }
        const updated = await findOwnProject(req) || project;
        res.json({ success: true, data: listPayload(updated, await sharedAssetsOf(updated)) });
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
        const project = await HtmlProject.findById(id).select('assets linkedAssignment');
        if (!project) return res.status(404).end();
        // 先找自己的素材，没有时找所属活动里老师提供的公共素材（含已删除的，保证已提交的作业仍能显示）
        const own = assets.findAssetByName(project.assets, name);
        if (own) return sendAssetFile(res, own, assets.projectDir(id));
        const link = project.linkedAssignment;
        if (!link || !link.lesson || !link.activityId) return res.status(404).end();
        const shared = await HtmlActivityAsset.find({ lesson: link.lesson, activityId: String(link.activityId), name }).lean();
        const asset = assets.findAssetByName(shared, name);
        if (!asset) return res.status(404).end();
        sendAssetFile(res, asset, assets.activityDir(asset.lesson, asset.activityId));
    } catch (error) {
        logger.error('Serve HTML asset error:', error);
        if (!res.headersSent) res.status(500).end();
    }
};

/** 发送素材文件：固定类型并加 sandbox，防止文件被当成网页执行 */
function sendAssetFile(res, asset, root) {
    res.set({
        'Content-Type': asset.mime,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'cross-origin',
        // 每次都向服务器确认（文件没变时返回 304），素材替换后预览马上更新
        'Cache-Control': 'no-cache'
    });
    res.sendFile(asset.storedName, { root, dotfiles: 'deny', cacheControl: false }, (err) => {
        if (err && !res.headersSent) res.status(err.status || 404).end();
    });
}

/* ---------- 教师给 HTML 活动上传的公共素材 ---------- */

const activityFilter = (lessonId, activityId) => ({ lesson: lessonId, activityId: String(activityId), deleted: false });
const activityList = async (lessonId, activityId) => {
    const list = await HtmlActivityAsset.find(activityFilter(lessonId, activityId)).sort({ uploadedAt: 1 }).lean();
    return {
        assets: list.map(assetView),
        usage: { bytes: sumSize(list), limit: assets.LIMITS.activityBytes, files: list.length, maxFiles: assets.LIMITS.activityFiles }
    };
};

/** 课时中的 HTML 活动；manage=true 时还要求能维护该课程（课程创建者、协作教师或管理员） */
async function findActivity(req, manage) {
    const { lessonId, activityId } = req.params;
    if (!mongoose.isValidObjectId(lessonId) || !/^[a-f0-9]{24}$/i.test(String(activityId))) throw fail(404, '活动不存在');
    const lesson = await Lesson.findById(lessonId).select('course activities._id activities.type');
    const activity = lesson && lesson.activities.find(a => String(a._id) === String(activityId));
    if (!activity) throw fail(404, '活动不存在');
    if (activity.type !== 'html') throw fail(400, '请先把活动类型保存为 HTML 网页');
    if (manage && !await teachingAccess.canMaintainCourseId(req.user, lesson.course)) throw fail(403, '只有课程的老师可以管理活动素材');
    return { lessonId: String(lesson._id), activityId: String(activity._id) };
}

function sendError(res, error, label) {
    if (error.status) return res.status(error.status).json({ success: false, message: error.message });
    logger.error(`${label} error:`, error);
    res.status(500).json({ success: false, message: `${label}失败` });
}

// 活动的公共素材列表（学生在活动中、教师编辑课时时用）
exports.listActivityAssets = async (req, res) => {
    try {
        const { lessonId, activityId } = await findActivity(req, false);
        res.json({ success: true, data: await activityList(lessonId, activityId) });
    } catch (error) {
        sendError(res, error, '获取活动素材');
    }
};

// 教师上传活动的公共素材
exports.uploadActivityAsset = async (req, res) => {
    let dir = null;
    let written = null;
    try {
        const { lessonId, activityId } = await findActivity(req, true);
        const { type, size, originalName } = checkUpload(req);
        dir = assets.activityDir(lessonId, activityId);
        const storedName = assets.storedNameFor(type);
        await assets.writeAssetIn(dir, storedName, req.file.buffer);
        written = storedName;

        for (let attempt = 0; attempt < 5; attempt += 1) {
            const current = await HtmlActivityAsset.find(activityFilter(lessonId, activityId)).select('name size').lean();
            if (current.length >= assets.LIMITS.activityFiles) {
                throw fail(400, `每个活动最多 ${assets.LIMITS.activityFiles} 个公共素材，请先删除不用的`);
            }
            const used = sumSize(current);
            if (used + size > assets.LIMITS.activityBytes) {
                throw fail(400, `这个活动的公共素材已用 ${formatMB(used)}，总共不能超过 ${formatMB(assets.LIMITS.activityBytes)}`);
            }
            try {
                const asset = await HtmlActivityAsset.create({
                    lesson: lessonId,
                    activityId,
                    name: assets.uniqueName(assets.assetNameFor(originalName, type), current.map(a => a.name)),
                    storedName,
                    kind: type.kind,
                    mime: type.mime,
                    size,
                    uploadedBy: req.user.id
                });
                written = null;
                return res.status(201).json({ success: true, data: { asset: assetView(asset), ...await activityList(lessonId, activityId) } });
            } catch (error) {
                // 同时上传时抢了同一个名字（唯一索引），重新取名
                if (error.code !== 11000) throw error;
            }
        }
        throw fail(409, '上传的文件太多，请稍后再试');
    } catch (error) {
        if (written) await assets.removeAssetIn(dir, written).catch(() => {});
        sendError(res, error, '上传');
    }
};

// 教师删除活动的公共素材：学生提交的作业还在用的只标记删除（批阅时仍能显示），否则直接删除文件；都不再计入学生额度
exports.deleteActivityAsset = async (req, res) => {
    try {
        const { lessonId, activityId } = await findActivity(req, true);
        const result = await HtmlActivityAsset.updateOne(
            { ...activityFilter(lessonId, activityId), name: req.params.name },
            { $set: { deleted: true, deletedAt: new Date() } }
        );
        if (!result.matchedCount) throw fail(404, '素材不存在');
        await assetCleanup.pruneActivityAssets(lessonId, activityId);
        res.json({ success: true, data: await activityList(lessonId, activityId) });
    } catch (error) {
        sendError(res, error, '删除素材');
    }
};

/** 学生还没保存网页时，预览中引用的活动公共素材（不需要登录，理由同 serveAsset） */
exports.serveActivityAsset = async (req, res) => {
    try {
        const { lessonId, activityId, name } = req.params;
        if (!/^[a-f0-9]{24}$/i.test(String(lessonId)) || !/^[a-f0-9]{24}$/i.test(String(activityId))) return res.status(404).end();
        const list = await HtmlActivityAsset.find({ lesson: lessonId, activityId: String(activityId), name }).lean();
        const asset = assets.findAssetByName(list, name);
        if (!asset) return res.status(404).end();
        sendAssetFile(res, asset, assets.activityDir(lessonId, activityId));
    } catch (error) {
        logger.error('Serve HTML activity asset error:', error);
        if (!res.headersSent) res.status(500).end();
    }
};
