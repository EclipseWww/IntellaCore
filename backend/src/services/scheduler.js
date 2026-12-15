const cron = require('node-cron');
const logger = require('../utils/logger');
const Class = require('../models/Class');
const fs = require('fs');
const path = require('path');
const archiver = require('archiver');
const mongoose = require('mongoose');
const { ObjectId } = mongoose.Types;
const { getTimezone } = require('./scheduleLogic');
const { BACKUP_MODELS, BACKUP_INFO_FILE, buildBackupInfo } = require('./backupManifest');
const { appendCollection } = require('./backupJson');
const { addUploadsToArchive } = require('./backupUploads');
const { backupCreatedAt } = require('../utils/fileTime');

// 备份目录
const BACKUP_DIR = path.join(__dirname, '../../backups');
// 最大保留备份数量
const MAX_BACKUP_FILES = 5;

// 定期检查班级状态的任务
function startClassScheduler() {
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      // 查找所有已到达预期下课时间的班级
      const classesToEnd = await Class.find({
        isInClass: true,
        scheduledEndTime: { $lte: now }
      });

      logger.info('定时任务已触发');
      if (classesToEnd.length > 0) {
        logger.info(`找到${classesToEnd.length}个需要自动下课的班级`);
        
        // 批量更新这些班级状态
        const results = await Class.updateMany(
          { _id: { $in: classesToEnd.map(c => c._id) } },
          { $set: { isInClass: false, scheduledEndTime: null } }
        );
        
        logger.info('班级自动下课完成', {
          matchedCount: results.matchedCount,
          modifiedCount: results.modifiedCount,
          classIds: classesToEnd.map(c => c._id)
        });
      }
    } catch (error) {
      logger.error('自动下课任务出错', { error: error.message });
    }
    // 举手求助：关闭已下课班级的求助，结算同学互助积分
    try {
      await require('./helpDispatch').sweep();
    } catch (error) {
      logger.error('举手求助定时任务出错', { error: error.message });
    }
  });
}

// 初始化函数
async function initClassEndTimes() {
  try {
    // 检查是否有未正确结束的班级
    const outdatedClasses = await Class.find({
      isInClass: true,
      scheduledEndTime: { $lte: new Date() }
    });
    
    if (outdatedClasses.length > 0) {
      logger.info(`初始化时发现${outdatedClasses.length}个过期上课状态的班级，正在更新状态`);
      
      await Class.updateMany(
        { _id: { $in: outdatedClasses.map(c => c._id) } },
        { $set: { isInClass: false, scheduledEndTime: null } }
      );
    }
    
    logger.info('班级状态初始化完成');
  } catch (error) {
    logger.error('班级状态初始化出错', { error: error.message });
  }
}

// 自动备份任务
function startBackupScheduler() {
  // 确保备份目录存在
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    logger.info(`创建备份目录: ${BACKUP_DIR}`);
  }

  // 每天凌晨3点（学校所在时区，默认北京时间）执行自动备份；周日（或还没有完整备份时）带上学生作业文件
  cron.schedule('0 3 * * *', async () => {
    try {
      const full = isFullBackupDay(new Date()) || !hasFullBackup();
      logger.info('开始执行自动备份任务', { full });
      await createBackup({ full });
      await cleanupOldBackups();
      logger.info('自动备份任务完成');
    } catch (error) {
      logger.error('自动备份任务出错', { error: error.message, stack: error.stack });
    }
  }, { timezone: getTimezone() });
}

const FULL_PREFIX = 'auto-backup-full-';

/** 学校所在时区的星期日做完整备份 */
function isFullBackupDay(date, tz = getTimezone()) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: tz }).format(date) === 'Sun';
}

function listAutoBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter(file => file.startsWith('auto-backup-') && file.endsWith('.zip'))
    .map(file => ({
      name: file,
      path: path.join(BACKUP_DIR, file),
      full: file.startsWith(FULL_PREFIX),
      createdAt: backupCreatedAt(file, fs.statSync(path.join(BACKUP_DIR, file)))
    }));
}

const hasFullBackup = () => listAutoBackups().some(file => file.full);

/** 要删除的自动备份：保留最近 max 份，另外始终保留最近一份完整备份 */
function autoBackupsToDelete(files, max = MAX_BACKUP_FILES) {
  const sorted = [...files].sort((a, b) => b.createdAt - a.createdAt);
  const latestFull = sorted.find(file => file.full);
  return sorted.slice(max).filter(file => file !== latestFull);
}

