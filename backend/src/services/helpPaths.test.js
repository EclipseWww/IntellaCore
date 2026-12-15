const test = require('node:test');
const assert = require('node:assert/strict');
const { helpPaths } = require('./helpPaths');

const roster = new Map([
  ['a', { name: '甲', seat: 'A1' }],
  ['b', { name: '乙', seat: 'B1' }],
  ['c', { name: '丙', seat: 'C3' }],
  ['d', { name: '丁', seat: '' }]
]);

test('help paths: edges from helper seat to asker seat, per basis, with distance', () => {
  const requests = [
    {
      student: 'a', seat: 'A1', status: 'resolved', helper: 'b', helperSeat: 'B1', helperBasis: 'done',
      offers: [
        { helper: 'c', seat: 'C3', basis: 'done', result: 'declined' },
        { helper: 'b', seat: 'B1', basis: 'done', result: 'accepted' }
      ]
    },
    // 以前的记录：派单没有座位，用同学现在的座位
    { student: 'a', seat: 'A1', status: 'cancelled', offers: [{ helper: 'c', basis: 'grade', result: 'timeout' }] },
    // 老师辅导；派给没有座位的同学画不出路径
    { student: 'b', seat: 'B1', status: 'resolved', takenAt: new Date(), offers: [{ helper: 'd', basis: 'done', result: 'declined' }] },
    // 接单后没帮好、老师接手（withdrawn 不算）
    {
      student: 'c', seat: 'C3', status: 'teacher', takenAt: new Date(),
      offers: [{ helper: 'a', seat: 'A1', basis: 'point', result: 'accepted' }, { helper: 'a', seat: 'A1', basis: 'point', result: 'unsolved' }, { helper: 'b', seat: 'B1', basis: 'point', result: 'withdrawn' }]
    }
  ];
  const out = helpPaths(requests, roster, { name: '一号机房', rows: 4, cols: 3, seats: [{ row: 0, col: 0 }, { row: 2, col: 2 }] });

  assert.deepEqual(out.room, { name: '一号机房', rows: 4, cols: 3, desks: ['A1', 'C3'] });
  assert.equal(out.skipped, 1);
  const edge = (from, to, basis) => out.edges.find(e => e.from === from && e.to === to && e.basis === basis);
  assert.deepEqual(edge('B1', 'A1', 'done'), { from: 'B1', to: 'A1', basis: 'done', distance: 1, offered: 1, accepted: 1, declined: 0, timeout: 0, unsolved: 0, helped: 1 });
  assert.equal(edge('C3', 'A1', 'done').declined, 1);
  assert.equal(edge('C3', 'A1', 'done').distance, Math.hypot(2, 2));
  assert.equal(edge('C3', 'A1', 'grade').timeout, 1);
  assert.deepEqual([edge('A1', 'C3', 'point').accepted, edge('A1', 'C3', 'point').unsolved, edge('A1', 'C3', 'point').helped], [1, 1, 0]);
  assert.equal(out.edges.length, 4);

  const seat = label => out.seats.find(s => s.seat === label);
  assert.deepEqual(seat('A1'), { seat: 'A1', name: '甲', raised: 2, byPeer: 1, byTeacher: 0, unhelped: 1, helped: 0, declined: 0, timeout: 0 });
  assert.equal(seat('B1').helped, 1);
  assert.equal(seat('B1').byTeacher, 1);
  assert.deepEqual([seat('C3').declined, seat('C3').timeout], [1, 1]);
});

test('help paths: grid grows to fit seats when there is no room', () => {
  const out = helpPaths([{ student: 'x', seat: 'E6', studentName: '戊', status: 'open', offers: [] }], new Map(), null);
  assert.deepEqual(out.room, { name: '', rows: 6, cols: 5, desks: [] });
  assert.equal(out.seats[0].name, '戊');
});
