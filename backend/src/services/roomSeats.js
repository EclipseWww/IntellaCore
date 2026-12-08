/**
 * 机房座位与电脑 IP 的对应关系（机房全校共用，IP 固定）。
 *
 * - 机房（ClassroomLayout）的 seats 记录“哪台电脑（IP）在哪个座位（row, col）”。
 * - 座位号写法与座位图一致：列字母 + 行号，如第 0 行第 1 列为 B1。
 * - 班级用的机房：班级设置里选的机房；没选且全校只有一个机房时用这个机房。
 * - 学生在某台电脑上登录（换电脑经老师同意，或第一次登录还没有座位）时，
 *   按这台电脑登记的座位把学生移过去；座位上原来的同班同学座位被清空。
 */
const mongoose = require('mongoose');
const ClassroomLayout = require('../models/ClassroomLayout');
const Class = require('../models/Class');
const User = require('../models/User');
const ClassMembership = require('../models/ClassMembership');
const logger = require('../utils/logger');

const SEAT_RE = /^([A-Z])([0-9]+)$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

const toId = v => (v && typeof v === 'object' && v._id ? v._id : v);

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

/** 这台电脑在机房里登记的座位号（没有登记返回 null） */
function seatOfIp(room, ip) {
  if (!room || !ip) return null;
  const seat = (room.seats || []).find(s => s.ip === normalizeIp(ip));
  return seat && seat.row < room.rows && seat.col < room.cols ? seatLabel(seat.row, seat.col) : null;
}

/**
 * 整理老师提交的座位 IP 表：去掉空 IP 和超出行列范围的座位，检查格式和重复。
 * 返回 { seats } 或 { error }。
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
    seats.push({ index: row * cols + col, ip, row, col });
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

/** 班级用的机房（含座位 IP 表）。班级没选机房且全校只有一个机房时用这个机房。 */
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
 * 按这台电脑登记的座位移动学生。没有登记、或已经在这个座位上时不变。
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
 * 学生自己选座位后：这台电脑和这个座位都还没登记时，记下对应关系。
 * 已登记的不覆盖（以老师登记的为准），也不登记已属于其他机房的电脑。
 */
async function learnSeat(classOrId, ip, seat) {
  try {
    const pos = parseSeatLabel(seat);
    const value = normalizeIp(ip);
    if (!pos || !isValidIp(value)) return false;
    const room = await roomForClass(classOrId);
    if (!room || pos.row >= room.rows || pos.col >= room.cols) return false;
    if ((await ipsUsedByOtherRooms(room._id, [value])).length) return false;
    const result = await ClassroomLayout.updateOne(
      {
        _id: room._id,
        'seats.ip': { $ne: value },
        seats: { $not: { $elemMatch: { row: pos.row, col: pos.col } } }
      },
      { $push: { seats: { index: pos.row * room.cols + pos.col, ip: value, row: pos.row, col: pos.col } } }
    );
    if (result.modifiedCount) logger.info('登记电脑座位', { roomId: String(room._id), ip: value, seat });
    return result.modifiedCount > 0;
  } catch (error) {
    logger.warn('登记电脑座位失败', { error: error.message });
    return false;
  }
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
  learnSeat
};
