const { test } = require('node:test');
const assert = require('node:assert/strict');
const examsys = require('./examsysController');

const { matchStudent, identityKeys, identityKeyOf, ipCache } = examsys._test;

test('identityKeys prioritizes studentNumber, then name+ip, name, ip', () => {
  assert.deepEqual(
    identityKeys({ studentNumber: 'E001', name: '张 三', ip: '::ffff:10.0.0.5' }),
    ['num:E001', 'nameip:张三|10.0.0.5', 'name:张三', 'ip:10.0.0.5']
  );
  assert.equal(identityKeyOf({ name: '李四', ip: '10.0.0.6' }), 'nameip:李四|10.0.0.6');
});

test('matchStudent matches by manual binding, unique name, username, and IP fallback', async () => {
  const students = new Map([
    ['u1', { name: '张三', seat: 'A1', username: '20240101' }],
    ['u2', { name: '王五', seat: 'A2', username: '20240102' }],
    ['u3', { name: '王五', seat: 'A3', username: '20240103' }]
  ]);

  // 1. 唯一姓名直接匹配
  const byName = await matchStudent({ name: '张 三', studentNumber: 'E999', ip: '10.0.0.10' }, 'c1', students);
  assert.equal(byName.uid, 'u1');
  assert.equal(byName.matchBy, 'name');

  // 2. 手动关联优先于姓名/考号
  const bindings = new Map([['num:E999', 'u2']]);
  const manual = await matchStudent({ name: '张三', studentNumber: 'E999', ip: '10.0.0.10' }, 'c1', students, bindings);
  assert.equal(manual.uid, 'u2');
  assert.equal(manual.matchBy, 'manual');

  // 3. 姓名对不上但考号与平台用户名一致
  const byUsername = await matchStudent({ name: '别名', studentNumber: '20240101', ip: '' }, 'c1', students);
  assert.equal(byUsername.uid, 'u1');
  assert.equal(byUsername.matchBy, 'username');

  // 4. 重名通过缓存的登录 IP 消歧
  ipCache.set('c1', {
    at: Date.now(),
    value: new Map([
      ['10.0.0.2', ['u2']],
      ['10.0.0.3', ['u3']]
    ])
  });
  const byIp = await matchStudent({ name: '王五', studentNumber: 'E003', ip: '::ffff:10.0.0.3' }, 'c1', students);
  assert.equal(byIp.uid, 'u3');
  assert.equal(byIp.matchBy, 'ip');

  // 5. 都对不上返回 null
  const miss = await matchStudent({ name: '王五', studentNumber: 'E004', ip: '10.0.0.99' }, 'c1', students);
  assert.equal(miss.uid, null);
  assert.equal(miss.matchBy, null);
  ipCache.delete('c1');
});

test('考试系统密钥只有管理员可以查看、生成和删除', async () => {
  const res = () => {
    const r = { statusCode: 200, body: null };
    r.status = code => { r.statusCode = code; return r; };
    r.json = body => { r.body = body; return r; };
    return r;
  };
  for (const handler of [examsys.adminKeys, examsys.adminCreateKey, examsys.adminDeleteKey]) {
    const r = res();
    await handler({ user: { _id: 't1', role: 'teacher' }, params: { roomId: 'r1' } }, r);
    assert.equal(r.statusCode, 403);
    assert.equal(r.body.success, false);
  }
  const bad = res();
  await examsys.adminCreateKey({ user: { _id: 'a1', role: 'admin' }, params: { roomId: 'not-an-id' } }, bad);
  assert.equal(bad.statusCode, 400);
});

// ===== 机房密钥 =====
const ExamLinkModel = require('../models/ExamLink');
const ClassModel = require('../models/Class');
const RoomModel = require('../models/ClassroomLayout');
const dispatchSvc = require('../services/helpDispatch');

const ROOM = '507f1f77bcf86cd7994391a1';
const OTHER_ROOM = '507f1f77bcf86cd7994391a2';
const chain = value => ({ select: () => chain(value), sort: () => chain(value), populate: () => chain(value), lean: async () => value });

