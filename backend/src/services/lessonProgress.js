/**
 * 课时活动完成情况（所有活动类型统一）
 *
 * 各类活动的学生记录分散在不同集合中（作业提交、测验、打字、流程图、表格、填空、Python）。
 * 这里按活动类型找到对应集合，汇总成统一的结构，供课堂“提交情况”、座位图统计和学生课时页使用：
 *
 *   progress[studentId][activityId] = {
 *     state:  'saved' | 'submitted' | 'graded'   // 没有记录的活动不出现
 *     done:   是否算作完成
 *     score:  数字或 null（作业、流程图、表格、Python、填空为 0-10 分；测验为正确率；考试系统练习为得分率；打字为平均速度）
 *     percent: 得分率 0-100 或 null（10 分制换算成百分比，测验即正确率；打字、未评分为 null），教师端按它给分数上色
 *     targetSpeed: 仅打字：活动的目标速度（没设置时 30 字/分），教师端按是否达到目标给速度上色
 *     text:   表格里显示的简短文字，如“已批阅: 8”“85%”“62字/分”
 *     detail: 悬停说明
 *     at:     最近一次提交 / 保存时间
 *   }
 */
const mongoose = require('mongoose');

const toObjectIds = ids => ids.filter(id => mongoose.isValidObjectId(String(id))).map(id => new mongoose.Types.ObjectId(String(id)));
// 活动 ID 在不同集合中有的存字符串、有的存 ObjectId，两种都查
const anyId = ids => ({ $in: [...ids.map(String), ...toObjectIds(ids)] });
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const time = d => (d ? new Date(d).toLocaleString('zh-CN', { hour12: false }) : '');
const later = (a, b) => (new Date(a || 0) >= new Date(b || 0));

// 有自己记录集合的活动类型；其余需要提交的活动（练习文件、HTML 网页）记录在作业提交中
const OWN_COLLECTION_TYPES = new Set(['quiz', 'typing', 'flowchart', 'spreadsheet', 'fillblank', 'python', 'examsys']);

/** 活动的记录来源；返回 null 表示不需要学生完成（阅读、视频等） */
function sourceOf(activity) {
  if (!activity) return null;
  if (OWN_COLLECTION_TYPES.has(activity.type)) return activity.type;
  return activity.requireSubmission || activity.type === 'html' ? 'assignment' : null;
}

// 打字达标速度：活动设置的目标速度，没有设置时 30 字/分钟（与打字练习页默认值一致）
const DEFAULT_TYPING_TARGET = 30;
const typingTarget = activity => {
  const target = Number(activity && activity.typingSettings && activity.typingSettings.targetSpeed);
  return target > 0 ? target : DEFAULT_TYPING_TARGET;
};

const gradedEntry = (score, at, extra = {}) => ({
  state: 'graded', done: true, score, text: `已批阅: ${score ?? '-'}`, detail: at ? `提交时间: ${time(at)}` : '', at, ...extra
});

function savedOrSubmitted(records) {
  const r = records.reduce((a, b) => (later(a.updatedAt, b.updatedAt) ? a : b));
  if (r.status === 'graded') return gradedEntry(r.grade?.score ?? null, r.submittedAt || r.updatedAt);
  if (r.status === 'submitted') return { state: 'submitted', done: true, score: null, text: '已提交', detail: `提交时间: ${time(r.submittedAt || r.updatedAt)}`, at: r.submittedAt || r.updatedAt };
  return { state: 'saved', done: false, score: null, text: '进行中', detail: `已开始，未提交（${time(r.updatedAt)}）`, at: r.updatedAt };
}

