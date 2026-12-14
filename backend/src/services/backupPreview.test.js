const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  previewExtractedDir,
  isValidPreviewId,
  resolvePreviewFile,
  cleanupStalePreviews
} = require('./backupPreview');

const fakeModel = (modelName, n) => ({ modelName, countDocuments: async () => n });

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'backup-preview-'));
}

test('previewExtractedDir 统计备份条数、当前条数，缺失文件标 missing', async () => {
  const dir = tmpDir();
  try {
    fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify([{ a: 1 }, { a: 2 }, { a: 3 }]));
    fs.writeFileSync(path.join(dir, 'classes.json'), JSON.stringify([{ b: 1 }]));
    fs.writeFileSync(path.join(dir, 'bad.json'), '{oops');
    const models = [
      { model: fakeModel('User', 5), fileName: 'users.json' },
      { model: fakeModel('Class', 0), fileName: 'classes.json' },
      { model: fakeModel('HelpRequest', 4), fileName: 'helpRequests.json' },
      { model: fakeModel('Bad', 1), fileName: 'bad.json' }
    ];
    const r = await previewExtractedDir(dir, { models });
    assert.strictEqual(r.info, null);
    assert.strictEqual(r.hasUploads, false);
    assert.strictEqual(r.hasAssignments, false);
    assert.deepStrictEqual(r.collections[0], { fileName: 'users.json', modelName: 'User', backupCount: 3, currentCount: 5, missing: false });
    assert.deepStrictEqual(r.collections[1], { fileName: 'classes.json', modelName: 'Class', backupCount: 1, currentCount: 0, missing: false });
    assert.deepStrictEqual(r.collections[2], { fileName: 'helpRequests.json', modelName: 'HelpRequest', backupCount: null, currentCount: 4, missing: true });
    assert.strictEqual(r.collections[3].missing, false);
    assert.strictEqual(r.collections[3].backupCount, null);
    assert.ok(r.collections[3].error);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('previewExtractedDir 读取 backup-info.json 与 uploads 目录', async () => {
  const dir = tmpDir();
  try {
    const info = { format: 1, createdAt: '2026-12-01T00:00:00.000Z', appVersion: '1.20.0', counts: { 'users.json': 1 } };
    fs.writeFileSync(path.join(dir, 'backup-info.json'), JSON.stringify(info));
    fs.mkdirSync(path.join(dir, 'uploads', 'assignments'), { recursive: true });
    const r = await previewExtractedDir(dir, { models: [] });
    assert.deepStrictEqual(r.info, info);
    assert.strictEqual(r.hasUploads, true);
    assert.strictEqual(r.hasAssignments, true);
    assert.deepStrictEqual(r.collections, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('isValidPreviewId 只接受 uploads/temp 下的备份上传文件名', () => {
  assert.strictEqual(isValidPreviewId('backup-1765700000000-intellacore-backup.zip'), true);
  for (const bad of [
    '../backup-1-x.zip', 'backup-1-../../etc/passwd', 'backup-1-a/b.zip', 'backup-1-a\\b.zip',
    'backup--x.zip', 'backup-abc-x.zip', 'other.zip', '', null, undefined, 123, { a: 1 }, ['backup-1-x.zip']
  ]) {
    assert.strictEqual(isValidPreviewId(bad), false, String(bad));
  }
});

test('resolvePreviewFile 只返回目录内已存在的文件', () => {
  const dir = tmpDir();
  try {
    fs.writeFileSync(path.join(dir, 'backup-1-a.zip'), 'x');
    assert.strictEqual(resolvePreviewFile('backup-1-a.zip', dir), path.join(dir, 'backup-1-a.zip'));
    assert.strictEqual(resolvePreviewFile('backup-2-a.zip', dir), null);
    assert.strictEqual(resolvePreviewFile('../backup-1-a.zip', dir), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cleanupStalePreviews 只删除超过 2 小时的 backup-* 文件', () => {
  const dir = tmpDir();
  try {
    const old = path.join(dir, 'backup-1-old.zip');
    const fresh = path.join(dir, 'backup-2-new.zip');
    const other = path.join(dir, 'other-old.pdf');
    for (const f of [old, fresh, other]) fs.writeFileSync(f, 'x');
    const threeHoursAgo = new Date(Date.now() - 3 * 60 * 60 * 1000);
    fs.utimesSync(old, threeHoursAgo, threeHoursAgo);
    fs.utimesSync(other, threeHoursAgo, threeHoursAgo);
    assert.strictEqual(cleanupStalePreviews(dir), 1);
    assert.strictEqual(fs.existsSync(old), false);
    assert.strictEqual(fs.existsSync(fresh), true);
    assert.strictEqual(fs.existsSync(other), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
