const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const { load } = require('../testing/reviewTestSupport');
const realAssets = require('./htmlAssets');

const HOUR = 60 * 60 * 1000;
const lean = value => ({ lean: async () => value, select() { return this; } });

/** 用内存中的网页、公共素材和用户加载清理服务；文件删除只记录下来 */
function setup({ projects = [], shared = [], users = [], lessons = [], root = '/nonexistent' } = {}) {
  const calls = { removed: [], removedIn: [], removedDirs: [], projectUpdates: [], deletedProjects: [], deletedShared: [] };
  const matchProject = (p, q) => Object.entries(q).every(([key, value]) => {
    if (key === '_id') return String(p._id) === String(value.$in ? value.$in.find(id => String(id) === String(p._id)) : value);
    if (key === 'creator') return value.$in.map(String).includes(String(p.creator));
    if (key === 'assets.deleted') return (p.assets || []).some(a => a.deleted);
    if (key === 'assets.0') return (p.assets || []).length > 0;
    if (key === 'linkedAssignment.lesson') return p.linkedAssignment && String(p.linkedAssignment.lesson) === String(value);
    if (key === 'linkedAssignment.activityId') return p.linkedAssignment && p.linkedAssignment.activityId === value;
    if (key === 'linkedAssignment.submittedAt') return !!(p.linkedAssignment && p.linkedAssignment.submittedAt);
    throw new Error('未模拟的条件 ' + key);
  });
  const HtmlProject = {
    findById: id => lean(projects.find(p => String(p._id) === String(id)) || null),
    find: q => lean(projects.filter(p => matchProject(p, q))),
    distinct: async () => [...new Set(projects.map(p => p.creator))],
    deleteMany: async q => {
      calls.deletedProjects.push(...q._id.$in.map(String));
      projects = projects.filter(p => !q._id.$in.map(String).includes(String(p._id)));
    },
    updateOne: async (q, update) => {
      calls.projectUpdates.push({ q, update });
      const project = projects.find(p => String(p._id) === String(q._id));
      if (!project) return { modifiedCount: 0 };
      if (q.assets) {
        const { storedName } = q.assets.$elemMatch;
        const asset = project.assets.find(a => a.storedName === storedName && a.deleted);
        if (!asset) return { modifiedCount: 0 };
        project.assets = project.assets.filter(a => a !== asset);
        project.assetBytes += update.$inc.assetBytes;
        return { modifiedCount: 1 };
      }
      Object.assign(project, update.$set);
      return { modifiedCount: 1 };
    }
  };
  const HtmlActivityAsset = {
    find: q => {
      const list = shared.filter(a => String(a.lesson) === String(q.lesson) && a.activityId === String(q.activityId));
      return { lean: async () => list, distinct: async field => list.map(a => a[field]) };
    },
    deleteOne: async q => {
      const asset = shared.find(a => a._id === q._id && (q.deleted === undefined || a.deleted === q.deleted));
      if (!asset) return { deletedCount: 0 };
      shared = shared.filter(a => a !== asset);
      calls.deletedShared.push(asset.name);
      return { deletedCount: 1 };
    },
    aggregate: async () => [...new Map(shared.map(a => [`${a.lesson}/${a.activityId}`, { _id: { lesson: a.lesson, activityId: a.activityId } }])).values()]
  };
  const assets = {
    ...realAssets,
    ASSET_ROOT: root,
    activityDir: (lesson, activity) => `activity/${lesson}/${activity}`,
    removeAsset: async (id, storedName) => { calls.removed.push(`${id}/${storedName}`); },
    removeAssetIn: async (dir, storedName) => { calls.removedIn.push(`${dir}/${storedName}`); },
    removeProjectAssets: async id => { calls.removedDirs.push(String(id)); }
  };
  const cleanup = load(require.resolve('./htmlAssetCleanup'), {
    path, 'fs/promises': fs,
    '../models/HtmlProject': HtmlProject,
    '../models/HtmlActivityAsset': HtmlActivityAsset,
    '../models/Lesson': { find: () => lean(lessons) },
    '../models/User': { find: () => ({ distinct: async () => users }) },
    './htmlAssets': assets
  });
  return { cleanup, calls, projects: () => projects, shared: () => shared };
}

const asset = (name, storedName, extra = {}) => ({ name, storedName, size: 100, deleted: false, uploadedAt: new Date('2026-01-01'), ...extra });

