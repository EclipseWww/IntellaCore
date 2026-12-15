const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

const uploadsRoot = path.resolve(__dirname, '../../uploads');
const KINDS = { ppt: '.pptx', excel: '.xlsx' };
const ROLES = ['original', 'reference'];
const packagedPattern = /^grading\/\d+-(ppt|excel)-(original|reference)\.(pptx|xlsx)$/;

const resolveStored = stored => stored ? (path.isAbsolute(stored) ? stored : path.join(__dirname, '../..', stored)) : null;

async function exists(file) {
  try { return (await fs.stat(file)).isFile(); } catch { return false; }
}

// Drop file records whose files are gone, so uploads and grading never read stale paths.
async function dropMissingFiles(settings) {
  if (!settings) return false;
  let changed = false;
  for (const role of ROLES) {
    const key = `${role}File`;
    const stored = settings[key]?.path;
    if (stored && !(await exists(resolveStored(stored)))) {
      settings[key] = undefined;
      changed = true;
    }
  }
  return changed;
}

async function collect(lesson, directory) {
  const entries = [];
  for (const [index, activity] of (lesson.activities || []).entries()) {
    for (const [kind, ext] of Object.entries(KINDS)) {
      for (const role of ROLES) {
        const source = resolveStored(activity[`${kind}GradingSettings`]?.[`${role}File`]?.path);
        if (!source || !(await exists(source))) continue;
        const file = `grading/${index}-${kind}-${role}${ext}`;
        await fs.mkdir(path.join(directory, 'grading'), { recursive: true });
        await fs.copyFile(source, path.join(directory, file));
        entries.push({ activityIndex: index, kind, role, file });
      }
    }
  }
  return entries;
}

// Copy packaged grading files under the new lesson/activity ids; clear references that cannot be restored.
async function restore(lesson, extractDir, entries = []) {
  const packaged = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (typeof entry?.file === 'string' && packagedPattern.test(entry.file)) {
      packaged.set(`${entry.activityIndex}-${entry.kind}-${entry.role}`, entry.file);
    }
  }
  const root = path.resolve(extractDir);
  for (const [index, activity] of (lesson.activities || []).entries()) {
    for (const [kind, ext] of Object.entries(KINDS)) {
      const settings = activity[`${kind}GradingSettings`];
      if (!settings) continue;
      for (const role of ROLES) {
        const key = `${role}File`;
        if (!settings[key]?.path) continue;
        const file = packaged.get(`${index}-${kind}-${role}`);
        const source = file && path.resolve(root, file);
        if (!source || !source.startsWith(root + path.sep) || !(await exists(source))) {
          settings[key] = undefined;
          continue;
        }
        const filename = `${Date.now()}-${crypto.randomInt(1e9)}${ext}`;
        const relative = ['uploads', `${kind}-grading`, lesson._id.toString(), activity._id.toString(), filename].join('/');
        await fs.mkdir(path.join(uploadsRoot, `${kind}-grading`, lesson._id.toString(), activity._id.toString()), { recursive: true });
        await fs.copyFile(source, path.join(uploadsRoot, '..', relative));
        settings[key] = { ...(settings[key].toObject?.() || settings[key]), filename, path: relative };
      }
    }
  }
}

module.exports = { collect, restore, dropMissingFiles };
