const test = require('node:test');
const assert = require('node:assert/strict');
const { load, response } = require('../testing/reviewTestSupport');

function fixture({ analytics = null, submissions = [] } = {}) {
  let query = null;
  const chain = rows => ({ sort() { return this; }, populate() { return this; }, then: (ok, fail) => Promise.resolve(rows).then(ok, fail) });
  const controller = load(require.resolve('./quizAnalyticsController'), {
    '../models/QuizAnalytics': {},
    '../models/QuizSubmission': { find: q => { query = q; return chain(submissions); } },
    '../models/Quiz': { findById: () => ({ populate() { return this; }, then: (ok, fail) => Promise.resolve({ questions: [] }).then(ok, fail) }) },
    '../models/Question': { find: async () => [] },
    '../services/QuizAnalyticsService': { getQuizAnalytics: async () => analytics, updateQuizAnalytics: async () => null },
    '../utils/choiceAnswer': require('../utils/choiceAnswer')
  });
  return { controller, query: () => query };
}

test('quiz without submissions returns an empty result instead of 404', async () => {
  const f = fixture(); const res = response();
  await f.controller.getQuizAnalytics({ params: { quizId: 'quiz' }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.empty, true);
  assert.equal(res.body.data.submissions.length, 0);
});

test('only submitted attempts are counted and distinct students are reported', async () => {
  const student = id => ({ _id: id, name: id });
  const sub = (id, sid) => ({ _id: id, studentId: student(sid), answers: [], score: 1, startTime: 0, submitTime: 60000 });
  const analytics = { questionAnalytics: [], toObject() { return { questionAnalytics: [] }; } };
  const f = fixture({ analytics, submissions: [sub('a', 's1'), sub('b', 's1'), sub('c', 's2')] });
  const res = response();
  await f.controller.getQuizAnalytics({ params: { quizId: 'quiz' }, query: {} }, res);
  assert.equal(f.query().status, 'SUBMITTED');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.empty, false);
  assert.equal(res.body.data.submissions.length, 3);
  assert.equal(res.body.data.studentCount, 2);
});
