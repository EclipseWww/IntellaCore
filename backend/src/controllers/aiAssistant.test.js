const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createSSEParser, describeAIError, normalizeBaseUrl } = require('../config/ai');
const roster = require('../services/classRoster');
const chatController = require('./chatController');

const { claimChatSlot, releaseChatSlot, parseSuggestions } = chatController._test;

test('SSE parser joins lines split across network chunks and stops at [DONE]', () => {
  const out = [];
  const parser = createSSEParser(c => out.push(c));
  parser.push(Buffer.from('data: {"choices":[{"delta":{"content":"你"}}]}\n\ndata: {"choices":[{"del'));
  parser.push(Buffer.from('ta":{"content":"好"}}]}\n\ndata: [DONE]\n\ndata: {"choices":[{"delta":{"content":"x"}}]}\n'));
  parser.end();
  assert.deepEqual(out, ['你', '好']);
  assert.equal(parser.finished, true);
});

const httpError = (status, body, headers = {}) => Object.assign(new Error(`Request failed with status code ${status}`), {
  isAxiosError: true,
  response: { status, headers, data: body }
});

test('describeAIError reads the provider body from a stream and separates quota from rate limit', async () => {
  const quota = await describeAIError(httpError(429, Readable.from([Buffer.from('{"error":{"code":"insufficient_quota","message":"You exceeded your current quota"}}')])));
  assert.equal(quota.reason, 'quota');
  assert.equal(quota.providerCode, 'insufficient_quota');

  const throttled = await describeAIError(httpError(429, { error: { code: 'Throttling.RateQuota', message: 'Requests rate limit exceeded' } }));
  assert.equal(throttled.reason, 'rate_limit');

  assert.equal((await describeAIError(httpError(401, { error: { message: 'Incorrect API key provided' } }))).reason, 'auth');
  assert.equal((await describeAIError(httpError(404, 'model not found'))).reason, 'not_found');
  assert.equal((await describeAIError(Object.assign(new Error('timeout of 60000ms exceeded'), { code: 'ECONNABORTED' }))).message, 'AI 服务响应超时');
});

test('one question at a time per student and at most 6 per minute', () => {
  const t = 1_000_000;
  assert.equal(claimChatSlot('s-limit', t), null);
  assert.equal(claimChatSlot('s-limit', t + 1), '上一个问题还在回答中');
  releaseChatSlot('s-limit');
  for (let i = 1; i < 6; i++) { assert.equal(claimChatSlot('s-limit', t + i), null); releaseChatSlot('s-limit'); }
  assert.equal(claimChatSlot('s-limit', t + 10), '提问太频繁，请稍后再问');
  assert.equal(claimChatSlot('s-limit', t + 61_000), null);
  releaseChatSlot('s-limit');
});

test('follow-up suggestions accept JSON, fenced JSON and plain lines', () => {
  assert.deepEqual(parseSuggestions('["a","b","c","d"]'), ['a', 'b', 'c']);
  assert.deepEqual(parseSuggestions('```json\n["变量是什么？"]\n```'), ['变量是什么？']);
  assert.deepEqual(parseSuggestions('1. 第一条\n2. 第二条'), ['第一条', '第二条']);
});

const sseResponse = () => {
  const res = { events: [], headers: {}, writableEnded: false };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.write = (chunk) => { res.events.push(JSON.parse(String(chunk).replace(/^data: /, ''))); };
  res.end = () => { res.writableEnded = true; };
  res.on = () => {};
  res.status = () => res;
  res.json = () => res;
  return res;
};

test('students cannot use the assistant when their class has it turned off (checked on the server)', async () => {
  const original = roster.contextClass;
  roster.contextClass = async () => ({ allowAiUsage: false });
  try {
    const res = sseResponse();
    await chatController.sendMessage({ method: 'POST', body: { content: '你好' }, user: { id: 's-off', role: 'student' } }, res);
    assert.deepEqual(res.events, [{ type: 'error', message: 'AI 助手暂未启用', reason: 'disabled' }]);
    assert.equal(res.writableEnded, true);
  } finally { roster.contextClass = original; }
});

test('empty and overlong questions are rejected as SSE error events', async () => {
  const empty = sseResponse();
  await chatController.sendMessage({ method: 'GET', query: { content: '   ' }, user: { id: 's1', role: 'student' } }, empty);
  assert.equal(empty.events[0].message, '请输入问题');
  const long = sseResponse();
  await chatController.sendMessage({ method: 'GET', query: { content: 'x'.repeat(1001) }, user: { id: 's1', role: 'student' } }, long);
  assert.equal(long.events[0].type, 'error');
});

test('Base URL tolerates a trailing slash or a pasted /chat/completions endpoint', () => {
  const base = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
  assert.equal(normalizeBaseUrl(` ${base}/ `), base);
  assert.equal(normalizeBaseUrl(`${base}/chat/completions`), base);
  assert.equal(normalizeBaseUrl(`${base}/chat/completions/`), base);
});
