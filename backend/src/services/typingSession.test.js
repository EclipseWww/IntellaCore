const test = require('node:test');
const assert = require('node:assert/strict');
const { createSessionToken, verifySessionToken, scoreTyping } = require('./typingSession');

test('token returns the server start time for the same user and text', () => {
  const token = createSessionToken({ userId: 'u1', textId: 't1', now: 1000 });
  assert.equal(verifySessionToken(token, { userId: 'u1', textId: 't1', now: 5000 }), 1000);
});

test('token is rejected for another user, another text, tampering or expiry', () => {
  const token = createSessionToken({ userId: 'u1', textId: 't1', now: 1000 });
  assert.equal(verifySessionToken(token, { userId: 'u2', textId: 't1', now: 5000 }), null);
  assert.equal(verifySessionToken(token, { userId: 'u1', textId: 't2', now: 5000 }), null);
  const [, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ u: 'u1', t: 't1', s: 0 })).toString('base64url');
  assert.equal(verifySessionToken(`${forged}.${sig}`, { userId: 'u1', textId: 't1', now: 5000 }), null);
  assert.equal(verifySessionToken(token, { userId: 'u1', textId: 't1', now: 1000 + 4 * 3600 * 1000 }), null);
  assert.equal(verifySessionToken(undefined, { userId: 'u1', textId: 't1' }), null);
});

test('speed uses the longer of server and client time and only counts correct characters', () => {
  const content = '今天天气很好我们去公园';
  const r = scoreTyping({ input: '今天天气很坏', content, serverElapsedMs: 60000, clientDurationMs: 30000 });
  assert.equal(r.speed, 5);
  assert.equal(r.accuracy, 83);
  assert.equal(r.durationMs, 60000);
  assert.equal(r.plausible, true);
});

test('pasting the whole text right after starting is flagged as abnormal', () => {
  const content = '字'.repeat(300);
  const r = scoreTyping({ input: content, content, serverElapsedMs: 2000, clientDurationMs: 600000 });
  assert.equal(r.durationMs, 600000); // 前端可以把自己算慢
  const fast = scoreTyping({ input: content, content, serverElapsedMs: 2000, clientDurationMs: 0 });
  assert.equal(fast.plausible, false);
});

test('uncommitted pinyin beyond confirmedLength is not scored', () => {
  const r = scoreTyping({ input: '今天tian', content: '今天天气', confirmedLength: 2, serverElapsedMs: 60000 });
  assert.equal(r.accuracy, 100);
  assert.equal(r.speed, 2);
});
