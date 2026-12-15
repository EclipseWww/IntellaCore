const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const storage = require('./uploadStorage');

const big = (seed, size = 70 * 1024) => Buffer.alloc(size, seed);
const later = Date.now() + 2 * storage.MIN_FILE_AGE_MS;

async function tempDir(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'upload-storage-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

async function put(dir, relative, content) {
  const file = path.join(dir, relative);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, content);
  return file;
}

test('内容相同的文件改为硬链接，各处路径内容不变，删除一处不影响其他处', async t => {
  const dir = await tempDir(t);
  const a = await put(dir, 'resources/c1/u/l1/video.mp4', big('a'));
  const b = await put(dir, 'resources/c2/u/l2/video.mp4', big('a'));
  const c = await put(dir, 'public/media/c3/x.mp4', big('a'));
  await put(dir, 'resources/other.mp4', big('b'));
  await put(dir, 'resources/small.txt', 'same');
  await put(dir, 'resources/small2.txt', 'same');
  await put(dir, 'temp/upload.mp4', big('a'));

  const groups = await storage.findDuplicateGroups(await storage.listFiles(dir));
  assert.equal(groups.length, 1);
  assert.equal(groups[0].copies.length, 3);
  assert.deepEqual(storage.duplicateSavings(groups), { groups: 1, files: 2, bytes: 2 * 70 * 1024 });

  const result = await storage.linkDuplicates(groups, { now: later });
  assert.equal(result.files, 2);
  assert.equal(result.bytes, 2 * 70 * 1024);
  const [sa, sb, sc] = await Promise.all([a, b, c].map(file => fs.stat(file)));
  assert.equal(sa.ino, sb.ino);
  assert.equal(sa.ino, sc.ino);
  assert.deepEqual(await fs.readFile(b), big('a'));
  assert.equal((await fs.readdir(path.dirname(b))).length, 1, '不留临时文件');

  await fs.unlink(a);
  assert.deepEqual(await fs.readFile(c), big('a'));

  // 已经是硬链接的不再算重复
  assert.equal((await storage.findDuplicateGroups(await storage.listFiles(dir))).length, 0);
});

test('刚写入的文件和内容已变的文件不合并', async t => {
  const dir = await tempDir(t);
  const a = await put(dir, 'a/1.bin', big('x'));
  const b = await put(dir, 'b/1.bin', big('x'));
  const groups = await storage.findDuplicateGroups(await storage.listFiles(dir));
  assert.equal((await storage.linkDuplicates(groups)).files, 0, '不到一小时的文件不动');

  await fs.writeFile(b, big('y'));
  const result = await storage.linkDuplicates(groups, { now: later });
  assert.equal(result.bytes, 0);
  assert.notEqual((await fs.stat(a)).ino, (await fs.stat(b)).ino);
  assert.deepEqual(await fs.readFile(b), big('y'));
});

function fakeLesson(paths) {
  return {
    exists: async query => paths.some(p => query.$or.some(cond => Object.values(cond)[0] === p)),
    find: () => ({
      select: () => ({
        lean: () => ({
          cursor: async function* () {
            yield { activities: paths.map(p => ({ pptGradingSettings: { referenceFile: { path: p } } })) };
          }
        })
      })
    })
  };
}

