const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

/**
 * 上传目录的存储整理。
 * 1. 内容完全相同的文件（同一个微课视频、作业文件被多个课时使用等）改为硬链接，磁盘上只占一份；
 *    各处路径不变，删除其中一处不影响其他处。文件上传后不会原地改写，硬链接是安全的。
 * 2. PPT/Excel 批阅文件重新上传后留下的旧文件，没有任何课时引用时删除。
 */

const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');
// 正在上传、解压的临时文件不动
const SKIP_TOP = new Set(['temp']);
// 太小的文件省不了多少空间，不值得计算哈希
const MIN_DEDUPE_SIZE = 64 * 1024;
// 刚写入的文件可能还没写完或数据库记录还没保存
const MIN_FILE_AGE_MS = 60 * 60 * 1000;
const GRADING_KINDS = ['ppt', 'excel'];
const GRADING_ROLES = ['originalFile', 'referenceFile'];

/** 列出目录下的所有普通文件（不跟随符号链接） */
async function listFiles(root, { skipTop = SKIP_TOP, filter } = {}) {
    const files = [];
    const pending = [root];
    while (pending.length) {
        const directory = pending.pop();
        let entries;
        try { entries = await fsp.readdir(directory, { withFileTypes: true }); }
        catch (error) { if (error.code === 'ENOENT') continue; throw error; }
        for (const entry of entries) {
            const location = path.join(directory, entry.name);
            const relative = path.relative(root, location).split(path.sep).join('/');
            if (directory === root && skipTop.has(entry.name)) continue;
            if (filter && !filter(relative, entry.isDirectory())) continue;
            if (entry.isDirectory()) { pending.push(location); continue; }
            if (!entry.isFile()) continue;
            try {
                const info = await fsp.stat(location, { bigint: true });
                files.push({
                    path: location,
                    relative,
                    size: Number(info.size),
                    // ino 为 0 的文件系统无法判断是否已是同一个文件
                    inode: info.ino ? `${info.dev}:${info.ino}` : null,
                    dev: String(info.dev),
                    mtimeMs: Number(info.mtimeMs)
                });
            } catch (error) { if (error.code !== 'ENOENT') throw error; }
        }
    }
    return files;
}

function hashFile(file) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        fs.createReadStream(file)
            .on('error', reject)
            .on('data', chunk => hash.update(chunk))
            .on('end', () => resolve(hash.digest('hex')));
    });
}

/**
 * 找出内容相同的文件。返回分组，每组是同一内容的多个“副本”，每个副本是共用同一份数据的路径列表
 * （已经是硬链接的路径算同一个副本）。先按大小分组，只对大小相同的文件计算哈希。
 */
async function findDuplicateGroups(files, { minSize = MIN_DEDUPE_SIZE, sameDevice = true, trustInode = true } = {}) {
    const bySize = new Map();
    for (const file of files) {
        if (file.size < minSize) continue;
        const key = sameDevice ? `${file.dev}|${file.size}` : String(file.size);
        if (!bySize.has(key)) bySize.set(key, []);
        bySize.get(key).push(file);
    }
    const groups = [];
    for (const sameSize of bySize.values()) {
        if (sameSize.length < 2) continue;
        // 同一个 inode 的路径本来就是一份数据。有些挂载方式（如 Windows 上 Docker 挂载的目录）inode 不可靠，
        // 备份时不信任 inode，每个文件都按内容比对，避免把不同的文件当成同一个而漏备份
        const copies = new Map();
        for (const file of sameSize) {
            const key = (trustInode && file.inode) || file.path;
            if (!copies.has(key)) copies.set(key, []);
            copies.get(key).push(file);
        }
        if (copies.size < 2) continue;
        const byHash = new Map();
        for (const paths of copies.values()) {
            let digest;
            try { digest = await hashFile(paths[0].path); }
            catch (error) { if (error.code === 'ENOENT') continue; throw error; }
            if (!byHash.has(digest)) byHash.set(digest, []);
            byHash.get(digest).push(paths);
        }
        for (const [hash, list] of byHash) {
            if (list.length > 1) groups.push({ hash, size: sameSize[0].size, copies: list });
        }
    }
    return groups;
}

/**
 * 用硬链接替换 target：先在同目录建临时链接再改名覆盖，任何时候 target 都是完整文件。
 * 建链接失败时 error.linkFailed 为 true；改名失败（如 Windows 上文件正被下载）只影响这一个文件。
 */
