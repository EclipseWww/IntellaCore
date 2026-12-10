const test = require('node:test');
const assert = require('node:assert/strict');
const { load, response } = require('../testing/reviewTestSupport');

// 课时中的 HTML 活动：保存（第一次创建并关联到活动）、提交（课程/单元以课时为准）、教师列表只含已提交的网页
function setup({ existing = null, activityType = 'html', byId = null, maintains = false, taughtStudents = [] } = {}) {
  const calls = { created: [], findQueries: [], submissions: [], teacherQuery: null, deleted: [], updateQueries: [], removedAssets: [] };
  const lesson = { _id: 'lesson', course: 'realCourse', unit: 'realUnit', activities: [{ _id: 'act', type: activityType, title: '我的主页' }] };

  function HtmlProject(doc) {
    Object.assign(this, doc);
    this.save = async () => { calls.created.push(this); return this; };
  }
  HtmlProject.findOne = (query) => {
    calls.findQueries.push(query);
    const found = existing && (!query.creator || String(existing.creator) === String(query.creator)) ? existing : null;
    const result = Promise.resolve(found);
    result.sort = async () => found;
    return result;
  };
  HtmlProject.findById = async () => byId;
  // 只支持本测试用到的条件：_id、creator，以及 $and 里的版本号
  HtmlProject.findOneAndUpdate = async (query, update) => {
    calls.updateQueries.push(query);
    if (!existing) return null;
    const conditions = query.$and || [query];
    const matches = conditions.every(c => {
      if (c.creator && String(c.creator) !== String(existing.creator)) return false;
      if (c.revision !== undefined && c.revision !== (existing.revision || 0)) return false;
      if (c.$or && !c.$or.some(o => (o.revision === 0 && !existing.revision) || (o.revision && o.revision.$exists === false && existing.revision === undefined))) return false;
      return true;
    });
    if (!matches) return null;
    Object.assign(existing, update.$set || update);
    if (update.$inc) existing.revision = (existing.revision || 0) + update.$inc.revision;
    return existing;
  };
  HtmlProject.updateOne = async () => ({});
  HtmlProject.deleteOne = async (q) => { calls.deleted.push(q); };
  HtmlProject.find = (query) => {
    calls.teacherQuery = query;
    const chain = { populate: () => chain, sort: async () => [] };
    return chain;
  };

  function AssignmentSubmission(doc) {
    Object.assign(this, doc);
    this.save = async () => { calls.submissions.push(this); };
  }
  AssignmentSubmission.findOne = async () => null;

  const controller = load(require.resolve('./htmlProjectController'), {
    mongoose: { isValidObjectId: id => id !== 'bad' },
    '../models/HtmlProject': HtmlProject,
    '../models/Lesson': { findById: () => ({ select: async () => lesson }) },
    '../models/AssignmentSubmission': AssignmentSubmission,
    '../services/htmlPublishScope': { SCOPE_LABEL: {}, publishFields: async () => ({}), visibilityFilter: async () => ({}) },
    '../services/htmlAssets': { removeProjectAssets: async id => { calls.removedAssets.push(id); } },
    '../services/gameCopyGuard': { detectGameCopy: () => false, isGameCopyCached: () => false, COPY_MESSAGE: '' },
    '../services/classRoster': { rosterIdSet: async () => new Set(taughtStudents) },
    '../services/teachingAccess': {
      userIdOf: u => u.id,
      taughtClassIds: async () => (taughtStudents.length ? ['cls'] : []),
      canMaintainCourseId: async () => maintains,
      reviewableStudentIds: async user => (user.role === 'admin' ? null : taughtStudents)
    }
  });
  const call = async (fn, { params = { lessonId: 'lesson', activityId: 'act' }, body = {}, user = { id: 'stu', role: 'student' } } = {}) => {
    const res = response();
    await controller[fn]({ user, params, body }, res);
    return res;
  };
  return { calls, call };
}

test('第一次保存时创建网页并关联到活动，但不算提交', async () => {
  const { calls, call } = setup();
  const res = await call('saveActivityProject', { body: { code: '<h1>hi</h1>' } });
  assert.equal(res.statusCode, 200);
  assert.equal(calls.created.length, 1);
  const project = calls.created[0];
  assert.equal(project.code, '<h1>hi</h1>');
  assert.equal(project.creator, 'stu');
  assert.equal(project.name, '我的主页');
  assert.equal(project.linkedAssignment.course, 'realCourse');
  assert.equal(project.linkedAssignment.activityId, 'act');
  assert.equal(project.linkedAssignment.submittedAt, undefined);
});

test('再次保存时更新同一个网页', async () => {
  const existing = { _id: 'p1', creator: 'stu', code: 'old', isPublished: false, linkedAssignment: { activityId: 'act' } };
  existing.save = async () => existing;
  const { calls, call } = setup({ existing });
  const res = await call('saveActivityProject', { body: { code: 'new' } });
  assert.equal(res.statusCode, 200);
  assert.equal(calls.created.length, 0);
  assert.equal(existing.code, 'new');
  assert.equal(existing.revision, 1);
  assert.equal(calls.findQueries[0].creator, 'stu');
});

