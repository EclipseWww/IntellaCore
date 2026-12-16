const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// 假的 User、Achievement：只实现 uiSkin.js 用到的查询和更新
let users;
let points;
const reset = () => {
  users = {
    t1: { uiSkin: 'default', uiPalette: '#3B6FD6' },
    t2: {},
    s1: { uiSkin: 'neon' },
    s2: { uiPalette: 'sky', uiOwnedPalettes: ['sky'] },
  };
  points = { s1: { totalPoints: 450, pointTransactions: [] }, s2: { totalPoints: 100, pointTransactions: [] } };
};
const query = value => ({ select() { return this; }, lean: async () => (value ? JSON.parse(JSON.stringify(value)) : null) });
const fakeUser = {
  findById: id => query(users[id]),
  async updateOne(filter, update) {
    const u = users[filter._id];
    if (!u) return { modifiedCount: 0 };
    if (filter.uiOwnedPalettes?.$ne && (u.uiOwnedPalettes || []).includes(filter.uiOwnedPalettes.$ne)) return { modifiedCount: 0 };
    if (update.$set) Object.assign(u, update.$set);
    if (update.$push) u.uiOwnedPalettes = [...(u.uiOwnedPalettes || []), ...update.$push.uiOwnedPalettes.$each];
    if (update.$inc) for (const [k, v] of Object.entries(update.$inc)) u[k] = (u[k] || 0) + v;
    if (update.$pull) u.uiOwnedPalettes = (u.uiOwnedPalettes || []).filter(p => p !== update.$pull.uiOwnedPalettes);
    return { modifiedCount: 1 };
  },
};
const fakeAchievement = {
  async updateOne(filter, pipeline) {
    const a = points[filter.studentId];
    if (!a || a.totalPoints < filter.totalPoints.$gte) return { modifiedCount: 0 };
    const tx = pipeline[0].$set.pointTransactions.$slice[0].$concatArrays[0].$literal[0];
    a.totalPoints += tx.amount;
    a.pointTransactions.unshift(tx);
    return { modifiedCount: 1 };
  },
};
const fakes = { '../models/User': fakeUser, '../models/Achievement': fakeAchievement };
const originalLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (fakes[request] && parent?.filename?.endsWith('uiSkin.js')) return fakes[request];
  return originalLoad.call(this, request, parent, ...rest);
};
const uiSkin = require('./uiSkin');
Module._load = originalLoad;

const student = id => ({ _id: id, role: 'student' });
const teacher = id => ({ _id: id, role: 'teacher' });
const rejects = (promise, pattern) => assert.rejects(promise, err => err.status === 400 && pattern.test(err.message));

test('prefs: own skin and palette, unknown falls back; only students pay', async () => {
  reset();
  assert.equal(await uiSkin.skinForUser('t1'), 'default');
  assert.equal(await uiSkin.skinForUser('s1'), 'liquid-glass');
  assert.deepEqual(await uiSkin.prefsForUser('t1', 'teacher'), { value: 'default', palette: '#3b6fd6', owned: [], price: 0 });
  assert.deepEqual(await uiSkin.prefsForUser('s1', 'student'), { value: 'liquid-glass', palette: 'default', owned: [], price: 200 });
  assert.equal(uiSkin.normalizePalette('#ABCDEF'), '#abcdef');
  for (const bad of ['#abc', 'red; color: x', '#12345g', '', 'a'.repeat(30), 3]) assert.equal(uiSkin.normalizePalette(bad), null);
});

test('changing the appearance is free; teachers change palettes for free', async () => {
  reset();
  await uiSkin.savePrefs(student('s1'), { value: 'default' });
  assert.equal(users.s1.uiSkin, 'default');
  const t = await uiSkin.savePrefs(teacher('t2'), { palette: 'rose' });
  assert.equal(t.palette, 'rose');
  assert.equal(points.s1.totalPoints, 450);
  await rejects(uiSkin.savePrefs(student('s1'), { value: 'neon' }), /皮肤/);
  await rejects(uiSkin.savePrefs(student('s1'), { palette: 'url(x)' }), /配色/);
  await rejects(uiSkin.savePrefs(student('s1'), {}), /没有/);
});

test('students pay 200 once per new palette; default, current and owned palettes are free', async () => {
  reset();
  let p = await uiSkin.savePrefs(student('s1'), { palette: 'rose' });
  assert.equal(points.s1.totalPoints, 250);
  assert.deepEqual(p.owned, ['rose']);
  assert.equal(points.s1.pointTransactions[0].type, 'ui_palette');
  await uiSkin.savePrefs(student('s1'), { palette: 'rose' }); // 当前配色
  await uiSkin.savePrefs(student('s1'), { palette: 'default' }); // 默认
  await uiSkin.savePrefs(student('s1'), { palette: 'rose' }); // 买过的
  assert.equal(points.s1.totalPoints, 250);
  p = await uiSkin.savePrefs(student('s1'), { palette: '#C2410C' });
  assert.equal(points.s1.totalPoints, 50);
  assert.deepEqual(p.owned, ['rose', '#c2410c']);
  assert.equal(p.palette, '#c2410c');
});

test('not enough points: nothing is charged, saved or marked as owned', async () => {
  reset();
  await rejects(uiSkin.savePrefs(student('s2'), { palette: 'violet' }), /积分不足/);
  assert.equal(points.s2.totalPoints, 100);
  assert.equal(users.s2.uiPalette, 'sky');
  assert.deepEqual(users.s2.uiOwnedPalettes, ['sky']);
  await uiSkin.savePrefs(student('s2'), { palette: 'sky' }); // 已拥有的仍可换
  // 没有积分账户的学生
  users.s3 = {};
  await rejects(uiSkin.savePrefs(student('s3'), { palette: 'violet' }), /积分不足/);
  assert.deepEqual(users.s3.uiOwnedPalettes, []);
});

test('spending is recorded for statistics; fixed-palette appearances reject palette changes', async () => {
  reset();
  await uiSkin.savePrefs(student('s1'), { palette: 'rose' });
  await uiSkin.savePrefs(student('s1'), { palette: 'default' });
  await uiSkin.savePrefs(student('s1'), { palette: 'rose' }); // 买过的不再计
  assert.equal(users.s1.uiPaletteSpent, 200);
  await uiSkin.savePrefs(student('s1'), { value: 'pixel' });
  await rejects(uiSkin.savePrefs(student('s1'), { palette: 'sky' }), /不能换配色/);
  await rejects(uiSkin.savePrefs(teacher('t1'), { value: 'ink', palette: 'sky' }), /不能换配色/);
  await uiSkin.savePrefs(student('s1'), { palette: 'rose' }); // 保持原配色不算更换
  await uiSkin.savePrefs(student('s1'), { value: 'clay', palette: 'sky' });
  assert.equal(users.s1.uiPalette, 'sky');
  assert.equal(points.s1.totalPoints, 50);
});
