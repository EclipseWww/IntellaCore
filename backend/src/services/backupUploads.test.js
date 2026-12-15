const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const backupUploads = require('./backupUploads');

async function put(dir, relative, content) {
  const file = path.join(dir, relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
}

test('不包含作业文件时跳过学生作业和学生网页素材，保留老师的活动公共素材', () => {
  const off = { includeAssignments: false };
  const on = { includeAssignments: true };
  assert.equal(backupUploads.includeUpload('html-assets/6b1a0b357beeac05a2679bc1/a.png', off), false);
  assert.equal(backupUploads.includeUpload('html-assets/6b1a0b357beeac05a2679bc1', off), false);
  assert.equal(backupUploads.includeUpload('html-assets/activity/l/a/a.png', off), true);
  assert.equal(backupUploads.includeUpload('html-assets', off), true);
  assert.equal(backupUploads.includeUpload('assignments/x.docx', off), false);
  assert.equal(backupUploads.includeUpload('resources/x.docx', off), true);
  assert.equal(backupUploads.includeUpload('html-assets/6b1a0b357beeac05a2679bc1/a.png', on), true);
  assert.equal(backupUploads.includeUpload('assignments/x.docx', on), true);
  assert.equal(backupUploads.includeUpload('pdf_previews/x.pdf', on), false);
  assert.equal(backupUploads.includeUpload('temp/x', on), false);
});

test('备份时内容相同的文件只存一份，导入时还原各处文件', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'backup-uploads-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const uploads = path.join(dir, 'uploads');
  const video = Buffer.alloc(10 * 1024, 'v');
  await put(uploads, 'resources/c1/l1/v.mp4', video);
  await put(uploads, 'public/media/c2/l2/v.mp4', video);
  await put(uploads, 'html-assets/activity/l/a/p.png', Buffer.alloc(8 * 1024, 'p'));
  await put(uploads, 'html-assets/6b1a0b357beeac05a2679bc1/p.png', Buffer.alloc(8 * 1024, 'p'));
  await put(uploads, 'resources/note.txt', 'note');

  const added = [];
  let linksJson = null;
  const archive = {
    file: (file, data) => added.push({ file, ...data }),
    append: (content, data) => { assert.equal(data.name, backupUploads.LINKS_FILE); linksJson = content; }
  };
  const result = await backupUploads.addUploadsToArchive(archive, uploads, { includeAssignments: false });
  const names = added.map(entry => entry.name).sort();
  assert.deepEqual(names, ['uploads/html-assets/activity/l/a/p.png', 'uploads/public/media/c2/l2/v.mp4', 'uploads/resources/note.txt']);
  assert.equal(added.find(entry => entry.name.endsWith('.mp4')).store, true);
  assert.equal(added.find(entry => entry.name.endsWith('.txt')).store, false);
  assert.equal(result.linked, 1);
  assert.equal(result.savedBytes, video.length);

  // 模拟解压：把加入的文件放到解压目录
  const extract = path.join(dir, 'extract');
  for (const entry of added) {
    await fs.mkdir(path.dirname(path.join(extract, entry.name)), { recursive: true });
    await fs.copyFile(entry.file, path.join(extract, entry.name));
  }
  const manifest = JSON.parse(linksJson);
  manifest.links.push(['uploads/../../evil.txt', 'uploads/resources/note.txt'], ['uploads/x', '/etc/passwd']);
  await fs.writeFile(path.join(extract, backupUploads.LINKS_FILE), JSON.stringify(manifest));

  const target = path.join(dir, 'target');
  const restored = await backupUploads.restoreUploads(extract, target, { includeAssignments: false });
  assert.equal(restored.files, 3);
  assert.equal(restored.linked, 1);
  assert.deepEqual(await fs.readFile(path.join(target, 'resources/c1/l1/v.mp4')), video);
  assert.deepEqual(await fs.readFile(path.join(target, 'public/media/c2/l2/v.mp4')), video);
  await assert.rejects(fs.access(path.join(dir, 'evil.txt')));
});
