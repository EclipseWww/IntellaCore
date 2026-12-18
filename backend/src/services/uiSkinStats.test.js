const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const classes = [
  { _id: 'c1', grade: 2024, name: 1, type: 'admin' }, // 早期建的班没有 status 字段
  { _id: 'c2', grade: 2024, name: 2, type: 'admin', status: 'active' },
  { _id: 'c3', grade: 2021, name: 1, type: 'admin', status: 'archived' },
];
const students = [
  { classId: 'c1' }, // 全部默认
  { classId: 'c1', uiSkin: 'material', uiPalette: 'rose', uiOwnedPalettes: ['rose', '#C2410C'], uiSkinSpent: 400 },
  { classId: 'c1', uiSkin: 'pixel', uiPalette: 'sky', uiOwnedPalettes: ['sky'], uiSkinSpent: 200 }, // 像素固定配色
  { classId: 'c2', uiPalette: '#123abc', uiOwnedPalettes: ['#123abc'], uiSkinSpent: 200 },
  { classId: 'c2', uiSkin: 'neon', uiCustomUnlocked: true }, // 不认识的外观按默认
  { classId: 'c3', uiSkin: 'material' }, // 已归档的班不算
];
let lastUserFilter;
// 按 Mongo 的语义处理 status 条件：字段缺失也满足 $ne
const statusOk = (c, cond) => (cond === undefined ? true : typeof cond === 'string' ? c.status === cond : c.status !== cond.$ne);
const query = rows => ({ select() { return this; }, sort() { return this; }, lean: async () => rows });
const fakes = {
  '../models/Class': { find: f => query(classes.filter(c => (!f._id || c._id === f._id) && statusOk(c, f.status))) },
  '../models/User': { find: (f) => { lastUserFilter = f; return query(students.filter(u => f.classId.$in.includes(u.classId))); } },
};
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (fakes[request] && parent?.filename?.endsWith('uiSkinStats.js')) return fakes[request];
  return originalLoad.call(this, request, parent, ...rest);
};
const { skinStats } = require('./uiSkinStats');
Module._load = originalLoad;

test('counts appearances, effective palettes, buyers and spending, overall and per class', async () => {
  const s = await skinStats();
  assert.equal(lastUserFilter.role, 'student');
  assert.equal(s.price, 200);
  assert.deepEqual({ students: s.students, changed: s.changed, buyers: s.buyers, purchases: s.purchases, spent: s.spent, customUnlocked: s.customUnlocked },
    { students: 5, changed: 3, buyers: 3, purchases: 4, spent: 800, customUnlocked: 1 });
  const skin = v => s.skins.find(x => x.value === v).count;
  assert.equal(skin('liquid-glass'), 3);
  assert.equal(skin('material'), 1);
  assert.equal(skin('ink'), 0);
  assert.equal(s.skins[0].value, 'liquid-glass');
  assert.deepEqual(s.palettes, [{ value: 'default', count: 3 }, { value: 'rose', count: 1 }, { value: 'custom', count: 1 }]);
  assert.deepEqual(s.bought.find(b => b.value === 'custom'), { value: 'custom', count: 2 });
  assert.deepEqual(s.classes.map(c => [c.name, c.students, c.buyers, c.spent]), [['2024级1班', 3, 2, 600], ['2024级2班', 2, 1, 200]]);
});

test('one class only', async () => {
  const s = await skinStats({ classId: 'c2' });
  assert.equal(s.students, 2);
  assert.equal(s.classes.length, 1);
});
