const mongoose = require('mongoose');
const Lesson = require('../models/Lesson');
const Class = require('../models/Class');
const roster = require('../services/classRoster');
const access = require('../services/teachingAccess');
const { lessonProgress, sourceOf } = require('../services/lessonProgress');
const logger = require('../utils/logger');

const fail = (res, status, message) => res.status(status).json({ success: false, message });

// 返回给前端的活动列表：只含已发布的活动，tracked 表示需要学生完成
const activityList = lesson => (lesson.activities || [])
  .filter(a => a.isPublished !== false)
  .map(a => ({ _id: a._id, title: a.title, type: a.type, tracked: !!sourceOf(a) }));

async function loadLesson(lessonId) {
  if (!mongoose.isValidObjectId(lessonId)) return null;
  return Lesson.findById(lessonId).select('course activities._id activities.title activities.type activities.requireSubmission activities.isPublished activities.typingSettings.targetSpeed').lean();
}

// 教师：某个班级在这节课的完成情况（任教该班级或维护该课程的教师、管理员）
exports.classProgress = async (req, res) => {
  try {
    if (!['teacher', 'admin'].includes(req.user.role)) return fail(res, 403, '权限不足');
    const { lessonId } = req.params;
    const { classId } = req.query;
    if (!mongoose.isValidObjectId(classId)) return fail(res, 400, '班级ID无效');
    const lesson = await loadLesson(lessonId);
    if (!lesson) return fail(res, 404, '课时不存在');
    const cls = await Class.findById(classId).select('teacher coTeachers type').lean();
    if (!cls) return fail(res, 404, '班级不存在');
    if (!access.canTeachClass(req.user, cls) && !await access.canMaintainCourseId(req.user, lesson.course)) {
      return fail(res, 403, '无权查看该班级');
    }
    const studentIds = await roster.rosterStudentIds([classId]);
    res.json({ success: true, data: { activities: activityList(lesson), progress: await lessonProgress(lesson, studentIds) } });
  } catch (error) {
    logger.error('获取课时完成情况失败:', error);
    fail(res, 500, '获取完成情况失败');
  }
};

// 学生：自己在这节课的完成情况
exports.myProgress = async (req, res) => {
  try {
    const lesson = await loadLesson(req.params.lessonId);
    if (!lesson) return fail(res, 404, '课时不存在');
    const userId = String(req.user._id || req.user.id);
    const progress = await lessonProgress(lesson, [userId]);
    res.json({ success: true, data: { activities: activityList(lesson), progress: progress[userId] || {} } });
  } catch (error) {
    logger.error('获取本人课时完成情况失败:', error);
    fail(res, 500, '获取完成情况失败');
  }
};
