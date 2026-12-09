const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function load({ docs = [], ntpResult = null } = {}) {
  const store = new Map(docs.map(d => [d.key, d]));
  let offset = 0;
  const mocks = {
    '../models/Setting': {
      find: async ({ key }) => [...store.values()].filter(d => key.$in.includes(d.key)),
      findOne: async ({ key }) => store.get(key) || null,
      findOneAndUpdate: async ({ key }, update) => { const doc = { key, ...update, updatedAt: new Date() }; store.set(key, doc); return doc; },
      deleteOne: async ({ key }) => { store.delete(key); }
    },
    '../utils/logger': { info() {}, warn() {}, error() {} },
    '../utils/siteBranding': require('../utils/siteBranding'),
    '../utils/clock': {
      SETTING_KEY: 'system.clockOffsetMs', MAX_OFFSET_MS: 366 * 24 * 3600 * 1000,
      setOffset: ms => { offset = ms; }, getOffset: () => offset, hostNow: () => 1_000_000
    },
    '../utils/ntp': { queryNetworkTime: async () => ntpResult },
    '../services/maintenanceTasks': {}
  };
  const context = { module: { exports: {} }, require: name => mocks[name] || (name.startsWith('../') ? {} : require(name)), __dirname, Date, console, Intl, Buffer };
  vm.runInNewContext(fs.readFileSync(require.resolve('./settingController'), 'utf8'), context);
  const call = async (fn, { key, role = 'admin', body = {} } = {}) => {
    const res = { code: 200, headers: {}, status(code) { this.code = code; return this; }, json(b) { this.body = b; }, set(h) { Object.assign(this.headers, h); return this; }, send(b) { this.body = b; }, end() {} };
    await context.module.exports[fn]({ params: { key }, body, user: { role } }, res);
    return res;
  };
  return { call, store, getOffset: () => offset };
}

test('only administrators change site name, school name and icon; empty restores default', async () => {
  const { call, store } = load();
  assert.equal((await call('updateSetting', { key: 'site.name', role: 'teacher', body: { value: 'x' } })).code, 403);
  assert.equal((await call('updateSetting', { key: 'site.name', body: { value: '  智慧课堂 ' } })).code, 200);
  assert.equal(store.get('site.name').value, '智慧课堂');
  assert.equal((await call('updateSetting', { key: 'site.icon', body: { value: 'data:text/html;base64,PGgxPg==' } })).code, 400);
  const png = `data:image/png;base64,${Buffer.from('png').toString('base64')}`;
  assert.equal((await call('updateSetting', { key: 'site.icon', body: { value: png } })).code, 200);

  const branding = (await call('getSiteBranding')).body;
  assert.equal(branding.siteName, '智慧课堂');
  assert.equal(branding.schoolName, '山东省青岛第三十九中学');
  assert.match(branding.iconUrl, /^\/api\/settings\/site-icon\?v=\d+$/);
  const icon = await call('getSiteIcon');
  assert.equal(icon.headers['Content-Type'], 'image/png');
  assert.equal(icon.body.toString(), 'png');

  await call('updateSetting', { key: 'site.name', body: { value: '' } });
  assert.equal(store.has('site.name'), false);
  assert.equal((await call('getSiteBranding')).body.siteName, '信息科技学习平台');
  // 时间偏移只能通过校对接口修改
  assert.equal((await call('updateSetting', { key: 'system.clockOffsetMs', body: { value: 5 } })).code, 400);
});

test('system time calibrates from network or reference time and can be reset', async () => {
  const { call, store, getOffset } = load({ ntpResult: { server: 'ntp', offsetMs: 120_000 } });
  assert.equal((await call('calibrateSystemTime', { body: { source: 'network' } })).body.offsetMs, 120_000);
  assert.equal(store.get('system.clockOffsetMs').value, 120_000);

  assert.equal((await call('calibrateSystemTime', { body: { source: 'reference', time: 1_000_000 - 30_000 } })).body.offsetMs, -30_000);
  assert.equal(getOffset(), -30_000);
  // 不到 1 秒的偏差视为准确
  assert.equal((await call('calibrateSystemTime', { body: { source: 'reference', time: 1_000_500 } })).body.offsetMs, 0);
  assert.equal(store.has('system.clockOffsetMs'), false);

  assert.equal((await call('calibrateSystemTime', { body: { source: 'reference', time: 'x' } })).code, 400);
  assert.equal((await call('calibrateSystemTime', { body: { source: 'bogus' } })).code, 400);
  await call('calibrateSystemTime', { body: { source: 'reference', time: 2_000_000 } });
  await call('calibrateSystemTime', { body: { source: 'reset' } });
  assert.equal(getOffset(), 0);
});

test('network check reports unreachable servers', async () => {
  const { call } = load();
  assert.equal((await call('checkNetworkTime')).code, 502);
  assert.equal((await call('calibrateSystemTime', { body: { source: 'network' } })).code, 502);
});