test('代码里写了素材名（含 URL 编码的中文名）才算引用', () => {
  const { cleanup } = setup();
  assert.equal(cleanup.codeReferences('<img src="cat.png">', 'cat.png'), true);
  assert.equal(cleanup.codeReferences('<img src="%E5%B0%8F%E7%8C%AB.png">', '小猫.png'), true);
  assert.equal(cleanup.codeReferences('<img src="dog.png">', 'cat.png'), false);
  assert.equal(cleanup.codeReferences('', 'cat.png'), false);
});

test('已删除的素材只有提交的代码还在用时才保留', () => {
  const { cleanup } = setup();
  const used = asset('cat.png', 's1', { deleted: true });
  const unused = asset('dog.png', 's2', { deleted: true });
  const active = asset('bird.png', 's3');
  const submitted = { assets: [used, unused, active], linkedAssignment: { submittedAt: new Date(), submittedCode: '<img src="cat.png"><img src="bird.png">' } };
  assert.deepEqual(cleanup.purgeableProjectAssets(submitted).map(a => a.name), ['dog.png']);

  // 没提交过：已删除的都可以删
  const draft = { assets: [used, active], linkedAssignment: { lesson: 'l' } };
  assert.deepEqual(cleanup.purgeableProjectAssets(draft).map(a => a.name), ['cat.png']);
});

test('有同名的新素材或更新的已删除素材时，旧文件不再会被用到', () => {
  const { cleanup } = setup();
  const old = asset('cat.png', 'old', { deleted: true, uploadedAt: new Date('2026-01-01') });
  const newer = asset('cat.png', 'newer', { deleted: true, uploadedAt: new Date('2026-02-01') });
  const link = { submittedAt: new Date(), submittedCode: '<img src="cat.png">' };
  assert.deepEqual(cleanup.purgeableProjectAssets({ assets: [old, newer], linkedAssignment: link }).map(a => a.storedName), ['old']);

  const replaced = asset('cat.png', 'active');
  assert.deepEqual(cleanup.purgeableProjectAssets({ assets: [old, newer, replaced], linkedAssignment: link }).map(a => a.storedName), ['old', 'newer']);
});

test('删除网页中不再需要的素材：去掉记录、扣回字节数、删除文件', async () => {
  const project = {
    _id: 'p1',
    assetBytes: 300,
    assets: [asset('cat.png', 's1', { deleted: true }), asset('dog.png', 's2', { deleted: true, size: 200 })],
    linkedAssignment: { submittedAt: new Date(), submittedCode: '<img src="cat.png">' }
  };
  const { cleanup, calls, projects } = setup({ projects: [project] });
  const result = await cleanup.pruneProjectAssets('p1');
  assert.deepEqual({ files: result.files, bytes: result.bytes }, { files: 1, bytes: 200 });
  assert.deepEqual(calls.removed, ['p1/s2']);
  assert.deepEqual(projects()[0].assets.map(a => a.storedName), ['s1']);
  assert.equal(projects()[0].assetBytes, 100);

  // 再执行一次什么都不删
  assert.equal((await cleanup.pruneProjectAssets('p1')).files, 0);
  assert.equal(calls.removed.length, 1);
});

test('活动还在时只删除教师已删除、提交的作业也没用到的公共素材', async () => {
  const shared = [
    asset('bg.png', 'a1', { _id: 'x1', lesson: 'L', activityId: 'A', deleted: true }),
    asset('logo.png', 'a2', { _id: 'x2', lesson: 'L', activityId: 'A', deleted: true }),
    asset('music.mp3', 'a3', { _id: 'x3', lesson: 'L', activityId: 'A' })
  ];
  const projects = [
    { _id: 'p1', code: '<img src="logo.png">', linkedAssignment: { lesson: 'L', activityId: 'A', submittedAt: new Date(), submittedCode: '<body style="background:url(bg.png)">' } },
    { _id: 'p2', code: '<img src="logo.png">', linkedAssignment: { lesson: 'L', activityId: 'A' } }
  ];
  const { cleanup, calls } = setup({ projects, shared });
  const result = await cleanup.pruneActivityAssets('L', 'A');
  // 只有学生当前代码（未提交）用到 logo.png，不保留；music.mp3 没删除，不动
  assert.deepEqual(calls.deletedShared, ['logo.png']);
  assert.deepEqual(calls.removedIn, ['activity/L/A/a2']);
  assert.equal(result.files, 1);
});

