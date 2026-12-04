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

module.exports = { isTypingAttemptLocked };
