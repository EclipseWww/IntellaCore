require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');
const { cleanupAll, formatSize } = require('../services/htmlAssetCleanup');

// 清理没人再用的网页素材。提交的作业引用的素材全部保留。可重复执行。
async function main() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('已连接数据库');
  try {
    const result = await cleanupAll();
    console.log(`作者账号已删除的网页：${result.orphanProjects} 个（连同素材删除）`);
    console.log(`删除素材文件：${result.files} 个`);
    console.log(`释放空间：${formatSize(result.bytes)}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error('执行失败:', error);
  process.exitCode = 1;
});