test('活动已删除时，学生网页（当前代码或提交的代码）没用到的公共素材都删除', async () => {
  const shared = [
    asset('bg.png', 'a1', { _id: 'x1', lesson: 'L', activityId: 'A' }),
    asset('logo.png', 'a2', { _id: 'x2', lesson: 'L', activityId: 'A' }),
    asset('old.png', 'a3', { _id: 'x3', lesson: 'L', activityId: 'A', deleted: true })
  ];
  const projects = [{ _id: 'p1', code: '<img src="logo.png">', linkedAssignment: { lesson: 'L', activityId: 'A' } }];
  const { cleanup, calls } = setup({ projects, shared });
  await cleanup.pruneActivityAssets('L', 'A', { activityGone: true });
  assert.deepEqual(calls.deletedShared.sort(), ['bg.png', 'old.png']);
});

test('删除学生时删除他的网页和素材目录；归档清理只删素材，网页保留', async () => {
  const projects = [
    { _id: 'p1', creator: 'u1', assetBytes: 500, assets: [asset('a.png', 's1'), asset('b.png', 's2', { deleted: true })] },
    { _id: 'p2', creator: 'u2', assetBytes: 0, assets: [] },
    { _id: 'p3', creator: 'u3', assetBytes: 100, assets: [asset('c.png', 's3')] }
  ];
  const { cleanup, calls, projects: current } = setup({ projects });

  const cleared = await cleanup.clearUsersProjectAssets(['u1', 'u2']);
  assert.deepEqual({ ...cleared }, { projects: 1, files: 2, bytes: 500 });
  assert.deepEqual(calls.removedDirs, ['p1']);
  assert.equal(current().find(p => p._id === 'p1').assets.length, 0);
  assert.equal(current().length, 3);

  const removed = await cleanup.removeUsersProjects(['u3']);
  assert.equal(removed.projects, 1);
  assert.deepEqual(calls.deletedProjects, ['p3']);
  assert.deepEqual(calls.removedDirs, ['p1', 'p3']);
  assert.equal((await cleanup.removeUsersProjects([])).projects, 0);
});

test('全面清理：作者已删除的网页、磁盘上没有记录的文件和目录', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'html-assets-'));
  try {
    const keepId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
    const goneId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
    const lessonId = 'cccccccccccccccccccccccc';
    const activityId = 'dddddddddddddddddddddddd';
    const old = new Date(Date.now() - 2 * HOUR);
    const write = async (rel, content = 'x') => {
      const file = path.join(root, rel);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, content);
      await fs.utimes(file, old, old);
    };
    await write(`${keepId}/keep.png`);
    await write(`${keepId}/stray.png`, 'xxxx');
    await write(`${goneId}/orphan.png`);
    await write(`activity/${lessonId}/${activityId}/shared.png`);
    await write(`activity/${lessonId}/${activityId}/stray.png`);
    // 刚写入的文件（可能正在上传）不动
    await fs.writeFile(path.join(root, keepId, 'uploading.png'), 'x');
    for (const dir of [goneId, `activity/${lessonId}/${activityId}`, `activity/${lessonId}`, keepId]) await fs.utimes(path.join(root, dir), old, old);

    const projects = [
      { _id: keepId, creator: 'u1', assetBytes: 1, assets: [asset('keep.png', 'keep.png')] },
      { _id: 'p-del', creator: 'deleted-user', assetBytes: 0, assets: [] }
    ];
    const shared = [asset('shared.png', 'shared.png', { _id: 'x1', lesson: lessonId, activityId })];
    const lessons = [{ _id: lessonId, activities: [{ _id: activityId }] }];
    const { cleanup, calls } = setup({ projects, shared, users: ['u1'], lessons, root });

    const summary = await cleanup.cleanupAll();
    assert.equal(summary.orphanProjects, 1);
    assert.deepEqual(calls.deletedProjects, ['p-del']);
    const exists = rel => fs.access(path.join(root, rel)).then(() => true, () => false);
    assert.equal(await exists(`${keepId}/keep.png`), true);
    assert.equal(await exists(`${keepId}/uploading.png`), true);
    assert.equal(await exists(`${keepId}/stray.png`), false);
    assert.equal(await exists(goneId), false);
    assert.equal(await exists(`activity/${lessonId}/${activityId}/shared.png`), true);
    assert.equal(await exists(`activity/${lessonId}/${activityId}/stray.png`), false);
    assert.equal(summary.files, 3);
    assert.equal(summary.bytes, 6);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