async function withStubs(stubs, fn) {
  const saved = stubs.map(([obj, name]) => [obj, name, obj[name]]);
  for (const [obj, name, impl] of stubs) obj[name] = impl;
  try { return await fn(); } finally { for (const [obj, name, impl] of saved) obj[name] = impl; }
}

test('机房密钥：认证得到机房，不需要教师', async () => {
  await withStubs([
    [ExamLinkModel, 'findOne', () => chain({ _id: 'L1', room: ROOM, lastUsedAt: new Date() })],
    [RoomModel, 'findById', () => chain({ _id: ROOM, name: '一号机房' })]
  ], async () => {
    const req = { get: () => 'icx_x' };
    let called = false;
    await examsys.keyAuth(req, { status: () => ({ json: () => {} }) }, () => { called = true; });
    assert.equal(called, true);
    assert.deepEqual(req.examLink, { _id: 'L1', room: ROOM, roomName: '一号机房' });
  });
});

test('机房密钥：先用选了这个机房、正在上课的班级，哪位老师的都可以', async () => {
  const { liveClasses, pickClass, canUseClass } = examsys._test;
  const link = { _id: 'L1', room: ROOM };
  const live = [
    { _id: 'c1', teacher: 't9', selectedClassroomLayout: ROOM },
    { _id: 'c2', teacher: 't2', selectedClassroomLayout: OTHER_ROOM },
    { _id: 'c3', teacher: 't3' }
  ];
  await withStubs([[ClassModel, 'find', () => chain(live)]], async () => {
    const { classes, mode } = await liveClasses(link);
    assert.equal(mode, 'room');
    assert.deepEqual(classes.map(c => c._id), ['c1']);
    // 还没有考生登录也能确定班级
    assert.equal((await pickClass(link, [])).cls._id, 'c1');
  });
  assert.equal(canUseClass(link, { selectedClassroomLayout: ROOM, isInClass: false }), true);
  assert.equal(canUseClass(link, { selectedClassroomLayout: OTHER_ROOM, isInClass: false }), false);
});

test('机房密钥：没有班级选这个机房时，用没选机房的班级（只有一个时直接用）', async () => {
  const { pickClass } = examsys._test;
  const link = { _id: 'L1', room: ROOM };
  const live = [{ _id: 'c2', teacher: 't2', selectedClassroomLayout: OTHER_ROOM }, { _id: 'c3', teacher: 't3' }];
  const rosters = { c3: new Map([['u2', { name: '李四' }]]), c4: new Map([['u3', { name: '王五' }]]) };
  await withStubs([
    [ClassModel, 'find', () => chain(live)],
    [dispatchSvc, 'rosterOf', async id => rosters[id] || new Map()]
  ], async () => {
    assert.equal((await pickClass(link, [])).cls._id, 'c3');
    // 两个没选机房的班在上课：按考生姓名对，对不上时说明原因
    live.push({ _id: 'c4', teacher: 't4' });
    assert.equal((await pickClass(link, [{ name: '王 五' }])).cls._id, 'c4');
    const miss = await pickClass(link, []);
    assert.equal(miss.cls, null);
    assert.match(miss.message, /2 个班同时在上课，还不能确定/);
  });
});

test('机房密钥：上课的班级都选了其他机房时，考生姓名对上一半以上才用，否则提示改选机房', async () => {
  const { pickClass } = examsys._test;
  const link = { _id: 'L1', room: ROOM };
  const live = [
    { _id: 'c2', teacher: 't2', grade: 2024, name: 1, selectedClassroomLayout: OTHER_ROOM },
    { _id: 'c5', teacher: 't5', grade: 2024, name: 2, selectedClassroomLayout: OTHER_ROOM }
  ];
  const rosters = { c2: new Map([['u1', { name: '张三' }], ['u2', { name: '李四' }]]), c5: new Map() };
  await withStubs([
    [ClassModel, 'find', () => chain(live)],
    [RoomModel, 'find', () => chain([{ _id: OTHER_ROOM, name: '二号机房' }])],
    [dispatchSvc, 'rosterOf', async id => rosters[id]]
  ], async () => {
    assert.equal((await pickClass(link, [{ name: '张三' }, { name: '李四' }, { name: '王五' }])).cls._id, 'c2');
    const miss = await pickClass(link, [{ name: '张三' }, { name: '王五' }, { name: '赵六' }]);
    assert.equal(miss.cls, null);
    assert.match(miss.message, /2 个班同时在上课，都不在本机房：2024级1班（二号机房）/);
  });
});

