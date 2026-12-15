const Lesson = require('../models/Lesson');
const Course = require('../models/Course');
const User = require('../models/User');
const roster = require('./classRoster');
const secretFields = new Set(['isCorrect', 'correctOption', 'correctAnswer', 'correctAnswers', 'answer', 'explanation']);
function withoutAnswers(value) {
  if (value?.toObject) value = value.toObject();
  if (Array.isArray(value)) return value.map(withoutAnswers);
  if (!value || typeof value !== 'object' || value instanceof Date || value._bsontype) return value;
  if (value instanceof Map) return Object.fromEntries([...value].map(([k,v]) => [k, withoutAnswers(v)]));
  return Object.fromEntries(Object.entries(value).filter(([key]) => !secretFields.has(key)).map(([key, item]) => [key, withoutAnswers(item)]));
}
// 学生查看自己的提交：不显示答案时去掉正确选项与解析；显示分数时保留每题对错（结果页“答题情况”依赖它）
function submissionForStudent(submission, { showAnswers = false, showScore = true } = {}) {
  if (showAnswers) return submission;
  const safe = withoutAnswers(submission);
  if (showScore && Array.isArray(safe?.answers)) {
    const source = submission.answers || [];
    safe.answers = safe.answers.map((answer, i) => ({ ...answer, isCorrect: source[i]?.isCorrect }));
  }
  return safe;
}
const fail = (message, status = 403) => { throw Object.assign(new Error(message), { status }); };
function lessonStatusReason(status) {
  if (status === 'draft') return '无权访问此测验：所在课时仍为草稿，请老师发布课时';
  if (status === 'archived') return '无权访问此测验：所在课时已归档';
  return '无权访问此测验：所在课时未发布';
}
async function quizContext(user, quizId, lessonId, activityId, requireActivity = false) {
  if (!!lessonId !== !!activityId) fail('课时和活动必须同时提供', 400);
  if (user.role === 'student' && requireActivity && !activityId) fail('请从课程活动中进入测验', 400);
  const student = user.role === 'student' ? await User.findById(user._id || user.id).select('classId') : null;
  // 学生的行政班和参加的教学班都可以访问其课程（只上社团/选修课的学生没有行政班）
  const classIds = student ? (await roster.classIdsOfStudent(student)).map(String) : [];
  if (student && !classIds.length) fail('无权访问此测验：学生未分配班级');
  const matchesQuiz = a => a.type === 'quiz' && String(a.quizSettings?.quiz) === String(quizId);
  let lesson;
  if (lessonId) {
    lesson = await Lesson.findById(lessonId);
    if (!lesson && user.role === 'student') fail('无权访问此测验：课时不存在');
  } else if (student) {
    const courses = await Course.find({ $or: [{ isPublic: true }, { accessibleClasses: { $in: classIds } }] }).select('_id');
    const courseIds = courses.map(c => c._id);
    const candidates = typeof Lesson.find === 'function'
      ? await Lesson.find({ course: { $in: courseIds }, 'activities.quizSettings.quiz': quizId })
      : [await Lesson.findOne({ course: { $in: courseIds }, status: 'published', 'activities.quizSettings.quiz': quizId })].filter(Boolean);
    lesson = candidates.find(l => l.status === 'published' && (l.activities || []).some(a => matchesQuiz(a) && a.isPublished !== false))
      || candidates.find(l => l.status === 'published')
      || candidates[0];
    if (!lesson) {
      const existsAnywhere = typeof Lesson.exists === 'function' && await Lesson.exists({ 'activities.quizSettings.quiz': quizId });
      fail(existsAnywhere ? '无权访问此测验：所在课程未对本班开放' : '无权访问此测验：测验未关联到课时活动');
    }
  }
  if (!lesson) return null;
  const activity = activityId
    ? lesson.activities.id(activityId)
    : (lesson.activities.find(a => matchesQuiz(a) && a.isPublished !== false) || lesson.activities.find(a => String(a.quizSettings?.quiz) === String(quizId)));
  if (!activity || activity.type !== 'quiz' || String(activity.quizSettings?.quiz) !== String(quizId)) fail('测验与课程活动不匹配', 400);
  if (student) {
    const course = await Course.findById(lesson.course);
    if (!course || (!course.isPublic && !course.accessibleClasses.some(id => classIds.includes(String(id))))) {
      fail('无权访问此测验：所在课程未对本班开放');
    }
    if (lesson.status !== 'published') fail(lessonStatusReason(lesson.status));
    if (activity.isPublished === false) fail('此活动未发布');
  }
  return activity;
}
function validateAnswers(answers, quiz) {
  if (!Array.isArray(answers)) fail('答案必须是数组', 400);
  const ids = new Set(quiz.questions.filter(q => q.questionId).map(q => String(q.questionId._id)));
  const seen = new Set();
  for (const answer of answers) {
    const id = answer?.questionId;
    if (typeof id !== 'string' || !ids.has(id) || seen.has(id)) fail('答案包含重复或无效的题目', 400);
    seen.add(id);
  }
  if (!ids.size) fail('测验没有可用题目', 400);
}
async function allocateAttemptSlot(query, maxAttempts, existingId = null) {
  const rows = await require('../models/QuizSubmission').find({ ...query, status: { $in: ['IN_PROGRESS', 'SUBMITTED'] } }).select('_id attemptSlot');
  const others = rows.filter(row => String(row._id) !== String(existingId));
  const used = new Set(others.filter(row => row.attemptSlot != null).map(row => row.attemptSlot));
  // Older rows had no slot. Reserve capacity for them without rewriting history.
  for (const row of others.filter(row => row.attemptSlot == null)) {
    let slot = 1; while (used.has(slot)) slot++;
    used.add(slot);
  }
  const current = rows.find(row => String(row._id) === String(existingId));
  if (current?.attemptSlot != null) return current.attemptSlot;
  for (let slot = 1; slot <= maxAttempts; slot++) if (!used.has(slot)) return slot;
  fail('已达到最大答题次数', 400);
}
module.exports = { withoutAnswers, submissionForStudent, quizContext, validateAnswers, allocateAttemptSlot };
