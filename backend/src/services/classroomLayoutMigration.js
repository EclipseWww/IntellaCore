const ClassroomLayout = require('../models/ClassroomLayout');
const User = require('../models/User');
const logger = require('../utils/logger');

/**
 * 机房改为全校共用：旧版本按“名称 + 创建者”唯一，不同老师可以建同名机房。
 * 启动时删除旧索引，把重名的机房改名为“名称（创建者）”，再建立名称全校唯一的索引。
 * 之后为每个机房由各班原有的座位和登录 IP 生成一次待确认的电脑座位记录，由老师在机房页确认。
 */
async function migrateClassroomLayouts() {
  try {
    const indexes = await ClassroomLayout.collection.indexes();
    if (indexes.some(i => i.name === 'name_1_createdBy_1')) {
      await ClassroomLayout.collection.dropIndex('name_1_createdBy_1');
      logger.info('已删除旧的机房唯一索引 name_1_createdBy_1');
    }
    const layouts = await ClassroomLayout.find({}).select('name createdBy createdAt').sort({ createdAt: 1 }).lean();
    const byName = new Map();
    for (const l of layouts) {
      if (!byName.has(l.name)) byName.set(l.name, []);
      byName.get(l.name).push(l);
    }
    const taken = new Set(layouts.map(l => l.name));
    for (const [name, group] of byName) {
      // 最早建的保留原名，其余改名
      for (const l of group.slice(1)) {
        const owner = await User.findById(l.createdBy).select('name').lean();
        const base = `${name}（${(owner && owner.name) || '其他教师'}）`;
        let next = base;
        for (let n = 2; taken.has(next); n++) next = `${base}${n}`;
        taken.add(next);
        await ClassroomLayout.updateOne({ _id: l._id }, { $set: { name: next } });
        logger.info('机房改为全校共用，重名机房已改名', { from: name, to: next });
      }
    }
    await ClassroomLayout.createIndexes();
    await importLegacyOnce();
  } catch (error) {
    if (error.codeName === 'NamespaceNotFound' || error.code === 26) return;
    logger.warn('机房索引迁移失败', { error: error.message });
  }
}

/** 每个机房只自动生成一次（先占位再生成，多个实例同时启动时不会重复） */
async function importLegacyOnce() {
  const { importLegacySeats } = require('./roomSeats');
  const rooms = await ClassroomLayout.find({ legacyImportedAt: null }).select('_id name').lean();
  for (const room of rooms) {
    const claimed = await ClassroomLayout.updateOne({ _id: room._id, legacyImportedAt: null }, { $set: { legacyImportedAt: new Date() } });
    if (!claimed.modifiedCount) continue;
    const result = await importLegacySeats(room._id);
    if (result.added) logger.info('已由原有座位生成待确认的电脑座位记录', { room: room.name, ...result });
  }
}

module.exports = { migrateClassroomLayouts, importLegacyOnce };