test('全校只有一个班在上课时直接用它，不看选的机房', async () => {
  const { pickClass } = examsys._test;
  await withStubs([[ClassModel, 'find', () => chain([{ _id: 'c2', teacher: 't2', selectedClassroomLayout: OTHER_ROOM }])]], async () => {
    assert.equal((await pickClass({ _id: 'L1', room: ROOM }, [])).cls._id, 'c2');
  });
  await withStubs([[ClassModel, 'find', () => chain([])]], async () => {
    const none = await pickClass({ _id: 'L1', room: ROOM }, []);
    assert.equal(none.cls, null);
    assert.equal(none.message, '平台上没有正在上课的班级');
  });
});

test('下课后：找下课 20 分钟内的班级记交卷成绩，同样先用这个机房的班', async () => {
  const { pickClass } = examsys._test;
  const SessionModel = require('../models/LessonSession');
  const link = { _id: 'L1', room: ROOM };
  let sessionQuery = null;
  let classQuery = null;
  const ended = [{ _id: 'c1', teacher: 't1', selectedClassroomLayout: OTHER_ROOM }, { _id: 'c2', teacher: 't2', selectedClassroomLayout: ROOM }];
  await withStubs([
    [SessionModel, 'find', q => { sessionQuery = q; return chain([{ class: 'c1', endedAt: new Date() }, { class: 'c2', endedAt: new Date() }]); }],
    [ClassModel, 'find', q => { classQuery = q; return chain(ended); }]
  ], async () => {
    assert.equal((await pickClass(link, [{ name: '张三' }], { ended: true })).cls._id, 'c2');
  });
  assert.equal(sessionQuery.status, 'completed');
  const since = sessionQuery.$or[0].endedAt.$gte.getTime();
  assert.ok(Math.abs(Date.now() - 20 * 60 * 1000 - since) < 5000);
  assert.deepEqual(classQuery._id.$in, ['c1', 'c2']);
  assert.deepEqual(classQuery.isInClass, { $ne: true });
  await withStubs([[SessionModel, 'find', () => chain([])]], async () => {
    assert.equal((await pickClass(link, [], { ended: true })).cls, null);
  });
});

test('管理员页面“当前联动”：候考、考试中、找不到班级都显示，1 分钟内没同步不显示', async () => {
  const { linkStatus, activeSessions } = examsys._test;
  const UserModel = require('../models/User');
  linkStatus.set('L1', { at: Date.now(), state: 'lobby', classLabel: '2024级1班', teacher: 't1', matchedCount: 0, totalCount: 0 });
  linkStatus.set('L2', { at: Date.now(), state: 'none', message: '平台上没有正在上课的班级' });
  linkStatus.set('L3', { at: Date.now() - 120e3, state: 'exam', classLabel: '2024级2班' });
  await withStubs([[UserModel, 'find', () => chain([{ _id: 't1', name: '王老师' }])]], async () => {
    const map = await activeSessions(['L1', 'L2', 'L3', 'L4']);
    assert.equal(map.get('L1').state, 'lobby');
    assert.equal(map.get('L1').teacherName, '王老师');
    assert.equal(map.get('L2').message, '平台上没有正在上课的班级');
    assert.equal(map.has('L3'), false);
    assert.equal(map.has('L4'), false);
  });
  linkStatus.clear();
});
