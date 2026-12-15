// const Assignment = require('../models/Assignment');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const QuizSubmission = require('../models/QuizSubmission');
const FlowchartSubmission = require('../models/FlowchartSubmission');
const SpreadsheetSubmission = require('../models/SpreadsheetSubmission');
const FillBlankSubmission = require('../models/FillBlankSubmission');
const PythonSubmission = require('../models/PythonSubmission');
const Lesson = require('../models/Lesson');
const Course = require('../models/Course');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { promisify } = require('util');
const mkdir = promisify(fs.mkdir);
const Class = require('../models/Class');
const User = require('../models/User');
const HtmlProject = require('../models/HtmlProject');
const htmlAssetCleanup = require('../services/htmlAssetCleanup');
const logger = require('../utils/logger');
const mongoose = require('mongoose');
const PointsManager = require('../utils/pointsManager');
const { runOfficeAutoGrade } = require('../services/officeSubmissionGrading');
const { isAutomaticGrade, isManualGrade } = require('../services/submissionGradePolicy');
const { withSubmissionLock } = require('../services/submissionLock');
const { safeDownloadPath } = require('../utils/safeDownloadPath');
const { checkAssignmentDownload } = require('../services/downloadAccess');
const teachingAccess = require('../services/teachingAccess');

// 配置上传目录
const UPLOAD_DIR = path.join(__dirname, '../../uploads/assignments');

// 确保上传目录存在
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// 配置文件上传
const storage = multer.diskStorage({
  destination: async function (req, file, cb) {
    // 为每个课程/单元/课时/活动创建独特的目录
    const { courseId, unitId, lessonId, activityId } = req.params;
    const dir = path.join(UPLOAD_DIR, courseId, unitId, lessonId, activityId);

    try {
      await mkdir(dir, { recursive: true });
      cb(null, dir);
    } catch (error) {
      cb(error);
    }
  },
  filename: function (req, file, cb) {
    // 确保文件名是UTF-8编码
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    // 保留原始文件扩展名
    const ext = path.extname(originalName);
    cb(null, uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: (process.env.MAX_ASSIGNMENT_FILE_SIZE || 20) * 1024 * 1024, // 从环境变量读取，默认20MB
    files: 1 // 限制一次只能上传一个文件
  }
});

// 导出upload中间件
exports.upload = upload;



// 提交作业
exports.submitAssignment = async (req, res) => withSubmissionLock(
  [req.user._id, req.params.lessonId, req.params.activityId].join(':'), async () => {
  const file = req.file;
  let saved = false;
  const discardUpload = async () => { if (file?.path && !saved) await fs.promises.unlink(file.path).catch(() => {}); };
  try {
    const { courseId, unitId, lessonId, activityId } = req.params;
    if (!file) return res.status(400).json({success:false,message:'请选择要上传的文件'});
    const lesson = await Lesson.findById(lessonId);
    const activity = lesson?.activities.id(activityId);
    if (!activity || String(lesson.course) !== String(courseId) || String(lesson.unit) !== String(unitId)) {
      await discardUpload();
      return res.status(404).json({success:false,message:'未找到对应活动'});
    }
    const existing = await AssignmentSubmission.findOne({course:courseId,unit:unitId,lesson:lessonId,activity:activityId,student:req.user._id});
    if (isManualGrade(existing)) {
      await discardUpload();
      return res.status(403).json({success:false,message:'作业已由教师人工评分，不能重新提交覆盖'});
    }
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    const storedFile = {filename:file.filename,originalName,path:path.relative(path.join(__dirname,'../..'),file.path).split(path.sep).join('/'),size:file.size,mimeType:file.mimetype,uploadedAt:new Date()};
    if (req.user.role !== 'student') {
      await discardUpload();
      return res.json({success:true,message:'模拟提交成功',submission:{content:{file:storedFile}}});
    }
    let submission;
    const oldFile = existing?.content?.file?.path;
    if (existing) {
      const previousPoints = Number(((existing.grade?.score ?? existing.aiGrade?.score ?? 0) * 10).toFixed(2));
      await PointsManager.reconcileAssignmentPoints(existing.student, previousPoints, existing._id, '迁移作业积分', previousPoints, true);
      submission = await AssignmentSubmission.findOneAndUpdate(
        {_id:existing._id,'content.file.filename':existing.content?.file?.filename,'grade.gradedAt':existing.grade?.gradedAt ?? null},
        {$set:{'content.file':storedFile,submittedAt:new Date(),status:'submitted'},$unset:{grade:1,aiGrade:1,pptAutoGrade:1,excelAutoGrade:1}},
        {new:true,runValidators:true}
      );
      if (!submission) { await discardUpload(); return res.status(409).json({success:false,message:'作业或评分已更新，请刷新后重试'}); }
    } else {
      submission = await AssignmentSubmission.create({student:req.user._id,course:courseId,unit:unitId,lesson:lessonId,activity:activityId,content:{file:storedFile},status:'submitted'});
    }
    saved = true;
    let autoGradeError;
    try {
      // Remove the superseded submission's award even if grading the new file fails.
      await PointsManager.syncAssignmentPoints(submission._id, '重新提交作业');
      const extension = path.extname(originalName).toLowerCase();
      const kind = extension === '.pptx' ? 'ppt' : extension === '.xlsx' ? 'excel' : null;
      if (kind && activity[kind + 'GradingSettings']?.enabled) {
        const graded = await runOfficeAutoGrade(submission, activity, kind);
        submission = graded.submission;
      } else if ((activity.pptGradingSettings?.enabled || activity.excelGradingSettings?.enabled) && !kind) {
        autoGradeError = '自动评阅需要PPTX或XLSX文件，请转换格式后重新提交';
      }
    } catch (error) {
      logger.error('上传后自动评阅失败', {submissionId:submission._id,error:error.message});
      autoGradeError = '文件已保存，自动评阅未完成，请联系教师重试';
      submission = await AssignmentSubmission.findById(submission._id);
    }
    // Delete the superseded file only after the replacement is safely stored.
    if (oldFile && oldFile !== storedFile.path) {
      const oldPath = resolveStoredPath(oldFile);
      if (oldPath && oldPath.startsWith(path.resolve(UPLOAD_DIR) + path.sep)) await fs.promises.unlink(oldPath).catch(() => {});
    }
    res.json({success:true,message:autoGradeError || (submission.grade?.score != null ? '提交成功，自动评阅完成' : '作业提交成功'),autoGradeError,submission});
  } catch (error) {
    await discardUpload();
    logger.error('提交作业失败',{error:error.message});
    res.status(500).json({success:false,message:'提交作业失败',error:error.message});
  }
});

// 获取作业提交历史
exports.getSubmissionHistory = async (req, res) => {
  try {
    const { courseId, unitId, lessonId, activityId } = req.params;
    const studentId = req.user.id;

    logger.info('获取作业提交历史', {
      studentId,
      courseId,
      unitId,
      lessonId,
      activityId
    });

    const submissions = await AssignmentSubmission
      .find({
        course: courseId,
        unit: unitId,
        lesson: lessonId,
        activity: activityId,
        student: studentId
      })
      .sort('-submittedAt');

    logger.debug('查询到的提交记录', {
      count: submissions.length,
      studentId
    });

    res.json(submissions);
  } catch (error) {
    logger.error('获取提交历史失败', {
      error: error.message,
      stack: error.stack,
      params: req.params
    });
    res.status(500).json({ message: error.message });
  }
};

// 获取作业提交详情
exports.getSubmissionDetail = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const studentId = req.user.id;  // 使用 id 字段

    const submission = await AssignmentSubmission
      .findOne({
        _id: submissionId,
        student: studentId
      });

    if (!submission) {
      return res.status(404).json({ message: '未找到提交记录' });
    }

    res.json(submission);
  } catch (error) {
    logger.error('获取提交详情失败:', error);
    res.status(500).json({ message: error.message });
  }
};

