const mongoose = require('mongoose');
const ClassroomLayout = require('../models/ClassroomLayout');
const Class = require('../models/Class');
const User = require('../models/User');
const roomSeats = require('../services/roomSeats');
const logger = require('../utils/logger');

/**
 * 机房（ClassroomLayout）全校共用：所有教师、管理员都可以查看、新建和修改，
 * 班级在座位图里选择本班使用的机房。seats 记录每个座位的电脑 IP（IP 固定）及状态：
 * 自动记录的为待确认，老师确认后才用于自动调座位。
 */

const MAX_SIZE = 20;

function parseSize(rows, cols) {
  const r = Number(rows);
  const c = Number(cols);
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 1 || c < 1 || r > MAX_SIZE || c > MAX_SIZE) return null;
  return { rows: r, cols: c };
}

async function nameTaken(name, excludeId) {
  return ClassroomLayout.exists({ name, ...(excludeId && { _id: { $ne: excludeId } }) });
}

/** 整理座位 IP 表，并检查 IP 是否已登记在别的机房；返回 { seats } 或 { error } */
async function prepareSeats(roomId, rawSeats, rows, cols) {
  const result = roomSeats.normalizeSeats(rawSeats, rows, cols);
  if (result.error) return result;
  const used = await roomSeats.ipsUsedByOtherRooms(roomId, result.seats.map(s => s.ip));
  if (used.length) return { error: `${used[0].ip} 已在“${used[0].roomName}”` };
  return result;
}

const withCounts = layout => {
  const { seats, ...rest } = layout;
  const confirmed = (seats || []).filter(s => s.status === 'confirmed').length;
  return { ...rest, confirmedCount: confirmed, pendingCount: (seats || []).length - confirmed };
};

/**
 * 创建新的机房
 */
exports.createLayout = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const size = parseSize(req.body.rows, req.body.cols);
    if (!name) return res.status(400).json({ message: '请输入机房名称' });
    if (!size) return res.status(400).json({ message: `行数和列数应为 1 到 ${MAX_SIZE}` });
    if (await nameTaken(name)) return res.status(400).json({ message: '已有同名机房' });

    const prepared = await prepareSeats(null, req.body.seats, size.rows, size.cols);
    if (prepared.error) return res.status(400).json({ message: prepared.error });

    const layout = await ClassroomLayout.create({
      name,
      description: req.body.description,
      ...size,
      seats: prepared.seats,
      createdBy: req.user._id
    });
    logger.info('机房创建成功', { layoutId: layout._id, userId: req.user._id });
    res.status(201).json(layout);
  } catch (error) {
    logger.error('创建机房失败', { error: error.message });
    res.status(500).json({ message: '创建机房失败' });
  }
};

/**
 * 获取机房列表（全校共用）。学生看不到电脑 IP。
 */
exports.getLayouts = async (req, res) => {
  try {
    if (!['teacher', 'admin', 'student'].includes(req.user.role)) {
      return res.status(403).json({ message: '无权访问机房布局' });
    }
    if (req.user.role === 'student') {
      // 学生选座：只给出已确认电脑的座位号（不能选），不返回 IP
      const layouts = await ClassroomLayout.find({}).select('name description rows cols seats.row seats.col seats.status').sort({ name: 1 }).lean();
      return res.json(layouts.map(({ seats, ...l }) => ({ ...l, computerSeats: roomSeats.computerSeatLabels({ ...l, seats }) })));
    }
    const layouts = await ClassroomLayout.find({})
      .select('name description rows cols seats.ip seats.status registration.code registration.expiresAt createdBy createdAt updatedAt')
      .populate('createdBy', 'name')
      .sort({ name: 1 })
      .lean();
    const usage = await Class.aggregate([
      { $match: { selectedClassroomLayout: { $in: layouts.map(l => l._id) }, status: { $ne: 'archived' } } },
      { $group: { _id: '$selectedClassroomLayout', count: { $sum: 1 } } }
    ]);
    const classCount = new Map(usage.map(u => [String(u._id), u.count]));
    res.json(layouts.map(l => ({ ...withCounts(l), classCount: classCount.get(String(l._id)) || 0 })));
  } catch (error) {
    logger.error('获取机房列表失败', { error: error.message, userId: req.user._id });
    res.status(500).json({ message: '获取机房列表失败' });
  }
};

