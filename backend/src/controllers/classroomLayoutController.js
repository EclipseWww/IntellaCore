const mongoose = require('mongoose');
const ClassroomLayout = require('../models/ClassroomLayout');
const Class = require('../models/Class');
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
  if (used.length) return { error: `IP ${used[0].ip} 已登记在机房“${used[0].roomName}”` };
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

    // 新建的机房没有原有座位数据要迁移
    const layout = await ClassroomLayout.create({
      name,
      description: req.body.description,
      ...size,
      seats: prepared.seats,
      createdBy: req.user._id,
      legacyImportedAt: new Date()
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
      const layouts = await ClassroomLayout.find({}).select('name description rows cols').sort({ name: 1 }).lean();
      return res.json(layouts);
    }
    const layouts = await ClassroomLayout.find({})
      .select('name description rows cols seats.ip seats.status createdBy createdAt updatedAt')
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
    logger.info('更新机房成功', { layoutId: layout._id, userId: req.user._id, seats: prepared.seats.length });
    res.json(layout);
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
      return res.status(400).json({ message: `还有 ${using} 个班级在用这个机房，请先在这些班级的座位图里换成其他机房` });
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

/**
 * 由各班原有的座位和学生登录 IP 重新生成待确认记录（只填空座位，不改已有记录）。
 * POST /api/classroom-layout/:id/import-legacy
 */
exports.importLegacy = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: '机房不存在' });
    if (!await ClassroomLayout.exists({ _id: req.params.id })) return res.status(404).json({ message: '机房不存在' });
    const result = await roomSeats.importLegacySeats(req.params.id);
    await ClassroomLayout.updateOne({ _id: req.params.id }, { $set: { legacyImportedAt: new Date() } });
    res.json(result);
  } catch (error) {
    logger.error('由原有座位生成记录失败', { error: error.message });
    res.status(500).json({ message: '生成失败' });
  }
};
