/**
 * 机房座位与电脑 IP 的对应关系（机房全校共用，电脑 IP 固定）。
 *
 * 记录怎么来：
 * - 学生第一次登录选座位：记下“这台电脑在这个座位”，状态为待确认。
 * - 老师在座位图上调整在线学生的座位：按学生正在用的电脑改正待确认的记录。
 * - 升级时由各班原有的座位和登录 IP 生成待确认记录（只自动生成一次）。
 * - 老师在机房页直接填写：直接为已确认。
 *
 * 记录怎么用：只有老师确认过的记录才用于自动调座位——
 * 老师同意学生换电脑、学生还没有座位、或班级允许换 IP 时，按电脑把学生移到对应座位，
 * 座位上原来的同班同学座位被清空。已确认的记录不会被自动记录改动。
 *
 * 座位号写法与座位图一致：列字母 + 行号，如第 0 行第 1 列为 B1。
 * 班级用的机房：班级设置里选的机房；没选且全校只有一个机房时用这个机房。
 */
const mongoose = require('mongoose');
const ClassroomLayout = require('../models/ClassroomLayout');
const Class = require('../models/Class');
const User = require('../models/User');
const ClassMembership = require('../models/ClassMembership');
const logger = require('../utils/logger');

const SEAT_RE = /^([A-Z])([0-9]+)$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const SOURCES = ['student', 'teacher', 'legacy', 'manual'];

const toId = v => (v && typeof v === 'object' && v._id ? v._id : v);
const sameId = (a, b) => a != null && b != null && String(toId(a)) === String(toId(b));
const isConfirmed = seat => !!seat && seat.status === 'confirmed';

function seatLabel(row, col) {
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

function parseSeatLabel(label) {
  const m = SEAT_RE.exec(String(label || ''));
  if (!m) return null;
  return { row: Number(m[2]) - 1, col: m[1].charCodeAt(0) - 65 };
}

function normalizeIp(ip) {
  const value = String(ip || '').trim();
  return value.startsWith('::ffff:') ? value.substring(7) : value;
}

function isValidIp(ip) {
  const value = normalizeIp(ip);
  return IPV4_RE.test(value) || (value.includes(':') && /^[0-9a-fA-F:.]+$/.test(value));
}

const inRoom = (room, row, col) => !!room && row >= 0 && col >= 0 && row < room.rows && col < room.cols;

/** 这台电脑在机房里已确认的座位号（没有确认的记录返回 null）。用于自动调座位。 */
function seatOfIp(room, ip) {
  if (!room || !ip) return null;
  const seat = (room.seats || []).find(s => s.ip === normalizeIp(ip) && isConfirmed(s));
  return seat && inRoom(room, seat.row, seat.col) ? seatLabel(seat.row, seat.col) : null;
}

/**
 * 整理老师在机房页提交的座位记录：去掉空 IP 和超出行列范围的座位，检查格式和重复。
 * 每条记录保留状态（待确认 / 已确认）和来源。返回 { seats } 或 { error }。
 */
function normalizeSeats(rawSeats, rows, cols) {
  const seats = [];
  const ips = new Set();
  const cells = new Set();
  for (const raw of Array.isArray(rawSeats) ? rawSeats : []) {
    const ip = normalizeIp(raw && raw.ip);
    if (!ip) continue;
    const row = Number(raw.row);
    const col = Number(raw.col);
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) continue;
    if (row >= rows || col >= cols) continue;
    if (!isValidIp(ip)) return { error: `IP 地址格式不正确：${ip}` };
    if (ips.has(ip)) return { error: `IP ${ip} 登记了不止一个座位` };
    const cell = `${row},${col}`;
    if (cells.has(cell)) return { error: `座位 ${seatLabel(row, col)} 登记了不止一个 IP` };
    ips.add(ip);
    cells.add(cell);
    seats.push({
      index: row * cols + col,
      ip,
      row,
      col,
      status: raw.status === 'confirmed' ? 'confirmed' : 'pending',
      ...(SOURCES.includes(raw.source) && { source: raw.source }),
      ...(raw.note && { note: String(raw.note).slice(0, 100) }),
      updatedAt: raw.updatedAt ? new Date(raw.updatedAt) : new Date()
    });
  }
  return { seats };
}

