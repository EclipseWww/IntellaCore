const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('../testing/reviewTestSupport');

test('score items get lesson and activity titles and are sorted newest first', async () => {
  const lessonId = '64b000000000000000000001';
  const controller = load(require.resolve('./analyticsController'), {
    '../models/TypingRecord': {}, '../models/AssignmentSubmission': {}, '../models/QuizSubmission': {},
    '../models/FlowchartSubmission': {}, '../models/PythonSubmission': {}, '../models/FillBlankSubmission': {},
    '../models/SpreadsheetSubmission': {}, '../models/User': {}, '../utils/semesterUtils': {},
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