test('批阅文件：重新上传后删除没有课时引用的旧文件，其他课时在用时保留，不删批阅目录以外的文件', async t => {
  const lessonId = crypto.randomBytes(12).toString('hex');
  const root = path.join(storage.UPLOADS_ROOT, 'ppt-grading', lessonId);
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const rel = name => `uploads/ppt-grading/${lessonId}/act/${name}`;
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/act/old.pptx`, 'old');
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/act/shared.pptx`, 'shared');
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/act/new.pptx`, 'new');

  const Lesson = fakeLesson([rel('new.pptx'), rel('shared.pptx')]);
  assert.equal(await storage.removeReplacedGradingFile(Lesson, rel('old.pptx'), rel('new.pptx')), true);
  assert.equal(await storage.removeReplacedGradingFile(Lesson, rel('shared.pptx'), rel('new.pptx')), false);
  assert.equal(await storage.removeReplacedGradingFile(Lesson, 'uploads/resources/x.pptx', rel('new.pptx')), false);
  assert.equal(await storage.removeReplacedGradingFile(Lesson, '../../etc/passwd', rel('new.pptx')), false);
  assert.deepEqual((await fs.readdir(path.join(root, 'act'))).sort(), ['new.pptx', 'shared.pptx']);
});

test('批阅文件：找出没有课时引用的旧文件并删除，空目录一并删除', async t => {
  const lessonId = crypto.randomBytes(12).toString('hex');
  const root = path.join(storage.UPLOADS_ROOT, 'ppt-grading', lessonId);
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/a1/used.pptx`, 'used');
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/a1/old.pptx`, 'old');
  await put(storage.UPLOADS_ROOT, `ppt-grading/${lessonId}/a2/gone.pptx`, 'gone');

  const Lesson = fakeLesson([`uploads/ppt-grading/${lessonId}/a1/used.pptx`]);
  const unused = (await storage.findUnusedGradingFiles(Lesson, { now: later }))
    .filter(file => file.path.startsWith(root + path.sep));
  assert.deepEqual(unused.map(file => path.basename(file.path)).sort(), ['gone.pptx', 'old.pptx']);
  assert.equal((await storage.findUnusedGradingFiles(Lesson)).filter(file => file.path.startsWith(root)).length, 0, '新文件不动');

  const removed = await storage.removeGradingFiles(unused);
  assert.equal(removed.files, 2);
  assert.deepEqual(await fs.readdir(root), ['a1']);
  assert.deepEqual(await fs.readdir(path.join(root, 'a1')), ['used.pptx']);
});

test('建不了硬链接时停止并标出不支持；改名失败（Windows 上文件正被使用）只跳过这一份', async t => {
  const dir = await tempDir(t);
  await put(dir, 'a/1.bin', big('z'));
  await put(dir, 'b/1.bin', big('z'));
  await put(dir, 'c/1.bin', big('z'));
  const groups = await storage.findDuplicateGroups(await storage.listFiles(dir));
  const fsp = require('node:fs').promises;

  const { link, rename } = fsp;
  t.after(() => { fsp.link = link; fsp.rename = rename; });
  fsp.link = async () => { const e = new Error('no'); e.code = 'EPERM'; throw e; };
  const noLink = await storage.linkDuplicates(groups, { now: later });
  assert.equal(noLink.unsupported, true);
  assert.equal(noLink.failed, 1, '第一次失败就停止');

  fsp.link = link;
  fsp.rename = async () => { const e = new Error('busy'); e.code = 'EPERM'; throw e; };
  const busy = await storage.linkDuplicates(groups, { now: later });
  assert.equal(busy.unsupported, false);
  assert.equal(busy.failed, 2);
  fsp.rename = rename;
  for (const name of ['a', 'b', 'c']) assert.deepEqual(await fs.readdir(path.join(dir, name)), ['1.bin'], '不留临时文件');
});

test('Windows 路径比较不区分大小写；本机磁盘支持硬链接', async () => {
  assert.equal(storage.pathKey('C:\\IntellaCore\\Uploads\\a.pptx', 'win32'), storage.pathKey('c:\\intellacore\\uploads\\A.pptx', 'win32'));
  assert.notEqual(storage.pathKey('/app/Uploads/a', 'linux'), storage.pathKey('/app/uploads/a', 'linux'));
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'link-probe-'));
  try {
    assert.equal(await storage.supportsHardLinks(dir), true);
    assert.deepEqual(await fs.readdir(dir), [], '探测文件已删除');
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test('备份去重不信任 inode：挂载目录报出相同 inode 时，内容不同的文件不会被当成同一个', async t => {
  const dir = await tempDir(t);
  await put(dir, 'a.bin', big('1'));
  await put(dir, 'b.bin', big('2'));
  await put(dir, 'c.bin', big('1'));
  // 模拟不可靠的 inode：a、b 内容不同却报同一个 inode
  const files = (await storage.listFiles(dir)).map(file => ({ ...file, inode: file.relative === 'c.bin' ? '1:2' : '1:1' }));
  const names = groups => groups.flatMap(group => group.copies.flat().map(file => file.relative)).sort();
  assert.deepEqual(names(await storage.findDuplicateGroups(files)), ['a.bin', 'b.bin', 'c.bin'], '信任 inode 时会把 b 误算进来');
  assert.deepEqual(names(await storage.findDuplicateGroups(files, { trustInode: false })), ['a.bin', 'c.bin']);
});