/**
 * 获取单个机房详情（含座位 IP 表）
 */
exports.getLayout = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    const layout = await ClassroomLayout.findById(req.params.id).populate('createdBy', 'name').lean();
    if (!layout) return res.status(404).json({ message: '机房不存在' });
    res.json(layout);
  } catch (error) {
    logger.error('获取机房详情失败', { error: error.message });
    res.status(500).json({ message: '获取机房详情失败' });
  }
};

/**
 * 更新机房：名称、描述、行列数；传了 seats 时整体替换座位 IP 表。
 * 缩小行列数时，超出范围的座位 IP 一并去掉。
 */
exports.updateLayout = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    const layout = await ClassroomLayout.findById(req.params.id);
    if (!layout) return res.status(404).json({ message: '机房不存在' });

    const name = req.body.name !== undefined ? String(req.body.name || '').trim() : layout.name;
    if (!name) return res.status(400).json({ message: '请输入机房名称' });
    const size = parseSize(req.body.rows ?? layout.rows, req.body.cols ?? layout.cols);
    if (!size) return res.status(400).json({ message: `行数和列数应为 1 到 ${MAX_SIZE}` });
    if (name !== layout.name && await nameTaken(name, layout._id)) {
      return res.status(400).json({ message: '已有同名机房' });
    }
    const source = Array.isArray(req.body.seats) ? req.body.seats : layout.seats.map(s => s.toObject());
    const prepared = await prepareSeats(layout._id, source, size.rows, size.cols);
    if (prepared.error) return res.status(400).json({ message: prepared.error });
    // 老师打开编辑后，学生选座又自动记录的待确认记录：座位和电脑都没被老师占用时保留
    const loadedAt = req.body.loadedAt ? new Date(req.body.loadedAt) : null;
    if (Array.isArray(req.body.seats) && loadedAt && !Number.isNaN(loadedAt.getTime())) {
      const ips = new Set(prepared.seats.map(s => s.ip));
      const cells = new Set(prepared.seats.map(s => `${s.row},${s.col}`));
      for (const seat of layout.seats) {
        const cell = `${seat.row},${seat.col}`;
        if (seat.status === 'confirmed' || !seat.updatedAt || seat.updatedAt <= loadedAt) continue;
        if (ips.has(seat.ip) || cells.has(cell) || seat.row >= size.rows || seat.col >= size.cols) continue;
        prepared.seats.push(seat.toObject());
        ips.add(seat.ip);
        cells.add(cell);
      }
    }

    layout.name = name;
    if (req.body.description !== undefined) layout.description = req.body.description;
    layout.rows = size.rows;
    layout.cols = size.cols;
    layout.seats = prepared.seats;
    await layout.save();
    // 座位跟着绑定的电脑走：按各班学生最后绑定的电脑更新座位图
    const seatSync = Array.isArray(req.body.seats) ? await roomSeats.syncRoomSeats(layout._id) : null;
    logger.info('更新机房成功', { layoutId: layout._id, userId: req.user._id, seats: prepared.seats.length, seatSync });
    res.json({ ...layout.toObject(), seatSync });
  } catch (error) {
    logger.error('更新机房失败', { error: error.message });
    res.status(500).json({ message: '更新机房失败' });
  }
};

/**
 * 删除机房：还有班级在用时不能删除
 */
exports.deleteLayout = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    const using = await Class.countDocuments({ selectedClassroomLayout: req.params.id, status: { $ne: 'archived' } });
    if (using > 0) {
      return res.status(400).json({ message: `${using} 个班级正在使用` });
    }
    const layout = await ClassroomLayout.findByIdAndDelete(req.params.id);
    if (!layout) return res.status(404).json({ message: '机房不存在' });
    await Class.updateMany({ selectedClassroomLayout: layout._id }, { $unset: { selectedClassroomLayout: 1 } });
    logger.info('删除机房成功', { layoutId: req.params.id, userId: req.user._id });
    res.json({ message: '机房已删除' });
  } catch (error) {
    logger.error('删除机房失败', { error: error.message });
    res.status(500).json({ message: '删除机房失败' });
  }
};

