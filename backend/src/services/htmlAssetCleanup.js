const path = require('path');
const fs = require('fs/promises');
const HtmlProject = require('../models/HtmlProject');
const HtmlActivityAsset = require('../models/HtmlActivityAsset');
const Lesson = require('../models/Lesson');
const User = require('../models/User');
const assets = require('./htmlAssets');
const logger = require('../utils/logger');

/**
 * 网页素材的清理。学生删除素材、教师删除公共素材时，提交过的作业可能还在用，所以只标记删除；
 * 这里找出确实没人再用的文件，删除记录和磁盘文件，释放存储空间。原则是宁可多留，不误删：
 * 只要提交的代码里出现了素材名（含 URL 编码的写法），就保留。
 */

const HEX_ID = /^[a-f0-9]{24}$/i;
// 磁盘上有、数据库里没有的文件：上传时先写文件再写数据库，刚写入的文件不动
const MIN_FILE_AGE_MS = 60 * 60 * 1000;

const emptyResult = () => ({ projects: 0, files: 0, bytes: 0 });
function addResult(total, part) {
    total.projects += part.projects || 0;
    total.files += part.files || 0;
    total.bytes += part.bytes || 0;
    return total;
}

/** 代码里是否引用了素材名 */
function codeReferences(code, name) {
    if (!code || !name) return false;
    if (code.includes(name)) return true;
    try {
        return code.includes(encodeURIComponent(name)) || code.includes(encodeURI(name));
    } catch {
        return false;
    }
}

/**
 * 网页中可以真正删除的素材（已标记删除的）。只有一种情况保留：网页提交过作业，
 * 提交的代码引用了它，并且它就是按这个名字取到的那个文件（没有同名的新素材）。
 */
function purgeableProjectAssets(project) {
    const list = (project && project.assets) || [];
    const link = project && project.linkedAssignment;
    const submittedCode = link && link.submittedAt ? (link.submittedCode || '') : null;
    return list.filter(asset => asset.deleted && !(
        submittedCode !== null
        && assets.findAssetByName(list, asset.name) === asset
        && codeReferences(submittedCode, asset.name)
    ));
}

/** 删除一个网页中不再需要的已删除素材，返回删除的文件数和字节数 */
async function pruneProjectAssets(projectId) {
    const result = emptyResult();
    const project = await HtmlProject.findById(projectId).select('assets linkedAssignment').lean();
    if (!project) return result;
    for (const asset of purgeableProjectAssets(project)) {
        // 条件更新：并发时只有一次能删掉，字节数不会重复扣
        const updated = await HtmlProject.updateOne(
            { _id: project._id, assets: { $elemMatch: { storedName: asset.storedName, deleted: true } } },
            { $pull: { assets: { storedName: asset.storedName } }, $inc: { assetBytes: -asset.size } }
        );
        if (!updated.modifiedCount) continue;
        await assets.removeAsset(project._id, asset.storedName)
            .catch(error => logger.warn('删除网页素材文件失败', { projectId: String(project._id), error: error.message }));
        result.files += 1;
        result.bytes += asset.size || 0;
    }
    return result;
}

/**
 * 删除一个 HTML 活动中不再需要的公共素材。
 * 活动还在：只考虑教师已删除的素材，学生提交的代码引用了才保留。
 * 活动或课时已删除：所有素材都考虑，学生的网页（当前代码或提交的代码）引用了才保留。
 */
