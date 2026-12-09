/**
 * 机房座位与电脑 IP 的对应关系（机房全校共用，电脑 IP 固定）。
 *
 * 规则只有一条：学生绑定的 IP（换电脑要老师同意）是唯一依据，座位跟着绑定走——
 * 绑定的电脑在机房里已确认时，学生的座位就是这台电脑的座位。
 * - 保存机房记录（如导入 IP 表）后：按各班学生最后绑定的电脑更新座位图。
 * - 学生登录成功（含老师同意换电脑后）：座位为这台电脑的座位；这台电脑没有座位、
 *   而原座位已确认是另一台电脑时（学生不在原座位上），清空座位，回到未分配座位的学生里。
 * - 老师在座位图上把学生调到某个座位：绑定改为这个座位的电脑，学生到新座位直接登录。
 * 座位上原来的同班同学座位被清空。
 *
 * 对应关系怎么来：老师导入 IP 表或逐个填写（已确认）；没有 IP 表时，
 * 学生第一次登录选座位会记下所用电脑（待确认，老师确认后才使用）。
 * 座位号写法与座位图一致：列字母 + 行号，如第 0 行第 1 列为 B1。
 * 班级用的机房：班级设置里选的机房；没选且全校只有一个机房时用这个机房。
 */
const mongoose = require('mongoose');
const ClassroomLayout = require('../models/ClassroomLayout');
const Class = require('../models/Class');
const User = require('../models/User');
const ClassMembership = require('../models/ClassMembership');
const logger = require('../utils/logger');
const { formatClassName } = require('../utils/className');

const SEAT_RE = /^([A-Z])([0-9]+)$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const SOURCES = ['student', 'teacher', 'legacy', 'manual', 'import', 'register'];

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
    if (!isValidIp(ip)) return { error: `IP 格式不正确：${ip}` };
    if (ips.has(ip)) return { error: `${ip} 登记了不止一个座位` };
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

/** 清空学生在该班级的座位 */
async function clearSeat(studentId, cls) {
  const sid = new mongoose.Types.ObjectId(String(toId(studentId)));
  if (cls.type === 'elective') {
    await ClassMembership.updateOne({ class: cls._id, student: sid }, { $set: { seatNumber: null } });
  } else {
    await User.updateOne({ _id: sid }, { $unset: { seatNumber: 1 } });
  }
}

/**
 * 座位跟着学生用的电脑走：
 * - 这台电脑在机房里已确认：移到这台电脑的座位（已经在这个座位上时不变）；
 * - 这台电脑没有已确认的座位，而原座位已确认是另一台电脑：学生不在原座位上，清空座位；
 * - 原座位还没有确认电脑（如机房没导 IP 表）：无法判断，不变。
 * 返回 { seat, from, cleared }（清空座位时 seat 为 null）或 null。
 */