// 各类型把同一学生同一活动的若干条记录汇总成一条
const SUMMARIZERS = {
  assignment(records) {
    const r = records.reduce((a, b) => (later(a.submittedAt, b.submittedAt) ? a : b));
    const score = r.grade?.score ?? r.aiGrade?.score ?? null;
    if (r.status === 'graded' || score != null) return gradedEntry(score, r.submittedAt);
    return { state: 'submitted', done: true, score: null, text: '已提交', detail: `提交时间: ${time(r.submittedAt)}`, at: r.submittedAt };
  },
  quiz(records) {
    const r = records.reduce((a, b) => (later(a.submitTime, b.submitTime) ? a : b));
    const total = Math.max(r.answers?.length || 0, r.score || 0);
    const correct = r.score || 0;
    const accuracy = total > 0 ? Math.round(Math.min(correct / total, 1) * 100) : 0;
    return {
      state: 'submitted', done: true, score: accuracy, text: `${accuracy}%`,
      detail: `正确率 ${accuracy}%（${correct}/${total}），第 ${r.attemptNumber || 1} 次提交，${time(r.submitTime)}`,
      at: r.submitTime
    };
  },
  typing(records, activity) {
    const count = records.length;
    const speed = Math.round(records.reduce((s, r) => s + (r.speed || 0), 0) / count);
    const accuracy = Math.round(records.reduce((s, r) => s + (r.accuracy || 0), 0) / count);
    const at = records.reduce((a, r) => (later(a, r.endTime) ? a : r.endTime), null);
    const targetSpeed = typingTarget(activity);
    return {
      state: 'submitted', done: true, score: speed, text: `${speed}字/分`, targetSpeed,
      detail: `${count} 次练习，平均速度 ${speed}字/分钟（目标 ${targetSpeed}，${speed >= targetSpeed ? '已达标' : '未达标'}），准确率 ${accuracy}%`,
      at
    };
  },
  // 流程图、表格打开时就会建立草稿，提交（表格保存）后才算完成
  flowchart: records => savedOrSubmitted(records),
  spreadsheet: records => savedOrSubmitted(records),
  fillblank(records) {
    const r = records[0];
    if (r.status === 'draft') return { state: 'saved', done: false, score: null, text: '草稿', detail: '已保存草稿，未提交', at: r.updatedAt };
    // 与平时成绩、考试成绩一致：自动评分 + 教师加分，最高 10 分；没有标准答案时只有教师加分
    const bonus = r.grade?.bonusScore || 0;
    const score = r.autoScore != null || bonus > 0 ? Math.min(10, (r.autoScore || 0) + bonus) : null;
    const detail = r.blanksWithAnswers ? `答对 ${r.correctCount}/${r.blanksWithAnswers} 空，${time(r.submittedAt)}` : `提交时间: ${time(r.submittedAt)}`;
    if (r.status === 'graded') return { ...gradedEntry(score, r.submittedAt), detail };
    return { state: 'submitted', done: true, score, text: score != null ? `已提交: ${score}分` : '已提交', detail, at: r.submittedAt };
  },
  // 考试系统练习：交卷的最好一次得分率
  examsys(records) {
    const best = records.reduce((a, b) => (b.score / (b.maxScore || 1) > a.score / (a.maxScore || 1) ? b : a));
    const percent = best.maxScore > 0 ? Math.round((best.score / best.maxScore) * 100) : 0;
    return {
      state: 'submitted', done: true, score: percent, text: `${percent}%`,
      detail: [
        `${best.score}/${best.maxScore} 分`,
        records.some(r => !r.manual) ? `交卷 ${records.filter(r => !r.manual).length} 次` : '',
        records.some(r => r.manual) ? '含教师补登' : '',
        time(best.submittedAt)
      ].filter(Boolean).join('，'),
      manual: records.some(r => r.manual),
      at: best.submittedAt
    };
  },
  python(records) {
    const r = records[0];
    if (r.status !== 'submitted') return { state: 'saved', done: false, score: null, text: '草稿', detail: '已保存草稿，未提交', at: r.updatedAt };
    if (r.gradedBy && r.score != null) return gradedEntry(r.score, r.submittedAt);
    return { state: 'submitted', done: true, score: r.score ?? null, text: r.score != null ? `已提交: ${r.score}分` : '已提交', detail: `提交时间: ${time(r.submittedAt)}`, at: r.submittedAt };
  }
};