async function pruneActivityAssets(lessonId, activityId, { activityGone = false } = {}) {
    const result = emptyResult();
    const list = await HtmlActivityAsset.find({ lesson: lessonId, activityId: String(activityId) }).lean();
    const candidates = activityGone ? list : list.filter(asset => asset.deleted);
    if (!candidates.length) return result;

    const projectFilter = { 'linkedAssignment.lesson': lessonId, 'linkedAssignment.activityId': String(activityId) };
    if (!activityGone) projectFilter['linkedAssignment.submittedAt'] = { $ne: null };
    const projects = await HtmlProject.find(projectFilter)
        .select(activityGone ? 'code linkedAssignment.submittedCode' : 'linkedAssignment.submittedCode').lean();
    const codes = [];
    for (const project of projects) {
        if (project.linkedAssignment && project.linkedAssignment.submittedCode) codes.push(project.linkedAssignment.submittedCode);
        if (activityGone && project.code) codes.push(project.code);
    }

    for (const asset of candidates) {
        const inUse = assets.findAssetByName(list, asset.name) === asset && codes.some(code => codeReferences(code, asset.name));
        if (inUse) continue;
        const removed = await HtmlActivityAsset.deleteOne(activityGone ? { _id: asset._id } : { _id: asset._id, deleted: true });
        if (!removed.deletedCount) continue;
        await assets.removeAssetIn(assets.activityDir(lessonId, activityId), asset.storedName)
            .catch(error => logger.warn('删除活动素材文件失败', { lessonId: String(lessonId), error: error.message }));
        result.files += 1;
        result.bytes += asset.size || 0;
    }
    return result;
}

/** 删除这些用户的全部网页和素材（删除学生账号时用） */
async function removeUsersProjects(userIds) {
    const result = emptyResult();
    if (!userIds || !userIds.length) return result;
    const projects = await HtmlProject.find({ creator: { $in: userIds } }).select('_id assetBytes').lean();
    if (!projects.length) return result;
    await HtmlProject.deleteMany({ _id: { $in: projects.map(p => p._id) } });
    for (const project of projects) {
        await assets.removeProjectAssets(project._id)
            .catch(error => logger.warn('删除网页素材目录失败', { projectId: String(project._id), error: error.message }));
        result.projects += 1;
        result.bytes += project.assetBytes || 0;
    }
    return result;
}

/** 删除这些学生网页的全部素材文件，网页和代码保留（归档班级清理文件时用） */
function clearUsersProjectAssets(userIds) {
    if (!userIds || !userIds.length) return Promise.resolve(emptyResult());
    return clearAssetsWhere({ creator: { $in: userIds } });
}

/** 删除这些网页的全部素材文件，网页和代码保留（管理员按条件清理文件时用） */
function clearProjectAssets(projectIds) {
    if (!projectIds || !projectIds.length) return Promise.resolve(emptyResult());
    return clearAssetsWhere({ _id: { $in: projectIds } });
}

async function clearAssetsWhere(filter) {
    const result = emptyResult();
    const projects = await HtmlProject.find({ ...filter, 'assets.0': { $exists: true } })
        .select('_id assets assetBytes').lean();
    for (const project of projects) {
        result.projects += 1;
        result.files += project.assets.length;
        result.bytes += project.assetBytes || 0;
        await HtmlProject.updateOne({ _id: project._id }, { $set: { assets: [], assetBytes: 0 } });
        await assets.removeProjectAssets(project._id)
            .catch(error => logger.warn('删除网页素材目录失败', { projectId: String(project._id), error: error.message }));
    }
    return result;
}

async function listDir(dir) {
    try {
        return await fs.readdir(dir, { withFileTypes: true });
    } catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}

/** 删除目录中不在 keep 里、且不是刚写入的文件；目录空了就删掉目录 */
async function sweepDir(dir, keep, now) {
    const result = emptyResult();
    const entries = await listDir(dir);
    let remaining = entries.length;
    for (const entry of entries) {
        if (!entry.isFile() || keep.has(entry.name)) continue;
        const file = path.join(dir, entry.name);
        const stat = await fs.stat(file).catch(() => null);
        if (!stat || now - stat.mtimeMs < MIN_FILE_AGE_MS) continue;
        await fs.rm(file, { force: true });
        remaining -= 1;
        result.files += 1;
        result.bytes += stat.size;
    }
    if (remaining === 0) await fs.rmdir(dir).catch(() => {});
    return result;
}

async function dirAge(dir, now) {
    const stat = await fs.stat(dir).catch(() => null);
    return stat ? now - stat.mtimeMs : 0;
}

