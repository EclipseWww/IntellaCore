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


test('skin settings: controller passes the user and body to the service and maps its errors', async () => {
  const calls = [];
  const mocks = {
    '../services/uiSkin': {
      prefsForUser: async (id, role) => ({ value: 'liquid-glass', palette: 'default', owned: [], price: role === 'student' ? 200 : 0 }),
      savePrefs: async (user, body) => {
        calls.push([user.role, body]);
        if (body.palette === 'violet') throw Object.assign(new Error('积分不足，换配色需要 200 积分'), { status: 400 });
        if (body.value === 'boom') throw new Error('db down');
        return { value: body.value || 'liquid-glass', palette: body.palette || 'default', owned: [], price: 0 };
      },
    },
    '../utils/logger': { info() {}, warn() {}, error() {} },
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => mocks[name] || (name.startsWith('../') ? {} : require(name)), __dirname, Date, console };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  const c = context.module.exports;
  const call = async (fn, role, { body } = {}) => {
    const res = { code: 200, status(code) { this.code = code; return this; }, json(b) { this.body = b; } };
    await c[fn]({ params: {}, body: body || {}, user: { _id: 'u-' + role, role } }, res);
    return res;
  };
  assert.equal((await call('updateMySkin', 'teacher', { body: { value: 'default' } })).code, 200);
  const poor = await call('updateMySkin', 'student', { body: { palette: 'violet' } });
  assert.equal(poor.code, 400);
  assert.match(poor.body.message, /积分不足/);
  assert.equal((await call('updateMySkin', 'admin', { body: { value: 'boom' } })).code, 500);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['teacher', { value: 'default' }], ['student', { palette: 'violet' }], ['admin', { value: 'boom' }]]);
  assert.equal((await call('getMySkin', 'student')).body.price, 200);
});
