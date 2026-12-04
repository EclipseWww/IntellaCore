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
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('执行失败:', error);
  process.exitCode = 1;
});
