const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// 用假的 User / Class 模型测试皮肤的归属规则
const ADMIN_CLASS = '665f1c2a9b1e8a0012345671';
const CLUB = '665f1c2a9b1e8a0012345672';
const users = {
  t1: { role: 'teacher', uiSkin: 'liquid-glass' },
  t2: { role: 'teacher' },
  s1: { role: 'student', classId: ADMIN_CLASS, sessionClassId: null },
  s2: { role: 'student', classId: ADMIN_CLASS, sessionClassId: CLUB },
};
// 行政班的负责教师 t2 没有设置；社团课的负责教师是 t1，共同执教的 t2 不影响
const classes = { [ADMIN_CLASS]: { teacher: users.t2 }, [CLUB]: { teacher: users.t1, coTeachers: [users.t2] } };
const query = value => ({ select() { return this; }, populate() { return this; }, lean: async () => value });
const fakes = {
  '../models/User': { findById: id => query(users[id] || null) },
  '../models/Class': { findById: id => query(classes[id] || null) },
};
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (fakes[request] && parent?.filename?.endsWith('uiSkin.js')) return fakes[request];
  return originalLoad.call(this, request, parent, ...rest);
};
const uiSkin = require('./uiSkin');
Module._load = originalLoad;

test('teacher uses own skin, default when unset', async () => {
  assert.equal(await uiSkin.skinForUser('t1'), 'liquid-glass');
  assert.equal(await uiSkin.skinForUser('t2'), 'default');
});

test('student follows the main teacher of the class they logged into', async () => {
  assert.equal(await uiSkin.skinForUser('s1'), 'default');
  assert.equal(await uiSkin.skinForUser('s2'), 'liquid-glass');
  assert.equal(await uiSkin.skinForClass(CLUB), 'liquid-glass');
  assert.equal(await uiSkin.skinForClass('not-an-id'), 'default');
  assert.equal(await uiSkin.skinForUser('missing'), 'default');
});