/** 这些 IP 中已经登记在其他机房的（IP 固定，一台电脑只属于一个机房） */
async function ipsUsedByOtherRooms(roomId, ips) {
  if (!ips.length) return [];
  const others = await ClassroomLayout.find({ _id: { $ne: roomId }, 'seats.ip': { $in: ips } })
    .select('name seats.ip').lean();
  const wanted = new Set(ips);
  const used = [];
  for (const room of others) {
    for (const seat of room.seats || []) {
      if (wanted.has(seat.ip)) used.push({ ip: seat.ip, roomName: room.name });
    }
  }
  return used;
}

/** 班级用的机房（含座位记录）。班级没选机房且全校只有一个机房时用这个机房。 */
async function roomForClass(classOrId) {
  let cls = classOrId;
  if (!cls || cls.selectedClassroomLayout === undefined) {
    cls = await Class.findById(toId(classOrId)).select('selectedClassroomLayout').lean();
  }
  if (!cls) return null;
  if (cls.selectedClassroomLayout) {
    const room = await ClassroomLayout.findById(toId(cls.selectedClassroomLayout)).select('name rows cols seats').lean();
    if (room) return room;
  }
  const rooms = await ClassroomLayout.find({}).select('name rows cols seats').limit(2).lean();
  return rooms.length === 1 ? rooms[0] : null;
}

/** 学生在该班级的座位号（行政班记在 User，教学班记在成员记录） */
async function currentSeat(studentId, cls) {
  if (cls.type === 'elective') {
    const m = await ClassMembership.findOne({ class: cls._id, student: studentId }).select('seatNumber').lean();
    return m ? (m.seatNumber || null) : null;
  }
  const u = await User.findById(studentId).select('seatNumber').lean();
  return u ? (u.seatNumber || null) : null;
}

/**
 * 把学生的座位设为 seat；同班其他同学若占着这个座位，清空他们的座位。
 * 返回被清空座位的同学 ID。
 */
async function assignSeat(studentId, cls, seat) {
  const sid = new mongoose.Types.ObjectId(String(toId(studentId)));
  if (cls.type === 'elective') {
    const others = await ClassMembership.find({ class: cls._id, seatNumber: seat, student: { $ne: sid } }).distinct('student');
    if (others.length) {
      await ClassMembership.updateMany({ class: cls._id, seatNumber: seat, student: { $ne: sid } }, { $set: { seatNumber: null } });
    }
    await ClassMembership.updateOne({ class: cls._id, student: sid }, { $set: { seatNumber: seat } });
    return others;
  }
  const filter = { classId: cls._id, role: 'student', seatNumber: seat, _id: { $ne: sid } };
  const others = await User.find(filter).distinct('_id');
  if (others.length) await User.updateMany(filter, { $unset: { seatNumber: 1 } });
  await User.updateOne({ _id: sid }, { $set: { seatNumber: seat } });
  return others;
}

/**
 * 按这台电脑已确认的座位移动学生。没有确认的记录、或已经在这个座位上时不变。
 * 返回 { seat, from, cleared } 或 null。
 */
async function moveToSeatOfIp(studentId, classOrId, ip) {
  try {
    let cls = classOrId;
    if (!cls || cls.type === undefined || cls.selectedClassroomLayout === undefined) {
      cls = await Class.findById(toId(classOrId)).select('type selectedClassroomLayout').lean();
    }
    if (!cls) return null;
    const seat = seatOfIp(await roomForClass(cls), ip);
    if (!seat) return null;
    const from = await currentSeat(toId(studentId), cls);
    if (from === seat) return null;
    const cleared = await assignSeat(toId(studentId), cls, seat);
    logger.info('按电脑 IP 调整学生座位', { studentId: String(toId(studentId)), classId: String(cls._id), ip, from, seat, cleared: cleared.length });
    return { seat, from, cleared };
  } catch (error) {
    // 座位调整失败不影响登录和审批
    logger.warn('按电脑 IP 调整座位失败', { error: error.message });
    return null;
  }
}

/**
 * 学生自己选座位前检查：这个座位已确认是另一台电脑时不能选（学生不在这个座位上）。
 * 返回错误提示或 null。
 */
