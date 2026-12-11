const test = require('node:test');
const assert = require('node:assert/strict');
const { helpStats, median } = require('./helpStats');

const t0 = new Date('2026-12-10T09:00:00');
const at = sec => new Date(t0.getTime() + sec * 1000);

test('median ignores missing values', () => {
  assert.equal(median([]), null);
  assert.equal(median([5, null, 1, 3]), 3);
  assert.equal(median([1, 2, 3, 4]), 3);
});

test('help stats: outcomes, offer acceptance, wait time, points per helper and distribution', () => {
  const roster = new Map([
    ['a', { name: '甲', seat: 'A1' }],
    ['b', { name: '乙', seat: 'B1' }],
    ['c', { name: '丙', seat: 'C1' }],
    ['d', { name: '丁', seat: 'D1' }]
  ]);
  const requests = [
    // 同学 b 帮 a：拒绝一次、超时一次后被接单，60 秒后接单，120 秒后结束，发 60 分
    { student: 'a', status: 'resolved', helper: 'b', createdAt: t0, acceptedAt: at(60), closedAt: at(180), tag: '自动填充',
      offers: [{ helper: 'c', result: 'declined' }, { helper: 'd', result: 'timeout' }, { helper: 'b', result: 'accepted' }],
      reward: { state: 'awarded', points: 60 } },
    // 老师辅导
    { student: 'a', status: 'resolved', takenAt: at(30), createdAt: t0, closedAt: at(100), tag: '自动填充', offers: [], reward: { state: 'none' } },
    // 超次数、自己撤销
    { student: 'a', status: 'cancelled', overLimit: true, createdAt: t0, offers: [], reward: { state: 'none' } },
    // b 帮 c，对方没提交，作废
    { student: 'c', status: 'resolved', helper: 'b', createdAt: new Date('2026-12-11T10:00:00'), acceptedAt: new Date('2026-12-11T10:00:20'),
      closedAt: new Date('2026-12-11T10:01:00'), tag: '缩进', offers: [{ helper: 'b', result: 'accepted' }],
      reward: { state: 'void', points: 50, reason: '对方举手后没有提交' } },
    { student: 'd', status: 'expired', createdAt: t0, offers: [], reward: { state: 'none' } }
  ];
  const s = helpStats(requests, roster);
  assert.equal(s.summary.total, 5);
  assert.equal(s.summary.byPeer, 2);
  assert.equal(s.summary.byTeacher, 1);
  assert.equal(s.summary.self, 1);
  assert.equal(s.summary.expired, 1);
  assert.equal(s.summary.overLimit, 1);
  assert.equal(s.summary.offers, 4);
  assert.equal(s.summary.accepted, 2);
  assert.equal(s.summary.awarded, 60);
  assert.equal(s.summary.voidCount, 1);
  assert.equal(s.summary.waitMedianSec, 30, 'median of 60, 30, 20');
  assert.equal(s.summary.helpMedianSec, 80, 'median of 120 and 40');
  assert.deepEqual(s.daily, [{ day: '2026-12-10', count: 4 }, { day: '2026-12-11', count: 1 }]);
  const b = s.students.find(x => x.id === 'b');
  assert.deepEqual([b.helped, b.points], [2, 60]);
  const a = s.students.find(x => x.id === 'a');
  assert.deepEqual([a.raised, a.overLimit], [3, 1]);
  assert.equal(s.students.find(x => x.id === 'c').declined, 1);
  assert.equal(s.students.find(x => x.id === 'd').timeout, 1);
  assert.equal(s.students[0].id, 'b', 'sorted by points');
  assert.deepEqual(s.points.map(p => p.count), [3, 0, 1, 0, 0, 0]);
  assert.equal(s.helperCount, 1);
  assert.deepEqual(s.tags[0], { tag: '自动填充', count: 2 });
  assert.deepEqual(s.voidReasons, [{ reason: '对方举手后没有提交', count: 1 }]);
});
