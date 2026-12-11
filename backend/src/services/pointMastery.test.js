const test = require('node:test');
const assert = require('node:assert/strict');
const SkillMastery = require('../models/SkillMastery');
const PointMastery = require('../models/PointMastery');
const { summarize, recordSkills, recordAttempt } = require('./pointMastery');

test('summarize: pass rate per point (hardest first) and each student\'s passed / lost points and asked tags', () => {
  const rows = [
    { student: 'a', point: '插入图表', passed: true, lostCount: 1 },
    { student: 'b', point: '插入图表', passed: false, lostCount: 3 },
    { student: 'a', point: '合并居中', passed: true, lostCount: 0 },
    { student: 'b', point: '合并居中', passed: true, lostCount: 0 }
  ];
  const roster = new Map([['a', { name: '甲', seat: 'A1' }], ['b', { name: '乙', seat: 'A2' }], ['c', { name: '丙', seat: 'B1' }]]);
  const asked = [{ student: 'b', tag: '图表' }, { student: 'b', tag: '图表' }, { student: 'b', tag: '' }];
  const out = summarize(rows, roster, asked);
  assert.deepEqual(out.points.map(p => [p.point, p.rate, p.passed, p.tried]), [['插入图表', 50, 1, 2], ['合并居中', 100, 2, 2]]);
  const b = out.students.find(s => s.id === 'b');
  assert.deepEqual(b.passed, ['合并居中']);
  assert.deepEqual(b.lost, ['插入图表']);
  assert.deepEqual(b.asked, [{ tag: '图表', count: 2 }]);
  const c = out.students.find(s => s.id === 'c');
  assert.deepEqual([c.passed, c.lost], [[], []], 'never graded');
});

test('recordSkills writes knowledge points to SkillMastery (passed once stays passed), not PointMastery', async (t) => {
  const calls = [];
  t.mock.method(SkillMastery, 'bulkWrite', async ops => { calls.push(ops); });
  const pointWrite = t.mock.method(PointMastery, 'bulkWrite', async () => {});
  const at = new Date('2026-12-11T02:00:00Z');
  await recordSkills({ classId: 'c1', student: 's1', paper: ' 图表练习 ', passed: ['合并单元格'], lost: ['填充颜色', '合并单元格'], at });
  assert.equal(pointWrite.mock.callCount(), 0);
  assert.equal(calls.length, 1);
  const ops = calls[0].map(o => o.updateOne);
  assert.deepEqual(ops.map(o => o.filter.skill), ['合并单元格', '合并单元格', '填充颜色']);
  assert.equal(ops[0].filter.paper, '图表练习');
  assert.deepEqual(ops[0].update.$set, { passed: true, passedAt: at, lastAt: at });
  assert.deepEqual(ops[2].update.$inc, { lostCount: 1 });
  assert.equal(ops[2].upsert, true);

  await recordSkills({ classId: 'c1', student: 's1', paper: '', passed: ['图表'] });
  assert.equal(calls.length, 1, 'no paper -> nothing recorded');
});

test('recordAttempt still records detailed scoring points to PointMastery', async (t) => {
  const write = t.mock.method(PointMastery, 'bulkWrite', async () => {});
  await recordAttempt({ classId: 'c1', student: 's1', paper: '图表练习', passed: ['合并单元格A2:E2'] });
  assert.equal(write.mock.callCount(), 1);
  assert.equal(write.mock.calls[0].arguments[0][0].updateOne.filter.point, '合并单元格A2:E2');
});