async function replaceWithLink(source, target) {
    const temporary = `${target}.${crypto.randomBytes(6).toString('hex')}.link`;
    try {
        await fsp.link(source, temporary);
    } catch (error) {
        error.linkFailed = true;
        throw error;
    }
    try {
        await fsp.rename(temporary, target);
    } catch (error) {
        await fsp.unlink(temporary).catch(() => {});
        throw error;
    }
}

const LINK_UNSUPPORTED = new Set(['EXDEV', 'EPERM', 'EACCES', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EINVAL']);

/** 在 uploads 里实际建一次硬链接，看磁盘是否支持 */
async function supportsHardLinks(root = UPLOADS_ROOT) {
    const probe = path.join(root, `.link-probe-${crypto.randomBytes(6).toString('hex')}`);
    try {
        await fsp.mkdir(root, { recursive: true });
        await fsp.writeFile(probe, 'probe');
        await fsp.link(probe, `${probe}.2`);
        const [a, b] = await Promise.all([fsp.stat(probe, { bigint: true }), fsp.stat(`${probe}.2`, { bigint: true })]);
        await fsp.appendFile(probe, '!');
        // 改一处另一处同时变化，才是真正的硬链接
        return a.ino === b.ino && await fsp.readFile(`${probe}.2`, 'utf8') === 'probe!';
    } catch {
        return false;
    } finally {
        await fsp.unlink(probe).catch(() => {});
        await fsp.unlink(`${probe}.2`).catch(() => {});
    }
}

/** 把重复的文件改为硬链接，返回合并的文件数和节省的字节数 */
async function linkDuplicates(groups, { now = Date.now() } = {}) {
    const result = { files: 0, bytes: 0, failed: 0, unsupported: false };
    for (const group of groups) {
        // 路径最多的副本作为保留的那份，改动最少
        const copies = [...group.copies].sort((a, b) => b.length - a.length);
        const keep = copies[0][0].path;
        // 保留的那份在扫描后被改过或删掉时，整组跳过
        try { if (await hashFile(keep) !== group.hash) continue; }
        catch (error) { if (error.code === 'ENOENT') continue; throw error; }
        for (const copy of copies.slice(1)) {
            if (copy.some(file => now - file.mtimeMs < MIN_FILE_AGE_MS)) continue;
            let linked = 0;
            for (const file of copy) {
                try {
                    // 替换前再确认内容没变
                    if (await hashFile(file.path) !== group.hash) break;
                    await replaceWithLink(keep, file.path);
                    linked += 1;
                } catch (error) {
                    // 建不了链接说明磁盘不支持，停止；其他错误（文件正被使用等）跳过这一份
                    if (error.linkFailed && LINK_UNSUPPORTED.has(error.code)) result.unsupported = true;
                    result.failed += 1;
                    break;
                }
            }
            result.files += linked;
            // 这个副本的所有路径都换成链接后，它原来的那份数据才释放
            if (linked === copy.length) result.bytes += group.size;
            if (result.unsupported) return result;
        }
    }
    return result;
}

/** 可以节省的空间（预览用） */
function duplicateSavings(groups) {
    let files = 0;
    let bytes = 0;
    for (const group of groups) {
        for (const copy of group.copies.slice(1)) {
            files += copy.length;
            bytes += group.size;
        }
    }
    return { groups: groups.length, files, bytes };
}

/* ---------- PPT/Excel 批阅文件 ---------- */

function gradingFields() {
    const fields = [];
    for (const kind of GRADING_KINDS) {
        for (const role of GRADING_ROLES) fields.push(`activities.${kind}GradingSettings.${role}.path`);
    }
    return fields;
}

// Windows 路径不区分大小写，比较时统一成小写
const pathKey = (location, platform = process.platform) => (platform === 'win32' ? location.toLowerCase() : location);

/** 数据库里存的路径（uploads/... 相对路径或绝对路径）对应的磁盘位置 */
function resolveStoredPath(stored) {
    if (!stored || typeof stored !== 'string') return null;
    return path.resolve(path.isAbsolute(stored) ? stored : path.join(UPLOADS_ROOT, '..', stored));
}

/** 位置是否在批阅文件目录内（防止按数据库里的路径删到别处） */
function isGradingFile(location) {
    if (!location) return false;
    return GRADING_KINDS.some(kind => pathKey(location).startsWith(pathKey(path.join(UPLOADS_ROOT, `${kind}-grading`) + path.sep)));
}

/** 所有课时引用的批阅文件位置 */
async function referencedGradingFiles(Lesson) {
    const referenced = new Set();
    const select = GRADING_KINDS.flatMap(kind => GRADING_ROLES.map(role => `activities.${kind}GradingSettings.${role}.path`)).join(' ');
    const cursor = Lesson.find({}).select(select).lean().cursor();
    for await (const lesson of cursor) {
        for (const activity of lesson.activities || []) {
            for (const kind of GRADING_KINDS) {
                for (const role of GRADING_ROLES) {
                    const location = resolveStoredPath(activity?.[`${kind}GradingSettings`]?.[role]?.path);
                    if (location) referenced.add(pathKey(location));
                }
            }
        }
    }
    return referenced;
}

/** 没有课时引用的批阅文件 */
async function findUnusedGradingFiles(Lesson, { now = Date.now() } = {}) {
    const referenced = await referencedGradingFiles(Lesson);
    const unused = [];
    for (const kind of GRADING_KINDS) {
        const files = await listFiles(path.join(UPLOADS_ROOT, `${kind}-grading`), { skipTop: new Set() });
        for (const file of files) {
            if (now - file.mtimeMs < MIN_FILE_AGE_MS) continue;
            if (!referenced.has(pathKey(path.resolve(file.path)))) unused.push(file);
        }
    }
    return unused;
}

/** 删除文件后，向上删除变空的目录（不删批阅根目录） */
async function removeEmptyParents(location) {
    let directory = path.dirname(location);
    // 目录本身在批阅根目录之内（即目录下的文件算批阅文件，且目录不是根目录）
    while (isGradingFile(directory)) {
        try { await fsp.rmdir(directory); } catch { return; }
        directory = path.dirname(directory);
    }
}

async function removeGradingFiles(files) {
    const result = { files: 0, bytes: 0 };
    for (const file of files) {
        const location = path.resolve(file.path);
        if (!isGradingFile(location)) continue;
        try {
            await fsp.unlink(location);
            result.files += 1;
            result.bytes += file.size || 0;
            await removeEmptyParents(location);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    return result;
}

/**
 * 重新上传批阅文件后删除被替换的旧文件；其他课时（如复制出来的课时）还在用时保留。
 */
async function removeReplacedGradingFile(Lesson, previousPath, currentPath) {
    if (!previousPath || previousPath === currentPath) return false;
    const location = resolveStoredPath(previousPath);
    const current = resolveStoredPath(currentPath);
    if (!isGradingFile(location) || (current && pathKey(location) === pathKey(current))) return false;
    const inUse = await Lesson.exists({ $or: gradingFields().map(field => ({ [field]: previousPath })) });
    if (inUse) return false;
    try {
        await fsp.unlink(location);
        await removeEmptyParents(location);
        return true;
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

/* ---------- 整理入口 ---------- */

async function analyze(Lesson) {
    const files = await listFiles(UPLOADS_ROOT);
    const groups = await findDuplicateGroups(files);
    const unusedGrading = await findUnusedGradingFiles(Lesson);
    // 要删除的批阅文件不再参与合并
    const removing = new Set(unusedGrading.map(file => file.path));
    const dedupeGroups = groups
        .map(group => ({ ...group, copies: group.copies.map(copy => copy.filter(file => !removing.has(file.path))).filter(copy => copy.length) }))
        .filter(group => group.copies.length > 1);
    return { dedupeGroups, unusedGrading };
}

function summary({ dedupeGroups, unusedGrading }, linkSupported) {
    const duplicates = { ...duplicateSavings(dedupeGroups), linkSupported };
    const grading = { files: unusedGrading.length, bytes: unusedGrading.reduce((sum, file) => sum + file.size, 0) };
    return { duplicates, grading, totalBytes: (linkSupported ? duplicates.bytes : 0) + grading.bytes };
}

async function preview(Lesson) {
    return summary(await analyze(Lesson), await supportsHardLinks());
}

async function optimize(Lesson) {
    const analysis = await analyze(Lesson);
    const grading = await removeGradingFiles(analysis.unusedGrading);
    const linked = await supportsHardLinks()
        ? await linkDuplicates(analysis.dedupeGroups)
        : { files: 0, bytes: 0, failed: 0, unsupported: true };
    return {
        duplicates: { files: linked.files, bytes: linked.bytes, failed: linked.failed, unsupported: linked.unsupported },
        grading,
        totalBytes: linked.bytes + grading.bytes
    };
}

module.exports = {
    UPLOADS_ROOT,
    MIN_DEDUPE_SIZE,
    MIN_FILE_AGE_MS,
    listFiles,
    hashFile,
    findDuplicateGroups,
    linkDuplicates,
    duplicateSavings,
    supportsHardLinks,
    pathKey,
    resolveStoredPath,
    isGradingFile,
    findUnusedGradingFiles,
    removeGradingFiles,
    removeReplacedGradingFile,
    preview,
    optimize
};
