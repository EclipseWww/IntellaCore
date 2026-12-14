// 恢复前预览：统计解压后的备份包与当前数据库各集合条数，导入可凭 previewId 复用已上传的 zip
const fs = require('fs');
const path = require('path');
const { BACKUP_MODELS, BACKUP_INFO_FILE } = require('./backupManifest');

// 备份上传临时目录（与 backupRoutes 的 multer 目录相同）
const UPLOAD_TEMP_DIR = path.join(__dirname, '../../uploads/temp');
const PREVIEW_ID_RE = /^backup-\d+-[^/\\]+$/;
const PREVIEW_MAX_AGE_MS = 2 * 60 * 60 * 1000;

function readBackupInfo(dir) {
  const infoPath = path.join(dir, BACKUP_INFO_FILE);
  if (!fs.existsSync(infoPath)) return null;
  try {
    const info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
    return info && typeof info === 'object' && !Array.isArray(info) ? info : null;
  } catch (e) {
    return null;
  }
}

async function previewExtractedDir(dir, { models = BACKUP_MODELS } = {}) {
  const info = readBackupInfo(dir);
  const collections = [];
  for (const { model, fileName } of models) {
    const row = { fileName, modelName: model.modelName, backupCount: null, currentCount: null, missing: false };
    const filePath = path.join(dir, fileName);
    if (!fs.existsSync(filePath)) {
      row.missing = true;
    } else {
      try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (Array.isArray(data)) row.backupCount = data.length;
        else row.error = '格式不正确';
      } catch (e) {
        row.error = '无法解析';
      }
    }
    try {
      row.currentCount = await model.countDocuments({});
    } catch (e) {
      row.currentCount = null;
    }
    collections.push(row);
  }
  const uploadsDir = path.join(dir, 'uploads');
  return {
    info,
    collections,
    hasUploads: fs.existsSync(uploadsDir),
    hasAssignments: fs.existsSync(path.join(uploadsDir, 'assignments'))
  };
}

function isValidPreviewId(id) {
  return typeof id === 'string' && id.length <= 255 && PREVIEW_ID_RE.test(id) &&
    id !== '.' && id !== '..' && path.basename(id) === id;
}

// previewId → uploads/temp 下已存在的文件路径；不合法或不存在返回 null
function resolvePreviewFile(id, baseDir = UPLOAD_TEMP_DIR) {
  if (!isValidPreviewId(id)) return null;
  const filePath = path.join(baseDir, id);
  if (path.dirname(filePath) !== path.resolve(baseDir)) return null;
  try {
    return fs.statSync(filePath).isFile() ? filePath : null;
  } catch (e) {
    return null;
  }
}

// 删除 uploads/temp 下超过 2 小时的 backup-* 上传文件（预览后未导入的遗留）
function cleanupStalePreviews(baseDir = UPLOAD_TEMP_DIR, now = Date.now(), maxAgeMs = PREVIEW_MAX_AGE_MS) {
  let removed = 0;
  if (!fs.existsSync(baseDir)) return removed;
  for (const name of fs.readdirSync(baseDir)) {
    if (!name.startsWith('backup-')) continue;
    const filePath = path.join(baseDir, name);
    try {
      const stat = fs.statSync(filePath);
      if (stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(filePath);
        removed += 1;
      }
    } catch (e) {
      // 忽略并发删除等错误
    }
  }
  return removed;
}

module.exports = {
  UPLOAD_TEMP_DIR,
  previewExtractedDir,
  isValidPreviewId,
  resolvePreviewFile,
  cleanupStalePreviews
};