async function moveToSeatOfIp(studentId, classOrId, ip) {
  try {
    let cls = classOrId;
    if (!cls || cls.type === undefined || cls.selectedClassroomLayout === undefined) {
      cls = await Class.findById(toId(classOrId)).select('type selectedClassroomLayout').lean();
    }
    if (!cls) return null;
    const room = await roomForClass(cls);
    if (!room) return null;
    const seat = seatOfIp(room, ip);
    const from = await currentSeat(toId(studentId), cls);
    if (!seat) {
      if (!from || !ipOfSeat(room, from)) return null;
      await clearSeat(toId(studentId), cls);
      logger.info('学生不在原座位的电脑上，清空座位', { studentId: String(toId(studentId)), classId: String(cls._id), ip, from });
      return { seat: null, from, cleared: [] };
    }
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

/** 机房里已确认电脑的座位号（学生不能自己选这些座位） */
function computerSeatLabels(room) {
  return (room && room.seats || [])
    .filter(s => isConfirmed(s) && inRoom(room, s.row, s.col))
    .map(s => seatLabel(s.row, s.col));
}

/** 同班同学已占的座位号 */
async function takenSeats(cls) {
  const seats = cls.type === 'elective'
    ? await ClassMembership.find({ class: cls._id, seatNumber: { $nin: [null, ''] } }).distinct('seatNumber')
    : await User.find({ classId: cls._id, role: 'student', seatNumber: { $nin: [null, ''] } }).distinct('seatNumber');
  return seats.filter(Boolean);
}

/**
 * 没有座位的学生要不要进选座页：班级没有机房时照旧选座；
 * 这台电脑登记在别的机房（学生不在这个机房）、或没有可选的座位
 * （每个座位都已确认是其他电脑或有同班同学）时不用选。
 */
async function canPickSeat(classOrId, ip) {
  try {
    let cls = classOrId;
    if (!cls || cls.type === undefined || cls.selectedClassroomLayout === undefined) {
      cls = await Class.findById(toId(classOrId)).select('type selectedClassroomLayout').lean();
    }
    if (!cls) return true;
    const room = await roomForClass(cls);
    if (!room) return true;
    const value = normalizeIp(ip);
    if (value && (await ipsUsedByOtherRooms(room._id, [value])).length) return false;
    const unavailable = new Set([...computerSeatLabels(room), ...await takenSeats(cls)]);
    for (let row = 0; row < room.rows; row++) {
      for (let col = 0; col < room.cols; col++) {
        if (!unavailable.has(seatLabel(row, col))) return true;
      }
    }
    return false;
  } catch (error) {
    logger.warn('检查能否选座失败', { error: error.message });
    return true;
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
    if (taken && taken.ip !== value) return `${seat} 是另一台电脑的座位`;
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

/** 这个座位上已确认的电脑 IP（没有返回 null） */
function ipOfSeat(room, seat) {
  const pos = parseSeatLabel(seat);
  if (!room || !pos) return null;
  const found = (room.seats || []).find(s => s.row === pos.row && s.col === pos.col && isConfirmed(s));
  return found ? found.ip : null;
}

/** 学生在该班座位上已确认的电脑 IP（还没有绑定记录的学生，以老师安排的座位为准） */
async function confirmedIpOfSeat(classOrId, seat) {
  if (!seat) return null;
  try {
    return ipOfSeat(await roomForClass(classOrId), seat);
  } catch (error) {
    logger.warn('读取座位电脑失败', { error: error.message });
    return null;
  }
}

/**
 * 老师在座位图上把学生调到某个座位：绑定改为这个座位的电脑（座位电脑已确认时），
 * 学生到新座位直接登录，回原来的电脑需要老师同意。返回新绑定的 IP 或 null。
 */
async function bindToSeat(studentId, cls, seat) {
  try {
    const ip = await confirmedIpOfSeat(cls, seat);
    if (!ip) return null;
    await require('./classRoster').setBoundIp(toId(studentId), cls._id, ip);
    logger.info('老师调整座位，绑定改为该座位的电脑', { studentId: String(toId(studentId)), classId: String(cls._id), seat, ip });
    return ip;
  } catch (error) {
    logger.warn('按座位改绑电脑失败', { error: error.message });
    return null;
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
 * 按各班学生最后绑定的电脑更新座位图（机房记录保存后调用）。
 * 绑定的电脑已确认、座位与之不同的学生移到这台电脑的座位；
 * 同班多人绑定同一台电脑时，以最近登录的为准，其他人座位不动。
 * 返回 { changed, classes }。
 */
async function syncRoomSeats(roomId, { ips = null } = {}) {
  const room = await ClassroomLayout.findById(roomId).select('rows cols seats').lean();
  if (!room) return { changed: 0, classes: 0 };
  const classes = await classesOfRoom(room._id);
  let changed = 0;
  for (const cls of classes) {
    let bindings;
    if (cls.type === 'elective') {
      const members = await ClassMembership.find({ class: cls._id, boundIp: { $nin: [null, ''] } })
        .select('student boundIp seatNumber updatedAt').lean();
      bindings = members.map(m => ({ student: m.student, ip: m.boundIp, seat: m.seatNumber || null, at: m.updatedAt }));
    } else {
      const students = await User.find({ classId: cls._id, role: 'student' }).select('classId seatNumber loginHistory').lean();
      bindings = students.map(s => {
        const rec = (s.loginHistory || []).find(r => sameId(r.classId || s.classId, cls._id));
        return rec && { student: s._id, ip: rec.ip, seat: s.seatNumber || null, at: rec.timestamp };
      }).filter(Boolean);
    }
    // 每个座位只给最近登录的那位同学
    const winner = new Map();
    const only = ips ? new Set(ips) : null;
    for (const b of bindings) {
      if (only && !only.has(b.ip)) continue;
      const seat = seatOfIp(room, b.ip);
      if (!seat) continue;
      const prev = winner.get(seat);
      if (!prev || new Date(b.at || 0) > new Date(prev.at || 0)) winner.set(seat, { ...b, target: seat });
    }
    for (const b of winner.values()) {
      if (b.seat === b.target) continue;
      await assignSeat(b.student, cls, b.target);
      changed++;
    }
  }
  if (changed) logger.info('按学生绑定的电脑更新座位图', { roomId: String(room._id), classes: classes.length, changed });
  return { changed, classes: classes.length };
}

/** 班级显示名，用于记录说明（如“2024级3班”“Python 社团”） */
async function classLabel(classOrId) {
  const cls = classOrId && classOrId.grade !== undefined && classOrId.type !== undefined
    ? classOrId
    : await Class.findById(toId(classOrId)).select('type grade name title').lean();
  return formatClassName(cls, { fallback: '' });
}

/** 学生自己选座位：记下这台电脑（待确认），说明里写明哪个班的谁 */
async function recordStudentPick(classOrId, ip, seat, studentName) {
  const label = await classLabel(classOrId).catch(() => '');
  return recordSeat(classOrId, ip, seat, { source: 'student', note: `${label ? `${label} ` : ''}${studentName}选座` });
}

/**
 * 使用这个机房的各班学生最后绑定的电脑：[{ ip, className, name, seat }]。
 * 传 ip 时只看绑定这台电脑的学生。
 */
async function roomBindings(roomId, { ip = null } = {}) {
  const value = ip ? normalizeIp(ip) : null;
  const classes = await classesOfRoom(roomId);
  if (!classes.length || (ip && !value)) return [];
  const names = new Map((await Class.find({ _id: { $in: classes.map(c => c._id) } }).select('type grade name title').lean())
    .map(c => [String(c._id), formatClassName(c, { fallback: '' })]));
  const result = [];

  const electiveIds = classes.filter(c => c.type === 'elective').map(c => c._id);
  if (electiveIds.length) {
    const members = await ClassMembership.find({ class: { $in: electiveIds }, boundIp: value || { $nin: [null, ''] } })
      .select('class student boundIp seatNumber').populate('student', 'name').lean();
    members.forEach(m => result.push({
      ip: normalizeIp(m.boundIp), className: names.get(String(m.class)) || '', name: m.student ? m.student.name : '', seat: m.seatNumber || null
    }));
  }
  const adminIds = classes.filter(c => c.type !== 'elective').map(c => c._id);
  if (adminIds.length) {
    const users = await User.find({ classId: { $in: adminIds }, role: 'student', ...(value && { 'loginHistory.ip': value }) })
      .select('name classId seatNumber loginHistory').lean();
    users.forEach(u => {
      // 只看在本班最后一次登录（绑定）的电脑
      const rec = (u.loginHistory || []).find(r => sameId(r.classId || u.classId, u.classId));
      const recIp = rec && normalizeIp(rec.ip);
      if (recIp && (!value || recIp === value)) {
        result.push({ ip: recIp, className: names.get(String(u.classId)) || '', name: u.name, seat: u.seatNumber || null });
      }
    });
  }
  return result;
}

/** 绑定同一台电脑的学生中人数最多的座位：{ suggestedSeat, agree, seated } */
function majoritySeat(students) {
  const counts = new Map();
  students.forEach(s => { if (s.seat) counts.set(s.seat, (counts.get(s.seat) || 0) + 1); });
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  return { suggestedSeat: top ? top[0] : null, agree: top ? top[1] : 0, seated: [...counts.values()].reduce((a, b) => a + b, 0) };
}

const sortStudents = list => list.sort((a, b) => String(a.seat || '~').localeCompare(String(b.seat || '~')) || a.className.localeCompare(b.className, 'zh-CN'));

/**
 * 登记页现场统计：使用这个机房的各班中，绑定这台电脑的学生和他们的座位。
 * 返回 { students: [{ className, name, seat }], suggestedSeat }，suggestedSeat 为人数最多的座位。
 */
async function bindingsOfIp(roomId, ip) {
  const students = (await roomBindings(roomId, { ip })).map(({ ip: _ip, ...rest }) => rest);
  return { students: sortStudents(students), suggestedSeat: majoritySeat(students).suggestedSeat };
}

/** 自动推断可靠的条件：至少 2 名有座位的学生绑定这台电脑，且至少 70% 坐在同一个座位 */
const MIN_AGREE = 2;
const MIN_RATIO = 0.7;

/**
 * 老师在登记窗口核对的电脑列表：打开了登记页的电脑（onlineIps），
 * 以及有学生绑定、但在本机房还没确认的电脑。每台给出按学生座位推断的座位和是否可靠。
 * 返回 [{ ip, online, current, otherRoom, students, suggestedSeat, agree, seated, reliable, problem }]
 */
async function computerCandidates(roomId, onlineIps = []) {
  const room = await ClassroomLayout.findById(roomId).select('rows cols seats').lean();
  if (!room) return [];
  const seats = (room.seats || []).filter(s => inRoom(room, s.row, s.col));
  const recordOf = new Map(seats.map(s => [s.ip, s]));
  const confirmedCell = new Map(seats.filter(isConfirmed).map(s => [seatLabel(s.row, s.col), s.ip]));
  const online = new Set(onlineIps.map(normalizeIp).filter(isValidIp));

  const byIp = new Map();
  (await roomBindings(room._id)).forEach(b => {
    if (!isValidIp(b.ip)) return;
    if (!byIp.has(b.ip)) byIp.set(b.ip, []);
    byIp.get(b.ip).push({ className: b.className, name: b.name, seat: b.seat });
  });
  const ips = new Set([...online, ...[...byIp.keys()].filter(ip => !isConfirmed(recordOf.get(ip)))]);
  const others = new Map((await ipsUsedByOtherRooms(room._id, [...ips])).map(u => [u.ip, u.roomName]));

  const rows = [...ips].map(ip => {
    const students = sortStudents(byIp.get(ip) || []);
    const { suggestedSeat, agree, seated } = majoritySeat(students);
    const rec = recordOf.get(ip);
    const pos = parseSeatLabel(suggestedSeat);
    let problem = null;
    if (!suggestedSeat) problem = '没有学生座位';
    else if (!pos || !inRoom(room, pos.row, pos.col)) problem = `${suggestedSeat} 超出范围`;
    else if (confirmedCell.has(suggestedSeat) && confirmedCell.get(suggestedSeat) !== ip) problem = `${suggestedSeat} 已是另一台电脑`;
    else if (others.has(ip)) problem = `已登记在“${others.get(ip)}”`;
    else if (agree < MIN_AGREE) problem = '学生太少';
    else if (agree / seated < MIN_RATIO) problem = '座位不一致';
    return {
      ip,
      online: online.has(ip),
      current: rec ? { seat: seatLabel(rec.row, rec.col), status: isConfirmed(rec) ? 'confirmed' : 'pending' } : null,
      otherRoom: others.get(ip) || null,
      students,
      suggestedSeat,
      agree,
      seated,
      reliable: !problem,
      problem
    };
  });
  // 两台电脑推断到同一个座位：都不算可靠
  const bySeat = new Map();
  rows.filter(r => r.reliable).forEach(r => bySeat.set(r.suggestedSeat, (bySeat.get(r.suggestedSeat) || 0) + 1));
  rows.forEach(r => {
    if (r.reliable && bySeat.get(r.suggestedSeat) > 1) {
      r.reliable = false;
      r.problem = `与另一台电脑同为 ${r.suggestedSeat}`;
    }
  });
  const ipKey = ip => ip.split('.').map(n => n.padStart(3, '0')).join('.');
  return rows.sort((a, b) => ipKey(a.ip).localeCompare(ipKey(b.ip)));
}

/**
 * 登记页确认：这台电脑（ip）在这个座位，直接为已确认。
 * 座位上已确认的另一台电脑、或这台电脑已确认在其他机房时，需要 replace 才替换。
 * 确认后，绑定这台电脑的学生座位随之更新。返回 { seat } 或 { conflict, message }。
 */
async function registerComputer(roomId, ip, seat, { replace = false, note } = {}) {
  const value = normalizeIp(ip);
  const pos = parseSeatLabel(seat);
  const room = await ClassroomLayout.findById(roomId).select('name rows cols seats').lean();
  if (!room || !pos || !inRoom(room, pos.row, pos.col)) return { error: '座位不存在' };
  if (!isValidIp(value)) return { error: '无法识别本机 IP' };

  const cellSeat = (room.seats || []).find(s => s.row === pos.row && s.col === pos.col);
  if (!replace && isConfirmed(cellSeat) && cellSeat.ip !== value) {
    return { conflict: 'SEAT_TAKEN', message: `${seat} 已是另一台电脑（${cellSeat.ip}）` };
  }
  const elsewhere = await ClassroomLayout.findOne({ _id: { $ne: room._id }, 'seats.ip': value }).select('name').lean();
  if (elsewhere && !replace) {
    return { conflict: 'IP_IN_OTHER_ROOM', message: `已登记在“${elsewhere.name}”` };
  }
  if (elsewhere) await ClassroomLayout.updateOne({ _id: elsewhere._id }, { $pull: { seats: { ip: value } } });
  await ClassroomLayout.updateOne({ _id: room._id }, { $pull: { seats: { ip: value } } });
  await ClassroomLayout.updateOne({ _id: room._id }, { $pull: { seats: { row: pos.row, col: pos.col } } });
  await ClassroomLayout.updateOne({ _id: room._id }, {
    $push: {
      seats: {
        index: pos.row * room.cols + pos.col, ip: value, row: pos.row, col: pos.col,
        status: 'confirmed', source: 'register', ...(note && { note }), updatedAt: new Date()
      }
    }
  });
  logger.info('登记页确认电脑座位', { roomId: String(room._id), ip: value, seat });
  const sync = await syncRoomSeats(room._id, { ips: [value] });
  return { seat, synced: sync.changed };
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
  clearSeat,
  moveToSeatOfIp,
  computerSeatLabels,
  canPickSeat,
  checkStudentSeat,
  recordSeat,
  ipOfSeat,
  confirmedIpOfSeat,
  bindToSeat,
  classesOfRoom,
  syncRoomSeats,
  roomBindings,
  bindingsOfIp,
  computerCandidates,
  registerComputer,
  recordStudentPick,
  classLabel
};
