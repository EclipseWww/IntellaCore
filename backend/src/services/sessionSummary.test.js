const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSummary, windowOf } = require('./sessionSummary');

const t0 = new Date('2026-12-10T09:00:00');
const min = m => new Date(t0.getTime() + m * 60000);

const students = [
  { _id: 's1', name: '甲', seatNumber: 'A1' },
  { _id: 's2', name: '乙', seatNumber: 'A2' },
  { _id: 's3', name: '丙', seatNumber: 'A3' }
];
const session = {
  startAt: t0, endAt: min(40), startedAt: min(-5), endedAt: min(35),
  attendanceTaken: true,
  attendance: [{ student: 's1', status: 'present' }, { student: 's2', status: 'late' }, { student: 's3', status: 'absent' }]
};

test('window uses actual start/end when present, planned otherwise', () => {
  assert.deepEqual(windowOf(session), { start: min(-5), end: min(35) });
  assert.deepEqual(windowOf({ startAt: t0, endAt: min(40) }), { start: t0, end: min(40) });
});

test('no lesson: lesson null and no activities; attendance still counted', () => {
  const s = buildSummary({ session: { ...session, attendance: [{ student: 's3', status: 'leave' }] }, students });
  assert.equal(s.lesson, null);
  assert.deepEqual(s.activities, []);
  assert.deepEqual(s.attendance, { present: 2, late: 0, absent: 0, leave: 1, taken: true });
  assert.deepEqual(s.help, { requests: 0, solved: 0, topSkills: [] });
  assert.deepEqual(s.points, { total: 0, students: 0 });
});

test('partial completion lists missing students; non-submission and unpublished activities skipped', () => {
  const lesson = {
    _id: 'L1', title: '表格计算',
    activities: [
      { _id: 'a1', title: '练习一', type: 'spreadsheet' },
      { _id: 'a2', title: '阅读', type: 'reading' },
      { _id: 'a3', title: '测验', type: 'quiz', isPublished: false },
      { _id: 'a4', title: '测验二', type: 'quiz' }
    ]
  };
  const progress = {
    s1: { a1: { done: true }, a4: { done: true } },
    s2: { a1: { done: false } }
  };
  const s = buildSummary({ session, lesson, students, progress });
  assert.deepEqual(s.lesson, { id: 'L1', title: '表格计算' });
  assert.deepEqual(s.attendance, { present: 1, late: 1, absent: 1, leave: 0, taken: true });
  assert.equal(s.activities.length, 2);
  const [a1, a4] = s.activities;
  assert.deepEqual({ id: a1.id, completed: a1.completed, total: a1.total }, { id: 'a1', completed: 1, total: 3 });
  assert.deepEqual(a1.missing, [{ _id: 's2', name: '乙', seatNumber: 'A2' }, { _id: 's3', name: '丙', seatNumber: 'A3' }]);
  assert.equal(a4.completed, 1);
  assert.deepEqual(a4.missing.map(m => m.name), ['乙', '丙']);
});

test('help requests and points outside the session window are not counted', () => {
  const helpRequests = [
    { createdAt: min(-10), status: 'resolved', skills: ['求和'] },           // 课前
    { createdAt: min(0), status: 'resolved', skills: ['求和', '排序'] },
    { createdAt: min(10), status: 'expired', skills: ['求和'] },
    { createdAt: min(20), status: 'resolved', skills: [], point: '图表' },
    { createdAt: min(30), status: 'cancelled', skills: ['筛选'] },
    { createdAt: min(36), status: 'resolved', skills: ['排序'] }            // 下课后
  ];
  const achievements = [
    { studentId: 's1', pointTransactions: [
      { amount: 50, type: 'peer_help', timestamp: min(5) },
      { amount: -20, type: 'shop_purchase', timestamp: min(6) },             // 花掉的不算
      { amount: 30, type: 'quiz_reward', timestamp: min(50) }                // 下课后
    ] },
    { studentId: 's2', pointTransactions: [{ amount: 10.5, type: 'task_completion', timestamp: min(1) }] },
    { studentId: 'other', pointTransactions: [{ amount: 99, type: 'task_completion', timestamp: min(1) }] }
  ];
  const s = buildSummary({ session, students, helpRequests, achievements });
  assert.equal(s.help.requests, 4);
  assert.equal(s.help.solved, 2);
  assert.deepEqual(s.help.topSkills, [{ skill: '求和', count: 2 }, { skill: '排序', count: 1 }, { skill: '筛选', count: 1 }]);
  assert.deepEqual(s.points, { total: 60.5, students: 2 });
});
