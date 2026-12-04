require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const SpreadsheetSubmission = require('../models/SpreadsheetSubmission');
const { duplicateDrafts } = require('../services/spreadsheetSubmissions');

// 旧版学生课时页在表格是第一个活动时会同时请求两次“获取或创建”，
// 同一学生同一活动可能有两条记录。这里只删除多出来、学生从未保存过的空草稿，
// 学生保存过（已提交、已批改）的记录一律保留。可重复执行。
async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('已连接数据库');
  try {
    const groups = await SpreadsheetSubmission.aggregate([
      { $group: { _id: { userId: '$userId', lessonId: '$lessonId', activityId: '$activityId' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    console.log(`发现 ${groups.length} 组重复的表格提交`);
    let removed = 0;
    for (const group of groups) {
      const records = await SpreadsheetSubmission.find(group._id).select('status updatedAt').lean();
      const ids = duplicateDrafts(records).map(item => item._id);
      if (ids.length) {
        const result = await SpreadsheetSubmission.deleteMany({ _id: { $in: ids }, status: 'draft' });
        removed += result.deletedCount;
      }
    }
    console.log(`已删除 ${removed} 条重复的空草稿`);

    // 清理旧的普通索引并同步唯一索引（若仍有非草稿重复，提示人工处理而不强行删除学生提交）
    const remaining = await SpreadsheetSubmission.aggregate([
      { $group: { _id: { userId: '$userId', lessonId: '$lessonId', activityId: '$activityId' }, count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } }
    ]);
    if (remaining.length) {
      console.warn(`仍有 ${remaining.length} 组包含多条已提交/已批改记录，未自动删除，请确认后再建唯一索引`);
      return;
    }

    const indexes = await SpreadsheetSubmission.collection.indexes().catch(() => []);
    if (indexes.some(idx => idx.name === 'userId_1_lessonId_1_activityId_1')) {
      await SpreadsheetSubmission.collection.dropIndex('userId_1_lessonId_1_activityId_1');
      console.log('已删除旧的普通索引 userId_1_lessonId_1_activityId_1');
    }
    await SpreadsheetSubmission.syncIndexes();
    console.log('已同步唯一索引 user_lesson_activity_unique');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('执行失败:', error);
  process.exitCode = 1;
});