// ============================================================
// 电脑登记：老师开启后得到登记码，在每台学生电脑上打开登记页确认这台电脑的座位
// ============================================================

const REGISTRATION_MS = 2 * 60 * 60 * 1000;
// 打开着登记页的电脑（登记页每 15 秒刷新一次）：roomId -> Map(ip -> 最后刷新时间)。只放在内存里，结束登记即清空
const ONLINE_MS = 45 * 1000;
const presence = new Map();
function markOnline(roomId, ip) {
  if (!roomSeats.isValidIp(ip)) return;
  const key = String(roomId);
  if (!presence.has(key)) presence.set(key, new Map());
  presence.get(key).set(ip, Date.now());
}
function onlineIps(roomId) {
  const map = presence.get(String(roomId));
  if (!map) return [];
  const now = Date.now();
  for (const [ip, at] of map) if (now - at > ONLINE_MS) map.delete(ip);
  return [...map.keys()];
}
const activeRegistration = code => ({ 'registration.code': code, 'registration.expiresAt': { $gt: new Date() } });

/**
 * 开启登记（已开启时延长有效期，登记码不变）
 * POST /api/classroom-layout/:id/registration
 */
exports.startRegistration = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    const layout = await ClassroomLayout.findById(req.params.id).select('registration');
    if (!layout) return res.status(404).json({ message: '机房不存在' });
    const now = new Date();
    let code = layout.registration && layout.registration.expiresAt > now ? layout.registration.code : null;
    for (let i = 0; !code && i < 20; i++) {
      const candidate = String(require('crypto').randomInt(100000, 1000000));
      if (!await ClassroomLayout.exists(activeRegistration(candidate))) code = candidate;
    }
    if (!code) return res.status(500).json({ message: '生成失败，请重试' });
    layout.registration = { code, expiresAt: new Date(now.getTime() + REGISTRATION_MS), startedBy: req.user._id };
    await layout.save();
    logger.info('开启电脑登记', { layoutId: layout._id, userId: req.user._id });
    res.json({ code, expiresAt: layout.registration.expiresAt });
  } catch (error) {
    logger.error('开启电脑登记失败', { error: error.message });
    res.status(500).json({ message: '开启登记失败' });
  }
};

/**
 * 结束登记
 * DELETE /api/classroom-layout/:id/registration
 */
exports.stopRegistration = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    await ClassroomLayout.updateOne({ _id: req.params.id }, { $set: { registration: { code: null, expiresAt: null, startedBy: null } } });
    presence.delete(String(req.params.id));
    res.json({ message: '已结束登记' });
  } catch (error) {
    logger.error('结束电脑登记失败', { error: error.message });
    res.status(500).json({ message: '结束登记失败' });
  }
};

const validCode = code => /^\d{6}$/.test(String(code || ''));
const invalidCode = res => res.status(404).json({ message: '登记码无效或已过期' });

/**
 * 登记页（不需要登录，凭登记码）：机房座位、这台电脑的 IP 和登记情况。不返回其他电脑的 IP。
 * GET /api/classroom-layout/register/:code
 */
exports.getRegistration = async (req, res) => {
  try {
    if (!validCode(req.params.code)) return invalidCode(res);
    const layout = await ClassroomLayout.findOne(activeRegistration(req.params.code)).select('name rows cols seats registration').lean();
    if (!layout) return invalidCode(res);
    const ip = roomSeats.normalizeIp(require('../utils/getClientIp').getClientIp(req));
    markOnline(layout._id, ip);
    const mine = (layout.seats || []).find(s => s.ip === ip);
    const elsewhere = mine ? null : await ClassroomLayout.findOne({ _id: { $ne: layout._id }, 'seats.ip': ip }).select('name').lean();
    // 登记页用开启登记的老师的界面皮肤（学生电脑上没有人登录）
    const starter = layout.registration.startedBy
      ? await User.findById(layout.registration.startedBy).select('uiSkin').lean()
      : null;
    // 现场统计：绑定这台电脑的学生和他们的座位（只返回姓名、班级和座位）
    const bindings = await roomSeats.bindingsOfIp(layout._id, ip);
    res.json({
      roomName: layout.name,
      rows: layout.rows,
      cols: layout.cols,
      expiresAt: layout.registration.expiresAt,
      ip,
      current: mine ? {
        seat: roomSeats.seatLabel(mine.row, mine.col),
        status: mine.status === 'confirmed' ? 'confirmed' : 'pending',
        source: mine.source || null,
        note: mine.note || null
      } : null,
      otherRoom: elsewhere ? elsewhere.name : null,
      skin: require('../services/uiSkin').normalize(starter && starter.uiSkin),
      students: bindings.students,
      suggestedSeat: bindings.suggestedSeat,
      seats: (layout.seats || [])
        .filter(s => s.row < layout.rows && s.col < layout.cols)
        .map(s => ({ row: s.row, col: s.col, status: s.status === 'confirmed' ? 'confirmed' : 'pending', mine: s.ip === ip }))
    });
  } catch (error) {
    logger.error('读取电脑登记失败', { error: error.message });
    res.status(500).json({ message: '读取失败' });
  }
};

