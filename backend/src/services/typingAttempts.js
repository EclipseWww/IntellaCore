// 课时打字活动的“考核模式”（只允许完成一次）：在服务器上检查，不只靠前端禁用按钮。

/**
 * 学生是否已经完成过这个“只允许一次”的打字活动。
 * models 可注入，便于测试：{ Lesson, TypingRecord }
 */
async function isTypingAttemptLocked({ userId, lessonId, activityId, models = {} }) {
  if (!userId || !lessonId || !activityId) return false;
  const Lesson = models.Lesson || require('../models/Lesson');
  const TypingRecord = models.TypingRecord || require('../models/TypingRecord');

  const lesson = await Lesson.findById(lessonId).select('activities._id activities.typingSettings.allowOnce').lean();
  const activity = (lesson?.activities || []).find(item => String(item._id) === String(activityId));
  if (!activity?.typingSettings?.allowOnce) return false;

  return !!(await TypingRecord.exists({ userId, lessonId, activityId }));
}

/** 课时打字活动的目标速度和正确率（以教师设置为准，不用前端传来的值）；找不到返回 null。 */
async function getLessonTypingTargets({ lessonId, activityId, models = {} }) {
  if (!lessonId || !activityId) return null;
  const Lesson = models.Lesson || require('../models/Lesson');
  const lesson = await Lesson.findById(lessonId)
    .select('activities._id activities.typingSettings.targetSpeed activities.typingSettings.targetAccuracy').lean();
  const activity = (lesson?.activities || []).find(item => String(item._id) === String(activityId));
  const settings = activity?.typingSettings;
  if (!settings) return null;
  return { targetSpeed: settings.targetSpeed, targetAccuracy: settings.targetAccuracy };
}

module.exports = { isTypingAttemptLocked, getLessonTypingTargets };
