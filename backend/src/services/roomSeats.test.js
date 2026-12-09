const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { load } = require('../testing/reviewTestSupport');

const id = n => String(n).padStart(24, '0');
const CLASS = id(100);
const ROOM = id(200);

/** 内存里的学生、成员与机房，模拟 roomSeats 用到的查询 */
function setup({ students = [], members = [], rooms = [], classDoc = { _id: CLASS, type: 'admin', selectedClassroomLayout: ROOM } } = {}) {
  const query = result => ({ select: () => query(result), lean: async () => result, limit: () => query(result), then: (r, j) => Promise.resolve(result).then(r, j) });
  const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => {
    if (v && typeof v === 'object' && '$ne' in v) return String(doc[k]) !== String(v.$ne);
    if (v && typeof v === 'object' && '$in' in v) return v.$in.map(String).includes(String(doc[k]));
    if (v && typeof v === 'object' && '$nin' in v) return !v.$nin.includes(doc[k] ?? null);
    return String(doc[k]) === String(v);
  });
  const key = { User: '_id', ClassMembership: 'student' };
  const model = (list, name) => ({
    findById: x => query(list.find(d => String(d._id) === String(x)) || null),
    findOne: f => query(list.find(d => matches(d, f)) || null),
    find: f => ({ distinct: async field => list.filter(d => matches(d, f)).map(d => d[field || key[name]]) }),
    updateMany: async (f, u) => {
      list.filter(d => matches(d, f)).forEach(d => {
        Object.assign(d, u.$set || {});
        Object.keys(u.$unset || {}).forEach(k => delete d[k]);
      });
    },
    updateOne: async (f, u) => {
      const d = list.find(x => matches(x, f));
      if (d) Object.assign(d, u.$set || {});
      if (d) Object.keys(u.$unset || {}).forEach(k => delete d[k]);
    }
  });
  const pushed = [];
  const service = load(require.resolve('./roomSeats'), {
    mongoose,
    '../models/ClassroomLayout': {
      findById: x => query(rooms.find(r => String(r._id) === String(x)) || null),
      find: f => query(f && f._id ? rooms.filter(r => String(r._id) !== String(f._id.$ne) && r.seats.some(s => f['seats.ip'].$in.includes(s.ip))) : rooms),
      updateOne: async (f, u) => { pushed.push(u.$push.seats); return { modifiedCount: 1 }; }
    },
    '../models/Class': { findById: () => query(classDoc) },
    '../models/User': model(students, 'User'),
    '../models/ClassMembership': model(members, 'ClassMembership'),
    '../utils/className': require('../utils/className')
  });
  return { service, students, members, pushed };
}

const confirmed = seats => seats.map(s => ({ status: 'confirmed', ...s }));
const room = (seats, extra = {}) => ({ _id: ROOM, name: '一号机房', rows: 6, cols: 8, seats: confirmed(seats), ...extra });

test('座位号写法与座位图一致：列字母 + 行号', () => {
  const { service } = setup();
  assert.equal(service.seatLabel(0, 1), 'B1');
  assert.equal(service.seatLabel(4, 0), 'A5');
  assert.deepEqual({ ...service.parseSeatLabel('C3') }, { row: 2, col: 2 });
  assert.equal(service.parseSeatLabel('3C'), null);
});

test('整理座位 IP 表：去掉空 IP 和超出范围的座位，拒绝重复和错误格式', () => {
  const { service } = setup();
  const ok = service.normalizeSeats([
    { row: 0, col: 0, ip: ' 10.0.0.1 ' },
    { row: 0, col: 1, ip: '' },
    { row: 9, col: 0, ip: '10.0.0.9' }
  ], 6, 8);
  assert.equal(ok.seats.length, 1);
  const { index, ip, row, col, status } = ok.seats[0];
  assert.deepEqual({ index, ip, row, col, status }, { index: 0, ip: '10.0.0.1', row: 0, col: 0, status: 'pending' });
  assert.equal(service.normalizeSeats([{ row: 0, col: 0, ip: '10.0.0.1', status: 'confirmed' }], 6, 8).seats[0].status, 'confirmed');
  assert.match(service.normalizeSeats([{ row: 0, col: 0, ip: '10.0.0.1' }, { row: 0, col: 1, ip: '10.0.0.1' }], 6, 8).error, /不止一个座位/);
  assert.match(service.normalizeSeats([{ row: 0, col: 0, ip: '10.0.0.1' }, { row: 0, col: 0, ip: '10.0.0.2' }], 6, 8).error, /不止一个 IP/);
  assert.match(service.normalizeSeats([{ row: 0, col: 0, ip: '10.0.0.300' }], 6, 8).error, /格式不正确/);
});

