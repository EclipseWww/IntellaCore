const test = require('node:test');
const assert = require('node:assert/strict');
const { partPercents, bestPercents, dailyMaps, sumMap, summaryOf } = require('./examResults');

const L = '64b000000000000000000001';
const op = (key, score) => ({ kind: 'operation', key, label: `操作题 ${key}`, score, maxScore: 30 });

test('each operation and typing question is its own item; choice/judgement together is one quiz item', () => {
  const results = [
    { lesson: L, activityId: 'a', score: 0, maxScore: 0, parts: [
      op('q1', 30), op('q2', 6), { kind: 'objective', key: '', score: 20, maxScore: 20 },
      { kind: 'typing', key: 'q5', score: 0, maxScore: 10 }, { kind: 'typing', key: 'q6', score: 10, maxScore: 10 }
    ] },
    { lesson: L, activityId: 'a', score: 0, maxScore: 0, parts: [
      op('q1', 15), op('q2', 27), { kind: 'objective', key: '', score: 10, maxScore: 20 },
      { kind: 'typing', key: 'q5', score: 6, maxScore: 10 }, { kind: 'typing', key: 'q6', score: 0, maxScore: 10 }
    ] }
  ];
  const maps = dailyMaps(results);
  assert.deepEqual(maps.operation, { [`${L}_a_exam:operation:q1`]: 10, [`${L}_a_exam:operation:q2`]: 9 });
  assert.deepEqual(Object.values(maps.quiz), [10]);
  assert.deepEqual(Object.values(maps.typing).sort(), [10, 6].sort());
  assert.equal(sumMap(maps.operation) + sumMap(maps.quiz) + sumMap(maps.typing), 45);
  const best = bestPercents(results);
  assert.deepEqual(Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.percent])),
    { 'operation:q1': 100, 'operation:q2': 90, objective: 100, 'typing:q5': 60, 'typing:q6': 100 });
  assert.equal(best['operation:q2'].label, '操作题 q2');
});

test('two operation questions: at most 20 daily points (200 points)', () => {
  const maps = dailyMaps([{ lesson: L, activityId: 'a', parts: [op('q1', 30), op('q2', 30)] }]);
  assert.equal(sumMap(maps.operation), 20);
  const best = bestPercents([{ parts: [op('q1', 30), op('q2', 30)] }]);
  assert.equal(Object.values(best).reduce((a, b) => a + b.percent, 0), 200);
});

test('a result without parts counts as one operation question; zero-point parts are ignored', () => {
  assert.deepEqual(partPercents({ score: 8, maxScore: 10 }), { operation: { kind: 'operation', label: '操作题', percent: 80 } });
  assert.deepEqual(partPercents({ score: 8, maxScore: 10, parts: [{ kind: 'typing', score: 0, maxScore: 0 }] }), {});
});

test('summaryOf picks the best total', () => {
  const s = summaryOf([
    { score: 60, maxScore: 100, submittedAt: new Date('2026-12-01') },
    { score: 45, maxScore: 50, submittedAt: new Date('2026-12-02') }
  ]);
  assert.equal(s.percent, 90);
  assert.equal(s.count, 2);
  assert.equal(summaryOf([]), null);
});

test('summaryOf: partial manual entry counts the whole paper, items combine their best attempts', () => {
  const q = (key, score) => ({ kind: 'operation', key, score, maxScore: 50 });
  const partial = summaryOf([{ score: 43, maxScore: 100, parts: [q('q1', 43)], manual: true, submittedAt: new Date('2026-12-15') }]);
  assert.equal(partial.percent, 43);
  assert.equal(partial.maxScore, 100);
  const mixed = summaryOf([
    { score: 60, maxScore: 100, parts: [q('q1', 20), q('q2', 40)], submittedAt: new Date('2026-12-01') },
    { score: 43, maxScore: 100, parts: [q('q1', 43)], manual: true, submittedAt: new Date('2026-12-02') }
  ]);
  assert.equal(mixed.score, 83);
  assert.equal(mixed.percent, 83);
});

test('templateOf lists the latest submitted paper items, ignoring manual entries when possible', () => {
  const { templateOf } = require('./examResults');
  const older = { submittedAt: '2026-12-01', score: 0, maxScore: 0, parts: [op('q1', 30)] };
  const latest = { submittedAt: '2026-12-10', score: 0, maxScore: 0, parts: [op('q1', 30), { kind: 'objective', key: '', label: '', score: 10, maxScore: 20 }, { kind: 'typing', key: 'q5', label: '打字题 第1题', score: 5, maxScore: 10 }] };
  const manual = { manual: true, submittedAt: '2026-12-12', score: 0, maxScore: 0, parts: [op('m1', 10)] };
  assert.deepEqual(templateOf([older, manual, latest]), [
    { kind: 'operation', key: 'q1', label: '操作题 q1', maxScore: 30 },
    { kind: 'objective', key: '', label: '选择判断题', maxScore: 20 },
    { kind: 'typing', key: 'q5', label: '打字题 第1题', maxScore: 10 }
  ]);
  // 没有分项时整卷算一道操作题；没有记录时为空
  assert.deepEqual(templateOf([{ score: 40, maxScore: 50, parts: [] }]), [{ kind: 'operation', key: '', label: '操作题', maxScore: 50 }]);
  assert.deepEqual(templateOf([]), []);
});

test('manual entry and submissions combine per item, taking the better one', () => {
  const results = [
    { lesson: L, activityId: 'a', parts: [op('q1', 30), op('q2', 3)] },
    { lesson: L, activityId: 'a', manual: true, parts: [op('q2', 24)] }
  ];
  const best = bestPercents(results);
  assert.equal(best['operation:q1'].percent, 100);
  assert.equal(best['operation:q2'].percent, 80);
});
