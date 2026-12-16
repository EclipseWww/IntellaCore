const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// 用假的 User 模型测试：每个人用自己的皮肤，没有选过的用默认皮肤
const users = {
  t1: { role: 'teacher', uiSkin: 'default', uiPalettes: { default: 'sky', 'liquid-glass': '#3B6FD6', neon: 'pink', 'liquid-glass2': 'x' } },
  t2: { role: 'teacher' },
  s1: { role: 'student', uiSkin: 'default' },
  s2: { role: 'student', uiSkin: 'neon' },
};
const query = value => ({ select() { return this; }, lean: async () => value });
const fakes = { '../models/User': { findById: id => query(users[id] || null) } };
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (fakes[request] && parent?.filename?.endsWith('uiSkin.js')) return fakes[request];
  return originalLoad.call(this, request, parent, ...rest);
};
const uiSkin = require('./uiSkin');
Module._load = originalLoad;

test('everyone uses their own skin; unset or unknown falls back to liquid glass', async () => {
  assert.equal(await uiSkin.skinForUser('t1'), 'default');
  assert.equal(await uiSkin.skinForUser('s1'), 'default');
  assert.equal(await uiSkin.skinForUser('t2'), 'liquid-glass');
  assert.equal(await uiSkin.skinForUser('s2'), 'liquid-glass');
  assert.equal(await uiSkin.skinForUser('missing'), 'liquid-glass');
});

test('palettes: per skin, only known skins and valid values (preset name or #rrggbb, lower case)', async () => {
  assert.deepEqual(await uiSkin.prefsForUser('t1'), { value: 'default', palettes: { default: 'sky', 'liquid-glass': '#3b6fd6' } });
  assert.deepEqual(await uiSkin.prefsForUser('t2'), { value: 'liquid-glass', palettes: {} });
  assert.deepEqual(uiSkin.cleanPalettes(new Map([['default', 'warm-orange'], ['default2', 'sky']])), { default: 'warm-orange' });
  assert.equal(uiSkin.normalizePalette('#ABCDEF'), '#abcdef');
  for (const bad of ['#abc', 'red; color: x', '#12345g', '', 'a'.repeat(30), 3]) assert.equal(uiSkin.normalizePalette(bad), null);
});