/**
 * 登记页确认这台电脑的座位（直接为已确认）
 * POST /api/classroom-layout/register/:code  { seat, replace }
 */
exports.registerSeat = async (req, res) => {
  try {
    if (!validCode(req.params.code)) return invalidCode(res);
    const layout = await ClassroomLayout.findOne(activeRegistration(req.params.code))
      .select('_id registration.startedBy').populate('registration.startedBy', 'name').lean();
    if (!layout) return invalidCode(res);
    const starter = layout.registration && layout.registration.startedBy && layout.registration.startedBy.name;
    const ip = require('../utils/getClientIp').getClientIp(req);
    const result = await roomSeats.registerComputer(layout._id, ip, String(req.body.seat || ''), {
      replace: req.body.replace === true,
      note: `在这台电脑上打开登记页确认${starter ? `（${starter}开启的登记）` : ''}`
    });
    if (result.error) return res.status(400).json({ message: result.error });
    if (result.conflict) return res.status(409).json({ code: result.conflict, message: result.message });
    res.json(result);
  } catch (error) {
    logger.error('登记电脑座位失败', { error: error.message });
    res.status(500).json({ message: '登记失败' });
  }
};

/**
 * 老师在登记窗口核对的电脑：打开着登记页的电脑，和有学生绑定、还没确认的电脑，附按学生座位推断的座位
 * GET /api/classroom-layout/:id/computers
 */
exports.getComputers = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    if (!await ClassroomLayout.exists({ _id: req.params.id })) return res.status(404).json({ message: '机房不存在' });
    res.json({ computers: await roomSeats.computerCandidates(req.params.id, onlineIps(req.params.id)) });
  } catch (error) {
    logger.error('读取待确认电脑失败', { error: error.message });
    res.status(500).json({ message: '读取失败' });
  }
};

/**
 * 老师在登记窗口确认电脑的座位（可一次确认多台），直接为已确认
 * POST /api/classroom-layout/:id/computers/confirm  { items: [{ ip, seat }], replace }
 * 返回 { results: [{ ip, seat, ok, conflict, message }], confirmed, synced }
 */
exports.confirmComputers = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    if (!await ClassroomLayout.exists({ _id: req.params.id })) return res.status(404).json({ message: '机房不存在' });
    const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 400) : [];
    if (!items.length) return res.status(400).json({ message: '没有要确认的电脑' });
    const note = `${req.user.name || '老师'}在登记窗口确认`;
    const results = [];
    let synced = 0;
    for (const item of items) {
      const ip = roomSeats.normalizeIp(item && item.ip);
      const seat = String((item && item.seat) || '');
      const r = await roomSeats.registerComputer(req.params.id, ip, seat, { replace: req.body.replace === true, note });
      if (r.error) results.push({ ip, seat, ok: false, message: r.error });
      else if (r.conflict) results.push({ ip, seat, ok: false, conflict: r.conflict, message: r.message });
      else {
        results.push({ ip, seat, ok: true });
        synced += r.synced || 0;
      }
    }
    const confirmed = results.filter(r => r.ok).length;
    logger.info('登记窗口确认电脑座位', { layoutId: req.params.id, userId: req.user._id, confirmed, failed: results.length - confirmed, synced });
    res.json({ results, confirmed, synced });
  } catch (error) {
    logger.error('确认电脑座位失败', { error: error.message });
    res.status(500).json({ message: '确认失败' });
  }
};
