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
