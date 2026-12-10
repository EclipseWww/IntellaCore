const test = require('node:test');
const assert = require('node:assert/strict');
const { estimateTokens, tokensOf } = require('./aiUsage');
const { parseExtraBody } = require('../config/ai');
const { parseRange } = require('../controllers/aiUsageController')._test;

test('provider usage is used when present, otherwise tokens are estimated from the text', () => {
  assert.deepEqual(tokensOf({ usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } }),
    { promptTokens: 120, completionTokens: 30, totalTokens: 150, estimated: false });
  const est = tokensOf({ messages: [{ role: 'user', content: '你好世界' }], output: 'abcdefgh' });
  assert.deepEqual(est, { promptTokens: 4, completionTokens: 2, totalTokens: 6, estimated: true });
  assert.equal(estimateTokens(''), 0);
});

test('extra request parameters must be a JSON object and cannot override system-controlled fields', () => {
  assert.deepEqual(parseExtraBody('{"thinking":{"type":"disabled"},"model":"x","max_tokens":9,"stream":false}'), { thinking: { type: 'disabled' } });
  assert.deepEqual(parseExtraBody('not json'), {});
  assert.deepEqual(parseExtraBody('[1,2]'), {});
  assert.deepEqual(parseExtraBody(''), {});
});

test('usage date range defaults to the last 7 days and rejects reversed or huge ranges', () => {
  const r = parseRange({});
  assert.equal(Math.round((r.end - r.from) / 86400000), 7);
  const custom = parseRange({ from: '2026-09-01', to: '2026-09-30' });
  assert.equal(Math.round((custom.end - custom.from) / 86400000), 30);
  assert.ok(parseRange({ from: '2026-10-01', to: '2026-09-01' }).error);
  assert.ok(parseRange({ from: '2024-01-01', to: '2026-01-01' }).error);
});
