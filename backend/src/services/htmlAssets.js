const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');

/**
 * 学生网页的素材文件（图片、视频、音频）。
 * 文件放在 uploads/html-assets/<网页ID>/ 下，磁盘文件名由服务器生成；
 * 学生在网页里用素材名引用（如 <img src="cat.png">），预览时 <base> 指向该网页的素材地址。
 */
const ASSET_ROOT = path.join(__dirname, '../../uploads/html-assets');

const MB = 1024 * 1024;
const LIMITS = {
    image: 5 * MB,
    audio: 10 * MB,
    video: 30 * MB,
    // 每个网页的素材总量（含提交后删除、为保留作业而留下的文件）和素材个数
    projectBytes: 100 * MB,
    projectFiles: 50,
    // 教师给一个 HTML 活动上传的公共素材（会计入每个学生的素材额度）
    activityBytes: 50 * MB,
    activityFiles: 25
};
const MAX_UPLOAD_BYTES = Math.max(LIMITS.image, LIMITS.audio, LIMITS.video);
const KIND_LABEL = { image: '图片', audio: '音频', video: '视频' };

const ascii = (buf, start, end) => buf.subarray(start, end).toString('latin1');

// 按文件开头的字节判断类型，不信任扩展名和浏览器给的类型。
// 只收 Win7 机房浏览器能直接显示/播放的格式；SVG 可以带脚本，不收。
const TYPES = [
    { kind: 'image', mime: 'image/png', exts: ['.png'], test: b => b.length >= 8 && b.readUInt32BE(0) === 0x89504e47 },
    { kind: 'image', mime: 'image/jpeg', exts: ['.jpg', '.jpeg'], test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    { kind: 'image', mime: 'image/gif', exts: ['.gif'], test: b => ascii(b, 0, 4) === 'GIF8' },
    { kind: 'image', mime: 'image/webp', exts: ['.webp'], test: b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
    { kind: 'audio', mime: 'audio/mp4', exts: ['.m4a'], test: b => ascii(b, 4, 8) === 'ftyp' && ascii(b, 8, 11) === 'M4A' },
    // 苹果的 MOV（ftyp qt）浏览器多半放不了，不收
    { kind: 'video', mime: 'video/mp4', exts: ['.mp4'], test: b => ascii(b, 4, 8) === 'ftyp' && ascii(b, 8, 12) !== 'qt  ' },
    { kind: 'video', mime: 'video/webm', exts: ['.webm'], test: b => b.length >= 4 && b.readUInt32BE(0) === 0x1a45dfa3 && b.subarray(0, 64).includes('webm') },
    { kind: 'audio', mime: 'audio/mpeg', exts: ['.mp3'], test: b => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
    { kind: 'audio', mime: 'audio/wav', exts: ['.wav'], test: b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE' },
    { kind: 'audio', mime: 'audio/ogg', exts: ['.ogg'], test: b => ascii(b, 0, 4) === 'OggS' }
];

const ACCEPT_TEXT = '图片 png、jpg、gif、webp，视频 mp4、webm，音频 mp3、m4a、wav、ogg';

function detectType(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
    return TYPES.find(type => type.test(buffer)) || null;
}

// 文件名里会让 src 写错或出问题的字符去掉，空白换成 -，保留中文、字母、数字
function sanitizeBaseName(original) {
    const name = path.basename(String(original || '').replace(/\\/g, '/')).normalize('NFC');
    const base = name.slice(0, name.length - path.extname(name).length)
        .replace(/[\u0000-\u001f\u007f<>:"'`/\\|?*#%&{}[\]^~$;=+,@!()]/g, '')
        .replace(/\s+/g, '-')
        .replace(/^[-.]+|[-.]+$/g, '')
        .slice(0, 40);
    return base || 'file';
}

/** 素材名：清理后的文件名 + 与实际类型一致的扩展名（原扩展名属于该类型时保留，如 .jpeg） */
function assetNameFor(originalName, type) {
    const ext = path.extname(String(originalName || '')).toLowerCase();
    return sanitizeBaseName(originalName) + (type.exts.includes(ext) ? ext : type.exts[0]);
}

/** 与现有素材重名时依次加 -1、-2…… */
function uniqueName(name, takenNames) {
    const taken = new Set(takenNames);
    if (!taken.has(name)) return name;
    const ext = path.extname(name);
    const base = name.slice(0, name.length - ext.length);
    for (let i = 1; ; i += 1) {
        const candidate = `${base}-${i}${ext}`;
        if (!taken.has(candidate)) return candidate;
    }
}

const projectDir = projectId => path.join(ASSET_ROOT, String(projectId));
const storedNameFor = type => `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${type.exts[0]}`;

// 教师给 HTML 活动上传的公共素材：uploads/html-assets/activity/<课时ID>/<活动ID>/
// 目录名只接受 24 位十六进制 ID，防止拼出其他路径
const HEX_ID = /^[a-f0-9]{24}$/i;
function activityDir(lessonId, activityId) {
    if (!HEX_ID.test(String(lessonId)) || !HEX_ID.test(String(activityId))) throw new Error('invalid activity asset dir');
    return path.join(ASSET_ROOT, 'activity', String(lessonId), String(activityId));
}

async function writeAssetIn(dir, storedName, buffer) {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, storedName), buffer);
}

async function removeAssetIn(dir, storedName) {
    await fs.rm(path.join(dir, storedName), { force: true });
}

const writeAsset = (projectId, storedName, buffer) => writeAssetIn(projectDir(projectId), storedName, buffer);
const removeAsset = (projectId, storedName) => removeAssetIn(projectDir(projectId), storedName);

async function removeProjectAssets(projectId) {
    await fs.rm(projectDir(projectId), { recursive: true, force: true });
}

/** 网页里的素材名对应的记录：优先未删除的；没有时用最近删除的（保证已提交的作业仍能显示） */
function findAssetByName(assets, name) {
    const list = (assets || []).filter(a => a.name === name);
    return list.find(a => !a.deleted) || list.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))[0] || null;
}

module.exports = {
    ASSET_ROOT,
    LIMITS,
    MAX_UPLOAD_BYTES,
    KIND_LABEL,
    ACCEPT_TEXT,
    detectType,
    sanitizeBaseName,
    assetNameFor,
    uniqueName,
    projectDir,
    activityDir,
    storedNameFor,
    writeAssetIn,
    removeAssetIn,
    writeAsset,
    removeAsset,
    removeProjectAssets,
    findAssetByName
};