// 下载作业文件
exports.downloadAssignmentFile = async (req, res) => {
  try {
    const absolutePath = await safeDownloadPath(UPLOAD_DIR, req.params[0]);
    await checkAssignmentDownload(req.user, absolutePath);

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ message: '文件不存在' });
    }

    const fileName = path.basename(absolutePath);
    const ext = path.extname(fileName).toLowerCase();

    // MIME类型映射
    const mimeTypes = {
      '.pdf': 'application/pdf',
      '.doc': 'application/msword',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      '.xls': 'application/vnd.ms-excel',
      '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      '.ppt': 'application/vnd.ms-powerpoint',
      '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      '.txt': 'text/plain',
      '.py': 'text/plain',
      '.c': 'text/x-c',
      '.cpp': 'text/x-c++'
    };

    res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);

    res.sendFile(absolutePath);
  } catch (error) {
    logger.error('下载文件失败:', error);
    res.status(error.status || (error.code === 'ENOENT' ? 404 : 500)).json({ message: '文件不存在或无权访问' });
  }
};

// 通过提交ID下载作业文件
exports.downloadSubmissionFile = async (req, res) => {
  try {
    const { submissionId } = req.params;
    // 路由已挂载 auth 中间件（支持 ?token=），这里直接使用其校验结果
    const userId = String(req.user._id || req.user.id);
    const userRole = req.user.role;

    const submission = await AssignmentSubmission.findById(submissionId);

    if (!submission) {
      return res.status(404).json({ message: '未找到提交记录' });
    }

    // 权限检查：只有提交者本人或教师可以下载
    if (submission.student.toString() !== userId && userRole !== 'teacher' && userRole !== 'admin') {
      return res.status(403).json({ message: '无权限下载此文件' });
    }

    if (!submission.content?.file?.path) {
      return res.status(404).json({ message: '提交记录中没有文件' });
    }

    const absolutePath = path.join(__dirname, '../..', submission.content.file.path);

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ message: '文件不存在' });
    }

    const fileName = submission.content.file.originalName || path.basename(absolutePath);
    const mimeType = submission.content.file.mimeType || 'application/octet-stream';

    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`);

    res.sendFile(absolutePath);
  } catch (error) {
    logger.error('下载提交文件失败:', error);
    res.status(500).json({ message: '下载文件失败', error: error.message });
  }
};

// 教师获取作业提交列表
exports.getSubmissionsByTeacher = async (req, res) => {
  try {
    const { courseId, unitId, lessonId, activityId } = req.params;

    logger.info('教师获取作业提交列表', {
      teacherId: req.user._id,
      courseId,
      unitId,
      lessonId,
      activityId
    });

    // 验证用户是否为教师
    if (req.user.role !== 'teacher') {
      logger.warn('非教师用户尝试访问作业提交列表', {
        userId: req.user._id,
        role: req.user.role
      });
      return res.status(403).json({ message: '无权限访问' });
    }

    // 获取提交记录并填充学生基本信息（只看自己任教班级的学生，共享课程里看不到其他教师班级的提交）
    const query = { course: courseId, unit: unitId, lesson: lessonId, activity: activityId };
    const allowed = await teachingAccess.reviewableStudentIds(req.user);
    if (allowed) query.student = { $in: allowed };
    const submissions = await AssignmentSubmission
      .find(query)
      .select('-pptAutoGrade.results -excelAutoGrade.results -previousVersions')
      .populate('student', 'name email avatar studentId username gender classId')
      .sort('-submittedAt');

    logger.debug('查询到的提交记录', {
      count: submissions.length,
      teacherId: req.user._id
    });

    // Student class IDs are already populated; avoid fetching the same users again.
    const classIds = [...new Set(submissions.filter(sub=>sub.student?.classId).map(sub=>sub.student.classId.toString()))];

    const classes = await Class.find({
      _id: { $in: classIds },
      status: { $ne: 'archived' }
    }).select('grade name _id');

    // 创建学生ID到班级的映射
    const studentClassMap = {};
    classes.forEach(cls => {
      studentClassMap[cls._id.toString()] = {
        grade: cls.grade,
        className: cls.name
      };
    });

    // 将班级信息添加到提交记录中，并过滤掉已归档班级的提交
    const submissionsWithClass = [];

    for (const submission of submissions) {
      const submissionObj = submission.toObject();
      for (const key of ['pptAutoGrade','excelAutoGrade']) {
        if(submissionObj[key]?.score != null) submissionObj[key]={...submissionObj[key],results:[],detailsLoaded:false};
      }

      // 检查student是否存在
      if (!submission.student) {
        logger.warn('提交记录关联的学生不存在', {
          submissionId: submission._id,
          courseId: submission.course,
          lessonId: submission.lesson
        });
        // 为不存在的学生添加占位信息
        submissionObj.student = {
          name: '已删除的用户',
          email: '',
          avatar: '',
          studentId: '',
          username: '',
          gender: '',
          classId: null,
          grade: '',
          className: ''
        };
        submissionsWithClass.push(submissionObj);
        continue;
      }

      // 添加班级信息
      const studentClassId = submission.student.classId?.toString();
      if (studentClassId) {
        if (studentClassMap[studentClassId]) {
          submissionObj.student.grade = studentClassMap[studentClassId].grade;
          submissionObj.student.className = studentClassMap[studentClassId].className;
          submissionsWithClass.push(submissionObj);
        }
        // 如果有班级ID但不在映射中（已被归档的班级），则直接丢弃该记录，不放入结果中
      } else {
        // 如果没有找到班级信息（未分配班级），设置为空值并保留
        submissionObj.student.grade = '';
        submissionObj.student.className = '';
        submissionsWithClass.push(submissionObj);
      }
    }

    res.json(submissionsWithClass);
  } catch (error) {
    logger.error('获取提交列表失败', {
      error: error.message,
      stack: error.stack,
      params: req.params
    });
    res.status(500).json({ message: error.message });
  }
};

// 教师批阅作业
exports.gradeSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;
    const { grade, aiGrade, status } = req.body;

    logger.info('开始批阅作业', {
      teacherId: req.user._id,
      submissionId,
      hasGrade: !!grade,
      hasAiGrade: !!aiGrade,
      status
    });

    // 验证用户是否为教师
    if (req.user.role !== 'teacher') {
      logger.warn('非教师用户尝试批阅作业', {
        userId: req.user._id,
        role: req.user.role
      });
      return res.status(403).json({ message: '无权限访问' });
    }

    const submission = await AssignmentSubmission.findById(submissionId);

    // 如果在AssignmentSubmission中未找到，尝试查找SpreadsheetSubmission
    if (!submission) {
      const spreadsheetSubmission = await SpreadsheetSubmission.findById(submissionId);

      if (!spreadsheetSubmission) {
        logger.warn('未找到提交记录', { submissionId });
        return res.status(404).json({ message: '未找到提交记录' });
      }

      // 处理SpreadsheetSubmission的评分
      const oldScore = spreadsheetSubmission.grade?.score;
      const studentId = spreadsheetSubmission.userId;

      // 如果score为null，则清除评分
      if (grade?.score === null) {
        spreadsheetSubmission.grade = null;
        spreadsheetSubmission.status = 'submitted';  // 恢复为已提交状态

        // 如果原先有评分，则需要扣除相应积分
        if (oldScore !== undefined && oldScore !== null) {
          try {
            const normalizedOldScore = Math.min(10, Math.max(0, Math.round(oldScore / 10)));
            await PointsManager.deductPoints(
              studentId,
              normalizedOldScore * 10,
              'task_completion_revoked',
              '作业评分已清除',
              submissionId
            );
            logger.info('清除评分时已扣除相应积分', { studentId, oldScore });
          } catch (pointsError) {
            logger.error('清除评分时扣除积分失败', { error: pointsError.message });
          }
        }
      } else {
        spreadsheetSubmission.grade = {
          score: grade?.score,
          feedback: grade?.feedback || '',
          gradedAt: new Date(),
          gradedBy: req.user._id
        };
        spreadsheetSubmission.status = 'graded';

        // 更新积分 (分数范围0-10，积分 = 分数 * 10)
        if (grade?.score !== undefined && grade?.score !== null) {
          try {
            // SpreadsheetSubmission的grade.score范围是0-100，需要转换为0-10
            const normalizedNewScore = Math.min(10, Math.max(0, Math.round(grade.score / 10)));
            const normalizedOldScore = oldScore !== undefined && oldScore !== null
              ? Math.min(10, Math.max(0, Math.round(oldScore / 10)))
              : null;

            await PointsManager.updatePoints(
              studentId,
              normalizedNewScore * 10,  // 新积分
              normalizedOldScore !== null ? normalizedOldScore * 10 : null, // 旧积分
              submissionId,
              'task_completion',
              `表格作业评分: ${normalizedNewScore}分`
            );
            logger.info('表格作业评分积分更新成功', {
              studentId,
              submissionId,
              score: grade.score,
              normalizedScore: normalizedNewScore
            });
          } catch (pointsError) {
            logger.error('表格作业评分积分更新失败', { error: pointsError.message });
          }
        }
      }

      await spreadsheetSubmission.save();

      logger.info(grade?.score === null ? '表格作业评分已清除' : '表格作业批阅完成', {
        submissionId,
        status: spreadsheetSubmission.status
      });

      return res.json({
        success: true,
        message: grade?.score === null ? '评分已清除' : '批阅成功',
        data: spreadsheetSubmission
      });
    }

    // 保存评分前的状态和分数，用于计算积分变化
    const oldStatus = submission.status;
    const oldScore = submission.grade?.score;
    const oldAiScore = submission.aiGrade?.score;
    const oldGradedAt = submission.grade?.gradedAt ?? null;
    const persistGrade = async () => {
      const updated = await AssignmentSubmission.findOneAndUpdate(
        {_id:submission._id,'content.file.filename':submission.content?.file?.filename,'grade.gradedAt':oldGradedAt},
        {$set:{grade:submission.grade || null,aiGrade:submission.aiGrade || null,status:submission.status,pptAutoGrade:submission.pptAutoGrade || null,excelAutoGrade:submission.excelAutoGrade || null}},
        {new:true,runValidators:true}
      );
      if (!updated) throw new Error('作业或评分已更新，请刷新后重试');
    };

    // 记录学生ID，用于后续积分处理
    const studentId = submission.student;
    const previousPoints = Number(((oldScore ?? oldAiScore ?? 0) * 10).toFixed(2));
    await PointsManager.reconcileAssignmentPoints(studentId, previousPoints, submissionId, '迁移作业积分', previousPoints, true);

    // 如果是清除评分的情况
    if (grade?.score === null && (!aiGrade || aiGrade.score === null)) {
      logger.info('清除作业评分', { submissionId });
      submission.grade = undefined;
      submission.aiGrade = undefined;
      submission.status = 'submitted';
      submission.pptAutoGrade = undefined;
      submission.excelAutoGrade = undefined;
      await persistGrade();

      // 如果原先有评分，则需要扣除相应积分
      if (oldScore != null || oldAiScore != null) {
        try {
          await PointsManager.syncAssignmentPoints(submissionId, '清除作业评分');
          logger.info('清除评分时已扣除相应积分', {
            studentId,
            oldScore,
            points: oldScore * 10
          });
        } catch (error) {
          logger.error('清除评分时扣除积分失败', {
            error: error.message,
            studentId,
            submissionId
          });
          // 继续处理，不因积分失败而中断主流程
        }
      }
    } else {
      // 正常评分的情况
      let newScore = null;

      if (grade) {
        logger.info('更新教师评分', {
          submissionId,
          score: grade.score,
          teacherId: req.user.id
        });
        submission.grade = {
          ...grade,
          source: 'manual',
          gradedBy: req.user.id,
          gradedAt: new Date()
        };
        newScore = grade.score;
      }

      if (aiGrade) {
        logger.info('更新AI评分', {
          submissionId,
          score: aiGrade.score
        });
        submission.aiGrade = aiGrade;

        // 如果没有教师评分，则使用AI评分作为最终分数
        if (!grade && aiGrade.score !== null && aiGrade.score !== undefined) {
          newScore = aiGrade.score;
        }
      }

      if (status) {
        submission.status = status;
      } else if (grade?.score !== undefined) {
        submission.status = 'graded';
      }

      await persistGrade();

      // 计算最终展示给学生的分数
      // 教师评分优先，其次是AI评分
      const finalScore = submission.grade?.score !== undefined ?
        submission.grade.score :
        submission.aiGrade?.score;

      // 处理积分变化
      if (finalScore !== undefined) {
        try {
          // 更新积分，参数为：学生ID、新分数、旧分数、提交ID、积分类型、描述
          await PointsManager.syncAssignmentPoints(submissionId, '作业评分');
          logger.info('已更新作业评分相关积分', {
            studentId,
            oldScore,
            oldAiScore,
            finalScore,
            points: finalScore * 10
          });
        } catch (error) {
          logger.error('更新作业评分积分失败', {
            error: error.message,
            studentId,
            submissionId
          });
          // 继续处理，不因积分失败而中断主流程
        }
      }
    }


    logger.info('作业批阅完成', {
      submissionId,
      status: submission.status
    });

    res.json({
      success: true,
      message: grade?.score === null ? '清除评分成功' : '批阅成功',
      data: submission
    });
  } catch (error) {
    logger.error('批阅作业失败', {
      error: error.message,
      stack: error.stack,
      submissionId: req.params.submissionId
    });
    res.status(500).json({ message: error.message });
  }
};

function resolveStoredPath(storedPath) {
  if (!storedPath) return null;
  if (path.isAbsolute(storedPath)) return storedPath;
  return path.join(__dirname, '../..', storedPath);
}

// 教师触发 PPT 自动批阅
exports.autoGradePptSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;

    if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '无权限访问' });
    }

    const submission = await AssignmentSubmission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ success: false, message: '未找到提交记录' });
    }

    const studentFile = submission.content?.file;
    if (!studentFile?.path || !/\.pptx$/i.test(studentFile.originalName || studentFile.filename || '')) {
      return res.status(400).json({ success: false, message: '该提交不是PPTX文件，暂不支持自动批阅' });
    }

    const lesson = await Lesson.findById(submission.lesson);
    if (!lesson) {
      return res.status(404).json({ success: false, message: '未找到课时' });
    }

    const activity = lesson.activities.id(submission.activity) ||
      lesson.activities.find(item => item._id?.toString() === submission.activity?.toString());
    if (!activity) {
      return res.status(404).json({ success: false, message: '未找到对应活动' });
    }

    const pptSettings = activity.pptGradingSettings || {};
    if (!pptSettings.enabled) {
      return res.status(400).json({
        success: false,
        message: '该活动尚未开启PPT自动批阅。请先在活动编辑页上传原始PPT和参考答案PPT并保存得分点。'
      });
    }

    const studentPath = resolveStoredPath(studentFile.path);
    const referencePath = resolveStoredPath(pptSettings.referenceFile?.path);
    const originalPath = pptSettings.originalFile?.path ? resolveStoredPath(pptSettings.originalFile.path) : null;

    if (!studentPath || !fs.existsSync(studentPath)) {
      return res.status(404).json({ success: false, message: '学生PPT文件不存在' });
    }
    // 已保存得分点时只按得分点评分，不再需要参考答案与原始文件
    if (!pptSettings.rules?.length) {
      if (!referencePath || !fs.existsSync(referencePath)) {
        return res.status(404).json({ success: false, message: '尚无得分点且参考答案PPT文件不存在，请重新上传' });
      }
      if (originalPath && !fs.existsSync(originalPath)) {
        return res.status(404).json({ success: false, message: '尚无得分点且原始PPT文件不存在，请重新上传' });
      }
    }

    const graded = await runOfficeAutoGrade(submission, activity, 'ppt', req.user._id);
    const result = graded.result;

    res.json({
      success: true,
      message: 'PPT自动批阅完成',
      data: {
        score: result.score,
        feedback: result.feedback,
        passedCount: result.passedCount,
        totalRules: result.totalRules,
        results: result.results,
        submission: graded.submission
      }
    });
  } catch (error) {
    logger.error('PPT自动批阅失败', {
      error: error.message,
      stack: error.stack,
      submissionId: req.params.submissionId
    });
    res.status(500).json({
      success: false,
      message: 'PPT自动批阅失败',
      error: error.message
    });
  }
};

// 获取PDF预览
exports.getPdfPreview = async (req, res) => {
  try {
    const { submissionId } = req.params;
    logger.info('请求预览提交ID:', { submissionId });

    // 路由已挂载 auth 中间件（支持 ?token=），这里直接使用其校验结果
    const viewer = { id: req.user._id || req.user.id, role: req.user.role };

    const submission = await AssignmentSubmission.findById(submissionId);
    if (!submission) {
      logger.warn('未找到提交记录:', { submissionId });
      return res.status(404).json({ message: '提交记录不存在' });
    }

    // 只有提交者本人或教师/管理员可以查看
    if (String(submission.student) !== String(viewer.id) && viewer.role !== 'teacher' && viewer.role !== 'admin') {
      return res.status(403).json({ message: '无权限查看此文件' });
    }

    if (!submission.content.file) {
      logger.warn('提交记录中没有文件:', { submissionId });
      return res.status(404).json({ message: '提交记录中没有文件' });
    }

    const file = submission.content.file;
    logger.debug('文件信息:', {
      originalName: file.originalName,
      path: file.path,
      pdfPreviewPath: file.pdfPreviewPath,
      mimeType: file.mimeType
    });

    // 检查是否是Python或文本文件
    const fileExt = path.extname(file.originalName).toLowerCase();
    const isPythonOrText = fileExt === '.py' || file.mimeType === 'text/plain';

    if (isPythonOrText) {
      // 处理Python和文本文件
      const filePath = path.join(__dirname, '../..', file.path);

      if (!fs.existsSync(filePath)) {
        logger.warn('Python或文本文件不存在:', { filePath });
        return res.status(404).json({ message: '文件不存在' });
      }

      try {
        // 读取文件内容
        const fileContent = await fs.promises.readFile(filePath, 'utf-8');
        // 即使文件为空，也返回一个空字符串，而不是报错
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.send(fileContent || ''); // 确保返回空字符串而不是null或undefined
      } catch (error) {
        logger.error('读取Python或文本文件失败:', { error: error.message, filePath });
        return res.status(500).json({ message: '读取文件失败', error: error.message });
      }
    }

    // 如果不是Python或文本文件，处理PDF预览
    // 如果有PDF预览路径，优先使用PDF预览路径，否则使用原始文件路径
    const previewPath = file.pdfPreviewPath || file.path;

    logger.debug('预览路径:', { previewPath });
    const absolutePath = path.join(__dirname, '../..', previewPath);
    logger.debug('绝对路径:', { absolutePath });

    if (!fs.existsSync(absolutePath)) {
      logger.warn('预览文件不存在:', { absolutePath });
      // 尝试直接使用原始文件
      const originalPath = path.join(__dirname, '../..', file.path);
      logger.debug('尝试使用原始文件:', { originalPath });

      if (!fs.existsSync(originalPath)) {
        logger.error('原始文件也不存在:', { originalPath });
        return res.status(404).json({ message: '预览文件不存在' });
      }

      // 检查文件大小
      const stats = fs.statSync(originalPath);
      logger.debug('原始文件大小:', { size: stats.size });

      // 设置响应头
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Content-Disposition', 'inline; filename="' + encodeURIComponent(file.originalName) + '"');

      // 使用流发送文件
      const fileStream = fs.createReadStream(originalPath);
      fileStream.on('error', (error) => {
        logger.error('文件流错误:', { error: error.message });
        if (!res.headersSent) {
          res.status(500).json({ message: '读取文件失败', error: error.message });
        }
      });

      return fileStream.pipe(res);
    }

    // 检查预览文件大小
    const stats = fs.statSync(absolutePath);
    logger.debug('预览文件大小:', { size: stats.size });

    // 设置响应头
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Content-Disposition', 'inline; filename="' + encodeURIComponent(path.basename(file.originalName)) + '"');

    // 使用流发送文件
    const fileStream = fs.createReadStream(absolutePath);
    fileStream.on('error', (error) => {
      logger.error('文件流错误:', { error: error.message });
      if (!res.headersSent) {
        res.status(500).json({ message: '读取文件失败', error: error.message });
      }
    });

    fileStream.pipe(res);
  } catch (error) {
    logger.error('获取预览失败:', { error: error.message, stack: error.stack });
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: '无效的token', error: error.message });
    }
    res.status(500).json({ message: '获取预览失败', error: error.message });
  }
};

// 下载PDF预览文件
exports.downloadPdfPreview = async (req, res) => {
  try {
    const filePath = await safeDownloadPath(PDF_DIR, req.params[0]);
    await checkAssignmentDownload(req.user, filePath, true);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: '预览文件不存在' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');

    res.sendFile(filePath);
  } catch (error) {
    logger.error('下载PDF预览失败:', error);
    res.status(error.status || (error.code === 'ENOENT' ? 404 : 500)).json({ message: '预览文件不存在或无权访问' });
  }
};

// 获取Excel数据 - 用于SpreadsheetEditor显示
exports.getExcelData = async (req, res) => {
  try {
    const { submissionId } = req.params;
    logger.info('请求Excel数据，提交ID:', { submissionId });

    // 定义限制常量，防止大文件导致服务器卡死
    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
    const MAX_ROWS = 500;
    const MAX_COLS = 50;
    const MAX_CELLS_PER_SHEET = 10000;

    // 路由已挂载 auth 中间件（支持 ?token=），这里直接使用其校验结果
    const viewer = { id: req.user._id || req.user.id, role: req.user.role };

    const submission = await AssignmentSubmission.findById(submissionId);
    if (!submission) {
      logger.warn('未找到提交记录:', { submissionId });
      return res.status(404).json({ success: false, message: '提交记录不存在' });
    }

    // 只有提交者本人或教师/管理员可以查看
    if (String(submission.student) !== String(viewer.id) && viewer.role !== 'teacher' && viewer.role !== 'admin') {
      return res.status(403).json({ success: false, message: '无权限查看此文件' });
    }

    if (!submission.content.file) {
      logger.warn('提交记录中没有文件:', { submissionId });
      return res.status(404).json({ success: false, message: '提交记录中没有文件' });
    }

    const file = submission.content.file;
    const fileExt = path.extname(file.originalName).toLowerCase();

    // 检查是否是Excel文件
    if (fileExt !== '.xlsx' && fileExt !== '.xls') {
      logger.warn('不是Excel文件:', { fileExt, originalName: file.originalName });
      return res.status(400).json({ success: false, message: '文件不是Excel格式' });
    }

    const filePath = path.join(__dirname, '../..', file.path);

    if (!fs.existsSync(filePath)) {
      logger.warn('Excel文件不存在:', { filePath });
      return res.status(404).json({ success: false, message: '文件不存在' });
    }

    // 检查文件大小
    const fileStats = fs.statSync(filePath);
    if (fileStats.size > MAX_FILE_SIZE) {
      logger.warn('Excel文件过大:', { filePath, size: fileStats.size, maxSize: MAX_FILE_SIZE });
      return res.status(400).json({
        success: false,
        message: `Excel文件过大 (${(fileStats.size / 1024 / 1024).toFixed(2)}MB)，最大支持 ${MAX_FILE_SIZE / 1024 / 1024}MB。请下载原文件查看。`,
        canDownload: true
      });
    }

    // 使用xlsx库读取Excel文件
    const XLSX = require('xlsx');
    let workbook;
    try {
      workbook = XLSX.readFile(filePath, {
        sheetRows: MAX_ROWS + 1,  // 限制读取的行数
        cellFormula: true,
        cellText: true
      });
    } catch (xlsxError) {
      logger.error('Excel文件读取失败:', { error: xlsxError.message, filePath });
      return res.status(400).json({
        success: false,
        message: 'Excel文件读取失败，文件可能已损坏。请下载原文件查看。',
        canDownload: true
      });
    }

    let isTruncated = false;
    let truncationMessage = '';

    // 转换为SpreadsheetEditor格式
    const sheets = workbook.SheetNames.map((sheetName, index) => {
      const worksheet = workbook.Sheets[sheetName];
      const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');

      // 计算实际范围并应用限制
      const actualRows = range.e.r - range.s.r + 1;
      const actualCols = range.e.c - range.s.c + 1;
      const maxRow = Math.min(range.e.r, range.s.r + MAX_ROWS - 1);
      const maxCol = Math.min(range.e.c, range.s.c + MAX_COLS - 1);

      if (actualRows > MAX_ROWS || actualCols > MAX_COLS) {
        isTruncated = true;
        truncationMessage = `表格数据已截断：原始 ${actualRows} 行 × ${actualCols} 列，仅显示前 ${Math.min(actualRows, MAX_ROWS)} 行 × ${Math.min(actualCols, MAX_COLS)} 列`;
        logger.warn('Excel数据被截断:', { sheetName, actualRows, actualCols, maxRow, maxCol });
      }

      // 创建celldata数组
      const celldata = [];
      let cellCount = 0;

      for (let row = range.s.r; row <= maxRow && cellCount < MAX_CELLS_PER_SHEET; row++) {
        for (let col = range.s.c; col <= maxCol && cellCount < MAX_CELLS_PER_SHEET; col++) {
          const cellAddress = XLSX.utils.encode_cell({ r: row, c: col });
          const cell = worksheet[cellAddress];

          if (cell) {
            const cellValue = {
              v: cell.v, // 值
              m: cell.w || String(cell.v || ''), // 显示文本
              ct: { fa: 'General', t: cell.t === 'n' ? 'n' : 'g' } // 格式
            };

            // 如果有公式，添加公式字段
            if (cell.f) {
              cellValue.f = '=' + cell.f; // FortuneSheet需要以=开头的公式
            }

            celldata.push({
              r: row,
              c: col,
              v: cellValue
            });
            cellCount++;
          }
        }
      }

      if (cellCount >= MAX_CELLS_PER_SHEET) {
        isTruncated = true;
        truncationMessage = `表格单元格数量过多，仅显示前 ${MAX_CELLS_PER_SHEET} 个单元格`;
      }

      return {
        name: sheetName,
        index: index,
        status: index === 0 ? 1 : 0,
        order: index,
        row: Math.min(Math.max(maxRow + 1, 50), MAX_ROWS),
        column: Math.min(Math.max(maxCol + 1, 26), MAX_COLS),
        config: {},
        celldata: celldata
      };
    });

    logger.info('Excel数据解析完成', {
      submissionId,
      sheetCount: sheets.length,
      fileName: file.originalName,
      isTruncated
    });

    res.json({
      success: true,
      data: sheets,
      fileName: file.originalName,
      isTruncated,
      truncationMessage
    });

  } catch (error) {
    logger.error('获取Excel数据失败:', { error: error.message, stack: error.stack });
    res.status(500).json({ success: false, message: '获取Excel数据失败', error: error.message });
  }
};

// 获取学生的所有作业提交记录（聚合所有活动类型，不含打字）
/**
 * 学生首页的测验结果：按答对题数算正确率（各测验题数和分值不同，分数不好比较）；
 * 老师设置“提交后不显示分数”时不返回分数和正确率；问卷、量表没有对错，不算正确率。
 */
const quizSubmissionSummary = (sub) => {
  const activity = (sub.lessonId?.activities || []).find(a => a?._id && sub.activityId && String(a._id) === String(sub.activityId));
  const showScore = activity?.quizSettings?.showScoreAfterSubmit !== false;
  const judged = (sub.answers || []).filter(a => typeof a?.isCorrect === 'boolean');
  const correctCount = judged.filter(a => a.isCorrect).length;
  if (!showScore) return { scoreHidden: true };
  return {
    score: sub.score,
    ...(judged.length ? { accuracy: Math.round((correctCount / judged.length) * 100), correctCount, questionCount: judged.length } : {})
  };
};
exports.quizSubmissionSummary = quizSubmissionSummary;

exports.getStudentSubmissions = async (req, res) => {
  try {
    const studentId = req.user._id;
    logger.info('获取学生活动提交记录', { studentId });

    // 并行获取所有类型的提交记录
    const [
      assignmentSubmissions,
      quizSubmissions,
      flowchartSubmissions,
      spreadsheetSubmissions,
      fillBlankSubmissions,
      pythonSubmissions
    ] = await Promise.all([
      // 1. AssignmentSubmission (文件作业 + HTML)
      AssignmentSubmission.find({ student: studentId })
        .populate({ path: 'course', select: 'title' })
        .populate({ path: 'lesson', select: 'title activities' })
        .sort('-submittedAt')
        .limit(20)
        .lean(),

      // 2. QuizSubmission (测验)
      QuizSubmission.find({ studentId: studentId, status: 'SUBMITTED' })
        .populate({ path: 'lessonId', select: 'title activities course unit' })
        .sort('-submitTime')
        .limit(20)
        .lean(),

      // 3. FlowchartSubmission (流程图)
      FlowchartSubmission.find({ userId: studentId, status: { $ne: 'draft' } })
        .populate({ path: 'lessonId', select: 'title activities course unit' })
        .sort('-submittedAt')
        .limit(20)
        .lean(),

      // 4. SpreadsheetSubmission (表格)
      SpreadsheetSubmission.find({ userId: studentId })
        .populate({ path: 'lessonId', select: 'title activities course unit' })
        .sort('-submittedAt')
        .limit(20)
        .lean(),

      // 5. FillBlankSubmission (填空)
      FillBlankSubmission.find({ studentId: studentId, status: 'submitted' })
        .populate({ path: 'lessonId', select: 'title activities course unit' })
        .sort('-submittedAt')
        .limit(20)
        .lean(),

      // 6. PythonSubmission (Python)
      PythonSubmission.find({ studentId: studentId, status: 'submitted' })
        .populate({ path: 'lessonId', select: 'title activities course unit' })
        .sort('-submittedAt')
        .limit(20)
        .lean()
    ]);

    // 辅助函数：从lesson.activities中查找活动信息（标题、类型）
    const findActivityInfo = (lesson, activityId) => {
      if (!lesson?.activities || !activityId) return null;
      const activity = lesson.activities.find(
        act => act._id && act._id.toString() === activityId.toString()
      );
      return activity ? {
        title: activity.title || null,
        type: activity.activityType || null,
        lessonName: lesson.title || null
      } : null;
    };

    // 格式化 AssignmentSubmission
    const formattedAssignments = assignmentSubmissions.map(sub => {
      const info = findActivityInfo(sub.lesson, sub.activity);
      return {
        id: sub._id,
        type: info?.type || 'assignment',
        title: info?.title || '文件作业',
        lessonName: info?.lessonName || sub.lesson?.title || null,
        courseName: sub.course?.title || '未知课程',
        status: sub.status || 'submitted',
        score: sub.grade?.score,
        gradeSource: sub.grade?.source || (isAutomaticGrade(sub) ? 'automatic' : sub.grade?.score != null ? 'manual' : null),
        canResubmit: !isManualGrade(sub),
        allowedFormats: sub.lesson?.activities?.find(item => String(item._id) === String(sub.activity))?.allowedFormats || [],
        pptAutoGrade: sub.pptAutoGrade,
        excelAutoGrade: sub.excelAutoGrade,
        submitTime: sub.submittedAt,
        feedback: sub.grade?.feedback,
        aiGrade: sub.aiGrade,
        content: sub.content ? {
          file: {
            originalName: sub.content.file?.originalName,
            path: sub.content.file?.path,
            size: sub.content.file?.size,
            mimeType: sub.content.file?.mimeType
          }
        } : null,
        // 导航相关字段
        lessonId: sub.lesson?._id,
        courseId: sub.course?._id,
        unitId: sub.unit,
        activityId: sub.activity
      };
    });

    // 格式化 QuizSubmission
    const formattedQuizzes = quizSubmissions.map(sub => {
      const info = findActivityInfo(sub.lessonId, sub.activityId);
      return {
        id: sub._id,
        type: info?.type || 'quiz',
        title: info?.title || '测验',
        lessonName: info?.lessonName || sub.lessonId?.title || null,
        courseName: info?.lessonName || sub.lessonId?.title || '课程测验',
        status: 'submitted',
        ...quizSubmissionSummary(sub),
        submitTime: sub.submitTime,
        feedback: null,
        content: null,
        lessonId: sub.lessonId?._id,
        courseId: sub.lessonId?.course,
        unitId: sub.lessonId?.unit,
        activityId: sub.activityId
      };
    });

    // 格式化 FlowchartSubmission
    const formattedFlowcharts = flowchartSubmissions.map(sub => {
      const info = findActivityInfo(sub.lessonId, sub.activityId);
      return {
        id: sub._id,
        type: info?.type || 'flowchart',
        title: info?.title || '流程图',
        lessonName: info?.lessonName || sub.lessonId?.title || null,
        courseName: info?.lessonName || sub.lessonId?.title || '流程图活动',
        status: sub.status,
        score: sub.grade?.score,
        submitTime: sub.submittedAt,
        feedback: sub.grade?.feedback,
        content: null,
        lessonId: sub.lessonId?._id,
        courseId: sub.lessonId?.course,
        unitId: sub.lessonId?.unit,
        activityId: sub.activityId
      };
    });

    // 格式化 SpreadsheetSubmission
    const formattedSpreadsheets = spreadsheetSubmissions.map(sub => {
      const info = findActivityInfo(sub.lessonId, sub.activityId);
      return {
        id: sub._id,
        type: info?.type || 'spreadsheet',
        title: info?.title || '表格',
        lessonName: info?.lessonName || sub.lessonId?.title || null,
        courseName: info?.lessonName || sub.lessonId?.title || '表格活动',
        status: sub.status,
        score: sub.grade?.score,
        submitTime: sub.submittedAt,
        feedback: sub.grade?.feedback,
        content: null,
        lessonId: sub.lessonId?._id,
        courseId: sub.lessonId?.course,
        unitId: sub.lessonId?.unit,
        activityId: sub.activityId
      };
    });

    // 格式化 FillBlankSubmission
    const formattedFillBlanks = fillBlankSubmissions.map(sub => {
      const info = findActivityInfo(sub.lessonId, sub.activityId);
      return {
        id: sub._id,
        type: info?.type || 'fillBlank',
        title: info?.title || '填空',
        lessonName: info?.lessonName || sub.lessonId?.title || null,
        courseName: info?.lessonName || sub.lessonId?.title || '填空活动',
        status: sub.status,
        score: sub.autoScore ?? sub.grade?.bonusScore,
        submitTime: sub.submittedAt,
        feedback: sub.grade?.feedback,
        content: null,
        lessonId: sub.lessonId?._id,
        courseId: sub.lessonId?.course,
        unitId: sub.lessonId?.unit,
        activityId: sub.activityId
      };
    });

    // 格式化 PythonSubmission
    const formattedPythons = pythonSubmissions.map(sub => {
      const info = findActivityInfo(sub.lessonId, sub.activityId);
      return {
        id: sub._id,
        type: info?.type || 'python',
        title: info?.title || 'Python编程',
        lessonName: info?.lessonName || sub.lessonId?.title || null,
        courseName: info?.lessonName || sub.lessonId?.title || 'Python活动',
        status: sub.status,
        score: sub.score,
        submitTime: sub.submittedAt,
        feedback: sub.feedback,
        content: null,
        lessonId: sub.lessonId?._id,
        courseId: sub.lessonId?.course,
        unitId: sub.lessonId?.unit,
        activityId: sub.activityId
      };
    });

    // 合并所有提交记录
    const allSubmissions = [
      ...formattedAssignments,
      ...formattedQuizzes,
      ...formattedFlowcharts,
      ...formattedSpreadsheets,
      ...formattedFillBlanks,
      ...formattedPythons
    ];

    // 按提交时间排序（最新在前）
    allSubmissions.sort((a, b) => {
      const timeA = a.submitTime ? new Date(a.submitTime).getTime() : 0;
      const timeB = b.submitTime ? new Date(b.submitTime).getTime() : 0;
      return timeB - timeA;
    });
    // 限制返回数量
    const limitedSubmissions = allSubmissions.slice(0, 20);

    logger.debug('查询到的提交记录', {
      total: allSubmissions.length,
      returned: limitedSubmissions.length,
      studentId
    });

    res.json({
      success: true,
      data: limitedSubmissions
    });
  } catch (error) {
    logger.error('获取学生活动提交记录失败', {
      error: error.message,
      stack: error.stack,
      studentId: req.user._id
    });
    res.status(500).json({
      success: false,
      message: '获取活动提交记录失败',
      error: error.message
    });
  }
};

// 以下是文件清理相关的函数

/**
 * 获取作业文件统计信息
 */
exports.getAssignmentFilesStats = async (req, res) => {
  try {
    logger.info('获取作业文件统计信息');

    // 统计文件夹大小和文件数量
    const assignmentsDir = path.join(__dirname, '../../uploads/assignments');
    const pdfPreviewsDir = path.join(__dirname, '../../uploads/pdf_previews');

    let assignmentsStats = { size: 0, count: 0, sizeFormatted: '0 Bytes' };
    let pdfPreviewsStats = { size: 0, count: 0, sizeFormatted: '0 Bytes' };

    // 检查目录是否存在
    if (fs.existsSync(assignmentsDir)) {
      assignmentsStats.size = await getDirSize(assignmentsDir);
      assignmentsStats.count = await getFileCount(assignmentsDir);
      assignmentsStats.sizeFormatted = formatBytes(assignmentsStats.size);
    }

    if (fs.existsSync(pdfPreviewsDir)) {
      pdfPreviewsStats.size = await getDirSize(pdfPreviewsDir);
      pdfPreviewsStats.count = await getFileCount(pdfPreviewsDir);
      pdfPreviewsStats.sizeFormatted = formatBytes(pdfPreviewsStats.size);
    }

    // 获取课程和班级统计
    const courseStats = await getCourseStats();
    const classStats = await getClassStats();

    res.json({
      success: true,
      data: {
        assignments: assignmentsStats,
        pdfPreviews: pdfPreviewsStats,
        totalSize: assignmentsStats.size + pdfPreviewsStats.size,
        totalSizeFormatted: formatBytes(assignmentsStats.size + pdfPreviewsStats.size),
        totalCount: assignmentsStats.count + pdfPreviewsStats.count,
        courseStats,
        classStats
      }
    });
  } catch (error) {
    logger.error('获取作业文件统计信息失败', { error: error.message, stack: error.stack });
    res.status(500).json({
      success: false,
      message: '获取作业文件统计信息失败',
      error: error.message
    });
  }
};

/**
 * 构建过滤查询条件
 */
function buildFilterQuery(filters) {
  logger.info('构建查询条件，原始过滤器:', JSON.stringify(filters, null, 2));

  const query = {};

  // 课程ID过滤 - 使用course字段，因为AssignmentSubmission模型中是course
  if (filters.courseIds && filters.courseIds.length > 0) {
    try {
      const courseObjectIds = filters.courseIds.map(id =>
        typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
      );
      query.course = { $in: courseObjectIds };
      logger.info('添加课程过滤条件:', JSON.stringify(query.course));
    } catch (error) {
      logger.error('转换课程ID失败:', error);
      query.course = { $in: filters.courseIds };
    }
  }

  // 日期范围过滤 - 使用提交时间字段 submittedAt
  if (filters.dateRange && filters.dateRange.length === 2) {
    const startDate = new Date(filters.dateRange[0]);
    const endDate = new Date(filters.dateRange[1]);

    // 确保endDate是当天的结束时间 23:59:59.999
    endDate.setHours(23, 59, 59, 999);

    query.submittedAt = {
      $gte: startDate,
      $lte: endDate
    };
    logger.info('添加日期过滤条件:', JSON.stringify(query.submittedAt));
  }

  logger.info('构建的基础查询条件:', JSON.stringify(query, null, 2));
  return query;
}

const fail = (status, message) => Object.assign(new Error(message), { status });
const EMPTY_CLEANUP = { deletedCount: 0, deletedSize: 0, deletedSizeFormatted: '0 Bytes', failedCount: 0 };

/**
 * 按课程、班级、提交日期找出要清理的文件。
 * options.deleteOriginals：学生上传的作业文件（旧版留下的 PDF 预览一起删除）；
 * options.deleteHtmlAssets：已提交网页作业的素材（网页代码保留）。
 */
async function collectCleanupTargets(filters = {}, options = {}) {
  const query = buildFilterQuery(filters);
  if (filters.classIds && filters.classIds.length > 0) {
    let classObjectIds;
    try {
      classObjectIds = filters.classIds.map(id => new mongoose.Types.ObjectId(String(id)));
    } catch (error) {
      throw fail(400, '班级ID格式无效');
    }
    const students = await User.find(
      { ...await require('../services/classRoster').rosterFilter(classObjectIds), role: 'student' },
      { _id: 1 }
    );
    if (!students.length) return [];
    query.student = { $in: students.map(student => student._id) };
  }

  const files = [];
  if (options.deleteOriginals) {
    const submissions = await AssignmentSubmission.find({
      ...query,
      $or: [{ 'content.file.path': { $ne: null } }, { 'content.file.pdfPreviewPath': { $ne: null } }]
    })
      .populate('student', 'name')
      .populate({ path: 'course', select: 'title' })
      .select('student course activity content.file submittedAt createdAt').lean()
      .setOptions({ strictPopulate: false });
    files.push(...await analyzeFilesToDelete(submissions));
  }
  if (options.deleteHtmlAssets) {
    const projectQuery = { 'linkedAssignment.submittedAt': query.submittedAt || { $ne: null }, 'assets.0': { $exists: true } };
    if (query.course) projectQuery['linkedAssignment.course'] = query.course;
    if (query.student) projectQuery.creator = query.student;
    const projects = await HtmlProject.find(projectQuery)
      .populate('creator', 'name')
      .populate({ path: 'linkedAssignment.course', select: 'title' })
      .select('name creator assets assetBytes linkedAssignment.course linkedAssignment.submittedAt').lean()
      .setOptions({ strictPopulate: false });
    for (const project of projects) {
      const size = project.assetBytes || 0;
      files.push({
        key: `html-${project._id}`,
        type: 'html',
        projectId: project._id,
        size,
        sizeFormatted: formatBytes(size),
        fileName: `${project.name}（${project.assets.length} 个素材）`,
        studentId: project.creator?._id,
        studentName: project.creator?.name || '未知学生',
        courseTitle: project.linkedAssignment?.course?.title || '未知课程',
        submissionDate: project.linkedAssignment?.submittedAt
      });
    }
  }
  return files;
}

/** 按课程统计；选了班级时再按班级统计 */
async function cleanupStatistics(files, classIds) {
  const statistics = { byCourse: {}, byClass: {} };
  const add = (bucket, key, size) => {
    const item = bucket[key] || (bucket[key] = { count: 0, size: 0, sizeFormatted: '0 Bytes' });
    item.count++;
    item.size += size;
    item.sizeFormatted = formatBytes(item.size);
  };
  files.forEach(file => add(statistics.byCourse, file.courseTitle || '未知课程', file.size));

  if (classIds && classIds.length > 0) {
    const { formatClassName } = require('../utils/className');
    const classes = await Class.find({ _id: { $in: classIds } });
    classes.forEach(cls => { statistics.byClass[formatClassName(cls)] = { count: 0, size: 0, sizeFormatted: '0 Bytes' }; });
    const students = await User.find({ _id: { $in: [...new Set(files.map(f => String(f.studentId)).filter(id => id !== 'undefined'))] } })
      .select('classId').populate('classId', 'grade name type title').lean();
    const classOf = new Map(students.map(s => [String(s._id), s.classId ? formatClassName(s.classId) : null]));
    files.forEach(file => {
      const className = classOf.get(String(file.studentId));
      if (className && statistics.byClass[className]) add(statistics.byClass, className, file.size);
    });
  }
  return statistics;
}

const sendCleanupError = (res, error, label) => {
  if (error.status) return res.status(error.status).json({ success: false, message: error.message });
  logger.error(`${label}失败`, { error: error.message, stack: error.stack });
  res.status(500).json({ success: false, message: `${label}失败`, error: error.message });
};

/**
 * 预览将被删除的文件
 */
exports.previewCleanup = async (req, res) => {
  try {
    const { filters = {}, options = {} } = req.body;
    logger.info('预览文件清理', { filters, options });
    const files = await collectCleanupTargets(filters, options);
    const totalSize = files.reduce((sum, file) => sum + file.size, 0);
    // 限制返回的文件数量，避免响应过大；不返回服务器上的路径
    const limitedFiles = files.slice(0, 50).map(({ paths, projectId, studentId, ...file }) => file);
    res.json({
      success: true,
      data: {
        totalCount: files.length,
        totalSize,
        totalSizeFormatted: formatBytes(totalSize),
        files: limitedFiles,
        hasMore: files.length > limitedFiles.length,
        remainingCount: files.length - limitedFiles.length,
        statistics: await cleanupStatistics(files, filters.classIds)
      }
    });
  } catch (error) {
    sendCleanupError(res, error, '预览文件清理');
  }
};

/**
 * 执行文件清理
 */
exports.cleanupFiles = async (req, res) => {
  try {
    const { filters = {}, options = {} } = req.body;
    logger.info('执行文件清理', { filters, options });
    const files = await collectCleanupTargets(filters, options);
    if (!files.length) return res.json({ success: true, data: EMPTY_CLEANUP });

    const deleted = await deleteFiles(files);
    const totalSize = deleted.reduce((sum, file) => sum + file.size, 0);
    const responseData = {
      deletedCount: deleted.length,
      deletedSize: totalSize,
      deletedSizeFormatted: formatBytes(totalSize),
      failedCount: files.length - deleted.length
    };
    logger.info('文件清理完成', responseData);
    res.json({ success: true, data: responseData });
  } catch (error) {
    sendCleanupError(res, error, '执行文件清理');
  }
};

// 辅助函数

/**
 * 获取目录大小
 */
async function getDirSize(dirPath) {
  try {
    let totalSize = 0;
    const items = await fs.promises.readdir(dirPath);

    for (const item of items) {
      const itemPath = path.join(dirPath, item);
      const stats = await fs.promises.stat(itemPath);

      if (stats.isDirectory()) {
        totalSize += await getDirSize(itemPath);
      } else {
        totalSize += stats.size;
      }
    }

    return totalSize;
  } catch (error) {
    logger.error('获取目录大小失败', { dirPath, error: error.message });
    return 0;
  }
}

/**
 * 获取文件数量
 */
async function getFileCount(dirPath) {
  try {
    let count = 0;
    const items = await fs.promises.readdir(dirPath);

    for (const item of items) {
      const itemPath = path.join(dirPath, item);
      const stats = await fs.promises.stat(itemPath);

      if (stats.isDirectory()) {
        count += await getFileCount(itemPath);
      } else {
        count++;
      }
    }

    return count;
  } catch (error) {
    logger.error('获取文件数量失败', { dirPath, error: error.message });
    return 0;
  }
}

/**
 * 格式化字节大小
 */
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * 获取课程统计信息
 */
async function getCourseStats() {
  try {
    // 聚合查询，按课程分组统计提交数量
    const stats = await AssignmentSubmission.aggregate([
      {
        $lookup: {
          from: 'assignments',
          localField: 'assignmentId',
          foreignField: '_id',
          as: 'assignment'
        }
      },
      { $unwind: '$assignment' },
      {
        $lookup: {
          from: 'courses',
          localField: 'assignment.courseId',
          foreignField: '_id',
          as: 'course'
        }
      },
      { $unwind: '$course' },
      {
        $group: {
          _id: '$course._id',
          courseTitle: { $first: '$course.title' },
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    return stats;
  } catch (error) {
    logger.error('获取课程统计信息失败', { error: error.message });
    return [];
  }
}

/**
 * 获取班级统计信息
 */
async function getClassStats() {
  try {
    // 聚合查询，按班级分组统计提交数量
    const stats = await AssignmentSubmission.aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'studentId',
          foreignField: '_id',
          as: 'student'
        }
      },
      { $unwind: '$student' },
      {
        $lookup: {
          from: 'classes',
          localField: 'student.classId',
          foreignField: '_id',
          as: 'class'
        }
      },
      { $unwind: '$class' },
      {
        $group: {
          _id: '$class._id',
          className: { $first: '$class.name' },
          grade: { $first: '$class.grade' },
          count: { $sum: 1 }
        }
      },
      { $sort: { count: -1 } }
    ]);

    return stats;
  } catch (error) {
    logger.error('获取班级统计信息失败', { error: error.message });
    return [];
  }
}

/** 数据库里记录的作业文件路径对应的磁盘文件；找不到时返回 null */
async function resolveStoredFile(storedPath, defaultDir) {
  if (!storedPath) return null;
  let filePath = storedPath;
  // 只有文件名的旧记录，放在默认目录下
  if (!path.isAbsolute(filePath) && !filePath.startsWith('uploads/') && !filePath.includes('/')) {
    filePath = path.join('uploads', defaultDir, filePath);
  }
  const locations = [
    path.isAbsolute(filePath) ? filePath : path.join(__dirname, '../../', filePath),
    path.join(__dirname, '../../uploads', defaultDir, path.basename(filePath))
  ];
  for (const location of locations) {
    try {
      const stats = await fs.promises.stat(location);
      if (stats.isFile()) return { path: location, size: stats.size || 0 };
    } catch (error) { /* 试下一个位置 */ }
  }
  return null;
}

/**
 * 分析要删除的作业文件：每个提交一项，包含原始文件和旧版留下的 PDF 预览
 */
async function analyzeFilesToDelete(submissions) {
  const filesToDelete = [];
  for (const submission of submissions) {
    const file = submission.content && submission.content.file;
    if (!submission._id || !file) continue;
    const original = file.fileDeleted ? null : await resolveStoredFile(file.path, 'assignments');
    const preview = file.pdfPreviewDeleted ? null : await resolveStoredFile(file.pdfPreviewPath, 'pdf_previews');
    const found = [original, preview].filter(Boolean);
    if (!found.length) continue;
    const size = found.reduce((sum, item) => sum + item.size, 0);
    filesToDelete.push({
      key: `file-${submission._id}`,
      type: 'original',
      paths: found.map(item => item.path),
      hasOriginal: !!original,
      hasPreview: !!preview,
      size,
      sizeFormatted: formatBytes(size),
      fileName: file.originalName || file.filename || path.basename((original || preview).path) || '未知文件',
      submissionId: submission._id,
      studentId: submission.student?._id,
      activityTitle: submission.activity || '未知活动',
      courseTitle: submission.course?.title || '未知课程',
      studentName: submission.student?.name || '未知学生',
      submissionDate: submission.submittedAt || submission.createdAt
    });
  }
  return filesToDelete;
}

/**
 * 删除文件并更新数据库记录（记录保留，只标记文件已删除）；返回删除成功的项
 */
async function deleteFiles(filesToDelete) {
  const deletedFiles = [];
  for (const file of filesToDelete) {
    try {
      if (file.type === 'html') {
        const result = await htmlAssetCleanup.clearProjectAssets([file.projectId]);
        if (result.projects) deletedFiles.push({ ...file, size: result.bytes });
        continue;
      }
      let failed = false;
      for (const filePath of file.paths) {
        await fs.promises.unlink(filePath).catch(error => {
          if (error.code === 'ENOENT') return;
          failed = true;
          logger.error(`删除文件失败: ${filePath}`, { error: error.message });
        });
      }
      if (failed) continue;
      const set = {};
      if (file.hasOriginal) Object.assign(set, { 'content.file.path': null, 'content.file.fileDeleted': true });
      if (file.hasPreview) Object.assign(set, { 'content.file.pdfPreviewPath': null, 'content.file.pdfPreviewDeleted': true });
      await AssignmentSubmission.updateOne({ _id: file.submissionId }, { $set: set })
        .catch(error => logger.error(`更新提交记录失败: ${file.submissionId}`, { error: error.message }));
      deletedFiles.push(file);
    } catch (error) {
      logger.error('文件处理过程中出现意外错误', { submissionId: file.submissionId, projectId: file.projectId, error: error.message });
    }
  }
  return deletedFiles;
}

exports.autoGradeExcelSubmission = async (req, res) => {
  try {
    const { submissionId } = req.params;

    if (req.user.role !== 'teacher' && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: '无权限访问' });
    }

    const submission = await AssignmentSubmission.findById(submissionId);
    if (!submission) {
      return res.status(404).json({ success: false, message: '未找到提交记录' });
    }

    const studentFile = submission.content?.file;
    if (!studentFile?.path || !/\.xlsx$/i.test(studentFile.originalName || studentFile.filename || '')) {
      return res.status(400).json({ success: false, message: '该提交不是XLSX文件，暂不支持自动批阅' });
    }

    const lesson = await Lesson.findById(submission.lesson);
    if (!lesson) {
      return res.status(404).json({ success: false, message: '未找到课时' });
    }

    const activity = lesson.activities.id(submission.activity) ||
      lesson.activities.find(item => item._id?.toString() === submission.activity?.toString());
    if (!activity) {
      return res.status(404).json({ success: false, message: '未找到对应活动' });
    }

    const excelSettings = activity.excelGradingSettings || {};
    if (!excelSettings.enabled) {
      return res.status(400).json({
        success: false,
        message: '该活动尚未开启Excel自动批阅。请先在活动编辑页上传原始Excel和参考答案Excel并保存得分点。'
      });
    }

    const studentPath = resolveStoredPath(studentFile.path);
    const referencePath = resolveStoredPath(excelSettings.referenceFile?.path);
    const originalPath = excelSettings.originalFile?.path ? resolveStoredPath(excelSettings.originalFile.path) : null;

    if (!studentPath || !fs.existsSync(studentPath)) {
      return res.status(404).json({ success: false, message: '学生Excel文件不存在' });
    }
    // 已保存得分点时只按得分点评分，不再需要参考答案与原始文件
    if (!excelSettings.rules?.length) {
      if (!referencePath || !fs.existsSync(referencePath)) {
        return res.status(404).json({ success: false, message: '尚无得分点且参考答案Excel文件不存在，请重新上传' });
      }
      if (originalPath && !fs.existsSync(originalPath)) {
        return res.status(404).json({ success: false, message: '尚无得分点且原始Excel文件不存在，请重新上传' });
      }
    }

    const graded = await runOfficeAutoGrade(submission, activity, 'excel', req.user._id);
    const result = graded.result;

    res.json({
      success: true,
      message: 'Excel自动批阅完成',
      data: {
        score: result.score,
        feedback: result.feedback,
        passedCount: result.passedCount,
        totalRules: result.totalRules,
        results: result.results,
        submission: graded.submission
      }
    });
  } catch (error) {
    logger.error('Excel自动批阅失败', {
      error: error.message,
      stack: error.stack,
      submissionId: req.params.submissionId
    });
    res.status(500).json({
      success: false,
      message: 'Excel自动批阅失败',
      error: error.message
    });
  }
};

// Detailed reports are loaded only for the student selected in the review panel.
exports.getOfficeGradingReports = async (req,res) => {
 try {
  if(!['teacher','admin'].includes(req.user.role))return res.status(403).json({success:false,message:'无权限访问'});
  const submission=await AssignmentSubmission.findById(req.params.submissionId).select('pptAutoGrade excelAutoGrade');
  if(!submission)return res.status(404).json({success:false,message:'未找到提交记录'});
  res.json({success:true,data:submission});
 } catch(error){res.status(500).json({success:false,message:'加载评阅详情失败'});}
};