/**
 * 全面清理（脚本和每周定时任务用）：
 * 1. 作者账号已不存在的网页，连同素材删除；
 * 2. 学生、教师已删除且没有提交的作业在用的素材；
 * 3. 课时或活动已删除、也没有学生网页在用的公共素材；
 * 4. 磁盘上数据库里没有记录的素材文件和目录。
 */
async function cleanupAll({ now = Date.now() } = {}) {
    const summary = { orphanProjects: 0, files: 0, bytes: 0 };
    const add = part => {
        summary.files += part.files;
        summary.bytes += part.bytes;
    };

    // 1. 作者已不存在的网页
    const creators = await HtmlProject.distinct('creator');
    const existing = new Set((await User.find({ _id: { $in: creators } }).distinct('_id')).map(String));
    const missing = creators.filter(id => !existing.has(String(id)));
    const orphans = await removeUsersProjects(missing);
    summary.orphanProjects = orphans.projects;
    add(orphans);

    // 2. 网页中已删除的素材
    const withDeleted = await HtmlProject.find({ 'assets.deleted': true }).select('_id').lean();
    for (const project of withDeleted) add(await pruneProjectAssets(project._id));

    // 3. 活动的公共素材
    const groups = await HtmlActivityAsset.aggregate([{ $group: { _id: { lesson: '$lesson', activityId: '$activityId' } } }]);
    const lessonIds = [...new Set(groups.map(g => String(g._id.lesson)))];
    const lessons = await Lesson.find({ _id: { $in: lessonIds } }).select('activities._id').lean();
    const liveActivities = new Set();
    for (const lesson of lessons) {
        for (const activity of lesson.activities || []) liveActivities.add(`${lesson._id}/${activity._id}`);
    }
    for (const { _id: { lesson, activityId } } of groups) {
        add(await pruneActivityAssets(lesson, activityId, { activityGone: !liveActivities.has(`${lesson}/${activityId}`) }));
    }

    // 4. 磁盘上没有记录的文件
    for (const entry of await listDir(assets.ASSET_ROOT)) {
        if (!entry.isDirectory()) continue;
        const dir = path.join(assets.ASSET_ROOT, entry.name);
        if (entry.name === 'activity') {
            add(await sweepActivityRoot(dir, now));
            continue;
        }
        if (!HEX_ID.test(entry.name)) continue;
        const project = await HtmlProject.findById(entry.name).select('assets.storedName').lean();
        if (!project) {
            if (await dirAge(dir, now) < MIN_FILE_AGE_MS) continue;
            const part = await sweepDir(dir, new Set(), now);
            add(part);
            await fs.rm(dir, { recursive: true, force: true });
            continue;
        }
        add(await sweepDir(dir, new Set((project.assets || []).map(a => a.storedName)), now));
    }

    logger.info('网页素材清理完成', summary);
    return summary;
}

async function sweepActivityRoot(root, now) {
    const result = emptyResult();
    for (const lessonEntry of await listDir(root)) {
        if (!lessonEntry.isDirectory() || !HEX_ID.test(lessonEntry.name)) continue;
        const lessonDir = path.join(root, lessonEntry.name);
        for (const activityEntry of await listDir(lessonDir)) {
            if (!activityEntry.isDirectory() || !HEX_ID.test(activityEntry.name)) continue;
            const keep = await HtmlActivityAsset.find({ lesson: lessonEntry.name, activityId: activityEntry.name }).distinct('storedName');
            addResult(result, await sweepDir(path.join(lessonDir, activityEntry.name), new Set(keep), now));
        }
        if (!(await listDir(lessonDir)).length) await fs.rmdir(lessonDir).catch(() => {});
    }
    return result;
}

const MB = 1024 * 1024;
const formatSize = bytes => (bytes >= MB ? `${(bytes / MB).toFixed(1)}MB` : `${Math.round(bytes / 1024)}KB`);

module.exports = {
    MIN_FILE_AGE_MS,
    codeReferences,
    purgeableProjectAssets,
    pruneProjectAssets,
    pruneActivityAssets,
    removeUsersProjects,
    clearUsersProjectAssets,
    clearProjectAssets,
    cleanupAll,
    formatSize
};
