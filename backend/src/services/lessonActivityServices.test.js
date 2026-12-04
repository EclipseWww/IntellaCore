const test = require('node:test');
const assert = require('node:assert/strict');
const { lessonChatContext, MAX_INSTRUCTIONS_LENGTH } = require('./activityContext');
const { isTypingAttemptLocked } = require('./typingAttempts');
const { pickSubmission, duplicateDrafts, getOrCreateStudentSubmission } = require('./spreadsheetSubmissions');

const lesson = {
  title: '网页基础',
  activities: [
    { _id: 'a1', type: 'reading', title: '阅读材料', content: '认识 HTML 标签', isPublished: true },
    { _id: 'a2', type: 'fillblank', title: '填空', content: '', fillBlankSettings: { instructions: '旧说明', content: '端口{{blank:80}}' }, isPublished: true },
    { _id: 'a3', type: 'reading', title: '未发布', content: '下节课内容', isPublished: false }
  ]
};

test('AI 上下文按活动 ID 取活动说明，不依赖前端传的内容', () => {
  const text = lessonChatContext({ lesson, activityId: 'a1', clientContent: '' });
  assert.match(text, /【课时】网页基础/);
  assert.match(text, /【当前活动】阅读材料/);
  assert.match(text, /认识 HTML 标签/);
});

test('AI 上下文兼容旧说明字段，且不包含填空答案', () => {
  const text = lessonChatContext({ lesson, activityId: 'a2' });
  assert.match(text, /旧说明/);
  assert.doesNotMatch(text, /80/);
});

test('学生拿不到未发布活动的说明，教师可以', () => {
  assert.doesNotMatch(lessonChatContext({ lesson, activityId: 'a3' }), /下节课内容/);
  assert.match(lessonChatContext({ lesson, activityId: 'a3', isStudent: false }), /下节课内容/);
});

test('找不到活动时沿用前端传的内容；过长的说明会截断', () => {
  assert.match(lessonChatContext({ lesson, activityId: 'x', clientContent: '前端内容' }), /【学习内容】\n前端内容/);
  const long = { title: 'L', activities: [{ _id: 'b', title: 'B', content: '字'.repeat(MAX_INSTRUCTIONS_LENGTH + 50) }] };
  const text = lessonChatContext({ lesson: long, activityId: 'b' });
  assert.ok(text.length < MAX_INSTRUCTIONS_LENGTH + 100);
  assert.match(text, /省略/);
});

const fakeLessonModel = activities => ({
  findById: () => ({ select: () => ({ lean: async () => ({ activities }) }) })
});

test('考核模式：已有记录时锁定，练习模式或没有记录时不锁定', async () => {
  const activities = [{ _id: 't1', typingSettings: { allowOnce: true } }, { _id: 't2', typingSettings: { allowOnce: false } }];
  const withRecord = { exists: async () => ({ _id: 'r' }) };
  const noRecord = { exists: async () => null };
  const base = { userId: 'u', lessonId: 'l' };
  assert.equal(await isTypingAttemptLocked({ ...base, activityId: 't1', models: { Lesson: fakeLessonModel(activities), TypingRecord: withRecord } }), true);
  assert.equal(await isTypingAttemptLocked({ ...base, activityId: 't1', models: { Lesson: fakeLessonModel(activities), TypingRecord: noRecord } }), false);
  assert.equal(await isTypingAttemptLocked({ ...base, activityId: 't2', models: { Lesson: fakeLessonModel(activities), TypingRecord: withRecord } }), false);
  assert.equal(await isTypingAttemptLocked({ userId: 'u', lessonId: null, activityId: 't1', models: {} }), false);
});

test('重复的表格记录：优先显示学生保存过的那条，只删除多余的空草稿', () => {
  const draftOld = { id: 1, status: 'draft', updatedAt: '2026-12-01T10:00:00Z' };
  const draftNew = { id: 2, status: 'draft', updatedAt: '2026-12-01T10:00:01Z' };
  const saved = { id: 3, status: 'submitted', updatedAt: '2026-12-01T09:00:00Z' };
  assert.equal(pickSubmission([draftOld, saved, draftNew]), saved);
  assert.equal(pickSubmission([draftOld, draftNew]), draftNew);
  assert.equal(pickSubmission([]), null);
  assert.deepEqual(duplicateDrafts([draftOld, saved, draftNew]).map(item => item.id), [1, 2]);
  assert.deepEqual(duplicateDrafts([saved, { id: 4, status: 'graded' }]).map(item => item.id), [], '保存过的记录不删除');
});

test('获取或创建：已有记录直接返回，没有时用 upsert 新建草稿', async () => {
  const calls = [];
  const saved = { status: 'submitted', updatedAt: 1 };
  const Model = {
    find: async () => calls.length ? [] : [saved],
    findOneAndUpdate: async (filter, update, options) => { calls.push({ filter, update, options }); return { created: true }; }
  };
  assert.equal(await getOrCreateStudentSubmission({ userId: 'u', lessonId: 'l', activityId: 'a', Model }), saved);
  assert.equal(calls.length, 0);
  calls.push('x');
  const created = await getOrCreateStudentSubmission({ userId: 'u', lessonId: 'l', activityId: 'a', Model });
  assert.equal(created.created, true);
  assert.equal(calls[1].options.upsert, true);
  assert.equal(calls[1].update.$setOnInsert.status, 'draft');
});

test('获取或创建：并发 upsert 遇到唯一索引冲突时重新读取已创建的记录', async () => {
  let findCount = 0;
  const winner = { _id: 's1', status: 'draft', updatedAt: 1 };
  const Model = {
    find: async () => (++findCount === 1 ? [] : [winner]),
    findOneAndUpdate: async () => {
      const error = new Error('E11000 duplicate key error');
      error.code = 11000;
      throw error;
    }
  };
  assert.equal(await getOrCreateStudentSubmission({ userId: 'u', lessonId: 'l', activityId: 'a', Model }), winner);
});