async function checkStudentSeat(classOrId, ip, seat) {
  try {
    const pos = parseSeatLabel(seat);
    const room = pos && await roomForClass(classOrId);
    if (!room) return null;
    const value = normalizeIp(ip);
    const taken = (room.seats || []).find(s => s.row === pos.row && s.col === pos.col && isConfirmed(s));
    if (taken && taken.ip !== value) return `${seat} 是另一台电脑的座位，请选择你现在坐的位置`;
    return null;
  } catch (error) {
    logger.warn('检查学生选座失败', { error: error.message });
    return null;
  }
}

/**
 * 记录“这台电脑在这个座位”（待确认）。
 * 已确认的座位和电脑不改动；这台电脑或这个座位原有的待确认记录被替换。
 */
async function recordSeat(classOrId, ip, seat, { source, note } = {}) {
  try {
    const pos = parseSeatLabel(seat);
    const value = normalizeIp(ip);
    if (!pos || !isValidIp(value)) return false;
    const room = await roomForClass(classOrId);
    if (!room || !inRoom(room, pos.row, pos.col)) return false;
    const seats = room.seats || [];
    const cellSeat = seats.find(s => s.row === pos.row && s.col === pos.col);
    if (cellSeat && cellSeat.ip === value) return false;
    if (isConfirmed(cellSeat) || seats.some(s => s.ip === value && isConfirmed(s))) return false;
    if ((await ipsUsedByOtherRooms(room._id, [value])).length) return false;

    // 去掉这台电脑、这个座位原有的待确认记录，再记下新的（$push 带条件，避免同时选座时重复）
    await ClassroomLayout.updateOne({ _id: room._id }, { $pull: { seats: { ip: value, status: { $ne: 'confirmed' } } } });
    await ClassroomLayout.updateOne({ _id: room._id }, { $pull: { seats: { row: pos.row, col: pos.col, status: { $ne: 'confirmed' } } } });
    const result = await ClassroomLayout.updateOne(
      {
        _id: room._id,
        'seats.ip': { $ne: value },
        seats: { $not: { $elemMatch: { row: pos.row, col: pos.col } } }
      },
      {
        $push: {
          seats: {
            index: pos.row * room.cols + pos.col, ip: value, row: pos.row, col: pos.col,
            status: 'pending', source, ...(note && { note }), updatedAt: new Date()
          }
        }
      }
    );
    if (result.modifiedCount) logger.info('记录电脑座位（待确认）', { roomId: String(room._id), ip: value, seat, source });
    return result.modifiedCount > 0;
  } catch (error) {
    logger.warn('记录电脑座位失败', { error: error.message });
    return false;
  }
}

/** 学生在该班级最近一次登录用的电脑 IP */
function lastIpInClass(user, cls) {
  const rec = (user.loginHistory || []).find(r => sameId(r.classId || user.classId, cls._id));
  return rec ? rec.ip : null;
}

/**
 * 老师在座位图上调整学生座位：学生正在这个班上课（在线）时，
 * 按他正在用的电脑改正待确认的记录。不在线的学生（如提前排座位）不记录。
 */
async function recordTeacherMove(studentId, cls, seat, { now = new Date() } = {}) {
  try {
    const user = await User.findById(toId(studentId))
      .select('name classId sessionId sessionExpiresAt sessionClassId loginHistory').lean();
    if (!user || !user.sessionId || !user.sessionExpiresAt || new Date(user.sessionExpiresAt) <= now) return false;
    if (!sameId(user.sessionClassId || user.classId, cls._id)) return false;
    const ip = lastIpInClass(user, cls);
    if (!ip) return false;
    return recordSeat(cls, ip, seat, { source: 'teacher', note: `老师调整了${user.name}的座位` });
  } catch (error) {
    logger.warn('按老师调整的座位记录电脑失败', { error: error.message });
    return false;
  }
}

/** 使用该机房的未归档班级：选了这个机房的班级；全校只有一个机房时还包括没选机房的班级 */
async function classesOfRoom(roomId) {
  const roomCount = await ClassroomLayout.countDocuments({});
  const rooms = roomCount === 1
    ? { $or: [{ selectedClassroomLayout: roomId }, { selectedClassroomLayout: null }] }
    : { selectedClassroomLayout: roomId };
  return Class.find({ ...rooms, status: { $ne: 'archived' } }).select('type').lean();
}

