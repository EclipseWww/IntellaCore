const ExamLink = require('../models/ExamLink');
const logger = require('../utils/logger');

/**
 * 考试系统密钥改为按机房：删除旧版本按教师生成的密钥和旧索引 teacher_1，再建立机房唯一索引。
 */
async function migrateExamLinks() {
  try {
    const removed = await ExamLink.collection.deleteMany({ room: { $exists: false } });
    if (removed.deletedCount) logger.info('已删除旧版本的教师考试系统密钥', { count: removed.deletedCount });
    const indexes = await ExamLink.collection.indexes();
    for (const name of ['teacher_1', 'room_1']) {
      // room_1 在过渡版本里是部分索引，重建为普通唯一索引
      const index = indexes.find(i => i.name === name);
      if (index && (name === 'teacher_1' || index.partialFilterExpression)) {
        await ExamLink.collection.dropIndex(name);
        logger.info('已删除旧的考试系统密钥索引', { name });
      }
    }
    await ExamLink.createIndexes();
  } catch (error) {
    if (error.codeName === 'NamespaceNotFound' || error.code === 26) return;
    logger.warn('考试系统密钥索引迁移失败', { error: error.message });
  }
}

module.exports = { migrateExamLinks };
