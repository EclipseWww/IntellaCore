const test = require('node:test');
const assert = require('node:assert/strict');
const { partPercents, bestPercents, dailyMaps, sumMap, summaryOf } = require('./examResults');

const L = '64b000000000000000000001';

test('each part counts like the platform activity it matches, best attempt, max 10', () => {
  const results = [
    { lesson: L, activityId: 'a', score: 50, maxScore: 100, parts: [
      { kind: 'operation', score: 30, maxScore: 60 }, { kind: 'objective', score: 20, maxScore: 20 }, { kind: 'typing', score: 0, maxScore: 20 }
    ] },
    { lesson: L, activityId: 'a', score: 70, maxScore: 100, parts: [
      { kind: 'operation', score: 54, maxScore: 60 }, { kind: 'objective', score: 10, maxScore: 20 }, { kind: 'typing', score: 6, maxScore: 20 }
    ] }
  ];
  const maps = dailyMaps(results);
  assert.deepEqual(Object.values(maps.operation), [9]);
  assert.deepEqual(Object.values(maps.quiz), [10]);
  assert.deepEqual(Object.values(maps.typing), [3]);
  assert.equal(sumMap(maps.operation) + sumMap(maps.quiz) + sumMap(maps.typing), 22);
  assert.deepEqual(bestPercents(results), { operation: 90, objective: 100, typing: 30 });
});

test('a result without parts counts as operation; zero-point parts are ignored', () => {
  assert.deepEqual(partPercents({ score: 8, maxScore: 10 }), { operation: 80 });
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
