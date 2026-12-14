const ExamLink = require('../models/ExamLink');
const logger = require('../utils/logger');

/**
 * 考试系统密钥改为按机房：旧索引 teacher_1 要求每条都有教师（没有教师的机房密钥会冲突），
 * 启动时删除旧索引，建立只约束有值记录的新索引。
 */
async function migrateExamLinks() {
  try {
    const indexes = await ExamLink.collection.indexes();
    const old = indexes.find(i => i.name === 'teacher_1' && !i.partialFilterExpression);
    if (old) {
      await ExamLink.collection.dropIndex('teacher_1');
      logger.info('已删除旧的考试系统密钥索引 teacher_1');
    }
    await ExamLink.createIndexes();
  } catch (error) {
    if (error.codeName === 'NamespaceNotFound' || error.code === 26) return;
    logger.warn('考试系统密钥索引迁移失败', { error: error.message });
  }
}

module.exports = { migrateExamLinks };
