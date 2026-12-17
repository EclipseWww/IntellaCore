const test = require('node:test');
const assert = require('node:assert/strict');
const { load, logger, response } = require('../testing/reviewTestSupport');
const typingSession = require('../services/typingSession');

const CONTENT = '春眠不觉晓处处闻啼鸟夜来风雨声花落知多少';

function setup({ lessonTargets = null } = {}) {
  const saved = [];
  const points = [];
  class TypingRecord {
    constructor(doc) { Object.assign(this, doc); this._id = 'record'; }
    async save() { saved.push(this); }
  }
  const controller = load(require.resolve('./typingController'), {
    '../models/TypingText': {
      findById: async () => ({ _id: 'text', title: '春晓', content: CONTENT }),
      find: async () => [{ _id: 'text', title: '春晓', content: CONTENT }],
      exists: async () => true
    },
    '../models/TypingRecord': TypingRecord,
    '../models/User': {}, '../models/Class': {}, mongoose: {},
    '../services/typingAttempts': {
      isTypingAttemptLocked: async () => false,
      getLessonTypingTargets: async () => lessonTargets
    },
    '../services/typingSession': typingSession,
    '../utils/logger': logger,
    '../models/Achievement': { findOne: async () => null },
    '../utils/pointsManager': { addPoints: async (...args) => { points.push(args); } }
  });
  return { controller, saved, points };
}

const student = { _id: 'stu', role: 'student' };
const tokenStartedAgo = ms => typingSession.createSessionToken({ userId: 'stu', textId: 'text', now: Date.now() - ms });

test('start session returns a token bound to the user and text', async () => {
  const { controller } = setup(); const res = response();
  await controller.startSession({ body: { textId: 'text' }, user: student }, res);
  assert.ok(typingSession.verifySessionToken(res.body.sessionToken, { userId: 'stu', textId: 'text' }));
});

test('submission without a valid session token is rejected', async () => {
  const { controller, saved } = setup(); const res = response();
  await controller.recordTyping({ body: { textId: 'text', input: CONTENT, duration: 60000, speed: 20, accuracy: 100 }, user: student }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /F5/);
  assert.equal(saved.length, 0);
});

const request = (user, headers = {}) => ({
  params: { id: 'text' }, query: {}, user,
  get: name => headers[name.toLowerCase()]
});

test('outdated student page gets a refresh notice instead of the text', async () => {
  const { controller } = setup();
  const one = response(); await controller.getTextById(request(student), one);
  assert.match(one.body.content, /F5/);
  assert.equal(one.body.title, '春晓');
  const list = response(); await controller.getTexts(request(student), list);
  assert.match(list.body[0].content, /F5/);
});

test('current pages and teachers get the real text', async () => {
  const { controller } = setup();
  const current = response(); await controller.getTextById(request(student, { 'x-typing-client': '2' }), current);
  assert.equal(current.body.content, CONTENT);
  const teacher = response(); await controller.getTexts(request({ _id: 't', role: 'teacher' }), teacher);
  assert.equal(teacher.body[0].content, CONTENT);
});

test('pasted text submitted with forged speed and duration is not recorded', async () => {
  const { controller, saved, points } = setup(); const res = response();
  await controller.recordTyping({
    body: { textId: 'text', input: CONTENT, sessionToken: tokenStartedAgo(1000), duration: 1000, speed: 20, accuracy: 100, isPassed: true },
    user: student
  }, res);
  assert.equal(res.statusCode, 422);
  assert.equal(saved.length, 0);
  assert.equal(points.length, 0);
});

test('speed, accuracy and targets come from the server, not the request', async () => {
  const { controller, saved } = setup({ lessonTargets: { targetSpeed: 15, targetAccuracy: 95 } }); const res = response();
  await controller.recordTyping({
    body: {
      textId: 'text', input: CONTENT, sessionToken: tokenStartedAgo(60000), duration: 1000,
      speed: 999, accuracy: 100, isPassed: true, targetSpeed: 1, targetAccuracy: 0,
      lessonId: 'lesson', activityId: 'activity'
    },
    user: student
  }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(saved[0].speed, 20);
  assert.equal(saved[0].accuracy, 100);
  assert.equal(saved[0].targetSpeed, 15);
  assert.equal(saved[0].targetAccuracy, 95);
  assert.equal(res.body.speed, 20);
  assert.equal(res.body.isPassed, true);
});
