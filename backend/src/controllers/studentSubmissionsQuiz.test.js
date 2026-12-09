const test = require('node:test');
const assert = require('node:assert/strict');
const { quizSubmissionSummary } = require('./assignmentController');

const lesson = (settings) => ({ activities: [{ _id: 'a1', quizSettings: settings }] });
const answers = (...flags) => flags.map(isCorrect => ({ isCorrect }));

test('quiz summary gives accuracy from correct answers', () => {
  const r = quizSubmissionSummary({ score: 7, activityId: 'a1', lessonId: lesson({ showScoreAfterSubmit: true }), answers: answers(true, true, false, true) });
  assert.deepEqual(r, { score: 7, accuracy: 75, correctCount: 3, questionCount: 4 });
});

test('quiz summary hides score and accuracy when teacher hides scores', () => {
  const r = quizSubmissionSummary({ score: 7, activityId: 'a1', lessonId: lesson({ showScoreAfterSubmit: false }), answers: answers(true) });
  assert.deepEqual(r, { scoreHidden: true });
});

test('surveys without right or wrong answers have no accuracy; missing activity defaults to visible', () => {
  const r = quizSubmissionSummary({ score: 0, activityId: 'x', lessonId: lesson({}), answers: [{ scaleValue: 3 }] });
  assert.deepEqual(r, { score: 0 });
});
