const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize } = require('./pointMastery');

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
