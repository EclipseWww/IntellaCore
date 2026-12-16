const mongoose = require('mongoose');
const Setting = require('../models/Setting');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const User = require('../models/User');
const HtmlProject = require('../models/HtmlProject');
const Class = require('../models/Class');
const Course = require('../models/Course');
const fs = require('fs');
const path = require('path');
const util = require('util');
const readdir = util.promisify(fs.readdir);
const stat = util.promisify(fs.stat);
const logger = require('../utils/logger');
const semesterUtils = require('../utils/semesterUtils');
const resourceFileTypes = require('../utils/resourceFileTypes');
const uiSkin = require('../services/uiSkin');
const { skinStats } = require('../services/uiSkinStats');
const siteBranding = require('../utils/siteBranding');
const clock = require('../utils/clock');
const ntp = require('../utils/ntp');
const ai = require('../config/ai');

const SITE_KEYS = new Set(Object.values(siteBranding.KEYS || {}));

// AI 服务配置（含 API Key）仅管理员可读写，避免学生/教师通过设置接口拿到密钥
const isAdminOnlyKey = key => typeof key === 'string' && key.startsWith('ai.');


// A single, bounded traversal counts files and bytes, without following symlinks.
// Hard-linked copies (merged by storage optimization) share one inode and are counted once.
async function scanDirectory(root, seen = new Set()) {
  let size = 0, fileCount = 0;
  const pending = [root];
  while (pending.length) {
    const directory = pending.pop();
    let entries;
    try { entries = await fs.promises.readdir(directory, { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    for (const entry of entries) {
      const location = path.join(directory, entry.name);
      if (entry.isDirectory()) pending.push(location);
      else if (entry.isFile()) {
        try {
          const info = await stat(location, { bigint: true });
          fileCount++;
          const key = info.ino ? `${info.dev}:${info.ino}` : null;
          if (key && seen.has(key)) continue;
          if (key) seen.add(key);
          size += Number(info.size);
        }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  }
  return { size, fileCount };
}

const settingController = {
  // 获取设置
  async getSetting(req, res) {
    try {
      logger.info('获取设置', { key: req.params.key });
      const { key } = req.params;
      if (isAdminOnlyKey(key) && req.user?.role !== 'admin') return res.status(403).json({ message: '仅管理员可以查看此设置' });
      const setting = await Setting.findOne({ key });
      if (!setting && key === 'rag.enabled') return res.json({ key, value: false });
      if (!setting) {
        logger.warn('设置不存在', { key });
        return res.status(404).json({ message: '设置不存在' });
      }
      res.json(setting.key === 'studentLogoutPassword' ? { key: setting.key, configured: true } : setting);
    } catch (error) {
      logger.error('获取设置失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 更新设置
  async updateSetting(req, res) {
    try {
      logger.info('更新设置', { key: req.params.key });
      const { key } = req.params;
      let { value, description } = req.body;
      if (isAdminOnlyKey(key) && req.user.role !== 'admin') return res.status(403).json({ message: '仅管理员可以修改 AI 服务配置' });
      if (key === 'rag.enabled') {
        if (req.user.role !== 'admin') return res.status(403).json({ message: '仅管理员可以修改此开关' });
        if (typeof value !== 'boolean') return res.status(400).json({ message: '开关必须为布尔值' });
      }
      if (key === 'studentLogoutPassword') {
        if (req.user.role !== 'admin') return res.status(403).json({ message: '仅管理员可以设置退出密码' });
        if (typeof value !== 'string' || value.length > 72) return res.status(400).json({ message: '密码须为字符串，最多72个字符，可留空' });
        value = await require('bcryptjs').hash(value, 12);
      }
      if (key === clock.SETTING_KEY) return res.status(400).json({ message: '请在系统时间中校对' });
      if (SITE_KEYS.has(key)) {
        if (req.user.role !== 'admin') return res.status(403).json({ message: '仅管理员可以修改网站信息' });
        const normalized = siteBranding.normalize(key, value);
        if (normalized.error) return res.status(400).json({ message: normalized.error });
        // 清空即恢复默认
        if (!normalized.value) {
          await Setting.deleteOne({ key });
          return res.json({ key, value: '' });
        }
        value = normalized.value;
      }
      if (key === 'ai.extraBody' && typeof value === 'string' && value.trim()) {
        let parsed;
        try { parsed = JSON.parse(value); } catch { parsed = null; }
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return res.status(400).json({ message: '附加参数必须是 JSON 对象' });
      }
      if (key === resourceFileTypes.SETTING_KEY) {
        if (req.user.role !== 'admin') return res.status(403).json({ message: '仅管理员可以设置教师可上传的文件类型' });
        const { extensions, error } = resourceFileTypes.normalizeExtensions(value);
        if (error) return res.status(400).json({ message: error });
        value = extensions;
      }

      const setting = await Setting.findOneAndUpdate(
        { key },
        { value, description },
        { new: true, upsert: true }
      );

      if (key === resourceFileTypes.SETTING_KEY) resourceFileTypes.clearResourceExtensionsCache();
      if (isAdminOnlyKey(key)) ai.clearAIConfigCache();
      res.json(setting.key === 'studentLogoutPassword' ? { key: setting.key, configured: true } : setting);
    } catch (error) {
      logger.error('更新设置失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 测试 AI 设置：发一个很短的请求
  async testAI(req, res) {
    try {
      const { baseUrl, apiKey, model, extraBody } = req.body || {};
      res.json(await ai.testAIConnection({ baseUrl, apiKey, model, extraBody }));
    } catch (error) {
      logger.error('测试AI设置失败', { error: error.message });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 网站名称、学校名称和图标地址（登录前也要显示，不需要登录）
  async getSiteBranding(req, res) {
    try {
      res.set('Cache-Control', 'no-cache');
      res.json(await siteBranding.getBranding(Setting));
    } catch (error) {
      logger.error('获取网站信息失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 网站图标图片（不需要登录）；地址带版本号，可长期缓存
  async getSiteIcon(req, res) {
    try {
      const setting = await Setting.findOne({ key: siteBranding.KEYS.icon });
      const icon = siteBranding.parseIcon(setting?.value);
      if (!icon) return res.status(404).end();
      res.set({
        'Content-Type': icon.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        // SVG 图标直接打开时不执行其中的脚本
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox"
      });
      res.send(icon.buffer);
    } catch (error) {
      logger.error('获取网站图标失败', { error: error.message, stack: error.stack });
      res.status(500).end();
    }
  },

  // 系统时间：校对后的服务器时间、本机时钟、当前偏移和时区（仅管理员）
  async getSystemTime(req, res) {
    res.json({
      serverTime: Date.now(),
      hostTime: clock.hostNow(),
      offsetMs: clock.getOffset(),
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
    });
  },

  // 与网络时间服务器对比（仅管理员）；连不上时返回 502
  async checkNetworkTime(req, res) {
    try {
      const result = await ntp.queryNetworkTime();
      if (!result) return res.status(502).json({ message: '连不上网络时间服务器' });
      res.json({ server: result.server, diffMs: result.offsetMs - clock.getOffset(), serverTime: Date.now() });
    } catch (error) {
      logger.error('查询网络时间失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 校对系统时间（仅管理员）：source 为 network（按网络时间）、reference（按管理员电脑的时间 time，毫秒）或 reset（恢复本机时钟）
  async calibrateSystemTime(req, res) {
    try {
      const { source, time } = req.body || {};
      let offset;
      if (source === 'reset') offset = 0;
      else if (source === 'network') {
        const result = await ntp.queryNetworkTime();
        if (!result) return res.status(502).json({ message: '连不上网络时间服务器' });
        offset = result.offsetMs;
      } else if (source === 'reference') {
        if (!Number.isFinite(time)) return res.status(400).json({ message: '时间格式不正确' });
        offset = time - clock.hostNow();
      } else return res.status(400).json({ message: '不支持的校对方式' });

      // 不到 1 秒的偏差不校对
      if (Math.abs(offset) < 1000) offset = 0;
      if (Math.abs(offset) > clock.MAX_OFFSET_MS) return res.status(400).json({ message: '时间相差超过一年，请检查服务器时钟' });
      clock.setOffset(offset);
      if (offset) {
        await Setting.findOneAndUpdate({ key: clock.SETTING_KEY }, { value: offset, description: '系统时间校对（相对服务器时钟的毫秒数）' }, { upsert: true });
      } else {
        await Setting.deleteOne({ key: clock.SETTING_KEY });
      }
      logger.info('系统时间已校对', { source, offsetMs: offset, by: req.user?._id || req.user?.id });
      res.json({ serverTime: Date.now(), hostTime: clock.hostNow(), offsetMs: offset });
    } catch (error) {
      logger.error('校对系统时间失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 界面皮肤：每个人读自己的外观、配色、买过的配色和换配色的价格
  async getMySkin(req, res) {
    try {
      res.json(await uiSkin.prefsForUser(req.user._id || req.user.id, req.user.role));
    } catch (error) {
      logger.error('获取界面皮肤失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 每个人（教师、学生、管理员）设置自己的外观和/或配色；学生换到没买过的配色要扣积分（见 services/uiSkin.js）
  async updateMySkin(req, res) {
    try {
      const { value, palette } = req.body || {};
      res.json(await uiSkin.savePrefs(req.user, { value, palette }));
    } catch (error) {
      if (error.status) return res.status(error.status).json({ message: error.message });
      logger.error('保存界面皮肤失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 解锁自定义皮肤（学生花积分，见 config/customSkin.js）
  async unlockCustomSkin(req, res) {
    try {
      res.json(await uiSkin.unlockCustomSkin(req.user));
    } catch (error) {
      if (error.status) return res.status(error.status).json({ message: error.message });
      logger.error('解锁自定义皮肤失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 保存自己设计的皮肤（只保存参数）并换上它
  async saveCustomSkin(req, res) {
    try {
      res.json(await uiSkin.saveCustomSkin(req.user, req.body?.params));
    } catch (error) {
      if (error.status) return res.status(error.status).json({ message: error.message });
      logger.error('保存自定义皮肤失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 界面皮肤使用统计（教师、管理员）：可按行政班筛选
  async getSkinStats(req, res) {
    try {
      const { classId } = req.query;
      if (classId && !mongoose.Types.ObjectId.isValid(classId)) return res.status(400).json({ message: '班级不存在' });
      res.json(await skinStats({ classId: classId || null }));
    } catch (error) {
      logger.error('获取界面皮肤统计失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 教师可上传的学习资源类型（未设置时为默认列表），教师上传时用来限制文件选择框，管理员设置时用来显示
  async getResourceFileTypes(req, res) {
    try {
      const setting = await Setting.findOne({ key: resourceFileTypes.SETTING_KEY });
      res.json({
        extensions: await resourceFileTypes.getAllowedResourceExtensions(),
        customized: !!setting,
        defaults: resourceFileTypes.DEFAULT_RESOURCE_EXTENSIONS,
        blocked: resourceFileTypes.BLOCKED_RESOURCE_EXTENSIONS
      });
    } catch (error) {
      logger.error('获取学习资源类型失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 恢复默认的学习资源类型（删除管理员的设置）
  async resetResourceFileTypes(req, res) {
    try {
      await Setting.deleteOne({ key: resourceFileTypes.SETTING_KEY });
      resourceFileTypes.clearResourceExtensionsCache();
      res.json({ extensions: resourceFileTypes.DEFAULT_RESOURCE_EXTENSIONS, customized: false });
    } catch (error) {
      logger.error('恢复默认学习资源类型失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 获取所有设置
  async getAllSettings(req, res) {
    try {
      logger.info('获取所有设置');
      const settings = await Setting.find();
      res.json(settings
        .filter(s => req.user?.role === 'admin' || !isAdminOnlyKey(s.key))
        .map(s => s.key === 'studentLogoutPassword' ? { key: s.key, configured: true } : s));
    } catch (error) {
      logger.error('获取所有设置失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  },

  // 获取系统统计信息
  async getSystemStats(req, res) {
    try {
      logger.info('获取系统统计信息');
      
      // 统计上传目录信息
      const uploadsPath = path.join(__dirname, '../../uploads');
      const uploadsFolders = {};
      
      // 检查上传目录是否存在
      if (fs.existsSync(uploadsPath)) {
        // 获取上传目录下的所有文件夹
        const folders = await readdir(uploadsPath);
        
        // 统计每个子文件夹的信息
        const seen = new Set();
        for (const folder of folders) {
          const folderPath = path.join(uploadsPath, folder);
          const folderStat = await fs.promises.lstat(folderPath);
          
          // 只统计目录
          if (folderStat.isDirectory()) {
            const { size, fileCount } = await scanDirectory(folderPath, seen);
            
            uploadsFolders[folder] = {
              name: folder,
              size,
              fileCount,
              sizeFormatted: formatBytes(size)
            };
          }
        }
      }
      
      // 计算总大小和总文件数
      const totalSize = Object.values(uploadsFolders).reduce((total, folder) => total + folder.size, 0);
      const totalFileCount = Object.values(uploadsFolders).reduce((total, folder) => total + folder.fileCount, 0);
      
      // 获取当前服务器时间
      const serverTime = new Date();
      
      // 获取当前学期
      const currentSemester = semesterUtils.getCurrentSemester();
      
      // 获取当前有效年级
      const validGrades = semesterUtils.getCurrentValidGrades();
      
      // 获取系统运行信息
      const systemInfo = {
        uptime: process.uptime(), // 系统运行时间（秒）
        memoryUsage: process.memoryUsage(), // 内存使用情况
        cpuUsage: process.cpuUsage(), // CPU使用情况
        nodeVersion: process.version, // Node.js版本
        platform: process.platform, // 平台信息
        arch: process.arch, // 架构信息
        serverTime: serverTime, // 服务器当前时间
        currentSemester: currentSemester, // 当前学期
        validGrades: validGrades // 当前有效年级
      };
      
      // 获取按班级和课程分类的文件统计
      const fileStatsByClass = await getFileStatsByClassAndCourse();
      
      res.json({
        uploadsStats: {
          totalSize,
          totalSizeFormatted: formatBytes(totalSize),
          totalFileCount,
          folders: uploadsFolders
        },
        fileStatsByClass,
        systemInfo
      });
    } catch (error) {
      logger.error('获取系统统计信息失败', { error: error.message, stack: error.stack });
      res.status(500).json({ message: '服务器错误' });
    }
  }
};

// 格式化字节大小为人类可读格式
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// 获取按班级和课程分类的文件统计
async function getFileStatsByClassAndCourse() {
  try {
    logger.info('开始获取按班级和课程分类的文件统计');
    
    const result = {
      courses: {},
      classes: {}
    };
    
    // 获取所有作业提交记录，并关联课程和学生信息
    const submissions = await AssignmentSubmission.find({})
      .populate('course', 'title instructor')
      .populate({
        path: 'course',
        populate: {
          path: 'instructor',
          select: 'name'
        }
      })
      .populate('student', 'name classId')
      .populate({
        path: 'student',
        populate: {
          path: 'classId',
          select: 'grade name'
        }
      })
      .select('course student content.file').lean();
    
    logger.info(`找到 ${submissions.length} 条作业提交记录`);
    
    // 统计每个提交记录的文件信息
    let processedCount = 0;
    let totalFileCount = 0;
    let totalFileSize = 0;
    
    for (const submission of submissions) {
      try {
        const { fileCount, size: fileSize } = await getSubmissionStats(submission);
        
        if (fileCount > 0) {
          totalFileCount += fileCount;
          totalFileSize += fileSize;
          processedCount++;
          
          logger.debug('处理提交记录', {
            submissionId: submission._id,
            fileCount,
            fileSize: formatBytes(fileSize),
            courseName: submission.course?.title,
            className: submission.student?.classId ? `${submission.student.classId.grade}级${submission.student.classId.name}班` : '未知班级'
          });
        }
        
        // 按课程统计
        if (submission.course) {
          const courseTitle = submission.course.title || '未知课程';
          const instructorName = submission.course.instructor?.name || '未知教师';
          
          if (!result.courses[courseTitle]) {
            result.courses[courseTitle] = {
              fileCount: 0,
              size: 0,
              sizeFormatted: '0 B',
              instructor: instructorName
            };
          }
          
          result.courses[courseTitle].fileCount += fileCount;
          result.courses[courseTitle].size += fileSize;
          result.courses[courseTitle].sizeFormatted = formatBytes(result.courses[courseTitle].size);
        }
        
        // 按班级统计
        if (submission.student && submission.student.classId) {
          const classInfo = submission.student.classId;
          const className = `${classInfo.grade}级${classInfo.name}班`;
          
          if (!result.classes[className]) {
            // 统计班级学生数量
            const studentCount = await User.countDocuments({
              classId: classInfo._id,
              role: 'student'
            });
            
            result.classes[className] = {
              fileCount: 0,
              size: 0,
              sizeFormatted: '0 B',
              studentCount
            };
          }
          
          result.classes[className].fileCount += fileCount;
          result.classes[className].size += fileSize;
          result.classes[className].sizeFormatted = formatBytes(result.classes[className].size);
        }
      } catch (error) {
        logger.warn('处理提交记录时出错', { 
          submissionId: submission._id, 
          error: error.message 
        });
      }
    }
    
    // 网页作业的素材：有关联课程的计入课程，按作者所在班级计入班级
    const htmlProjects = await HtmlProject.find({ 'assets.0': { $exists: true } })
      .select('creator assets assetBytes linkedAssignment.course')
      .populate({ path: 'linkedAssignment.course', select: 'title instructor', populate: { path: 'instructor', select: 'name' } })
      .populate({ path: 'creator', select: 'classId', populate: { path: 'classId', select: 'grade name' } })
      .lean()
      .setOptions({ strictPopulate: false });
    for (const project of htmlProjects) {
      const fileCount = project.assets.length;
      const fileSize = project.assetBytes || 0;
      const course = project.linkedAssignment && project.linkedAssignment.course;
      if (course && course.title !== undefined) {
        const courseTitle = course.title || '未知课程';
        const item = result.courses[courseTitle] || (result.courses[courseTitle] = {
          fileCount: 0, size: 0, sizeFormatted: '0 B', instructor: course.instructor?.name || '未知教师'
        });
        item.fileCount += fileCount;
        item.size += fileSize;
        item.sizeFormatted = formatBytes(item.size);
      }
      const classInfo = project.creator && project.creator.classId;
      if (classInfo && classInfo.grade !== undefined) {
        const className = `${classInfo.grade}级${classInfo.name}班`;
        if (!result.classes[className]) {
          result.classes[className] = {
            fileCount: 0, size: 0, sizeFormatted: '0 B',
            studentCount: await User.countDocuments({ classId: classInfo._id, role: 'student' })
          };
        }
        const item = result.classes[className];
        item.fileCount += fileCount;
        item.size += fileSize;
        item.sizeFormatted = formatBytes(item.size);
      }
    }

    logger.info('文件统计处理完成', { 
      totalSubmissions: submissions.length,
      processedWithFiles: processedCount,
      totalFileCount,
      totalFileSize: formatBytes(totalFileSize)
    });
    
    logger.info('文件统计完成', { 
      courseCount: Object.keys(result.courses).length,
      classCount: Object.keys(result.classes).length
    });
    
    return result;
  } catch (error) {
    logger.error('获取文件统计失败', { error: error.message, stack: error.stack });
    return { courses: {}, classes: {} };
  }
}

// 计算单个提交记录的文件数量
async function getSubmissionStats(submission) {
  const file = submission.content?.file;
  let size = 0, fileCount = 0;
  if (!file) return { size, fileCount };
  for (const [storedPath, deleted] of [[file.path, file.fileDeleted], [file.pdfPreviewPath, file.pdfPreviewDeleted]]) {
    if (!storedPath || deleted) continue;
    const location = path.isAbsolute(storedPath) ? storedPath : path.resolve(__dirname, '../..', storedPath);
    try {
      const info = await stat(location);
      if (info.isFile()) { size += info.size; fileCount++; }
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return { size, fileCount };
}

const { runController } = require('../services/maintenanceTasks');
const calculateStats = settingController.getSystemStats;
let cachedStats = null;
let updatedAt = 0;
let refreshing = null;
let refreshError = null;
let failedAt = 0;
let generation = 0;
settingController.invalidateStats = () => { generation++; updatedAt = 0; };
settingController.getSystemStats = (req, res) => {
  if (!refreshing && Date.now() - failedAt > 10000 && (!cachedStats || Date.now() - updatedAt > 5 * 60 * 1000)) {
    refreshError = null;
    const scanGeneration = generation;
    refreshing = runController(calculateStats, req).then(result => {
      cachedStats = result;
      updatedAt = scanGeneration === generation ? Date.now() : 0;
    }).catch(error => { refreshError = error.message; failedAt = Date.now(); })
      .finally(() => { refreshing = null; });
  }
  res.set('Cache-Control', 'no-store');
  if (!cachedStats && refreshError) return res.status(503).json({ message: refreshError });
  if (!cachedStats) return res.status(202).json({ status: 'running', message: refreshError });
  res.json({ ...cachedStats, cache: { updatedAt, refreshing: !!refreshing } });
};
module.exports = settingController;