/**
 * 由各班原有的座位和学生登录 IP 生成待确认记录（迁移旧数据）。
 * 机房电脑 IP 固定，同一个座位在不同班级、不同学生的记录里应是同一台电脑：
 * 把所有班级的“座位—IP”记录汇总计票，票数多的先登记；
 * 已有记录的座位和电脑、属于其他机房的电脑都跳过。
 * 返回 { added, records }。
 */
async function importLegacySeats(roomId) {
  const room = await ClassroomLayout.findById(roomId).select('rows cols seats').lean();
  if (!room) return { added: 0, records: 0 };
  const classes = await classesOfRoom(room._id);

  const pairs = [];
  const electiveIds = classes.filter(c => c.type === 'elective').map(c => c._id);
  if (electiveIds.length) {
    const members = await ClassMembership.find({ class: { $in: electiveIds }, seatNumber: { $nin: [null, ''] }, boundIp: { $nin: [null, ''] } })
      .select('seatNumber boundIp').lean();
    members.forEach(m => pairs.push({ seat: m.seatNumber, ip: m.boundIp }));
  }
  const adminClasses = classes.filter(c => c.type !== 'elective');
  if (adminClasses.length) {
    const students = await User.find({ classId: { $in: adminClasses.map(c => c._id) }, role: 'student', seatNumber: { $nin: [null, ''] } })
      .select('classId seatNumber loginHistory').lean();
    students.forEach(s => pairs.push({ seat: s.seatNumber, ip: lastIpInClass(s, { _id: s.classId }) }));
  }

  // 计票：同一座位—IP 出现的次数，以及每个座位的记录总数
  const votes = new Map();
  const seatTotal = new Map();
  const ipTotal = new Map();
  for (const p of pairs) {
    const pos = parseSeatLabel(p.seat);
    const ip = normalizeIp(p.ip);
    if (!pos || !inRoom(room, pos.row, pos.col) || !isValidIp(ip)) continue;
    const key = `${p.seat}|${ip}`;
    if (!votes.has(key)) votes.set(key, { seat: p.seat, ip, pos, count: 0 });
    votes.get(key).count++;
    seatTotal.set(p.seat, (seatTotal.get(p.seat) || 0) + 1);
    ipTotal.set(ip, (ipTotal.get(ip) || 0) + 1);
  }
  const candidates = [...votes.values()].sort((a, b) => b.count - a.count || a.seat.localeCompare(b.seat));
  const otherRooms = new Set((await ipsUsedByOtherRooms(room._id, [...new Set(candidates.map(c => c.ip))])).map(u => u.ip));
  const usedIps = new Set((room.seats || []).map(s => s.ip));
  const usedCells = new Set((room.seats || []).map(s => `${s.row},${s.col}`));

  const added = [];
  for (const c of candidates) {
    const cell = `${c.pos.row},${c.pos.col}`;
    if (usedIps.has(c.ip) || usedCells.has(cell) || otherRooms.has(c.ip)) continue;
    usedIps.add(c.ip);
    usedCells.add(cell);
    added.push({
      index: c.pos.row * room.cols + c.pos.col, ip: c.ip, row: c.pos.row, col: c.pos.col,
      status: 'pending', source: 'legacy',
      note: `原有座位记录 ${c.count}/${seatTotal.get(c.seat)} 条一致`
        + (ipTotal.get(c.ip) > c.count ? `；这台电脑在其他座位还有 ${ipTotal.get(c.ip) - c.count} 条记录` : ''),
      updatedAt: new Date()
    });
  }
  // 只往空座位上添加：生成期间有新的记录时不覆盖
  for (const seat of added) {
    await ClassroomLayout.updateOne(
      { _id: room._id, 'seats.ip': { $ne: seat.ip }, seats: { $not: { $elemMatch: { row: seat.row, col: seat.col } } } },
      { $push: { seats: seat } }
    );
  }
  logger.info('由原有座位生成待确认记录', { roomId: String(room._id), classes: classes.length, records: pairs.length, added: added.length });
  return { added: added.length, records: pairs.length };
}

module.exports = {
  seatLabel,
  parseSeatLabel,
  normalizeIp,
  isValidIp,
  seatOfIp,
  normalizeSeats,
  ipsUsedByOtherRooms,
  roomForClass,
  currentSeat,
  assignSeat,
  moveToSeatOfIp,
  checkStudentSeat,
  recordSeat,
  recordTeacherMove,
  classesOfRoom,
  importLegacySeats
};