test('版本号与服务器一致时保存，不一致时返回 409 和最新代码', async () => {
  const existing = { _id: 'p1', creator: 'stu', code: 'v3', revision: 3, linkedAssignment: { activityId: 'act' } };
  const { call } = setup({ existing });
  const stale = await call('saveActivityProject', { body: { code: 'mine', baseRevision: 2 } });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.body.code, 'REVISION_CONFLICT');
  assert.equal(stale.body.data.code, 'v3');
  assert.equal(existing.code, 'v3');
  const fresh = await call('saveActivityProject', { body: { code: 'mine', baseRevision: 3 } });
  assert.equal(fresh.statusCode, 200);
  assert.equal(existing.code, 'mine');
  assert.equal(existing.revision, 4);
});

test('没有版本号字段的旧网页按 0 算', async () => {
  const existing = { _id: 'p1', creator: 'stu', code: 'old', linkedAssignment: { activityId: 'act' } };
  const { call } = setup({ existing });
  assert.equal((await call('saveActivityProject', { body: { code: 'new', baseRevision: 0 } })).statusCode, 200);
  assert.equal(existing.revision, 1);
});

test('“我的网页”保存代码同样检查版本号，只改名字不检查', async () => {
  const existing = { _id: 'p1', creator: 'stu', code: 'v1', revision: 1 };
  const { call } = setup({ existing });
  assert.equal((await call('updateProject', { params: { id: 'p1' }, body: { code: 'x', baseRevision: 0 } })).statusCode, 409);
  assert.equal((await call('updateProject', { params: { id: 'p1' }, body: { name: '新名字', baseRevision: 0 } })).statusCode, 200);
  assert.equal(existing.name, '新名字');
  assert.equal(existing.revision, 1);
});

test('不是 HTML 活动或代码格式不对时拒绝保存', async () => {
  assert.equal((await setup({ activityType: 'python' }).call('saveActivityProject', { body: { code: 'x' } })).statusCode, 404);
  assert.equal((await setup().call('saveActivityProject', { body: { code: 123 } })).statusCode, 400);
  assert.equal((await setup().call('saveActivityProject', { params: { lessonId: 'bad', activityId: 'act' }, body: { code: 'x' } })).statusCode, 400);
});

test('提交作业时课程和单元以课时为准，并保存提交时的代码', async () => {
  const existing = { _id: 'p1', creator: 'stu', code: '<p>提交版</p>' };
  existing.save = async () => existing;
  const { calls, call } = setup({ existing });
  const res = await call('linkAssignment', {
    params: { id: 'p1' },
    body: { courseId: 'fakeCourse', unitId: 'fakeUnit', lessonId: 'lesson', activityId: 'act' }
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.linkedAssignment.course, 'realCourse');
  assert.equal(res.body.data.linkedAssignment.submittedCode, '<p>提交版</p>');
  assert.equal(calls.submissions[0].course, 'realCourse');
  assert.equal(calls.submissions[0].unit, 'realUnit');
});

test('教师查看作业时只列出已提交的网页，且只看自己任教班级的学生', async () => {
  const { calls, call } = setup({ taughtStudents: ['s1', 's2'] });
  await call('getProjectsByLesson', { user: { id: 't', role: 'teacher' } });
  assert.equal(JSON.stringify(calls.teacherQuery.creator), JSON.stringify({ $in: ['s1', 's2'] }));
  assert.equal(JSON.stringify(calls.teacherQuery['linkedAssignment.submittedAt']), JSON.stringify({ $ne: null }));
});

test('共享课程里维护课程的教师也只看自己任教班级学生的网页，管理员看全部', async () => {
  const { calls, call } = setup({ maintains: true, taughtStudents: ['s1'] });
  await call('getProjectsByLesson', { user: { id: 't', role: 'teacher' } });
  assert.equal(JSON.stringify(calls.teacherQuery.creator), JSON.stringify({ $in: ['s1'] }));
  await call('getProjectsByLesson', { user: { id: 'a', role: 'admin' } });
  assert.equal(calls.teacherQuery.creator, undefined);
});

test('教师不能删除不是自己学生、也不在自己课程中的网页', async () => {
  const other = { _id: 'p9', creator: 'stranger', linkedAssignment: { course: 'c' } };
  const { calls, call } = setup({ byId: other, taughtStudents: ['s1'] });
  const res = await call('deleteProject', { params: { id: 'p9' }, user: { id: 't', role: 'teacher' } });
  assert.equal(res.statusCode, 404);
  assert.equal(calls.deleted.length, 0);
});

test('教师可以删除自己任教学生的网页，学生可以删除自己的网页', async () => {
  const mine = { _id: 'p1', creator: 's1' };
  const teacher = setup({ byId: mine, taughtStudents: ['s1'] });
  assert.equal((await teacher.call('deleteProject', { params: { id: 'p1' }, user: { id: 't', role: 'teacher' } })).statusCode, 200);
  assert.equal(teacher.calls.deleted.length, 1);
  const student = setup({ existing: { _id: 'p2', creator: 'stu' } });
  assert.equal((await student.call('deleteProject', { params: { id: 'p2' } })).statusCode, 200);
  assert.deepEqual(student.calls.removedAssets, ['p2']);
});

test('教师不能取消发布或发布无权管理的网页', async () => {
  const other = { _id: 'p9', creator: 'stranger', isPublished: true, save: async () => {} };
  const { call } = setup({ byId: other });
  assert.equal((await call('unpublishProject', { params: { id: 'p9' }, user: { id: 't', role: 'teacher' } })).statusCode, 404);
  assert.equal((await call('teacherPublishProject', { params: { id: 'p9' }, user: { id: 't', role: 'teacher' } })).statusCode, 404);
  assert.equal(other.isPublished, true);
});
