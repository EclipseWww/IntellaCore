require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const Lesson = require('../models/Lesson');
const { unifyActivity } = require('../services/activityUnify');

// 统一课时活动（见 services/activityUnify.js）：
// 视频/讨论 → 阅读；各类型设置中的说明 → 活动说明（content）；description → AI 提示词（aiPrompt）。
// 每个课时按 updatedAt 条件更新，教师恰好同时保存时跳过该课时，重新运行即可。可重复执行，已统一的课时不受影响。
const LEGACY_FILTER = {
  $or: [
    { 'activities.type': { $in: ['video', 'discussion'] } },
    { 'activities.description': { $exists: true } },
    ...['flowchartSettings', 'spreadsheetSettings', 'htmlSettings', 'fillBlankSettings', 'pythonSettings']
      .map(key => ({ [`activities.${key}.instructions`]: { $exists: true } }))
  ]
};

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('已连接数据库');
  try {
    const lessons = await Lesson.find(LEGACY_FILTER).select('title activities updatedAt').lean();
    console.log(`发现 ${lessons.length} 个课时需要统一`);
    const summary = {};
    let updated = 0;
    let skipped = 0;
    for (const lesson of lessons) {
      const $set = {};
      const $unset = {};
      (lesson.activities || []).forEach((activity, index) => {
        const { set, unset, changes } = unifyActivity(activity);
        for (const [key, value] of Object.entries(set)) $set[`activities.${index}.${key}`] = value;
        for (const key of unset) $unset[`activities.${index}.${key}`] = '';
        for (const change of changes) summary[change] = (summary[change] || 0) + 1;
      });
      if (!Object.keys($set).length && !Object.keys($unset).length) continue;
      const update = {};
      if (Object.keys($set).length) update.$set = $set;
      if (Object.keys($unset).length) update.$unset = $unset;
      // 不更新 updatedAt / contentVersion：内容含义没有变化，不影响教师正在打开的编辑页
      const result = await Lesson.updateOne({ _id: lesson._id, updatedAt: lesson.updatedAt }, update, { timestamps: false, strict: false });
      if (result.modifiedCount) updated++;
      else {
        skipped++;
        console.log(`  跳过（刚被修改）：${lesson.title}`);
      }
    }
    for (const [change, count] of Object.entries(summary)) console.log(`  ${change}：${count} 个活动`);
    console.log(`已统一 ${updated} 个课时${skipped ? `，跳过 ${skipped} 个（请稍后重新运行）` : ''}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('执行失败:', error);
  process.exitCode = 1;
});
