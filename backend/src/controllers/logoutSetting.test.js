const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const bcrypt = require('bcryptjs');

test('only administrator can save empty or short logout passwords; responses hide hashes', async () => {
  let stored;
  const mocks = {
    '../models/Setting': { findOneAndUpdate: async (query, update) => (stored = { ...query, ...update }) },
    '../utils/logger': { info() {}, error() {} },
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => {
    if (mocks[name]) return mocks[name];
    if (name.startsWith('../')) return {};
    return require(name);
  }, __dirname, Date, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  async function save(value, role = 'admin') {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await context.module.exports.updateSetting({ params: { key: 'studentLogoutPassword' }, body: { value }, user: { role } }, res);
    return res;
  }
  for (const password of ['', 'a', 'short']) {
    const res = await save(password);
    assert.equal(res.code, 200);
    assert.equal(await bcrypt.compare(password, stored.value), true);
    assert.equal(res.body.value, undefined);
    assert.equal(res.body.configured, true);
  }
  assert.equal((await save('', 'teacher')).code, 403);
  assert.equal((await save(null)).code, 400);
  assert.equal((await save('a'.repeat(73))).code, 400);
});

test('AI service settings (API key) are readable and writable only by administrators', async () => {
  const docs = [{ key: 'ai.apiKey', value: 'sk-secret' }, { key: 'ai.model', value: 'm' }, { key: 'reviewEnabled', value: true }, { key: 'rag.enabled', value: true }];
  let writes = 0;
  const mocks = {
    '../models/Setting': {
      find: async () => docs,
      findOne: async ({ key }) => docs.find(d => d.key === key) || null,
      findOneAndUpdate: async (query, update) => { writes++; return { ...query, ...update }; }
    },
    '../utils/logger': { info() {}, warn() {}, error() {} },
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => mocks[name] || (name.startsWith('../') ? {} : require(name)), __dirname, Date, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  const c = context.module.exports;
  const call = async (fn, key, role, body) => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(b) { this.body = b; } };
    await c[fn]({ params: { key }, body: body || {}, user: { role } }, res);
    return res;
  };
  for (const role of ['student', 'teacher']) {
    assert.equal((await call('getSetting', 'ai.apiKey', role)).code, 403);
    assert.equal((await call('updateSetting', 'ai.apiKey', role, { value: 'x' })).code, 403);
    const all = await call('getAllSettings', undefined, role);
    assert.deepEqual(all.body.map(s => s.key), ['reviewEnabled', 'rag.enabled']);
    assert.equal((await call('getSetting', 'reviewEnabled', role)).code, 200);
  }
  assert.equal(writes, 0);
  assert.equal((await call('getSetting', 'ai.apiKey', 'admin')).body.value, 'sk-secret');
  assert.equal((await call('getAllSettings', undefined, 'admin')).body.length, 4);
});

test('only administrators can change teacher upload file types; values are validated', async () => {
  let stored = null;
  const mocks = {
    '../models/Setting': { findOneAndUpdate: async (query, update) => (stored = { ...query, ...update }) },
    '../utils/logger': { info() {}, warn() {}, error() {} },
    '../utils/resourceFileTypes': require('../utils/resourceFileTypes'),
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => mocks[name] || (name.startsWith('../') ? {} : require(name)), __dirname, Date, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  async function save(value, role = 'admin') {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await context.module.exports.updateSetting({ params: { key: 'resource.allowedExtensions' }, body: { value }, user: { role } }, res);
    return res;
  }
  assert.equal((await save(['.pdf', '.exe'], 'teacher')).code, 403);
  assert.equal(stored, null);
  const blocked = await save(['.pdf', 'exe']);
  assert.equal(blocked.code, 400);
  assert.match(blocked.body.message, /\.exe/);
  assert.equal(stored, null);
  assert.equal((await save(['PDF', 'html'])).code, 200);
  assert.deepEqual([...stored.value], ['.pdf', '.html']);
});

test('teacher skin defaults to default, only administrator can change it to a known skin', async () => {
  let stored = null;
  const mocks = {
    '../models/Setting': {
      findOne: async () => stored,
      findOneAndUpdate: async (query, update) => (stored = { ...query, ...update })
    },
    '../utils/logger': { info() {}, warn() {}, error() {} },
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => mocks[name] || (name.startsWith('../') ? {} : require(name)), __dirname, Date, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  const c = context.module.exports;
  const call = async (fn, role, body) => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(b) { this.body = b; } };
    await c[fn]({ params: { key: 'ui.teacherSkin' }, body: body || {}, user: { role } }, res);
    return res;
  };
  const initial = await call('getSetting', 'teacher');
  assert.equal(initial.code, 200);
  assert.equal(initial.body.value, 'default');
  assert.equal((await call('updateSetting', 'teacher', { value: 'liquid-glass' })).code, 403);
  assert.equal(stored, null);
  assert.equal((await call('updateSetting', 'admin', { value: 'neon' })).code, 400);
  assert.equal((await call('updateSetting', 'admin', { value: 'liquid-glass' })).code, 200);
  assert.equal((await call('getSetting', 'teacher')).body.value, 'liquid-glass');
});
