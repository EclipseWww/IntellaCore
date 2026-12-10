const test = require('node:test');
const assert = require('node:assert/strict');

// 先替换大模型调用，再加载控制器
const ai = require('../config/ai');
let lastCall = null;
ai.generateAIResponse = async (messages, onData, options) => {
  lastCall = { messages, options };
  onData('<html>');
  onData('ok</html>');
  onData(null);
};

const AiTool = require('../models/AiTool');
const AiToolUsage = require('../models/AiToolUsage');
const roster = require('../services/classRoster');
const aiTool = require('./aiToolController');

const { normalizeMessages, containsApiKey } = aiTool._test;
const TOOL_ID = '64b000000000000000000001';

const sseResponse = () => {
  const res = { events: [], headers: {}, writableEnded: false };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.write = chunk => { res.events.push(JSON.parse(String(chunk).replace(/^data: /, ''))); };
  res.end = () => { res.writableEnded = true; };
  return res;
};

// 模拟数据库：一个发布给 c1 班、每天 2 次的工具
function stubDb({ used = 0, aiEnabled = true, published = true } = {}) {
  const originals = { findOne: AiTool.findOne, count: AiToolUsage.countDocuments, create: AiToolUsage.create, ids: roster.classIdsOfStudent, ctx: roster.contextClass };
  const created = [];
  AiTool.findOne = filter => ({
    select() { return this; },
    lean: async () => (published && (!filter.classes || filter.classes.$in.map(String).includes('c1'))
      ? { _id: TOOL_ID, title: 't', maxTokens: 1000, dailyLimit: 2, classes: ['c1'] } : null)
  });
  AiToolUsage.countDocuments = async () => used;
  AiToolUsage.create = async doc => { created.push(doc); return doc; };
  roster.classIdsOfStudent = async () => ['c1'];
  roster.contextClass = async () => ({ allowAiUsage: aiEnabled });
  const restore = () => {
    AiTool.findOne = originals.findOne; AiToolUsage.countDocuments = originals.count; AiToolUsage.create = originals.create;
    roster.classIdsOfStudent = originals.ids; roster.contextClass = originals.ctx;
  };
  return { created, restore };
}

const student = { id: 's1', role: 'student' };
const body = { messages: [{ role: 'system', content: '美化网页' }, { role: 'user', content: '<p>hi</p>' }], max_tokens: 99999, temperature: 0.3 };

test('a student streams a reply through the tool; max_tokens is capped by the tool setting and usage is recorded', async () => {
  const db = stubDb();
  try {
    const res = sseResponse();
    await aiTool.chat({ params: { id: TOOL_ID }, body, user: student }, res);
    assert.deepEqual(res.events.map(e => e.type), ['chunk', 'chunk', 'done']);
    assert.equal(res.events[2].content, '<html>ok</html>');
    assert.equal(lastCall.options.maxTokens, 1000);
    assert.equal(lastCall.options.temperature, 0.3);
    assert.equal(db.created[0].status, 'ok');
    assert.equal(db.created[0].outputChars, '<html>ok</html>'.length);
  } finally { db.restore(); }
});

test('the daily limit, the class AI switch and publishing are enforced on the server', async () => {
  for (const [opts, reason] of [[{ used: 2 }, 'daily_limit'], [{ aiEnabled: false }, 'disabled'], [{ published: false }, 'not_found']]) {
    const db = stubDb(opts);
    try {
      const res = sseResponse();
      await aiTool.chat({ params: { id: TOOL_ID }, body, user: student }, res);
      assert.equal(res.events.length, 1);
      assert.equal(res.events[0].reason, reason);
      assert.equal(db.created.length, 0);
    } finally { db.restore(); }
  }
});

test('messages follow the OpenAI chat format; text parts are joined and bad roles rejected', () => {
  assert.equal(normalizeMessages([]).error, '没有要发送的内容');
  assert.equal(normalizeMessages([{ role: 'tool', content: 'x' }]).error, '消息格式不正确');
  assert.equal(normalizeMessages([{ role: 'system', content: 'x' }]).error, '没有要发送的内容');
  const ok = normalizeMessages([{ role: 'user', content: [{ type: 'text', text: 'a' }, { type: 'image_url' }, { type: 'text', text: 'b' }] }]);
  assert.deepEqual(ok.value, [{ role: 'user', content: 'a\nb' }]);
});

test('hard-coded API keys in uploaded pages are detected', () => {
  assert.equal(containsApiKey('<input value="sk-0000000000000000example0000000000">'), true);
  assert.equal(containsApiKey('<script>IntellaAI.chat([])</script>'), false);
});