test('同意换电脑后按新电脑的座位移动学生，并清空座位上的同班同学', async () => {
  const students = [
    { _id: id(1), classId: CLASS, role: 'student', seatNumber: 'A1' },
    { _id: id(2), classId: CLASS, role: 'student', seatNumber: 'B1' }
  ];
  const { service } = setup({ students, rooms: [room([{ row: 0, col: 1, ip: '10.0.0.2' }])] });
  const moved = await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2');
  assert.equal(moved.seat, 'B1');
  assert.equal(moved.from, 'A1');
  assert.equal(moved.cleared.length, 1);
  assert.equal(students[0].seatNumber, 'B1');
  assert.equal(students[1].seatNumber, undefined);
});

test('两人互换电脑：依次同意后两人都在新座位上', async () => {
  const students = [
    { _id: id(1), classId: CLASS, role: 'student', seatNumber: 'A1' },
    { _id: id(2), classId: CLASS, role: 'student', seatNumber: 'B1' }
  ];
  const seats = [{ row: 0, col: 0, ip: '10.0.0.1' }, { row: 0, col: 1, ip: '10.0.0.2' }];
  const { service } = setup({ students, rooms: [room(seats)] });
  await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2');
  await service.moveToSeatOfIp(id(2), CLASS, '10.0.0.1');
  assert.equal(students[0].seatNumber, 'B1');
  assert.equal(students[1].seatNumber, 'A1');
});

test('教学班的座位记在成员记录里，不动行政班座位', async () => {
  const students = [{ _id: id(1), classId: id(300), role: 'student', seatNumber: 'D4' }];
  const members = [
    { class: CLASS, student: id(1), seatNumber: null },
    { class: CLASS, student: id(2), seatNumber: 'C2' }
  ];
  const { service } = setup({
    students, members,
    rooms: [room([{ row: 1, col: 2, ip: '10.0.0.5' }])],
    classDoc: { _id: CLASS, type: 'elective', selectedClassroomLayout: ROOM }
  });
  const moved = await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.5');
  assert.equal(moved.seat, 'C2');
  assert.equal(members[0].seatNumber, 'C2');
  assert.equal(members[1].seatNumber, null);
  assert.equal(students[0].seatNumber, 'D4');
});