/** 得分率：10 分制换算成百分比，测验本身就是正确率；打字速度不是得分，返回 null */
function percentOf(source, score) {
  if (score == null || !Number.isFinite(Number(score)) || source === 'typing') return null;
  const percent = source === 'quiz' || source === 'examsys' ? Number(score) : Number(score) * 10;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

// 各类型的查询：集合、学生字段、课时字段、活动字段、需要的字段与额外条件
function queries() {
  return {
    assignment: { model: require('../models/AssignmentSubmission'), student: 'student', lesson: 'lesson', activity: 'activity', select: 'status grade.score aiGrade.score submittedAt', extra: { status: { $ne: 'draft' } } },
    quiz: { model: require('../models/QuizSubmission'), student: 'studentId', lesson: 'lessonId', activity: 'activityId', select: 'score answers.isCorrect submitTime attemptNumber', extra: { status: 'SUBMITTED' } },
    typing: { model: require('../models/TypingRecord'), student: 'userId', lesson: 'lessonId', activity: 'activityId', select: 'speed accuracy endTime', extra: {} },
    flowchart: { model: require('../models/FlowchartSubmission'), student: 'userId', lesson: 'lessonId', activity: 'activityId', select: 'status grade.score submittedAt updatedAt', extra: {} },
    spreadsheet: { model: require('../models/SpreadsheetSubmission'), student: 'userId', lesson: 'lessonId', activity: 'activityId', select: 'status grade.score submittedAt updatedAt', extra: {} },
    fillblank: { model: require('../models/FillBlankSubmission'), student: 'studentId', lesson: 'lessonId', activity: 'activityId', select: 'status autoScore grade.bonusScore correctCount blanksWithAnswers submittedAt updatedAt', extra: {} },
    examsys: { model: require('../models/ExamResult'), student: 'student', lesson: 'lesson', activity: 'activityId', select: 'score maxScore submittedAt manual', extra: {} },
    python: { model: require('../models/PythonSubmission'), student: 'studentId', lesson: 'lessonId', activity: 'activityId', select: 'status score gradedBy submittedAt updatedAt', extra: {} }
  };
}

/** 把查出来的记录按 学生 → 活动 汇总（纯函数，便于测试） */
function summarize(activities, recordsBySource) {
  const progress = {};
  for (const activity of activities) {
    const source = sourceOf(activity);
    if (!source) continue;
    const q = recordsBySource[source] || { rows: [] };
    const groups = new Map();
    for (const row of q.rows) {
      if (str(row[q.activity]) !== str(activity._id)) continue;
      const sid = str(row[q.student]);
      if (!groups.has(sid)) groups.set(sid, []);
      groups.get(sid).push(row);
    }
    for (const [sid, rows] of groups) {
      const entry = SUMMARIZERS[source](rows, activity);
      entry.percent = percentOf(source, entry.score);
      (progress[sid] = progress[sid] || {})[str(activity._id)] = entry;
    }
  }
  return progress;
}

/**
 * 查询一节课中这些学生的完成情况
 * @param {object} lesson 含 _id 与 activities
 * @param {Array} studentIds
 */
async function lessonProgress(lesson, studentIds) {
  const activities = (lesson.activities || []).filter(a => a.isPublished !== false);
  if (!studentIds.length || !activities.length) return {};
  const bySource = {};
  for (const activity of activities) {
    const source = sourceOf(activity);
    if (source) (bySource[source] = bySource[source] || []).push(activity._id);
  }
  const all = queries();
  const recordsBySource = {};
  await Promise.all(Object.entries(bySource).map(async ([source, activityIds]) => {
    const q = all[source];
    const rows = await q.model.find({
      [q.student]: anyId(studentIds),
      [q.lesson]: anyId([lesson._id]),
      [q.activity]: anyId(activityIds),
      ...q.extra
    }).select(`${q.student} ${q.activity} ${q.select}`).lean();
    recordsBySource[source] = { ...q, rows };
  }));
  return summarize(activities, recordsBySource);
}

module.exports = { sourceOf, summarize, lessonProgress, SUMMARIZERS, percentOf };
