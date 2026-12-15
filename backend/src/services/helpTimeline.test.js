const test = require('node:test');
const assert = require('node:assert/strict');
const { ev, timelineOf } = require('./helpTimeline');

const t = min => new Date(Date.UTC(2026, 11, 16, 1, min));
const roster = new Map([['s1', { name: '张同学', seat: 'A1' }], ['h1', { name: '王同学', seat: 'B2' }], ['h2', { name: '李同学', seat: 'C1' }]]);

test('ev drops empty fields and defaults to the system', () => {
  assert.deepEqual(ev('expired', { at: t(1), reason: '下课自动关闭', name: '' }), { at: t(1), type: 'expired', reason: '下课自动关闭', role: 'system' });
});

test('recorded events are sorted and names filled from the roster', () => {
  const r = {
    events: [
      ev('accepted', { at: t(3), role: 'helper', by: 'h1' }),
      ev('raised', { at: t(0), role: 'student', by: 's1' }),
      ev('offered', { at: t(1), by: 'h2', basis: 'done', points: 50 }),
      ev('timeout', { at: t(2), role: 'helper', by: 'h2' }),
      ev('unsolved', { at: t(5), role: 'student', by: 's1', helper: 'h1' })
    ]
  };
  const list = timelineOf(r, roster);
  assert.deepEqual(list.map(e => e.type), ['raised', 'offered', 'timeout', 'accepted', 'unsolved']);
  assert.deepEqual([list[0].name, list[0].seat], ['张同学', 'A1']);
  assert.equal(list[1].points, 50);
  assert.equal(list[4].helperName, '王同学');
});

test('old records without events are reconstructed from their fields', () => {
  const r = {
    student: 's1', studentName: '张同学', seat: 'A1', createdAt: t(0),
    offers: [
      { helper: 'h2', seat: 'C1', basis: 'done', points: 50, at: t(1), result: 'declined' },
      { helper: 'h1', seat: 'B2', basis: 'done', points: 55, at: t(2), result: 'accepted' }
    ],
    status: 'resolved', helper: 'h1', helperName: '王同学', helperSeat: 'B2',
    helperDoneAt: t(6), closedAt: t(7), closedBy: 'student',
    reward: { state: 'awarded', points: 55, at: t(9) }
  };
  const list = timelineOf(r, roster);
  assert.deepEqual(list.map(e => e.type), ['raised', 'declined', 'accepted', 'finished', 'resolved', 'reward_pending', 'reward_awarded']);
  assert.equal(list[1].name, '李同学');
  assert.equal(list[4].role, 'student');
  assert.equal(list[6].points, 55);
});

test('old cancelled-by-teacher records show the ban minutes', () => {
  const r = { student: 's1', createdAt: t(0), status: 'cancelled', closedAt: t(2), closedBy: 'teacher', banUntil: t(12) };
  const list = timelineOf(r, roster);
  assert.deepEqual(list.map(e => [e.type, e.role, e.minutes]), [['raised', 'student', 0], ['cancelled', 'teacher', 10]]);
});
