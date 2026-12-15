const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { listFiles, findDuplicateGroups } = require('./uploadStorage');

/**
 * 备份包中的上传文件。
 * - 学生的作业文件（uploads/assignments）和学生网页素材（uploads/html-assets/<网页ID>）只在选了“包含作业文件”时备份和导入；
 *   老师给 HTML 活动的公共素材（uploads/html-assets/activity）始终包含。
 * - 内容相同的文件只存一份，其余写进 uploads-links.json，导入时还原（能用硬链接就用硬链接）。
 */

const LINKS_FILE = 'uploads-links.json';
// 小文件不值得算哈希
const MIN_DEDUPE_SIZE = 4 * 1024;
// 本身已压缩的格式再压缩省不了空间，只浪费时间，直接存储
const STORED_EXTS = new Set([
    '.mp4', '.webm', '.mov', '.m4v', '.avi', '.mkv', '.mp3', '.m4a', '.ogg', '.aac',
    '.png', '.jpg', '.jpeg', '.gif', '.webp',
    '.zip', '.rar', '.7z', '.gz',
    '.pptx', '.docx', '.xlsx', '.pdf'
]);

/** 相对 uploads 的路径是否进入备份/导入 */
function includeUpload(relative, { includeAssignments }) {
    const parts = relative.split('/');
    const top = parts[0];
    if (top === 'pdf_previews' || top === 'temp') return false;
    if (!includeAssignments) {
        if (top === 'assignments') return false;
        if (top === 'html-assets' && parts.length >= 2 && parts[1] !== 'activity') return false;
    }
    return true;
}

/** 把上传文件加入归档，返回文件数、去重数和省下的字节数 */
async function addUploadsToArchive(archive, uploadsDir, options) {
    const result = { files: 0, linked: 0, savedBytes: 0 };
    if (!fs.existsSync(uploadsDir)) return result;
    const files = await listFiles(uploadsDir, { skipTop: new Set(), filter: relative => includeUpload(relative, options) });
    const groups = await findDuplicateGroups(files, { minSize: MIN_DEDUPE_SIZE, sameDevice: false, trustInode: false });

    const links = [];
    const skipped = new Set();
    for (const group of groups) {
        const [keep, ...others] = group.copies.flat().sort((a, b) => a.relative.localeCompare(b.relative));
        for (const file of others) {
            links.push([`uploads/${file.relative}`, `uploads/${keep.relative}`]);
            skipped.add(file.path);
            result.savedBytes += file.size;
        }
    }

    for (const file of files) {
        if (skipped.has(file.path)) continue;
        const store = STORED_EXTS.has(path.extname(file.relative).toLowerCase());
        archive.file(file.path, { name: `uploads/${file.relative}`, store });
        result.files += 1;
    }
    if (links.length) archive.append(JSON.stringify({ version: 1, links }), { name: LINKS_FILE });
    result.linked = links.length;
    return result;
}

/** 备份包里的路径（uploads/...）对应的相对路径；不合法时返回 null */
function linkRelative(entry) {
    if (typeof entry !== 'string' || !entry.startsWith('uploads/')) return null;
    const relative = path.posix.normalize(entry.slice('uploads/'.length));
    if (!relative || relative.startsWith('..') || path.posix.isAbsolute(relative) || relative.includes('\0')) return null;
    return relative;
}

const inside = (root, location) => location.startsWith(path.resolve(root) + path.sep);

async function moveFile(source, dest) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    try {
        await fsp.rename(source, dest);
    } catch (error) {
        if (error.code !== 'EXDEV' && error.code !== 'EPERM') throw error;
        await fsp.copyFile(source, dest);
    }
}

/** 用硬链接或复制生成 dest，任何时候 dest 都是完整文件 */
async function linkOrCopy(source, dest) {
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    const temporary = `${dest}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    try {
        try { await fsp.link(source, temporary); }
        catch { await fsp.copyFile(source, temporary); }
        await fsp.rename(temporary, dest);
    } finally {
        await fsp.unlink(temporary).catch(() => {});
    }
}

/** 把解压出来的上传文件放回 uploads，并还原去重的文件 */
async function restoreUploads(extractDir, targetUploadsDir, options, logger) {
    const result = { files: 0, linked: 0, failed: 0 };
    const sourceDir = path.join(extractDir, 'uploads');
    if (!fs.existsSync(sourceDir)) return result;
    const files = await listFiles(sourceDir, { skipTop: new Set(), filter: relative => includeUpload(relative, options) });
    for (const file of files) {
        try {
            await moveFile(file.path, path.join(targetUploadsDir, file.relative));
            result.files += 1;
        } catch (error) {
            result.failed += 1;
            logger?.error('导入上传文件失败', { file: file.relative, error: error.message });
        }
    }

    let links = [];
    try {
        const manifest = JSON.parse(await fsp.readFile(path.join(extractDir, LINKS_FILE), 'utf8'));
        links = Array.isArray(manifest.links) ? manifest.links : [];
    } catch (error) {
        if (error.code !== 'ENOENT') logger?.error('读取去重清单失败', { error: error.message });
    }
    for (const entry of links) {
        const copy = Array.isArray(entry) ? linkRelative(entry[0]) : null;
        const keep = Array.isArray(entry) ? linkRelative(entry[1]) : null;
        if (!copy || !keep || !includeUpload(copy, options) || !includeUpload(keep, options)) continue;
        const dest = path.resolve(targetUploadsDir, copy);
        const source = path.resolve(targetUploadsDir, keep);
        if (!inside(targetUploadsDir, dest) || !inside(targetUploadsDir, source)) continue;
        try {
            await linkOrCopy(source, dest);
            result.linked += 1;
        } catch (error) {
            result.failed += 1;
            logger?.error('还原去重文件失败', { file: copy, error: error.message });
        }
    }
    return result;
}

module.exports = { LINKS_FILE, includeUpload, addUploadsToArchive, restoreUploads, linkRelative };
