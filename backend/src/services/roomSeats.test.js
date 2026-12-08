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

test('电脑没有登记、已在该座位、或班级没有机房时不移动', async () => {
  const students = [{ _id: id(1), classId: CLASS, role: 'student', seatNumber: 'B1' }];
  const seats = [{ row: 0, col: 1, ip: '10.0.0.2' }];
  const { service } = setup({ students, rooms: [room(seats)] });
  assert.equal(await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.99'), null);
  assert.equal(await service.moveToSeatOfIp(id(1), CLASS, '10.0.0.2'), null);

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
