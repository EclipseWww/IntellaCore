const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const HtmlProject = require('../models/HtmlProject');
const User = require('../models/User');
const htmlAssetCleanup = require('../services/htmlAssetCleanup');
const roster = require('../services/classRoster');
const logger = require('../utils/logger');
const controller = require('./assignmentController');

// 管理员“文件清理”：作业文件（旧版 PDF 预览一起删）和网页素材
const COURSE = '111111111111111111111111';

/** 模拟 find(...).populate().select().lean().setOptions() 链 */
const chain = rows => {
  const result = { populate: () => result, select: () => result, lean: () => result, setOptions: () => result, then: (ok, bad) => Promise.resolve(rows).then(ok, bad) };
  return result;
};
const call = async (handler, body) => {
  let status = 200;
  let payload;
  await handler({ body }, { status(code) { status = code; return this; }, json(data) { payload = data; return this; } });
  return { status, payload };
};

async function scenario(run) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cleanup-'));
  const original = path.join(dir, 'report.docx');
  const preview = path.join(dir, 'report.pdf');
  await fs.writeFile(original, 'x'.repeat(30));
  await fs.writeFile(preview, 'x'.repeat(20));
  const saved = {
    subFind: AssignmentSubmission.find, subUpdate: AssignmentSubmission.updateOne,
    htmlFind: HtmlProject.find, userFind: User.find, clear: htmlAssetCleanup.clearProjectAssets
  };
  const logs = {};
  for (const key of ['info', 'warn', 'error', 'debug']) { logs[key] = logger[key]; logger[key] = () => {}; }
  const calls = { subQuery: null, htmlQuery: null, updates: [], cleared: [] };
  AssignmentSubmission.find = query => {
    calls.subQuery = query;
    return chain([{
      _id: 's1', student: { _id: 'u1', name: '张三' }, course: { title: '信息技术' }, activity: 'a',
      content: { file: { path: original, pdfPreviewPath: preview, originalName: 'report.docx' } }, submittedAt: new Date('2026-09-01')
    }]);
  };
  AssignmentSubmission.updateOne = async (q, update) => { calls.updates.push({ q, update }); return { matchedCount: 1 }; };
  HtmlProject.find = query => {
    calls.htmlQuery = query;
    return chain([{
      _id: 'p1', name: '我的主页', creator: { _id: 'u2', name: '李四' }, assets: [{}, {}], assetBytes: 5000,
      linkedAssignment: { course: { title: '信息技术' }, submittedAt: new Date('2026-09-02') }
    }]);
  };
  htmlAssetCleanup.clearProjectAssets = async ids => { calls.cleared.push(...ids); return { projects: 1, files: 2, bytes: 5000 }; };
  try {
    await run({ calls, original, preview });
  } finally {
    Object.assign(AssignmentSubmission, { find: saved.subFind, updateOne: saved.subUpdate });
    HtmlProject.find = saved.htmlFind;
    User.find = saved.userFind;
    htmlAssetCleanup.clearProjectAssets = saved.clear;
    Object.assign(logger, logs);
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const filters = { courseIds: [COURSE], dateRange: ['2026-09-01', '2026-09-30'] };

test('预览：作业文件含旧 PDF 预览的大小，网页素材按网页列出，不返回服务器路径', () => scenario(async ({ calls }) => {
  const { payload } = await call(controller.previewCleanup, { filters, options: { deleteOriginals: true, deleteHtmlAssets: true } });
  assert.equal(payload.success, true);
  assert.equal(payload.data.totalCount, 2);
  assert.equal(payload.data.totalSize, 5050);
  const [file, html] = payload.data.files;
  assert.equal(file.type, 'original');
  assert.equal(file.size, 50);
  assert.equal(html.type, 'html');
  assert.equal(html.fileName, '我的主页（2 个素材）');
  assert.equal(html.studentName, '李四');
  assert.ok(payload.data.files.every(f => !f.paths && !f.projectId && f.key));
  assert.equal(payload.data.statistics.byCourse['信息技术'].count, 2);

  // 网页按提交时间和关联课程筛选，只找有素材的
  assert.equal(String(calls.htmlQuery['linkedAssignment.course'].$in[0]), COURSE);
  assert.ok(calls.htmlQuery['linkedAssignment.submittedAt'].$gte instanceof Date);
  assert.deepEqual(calls.htmlQuery['assets.0'], { $exists: true });
}));

test('只选网页素材时不查作业文件，反之亦然', () => scenario(async ({ calls }) => {
  await call(controller.previewCleanup, { filters: {}, options: { deleteHtmlAssets: true } });
  assert.equal(calls.subQuery, null);
  assert.deepEqual(calls.htmlQuery['linkedAssignment.submittedAt'], { $ne: null });
  calls.htmlQuery = null;
  await call(controller.previewCleanup, { filters: {}, options: { deleteOriginals: true } });
  assert.equal(calls.htmlQuery, null);
}));

test('执行：删除作业文件和旧 PDF 预览并标记，清除网页素材', () => scenario(async ({ calls, original, preview }) => {
  const { payload } = await call(controller.cleanupFiles, { filters, options: { deleteOriginals: true, deleteHtmlAssets: true } });
  assert.equal(payload.data.deletedCount, 2);
  assert.equal(payload.data.deletedSize, 5050);
  assert.equal(payload.data.failedCount, 0);
  const exists = file => fs.access(file).then(() => true, () => false);
  assert.equal(await exists(original), false);
  assert.equal(await exists(preview), false);
  assert.deepEqual(calls.updates[0].update.$set, {
    'content.file.path': null, 'content.file.fileDeleted': true,
    'content.file.pdfPreviewPath': null, 'content.file.pdfPreviewDeleted': true
  });
  assert.deepEqual(calls.cleared, ['p1']);
}));

test('选的班级没有学生时什么都不删', t => scenario(async ({ calls }) => {
  User.find = async () => [];
  const rosterFilter = roster.rosterFilter;
  roster.rosterFilter = async ids => ({ classId: { $in: ids } });
  t.after(() => { roster.rosterFilter = rosterFilter; });
  const { payload } = await call(controller.cleanupFiles, { filters: { classIds: ['222222222222222222222222'] }, options: { deleteOriginals: true, deleteHtmlAssets: true } });
  assert.equal(payload.data.deletedCount, 0);
  assert.equal(calls.subQuery, null);
  assert.equal(calls.htmlQuery, null);
}));