// 创建备份文件：平时不含学生作业文件和学生网页素材（每周的完整备份含），内容相同的文件只存一份
async function createBackup({ full = true } = {}) {
  let output;
  let archive;
  let backupPath;
  try {
    logger.info('开始创建备份...');
    const timestamp = new Date().toISOString().replace(/:/g, '-');
    const backupFileName = `${full ? FULL_PREFIX : 'auto-backup-'}${timestamp}.zip`;
    backupPath = path.join(BACKUP_DIR, backupFileName);
    
    // 创建输出流和归档
    output = fs.createWriteStream(backupPath);
    archive = archiver('zip', {
      zlib: { level: 9 } // 最高压缩级别
    });

    // 监听关闭事件
    const archivePromise = new Promise((resolve, reject) => {
      output.on('close', () => {
        logger.info(`备份完成: ${archive.pointer()} 总字节`, {
          backupFile: backupFileName,
          backupPath: backupPath,
          size: archive.pointer()
        });
        resolve();
      });
      
      // 监听错误事件
      archive.on('error', (err) => {
        logger.error('创建备份时出错', { error: err.message, stack: err.stack });
        reject(err);
      });
      
      // 监听警告事件
      archive.on('warning', (err) => {
        logger.warn('备份警告', { warning: err.message });
      });
    });
    archivePromise.catch(() => {}); // 出错时由下面的 catch 统一处理

    // 将输出流连接到归档
    archive.pipe(output);

    // 添加上传文件：完整备份与手动备份勾选“包含作业文件”时相同
    const uploadsResult = await addUploadsToArchive(archive, path.join(__dirname, '../../uploads'), { includeAssignments: full });
    logger.info('上传文件已加入自动备份', uploadsResult);

    // 添加数据库备份
    // 导出各个集合的数据

    // 定义要备份的模型和文件名
    const modelsToBackup = BACKUP_MODELS;
    
    // 获取并添加所有模型数据到归档
    const counts = {};
    for (const { model, fileName } of modelsToBackup) {
      try {
        counts[fileName] = await appendCollection(archive, model, fileName);
        logger.info(`获取到 ${counts[fileName]} 个 ${model.modelName} 记录`);
      } catch (err) {
        // 流式写出中途失败时归档已不完整，本次自动备份失败，不再生成缺表的备份包
        logger.error(`获取 ${model.modelName} 数据时出错:`, { error: err.message });
        throw err;
      }
    }
    archive.append(JSON.stringify(buildBackupInfo({ counts }), null, 2), { name: BACKUP_INFO_FILE });

    // 完成归档
    await archive.finalize();
    await archivePromise;
    
    logger.info('备份文件创建成功', { backupFile: backupFileName });
    return backupPath;
  } catch (error) {
    logger.error('创建备份文件失败', { error: error.message, stack: error.stack });
    // 删除不完整的备份包，避免留下缺表的备份
    try { if (archive) archive.abort(); } catch (e) { /* 忽略 */ }
    if (output) output.destroy();
    if (backupPath) fs.unlink(backupPath, () => {});
    throw error;
  }
}

// 清理旧的备份文件
async function cleanupOldBackups() {
  try {
    logger.info('开始清理旧备份文件...');
    
    const files = listAutoBackups();
    logger.info(`找到 ${files.length} 个自动备份文件`);

    // 保留最近的几份，并始终保留最近一份完整备份
    const filesToDelete = autoBackupsToDelete(files);
    if (filesToDelete.length) {
      logger.info(`将删除 ${filesToDelete.length} 个旧备份文件`);
      
      for (const file of filesToDelete) {
        try {
          fs.unlinkSync(file.path);
          logger.info(`已删除旧备份文件: ${file.name}`);
        } catch (err) {
          logger.error(`删除旧备份文件失败: ${file.name}`, { error: err.message });
        }
      }
    } else {
      logger.info(`当前备份文件数量 ${files.length} 不超过最大保留数量 ${MAX_BACKUP_FILES}，无需删除`);
    }
  } catch (error) {
    logger.error('清理旧备份文件时出错', { error: error.message, stack: error.stack });
    throw error;
  }
}

// 初始化所有定时任务
function initAllSchedulers() {
  startClassScheduler();
  startBackupScheduler();
  require('./scheduleService').startScheduleTicker();
  logger.info('所有定时任务已初始化');
}

module.exports = {
  startClassScheduler,
  initClassEndTimes,
  startBackupScheduler,
  createBackup,
  cleanupOldBackups,
  isFullBackupDay,
  autoBackupsToDelete,
  initAllSchedulers
};