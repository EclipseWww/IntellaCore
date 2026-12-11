const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../testing/reviewTestSupport');

test('score items get lesson and activity titles and are sorted newest first', async () => {
  const lessonId = '64b000000000000000000001';
  const controller = load(require.resolve('./analyticsController'), {
    '../models/TypingRecord': {}, '../models/AssignmentSubmission': {}, '../models/QuizSubmission': {},
    '../models/FlowchartSubmission': {}, '../models/PythonSubmission': {}, '../models/FillBlankSubmission': {},
    '../models/SpreadsheetSubmission': {}, '../services/examResults': {}, '../models/User': {}, '../utils/semesterUtils': {},
    mongoose: { Types: { ObjectId: { isValid: id => /^[0-9a-f]{24}$/.test(id) } } },
    '../models/Lesson': { find: () => ({ select() { return this; }, lean: async () => [{ _id: lessonId, title: '第一课', activities: [{ _id: 'a1', title: '打字热身' }] }] }) }
  });
  const items = await controller.describeScoreItems([
    { type: 'typing', lessonId, activityId: 'a1', score: 7.456, time: '2026-12-01T00:00:00Z' },
    { type: 'quiz', lessonId: 'bad', activityId: 'x', score: 10, time: '2026-12-05T00:00:00Z' }
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].type, 'quiz');
  assert.equal(items[0].lessonTitle, '');
  assert.equal(items[1].lessonTitle, '第一课');
  assert.equal(items[1].activityTitle, '打字热身');
  assert.equal(items[1].score, 7.46);
});

test('semester=current is resolved with the server clock, not the student computer', async () => {
  const studentId = '64b000000000000000000002';
  const controller = load(require.resolve('./analyticsController'), {
    '../models/TypingRecord': {}, '../models/AssignmentSubmission': {}, '../models/QuizSubmission': {},
    '../models/FlowchartSubmission': {}, '../models/PythonSubmission': {}, '../models/FillBlankSubmission': {},
    '../models/SpreadsheetSubmission': {}, '../services/examResults': {}, '../models/User': {}, '../models/Lesson': {},
    '../utils/semesterUtils': { getCurrentSemester: () => '2026-2027-1' },
    mongoose: { Types: { ObjectId: { isValid: () => true } } }
  });
  let asked;
  controller.calculateStudentDailyScoreInternal = async (id, semester) => { asked = semester; return { semester }; };
  const res = { status() { return this; }, json(body) { this.body = body; } };
  await controller.calculateStudentDailyScore({ params: { studentId }, query: { semester: 'current' }, user: { id: studentId, role: 'student' } }, res);
  assert.equal(asked, '2026-2027-1');
  assert.equal(res.body.data.semester, '2026-2027-1');
  assert.equal(typeof res.body.data.serverTime, 'number');

  await controller.calculateStudentDailyScore({ params: { studentId }, query: { semester: '2025-2026-2' }, user: { id: studentId, role: 'teacher' } }, res);
  assert.equal(asked, '2025-2026-2');
});

test('learning stats are filtered by the same semester range as daily scores', () => {
  const start = new Date(2026, 7, 1);
  const end = new Date(2027, 0, 31);
  const controller = load(require.resolve('./analyticsController'), {
    '../models/TypingRecord': {}, '../models/AssignmentSubmission': {}, '../models/QuizSubmission': {},
    '../models/FlowchartSubmission': {}, '../models/PythonSubmission': {}, '../models/FillBlankSubmission': {},
    '../models/SpreadsheetSubmission': {}, '../services/examResults': {}, '../models/User': {}, '../models/Lesson': {},
    '../utils/semesterUtils': {
      getCurrentSemester: () => '2026-2027-1',
      parseSemesterDateRange: s => (s === '2026-2027-1' ? { startDate: start, endDate: end } : { startDate: null, endDate: null })
    },
    mongoose: { Types: { ObjectId: { isValid: () => true } } }
  });
  const f = controller.learningDateFilters('current');
  const span = r => [r.$gte.getTime(), r.$lte.getTime()];
  const expected = [start.getTime(), end.getTime()];
  assert.deepEqual(span(f.typing.startTime), expected);
  assert.deepEqual(span(f.quiz.submitTime), expected);
  assert.deepEqual(span(f.assignment.submittedAt), expected);
  assert.equal(JSON.stringify(controller.learningDateFilters(undefined)), JSON.stringify({ typing: {}, quiz: {}, assignment: {} }));
});