test('已在该座位、原座位没有确认电脑、或班级没有机房时不移动', async () => {
  const students = [{ _id: id(1), classId: CLASS, role: 'student', seatNumber: 'B1' }];
  const seats = [{ row: 0, col: 1, ip: '10.0.0.2' }];
  const { service } = setup({ students, rooms: [room(seats)] });
  assert.equal(await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2'), null);

  // 原座位还没有确认电脑（如机房没导 IP 表）：无法判断学生在不在座位上
  const noTable = setup({ students: [{ _id: id(1), classId: CLASS, role: 'student', seatNumber: 'C1' }], rooms: [room(seats)] });
  assert.equal(await noTable.service.moveToSeatOfIp(id(1), CLASS, '10.0.0.99'), null);
  assert.equal(noTable.students[0].seatNumber, 'C1');

  // 班级没选机房、全校有两个机房：不知道是哪个机房
  const two = setup({
    students,
    rooms: [room(seats), room([], { _id: id(201), name: '二号机房' })],
    classDoc: { _id: CLASS, type: 'admin', selectedClassroomLayout: null }
  });
  assert.equal(await two.service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2'), null);
});

test('班级没选机房且全校只有一个机房时用这个机房', async () => {
  const students = [{ _id: id(1), classId: CLASS, role: 'student' }];
  const { service } = setup({
    students,
    rooms: [room([{ row: 2, col: 0, ip: '10.0.0.7' }])],
    classDoc: { _id: CLASS, type: 'admin', selectedClassroomLayout: null }
  });
  const moved = await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.7');
  assert.equal(moved.seat, 'A3');
  assert.equal(students[0].seatNumber, 'A3');
});

test('待确认的记录不用于自动调座位', async () => {
  const students = [{ _id: id(1), classId: CLASS, role: 'student', seatNumber: 'A1' }];
  const { service } = setup({ students, rooms: [room([{ row: 0, col: 1, ip: '10.0.0.2', status: 'pending' }])] });
  assert.equal(await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2'), null);
  assert.equal(students[0].seatNumber, 'A1');
});

test('学生不能选已确认为另一台电脑的座位', async () => {
  const { service } = setup({ rooms: [room([{ row: 0, col: 1, ip: '10.0.0.2' }, { row: 0, col: 2, ip: '10.0.0.3', status: 'pending' }])] });
  assert.match(await service.checkStudentSeat(CLASS, '10.0.0.9', 'B1'), /另一台电脑/);
  assert.equal(await service.checkStudentSeat(CLASS, '10.0.0.2', 'B1'), null);
  // 待确认的座位仍然可以选
  assert.equal(await service.checkStudentSeat(CLASS, '10.0.0.9', 'C1'), null);
});

test('登记窗口按学生座位推断电脑座位：人数足够且一致才算可靠，冲突和已确认的电脑另行处理', async () => {
  const query = result => ({ select: () => query(result), populate: () => query(result), lean: async () => result });
  const login = ip => [{ ip, classId: CLASS, timestamp: new Date() }];
  const students = [
    // 10.0.0.1：3 人都坐 A1 → 可靠
    ...['甲', '乙', '丙'].map((name, i) => ({ _id: id(10 + i), name, classId: CLASS, seatNumber: 'A1', loginHistory: login('10.0.0.1') })),
    // 10.0.0.2：A2、A2、B2 → 2/3 不到 70%
    ...['A2', 'A2', 'B2'].map((seat, i) => ({ _id: id(20 + i), name: `丁${i}`, classId: CLASS, seatNumber: seat, loginHistory: login('10.0.0.2') })),
    // 10.0.0.3：只有 1 人 → 太少
    { _id: id(30), name: '戊', classId: CLASS, seatNumber: 'C1', loginHistory: login('10.0.0.3') },
    // 10.0.0.4：推断 B1，但 B1 已确认是 10.0.0.9
    ...[0, 1].map(i => ({ _id: id(40 + i), name: `己${i}`, classId: CLASS, seatNumber: 'B1', loginHistory: login('10.0.0.4') })),
    // 10.0.0.9：已确认的电脑，不在打开登记页的电脑里 → 不列出
    ...[0, 1].map(i => ({ _id: id(50 + i), name: `庚${i}`, classId: CLASS, seatNumber: 'B1', loginHistory: login('10.0.0.9') }))
  ];
  const layout = room([{ row: 0, col: 1, ip: '10.0.0.9' }]);
  const service = load(require.resolve('./roomSeats'), {
    mongoose,
    '../models/ClassroomLayout': { findById: () => query(layout), countDocuments: async () => 1, find: () => query([]) },
    '../models/Class': { find: () => query([{ _id: CLASS, type: 'admin', grade: 2024, name: '3' }]) },
    '../models/User': { find: () => query(students) },
    '../models/ClassMembership': {},
    '../utils/className': require('../utils/className')
  });
  const rows = await service.computerCandidates(ROOM, ['10.0.0.5']);
  const byIp = Object.fromEntries(rows.map(r => [r.ip, r]));
  assert.equal(JSON.stringify(rows.map(r => r.ip)), JSON.stringify(['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4', '10.0.0.5']));
  assert.equal(byIp['10.0.0.1'].reliable, true);
  assert.equal(byIp['10.0.0.1'].suggestedSeat, 'A1');
  assert.equal(byIp['10.0.0.1'].agree, 3);
  assert.match(byIp['10.0.0.2'].problem, /不一致/);
  assert.match(byIp['10.0.0.3'].problem, /太少/);
  assert.match(byIp['10.0.0.4'].problem, /另一台电脑/);
  assert.equal(byIp['10.0.0.5'].online, true);
  assert.match(byIp['10.0.0.5'].problem, /没有学生座位/);
});

test('用机房外的电脑登录：原座位已确认是另一台电脑时清空座位', async () => {
  const students = [{ _id: id(1), classId: CLASS, role: 'student', seatNumber: 'B1' }];
  const { service } = setup({ students, rooms: [room([{ row: 0, col: 1, ip: '10.0.0.2' }])] });
  const moved = await service.moveToSeatOfIp(id(1), CLASS, '192.168.5.20');
  assert.equal(moved.seat, null);
  assert.equal(moved.from, 'B1');
  assert.equal(students[0].seatNumber, undefined);
  // 回到原来的电脑：回到原座位
  const back = await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2');
  assert.equal(back.seat, 'B1');
  assert.equal(students[0].seatNumber, 'B1');
});

test('教学班学生用机房外的电脑登录：清空成员记录里的座位', async () => {
  const members = [{ class: CLASS, student: id(1), seatNumber: 'B1' }];
  const { service } = setup({
    members,
    rooms: [room([{ row: 0, col: 1, ip: '10.0.0.2' }])],
    classDoc: { _id: CLASS, type: 'elective', selectedClassroomLayout: ROOM }
  });
  const moved = await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.99');
  assert.equal(moved.seat, null);
  assert.equal(members[0].seatNumber, null);
});

test('能否选座：这台电脑在别的机房或没有可选的座位时不用选', async () => {
  const seats = [{ row: 0, col: 0, ip: '10.0.0.1' }, { row: 0, col: 1, ip: '10.0.0.2' }];
  const small = { rows: 1, cols: 2 };
  // 两个座位都确认了电脑：没有可选的座位
  assert.equal(await setup({ rooms: [room(seats, small)] }).service.canPickSeat(CLASS, '10.0.0.9'), false);
  // 还有空座位：可以选
  assert.equal(await setup({ rooms: [room(seats.slice(0, 1), small)] }).service.canPickSeat(CLASS, '10.0.0.9'), true);
  // 剩下的座位有同班同学：没有可选的座位
  const seated = [{ _id: id(2), classId: CLASS, role: 'student', seatNumber: 'B1' }];
  assert.equal(await setup({ students: seated, rooms: [room(seats.slice(0, 1), small)] }).service.canPickSeat(CLASS, '10.0.0.9'), false);
  // 教学班看成员记录里的座位
  const elective = { _id: CLASS, type: 'elective', selectedClassroomLayout: ROOM };
  const members = [{ class: CLASS, student: id(2), seatNumber: 'B1' }];
  assert.equal(await setup({ members, students: seated, rooms: [room(seats.slice(0, 1), small)], classDoc: elective }).service.canPickSeat(CLASS, '10.0.0.9'), false);
  assert.equal(await setup({ students: seated, rooms: [room(seats.slice(0, 1), small)], classDoc: elective }).service.canPickSeat(CLASS, '10.0.0.9'), true);
  // 这台电脑登记在别的机房
  const other = room([{ row: 0, col: 0, ip: '10.0.0.9' }], { _id: id(201), name: '二号机房' });
  assert.equal(await setup({ rooms: [room([]), other] }).service.canPickSeat(CLASS, '10.0.0.9'), false);
  // 班级没有机房：照旧选座
  const none = setup({ rooms: [room([]), other], classDoc: { _id: CLASS, type: 'admin', selectedClassroomLayout: null } });
  assert.equal(await none.service.canPickSeat(CLASS, '10.0.0.9'), true);
});

test('学生选座页只拿到已确认电脑的座位号', () => {
  const { service } = setup();
  const r = room([{ row: 0, col: 1, ip: '10.0.0.2' }, { row: 1, col: 0, ip: '10.0.0.3', status: 'pending' }, { row: 9, col: 0, ip: '10.0.0.4' }]);
  assert.deepEqual([...service.computerSeatLabels(r)], ['B1']);
});
