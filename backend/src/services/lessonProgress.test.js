const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize, sourceOf } = require('./lessonProgress');

const q = (student, activity, rows) => ({ student, activity, rows });

test('按活动类型选择记录来源：阅读不统计，需要提交的练习和 HTML 用作业提交', () => {
  assert.equal(sourceOf({ type: 'reading' }), null);
  assert.equal(sourceOf({ type: 'reading', requireSubmission: true }), 'assignment');
  assert.equal(sourceOf({ type: 'html' }), 'assignment');
  assert.equal(sourceOf({ type: 'quiz' }), 'quiz');
  assert.equal(sourceOf({ type: 'python', requireSubmission: true }), 'python');
});

test('各类型汇总为统一结构', () => {
  const activities = [
    { _id: 'a1', type: 'html' }, { _id: 'a2', type: 'quiz' }, { _id: 'a3', type: 'typing' },
    { _id: 'a4', type: 'fillblank' }, { _id: 'a5', type: 'python' }, { _id: 'a6', type: 'spreadsheet' }, { _id: 'a7', type: 'reading' }
  ];
  const progress = summarize(activities, {
    assignment: q('student', 'activity', [
      { student: 's1', activity: 'a1', status: 'submitted', submittedAt: '2026-12-01T01:00:00Z' },
      { student: 's1', activity: 'a1', status: 'graded', grade: { score: 8 }, submittedAt: '2026-12-01T02:00:00Z' }
    ]),
    quiz: q('studentId', 'activityId', [
      { studentId: 's1', activityId: 'a2', score: 3, answers: [{}, {}, {}, {}], submitTime: '2026-12-01T01:00:00Z', attemptNumber: 1 },
      { studentId: 's1', activityId: 'a2', score: 4, answers: [{}, {}, {}, {}], submitTime: '2026-12-01T03:00:00Z', attemptNumber: 2 }
    ]),
    typing: q('userId', 'activityId', [
      { userId: 's1', activityId: 'a3', speed: 40, accuracy: 90 }, { userId: 's1', activityId: 'a3', speed: 60, accuracy: 100 }
    ]),
    fillblank: q('studentId', 'activityId', [
      { studentId: 's1', activityId: 'a4', status: 'submitted', autoScore: 7, grade: { bonusScore: 1 }, correctCount: 7, blanksWithAnswers: 10 },
      { studentId: 's2', activityId: 'a4', status: 'draft' },
      { studentId: 's3', activityId: 'a4', status: 'graded', autoScore: null, grade: { bonusScore: 6 } }
    ]),
    python: q('studentId', 'activityId', [{ studentId: 's1', activityId: 'a5', status: 'draft' }]),
    spreadsheet: q('userId', 'activityId', [
      { userId: 's1', activityId: 'a6', status: 'submitted', updatedAt: '2026-12-01T01:00:00Z' },
      { userId: 's2', activityId: 'a6', status: 'draft', updatedAt: '2026-12-01T01:00:00Z' }
    ])
  });
  const s1 = progress.s1;
  assert.equal(s1.a1.state, 'graded');
  assert.equal(s1.a1.score, 8);
  assert.equal(s1.a2.score, 100, '取最近一次测验');
  assert.equal(s1.a3.text, '50字/分');
  assert.equal(s1.a4.score, 8);
  assert.equal(s1.a4.done, true);
  assert.equal(s1.a5.done, false, 'Python 草稿不算完成');
  assert.equal(s1.a6.done, true, '表格保存后算完成');
  assert.equal(progress.s2.a6.done, false, '只打开过的表格不算完成');
  assert.equal(progress.s2.a6.state, 'saved');
  assert.equal(s1.a7, undefined, '阅读不统计');
  assert.equal(progress.s2.a4.done, false);
  assert.equal(progress.s3.a4.score, 6, '没有标准答案的填空按教师加分计分');
});

test('得分率：10 分制换算成百分比，测验用正确率，打字和未评分为空', () => {
  const { percentOf } = require('./lessonProgress');
  assert.equal(percentOf('assignment', 8), 80);
  assert.equal(percentOf('python', 6.5), 65);
  assert.equal(percentOf('fillblank', 0), 0);
  assert.equal(percentOf('quiz', 75), 75);
  assert.equal(percentOf('typing', 60), null);
  assert.equal(percentOf('flowchart', null), null);
  assert.equal(percentOf('assignment', 12), 100);
  const progress = summarize([{ _id: 'a1', type: 'html' }, { _id: 'a2', type: 'typing' }], {
    assignment: q('student', 'activity', [{ student: 's1', activity: 'a1', status: 'graded', grade: { score: 5 }, submittedAt: '2026-12-01T01:00:00Z' }]),
    typing: q('userId', 'activityId', [{ userId: 's1', activityId: 'a2', speed: 40, accuracy: 90 }])
  });
  assert.equal(progress.s1.a1.percent, 50);
  assert.equal(progress.s1.a2.percent, null);
});

test('打字带上活动的目标速度，没设置时按 30 字/分', () => {
  const rows = [{ userId: 's1', activityId: 'a1', speed: 28, accuracy: 95 }, { userId: 's2', activityId: 'a2', speed: 45, accuracy: 95 }];
  const progress = summarize(
    [{ _id: 'a1', type: 'typing' }, { _id: 'a2', type: 'typing', typingSettings: { targetSpeed: 50 } }],
    { typing: q('userId', 'activityId', rows) }
  );
  assert.equal(progress.s1.a1.targetSpeed, 30);
  assert.match(progress.s1.a1.detail, /目标 30，未达标/);
  assert.equal(progress.s2.a2.targetSpeed, 50);
  assert.equal(progress.s2.a2.percent, null);
});

test('考试系统练习：含教师补登时标出“补登”，交卷次数不算补登', () => {
  const rows = [
    { student: 's1', activityId: 'a1', score: 30, maxScore: 50, submittedAt: '2026-12-01T01:00:00Z' },
    { student: 's1', activityId: 'a1', score: 45, maxScore: 50, submittedAt: '2026-12-02T01:00:00Z', manual: true },
    { student: 's2', activityId: 'a1', score: 20, maxScore: 20, submittedAt: '2026-12-02T01:00:00Z', manual: true }
  ];
  const progress = summarize([{ _id: 'a1', type: 'examsys' }], { examsys: q('student', 'activityId', rows) });
  assert.equal(progress.s1.a1.percent, 90);
  assert.equal(progress.s1.a1.manual, true);
  assert.match(progress.s1.a1.detail, /交卷 1 次/);
  assert.match(progress.s1.a1.detail, /含教师补登/);
  assert.doesNotMatch(progress.s2.a1.detail, /交卷/);
});
