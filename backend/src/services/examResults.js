/**
 * 考试系统练习成绩：交卷后记录到课时里的“考试系统练习”活动，计入积分和平日成绩
 *
 * 平日成绩（与平台其他活动一致，每项最高 10 分，取最好一次）：
 *   操作题    得分率 × 10，单独一项“操作题”
 *   选择判断题 得分率 × 10，算进“测验”
 *   打字题    得分率 × 10，算进“打字”
 * 积分（与测验一致）：每个题型按最好一次的得分率给分（0~100），成绩提高了补发差额，不重复发
 */
const mongoose = require('mongoose');
const ExamResult = require('../models/ExamResult');
const ExamTicket = require('../models/ExamTicket');
const Achievement = require('../models/Achievement');
const logger = require('../utils/logger');

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const PART_LABELS = { operation: '操作题', objective: '选择判断题', typing: '打字题' };
const TICKET_LOOKBACK_MS = 4 * 60 * 60 * 1000;

/** 每个题型的得分率（0~100）；没有分题型时整卷算操作题 */
function partPercents(result) {
  const parts = result.parts && result.parts.length
    ? result.parts
    : [{ kind: 'operation', score: result.score, maxScore: result.maxScore }];
  const out = {};
  for (const p of parts) {
    if (!(p.maxScore > 0) || !PART_LABELS[p.kind]) continue;
    const percent = Math.max(0, Math.min(100, (p.score / p.maxScore) * 100));
    out[p.kind] = Math.max(out[p.kind] || 0, percent);
  }
  return out;
}

/** 多次交卷取每个题型最好的一次 */
function bestPercents(results) {
  const best = {};
  for (const r of results) {
    for (const [kind, percent] of Object.entries(partPercents(r))) {
      best[kind] = Math.max(best[kind] || 0, percent);
    }
  }
  return best;
}

/**
 * 平日成绩：每个活动每个题型最高 10 分
 * @returns {{ operation: object, quiz: object, typing: object }} 各为 `${lesson}_${activity}` -> 分数
 */
function dailyMaps(results) {
  const maps = { operation: {}, quiz: {}, typing: {} };
  const target = { operation: 'operation', objective: 'quiz', typing: 'typing' };
  for (const r of results) {
    const key = `${str(r.lesson)}_${r.activityId}_exam`;
    for (const [kind, percent] of Object.entries(partPercents(r))) {
      const map = maps[target[kind]];
      const s = Math.min(10, percent / 10);
      if (map[key] == null || s > map[key]) map[key] = s;
    }
  }
  return maps;
}

const sumMap = map => Object.values(map).reduce((a, b) => a + b, 0);

/** 课时活动用的汇总：最好一次的总分率 */
function summaryOf(results) {
  if (!results.length) return null;
  const best = results.reduce((a, b) => (b.score / (b.maxScore || 1) > a.score / (a.maxScore || 1) ? b : a));
  return {
    score: best.score,
    maxScore: best.maxScore,
    percent: best.maxScore > 0 ? Math.round((best.score / best.maxScore) * 100) : 0,
    parts: best.parts || [],
    submittedAt: best.submittedAt,
    count: results.length
  };
}

/**
 * 交卷成绩对应到哪个课时活动：
 *   1. 学生从平台点“打开考试系统”用过的凭证（同一试卷，4 小时内最近一次）
 *   2. 本班进行中的课节，课时里有同一试卷的考试系统练习
 */
async function activityFor({ student, classId, paperKey }) {
  if (!paperKey) return null;
  const ticket = await ExamTicket.findOne({
    student, paperKey, usedAt: { $ne: null }, createdAt: { $gte: new Date(Date.now() - TICKET_LOOKBACK_MS) }
  }).sort({ usedAt: -1 }).lean();
  if (ticket) return { lesson: ticket.lesson, activityId: ticket.activityId };

  const LessonSession = require('../models/LessonSession');
  const Lesson = require('../models/Lesson');
  const session = await LessonSession.findOne({ class: classId, status: 'in_progress' }).sort({ startAt: -1 }).select('lesson').lean();
  if (!session || !session.lesson) return null;
  const lesson = await Lesson.findById(session.lesson).select('activities._id activities.type activities.examsysSettings activities.isPublished').lean();
  const activity = (lesson?.activities || []).find(a => a.type === 'examsys' && a.isPublished !== false && a.examsysSettings?.paperKey === paperKey);
  return activity ? { lesson: lesson._id, activityId: str(activity._id) } : null;
}

/** 按最好成绩补发积分（成绩没提高就不发） */
async function settlePoints(student, lesson, activityId, title = '') {
  const results = await ExamResult.find({ student, lesson, activityId }).select('score maxScore parts').lean();
  const best = bestPercents(results);
  if (!(await Achievement.exists({ studentId: student }))) {
    await Achievement.updateOne({ studentId: student }, { $setOnInsert: { studentId: student, totalPoints: 0, level: 1 } }, { upsert: true });
  }
  for (const [kind, percent] of Object.entries(best)) {
    const target = Math.round(percent);
    const key = `examAwards.${str(lesson)}:${activityId}:${kind}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      const achievement = await Achievement.findOne({ studentId: student }).select('+examAwards').lean();
      const tracked = achievement?.examAwards?.[`${str(lesson)}:${activityId}:${kind}`];
      const delta = target - (tracked || 0);
      if (delta <= 0) break;
      const transaction = {
        _id: new mongoose.Types.ObjectId(),
        amount: delta,
        type: 'exam_reward',
        description: `考试系统练习${title ? `：${title}` : ''}（${PART_LABELS[kind]}）`,
        relatedId: new mongoose.Types.ObjectId(str(lesson)),
        timestamp: new Date()
      };
      const res = await Achievement.updateOne(
        { studentId: student, [key]: tracked == null ? { $exists: false } : tracked },
        [{ $set: {
          [key]: target,
          totalPoints: { $round: [{ $add: [{ $ifNull: ['$totalPoints', 0] }, delta] }, 2] },
          pointTransactions: { $slice: [{ $concatArrays: [[transaction], { $ifNull: ['$pointTransactions', []] }] }, 100] }
        } }]
      );
      if (res.modifiedCount) break;
    }
  }
}

/**
 * 记录一次交卷
 * @returns 新建的 ExamResult；对应不上课时活动时为 null
 */
async function recordSubmit({ student, classId, practice, paperKey, paperTitle, score, maxScore, parts }) {
  if (!(maxScore > 0)) return null;
  const target = await activityFor({ student, classId, paperKey });
  if (!target) return null;
  const doc = await ExamResult.create({
    student,
    class: classId,
    lesson: target.lesson,
    activityId: str(target.activityId),
    practice: practice || null,
    paperKey,
    paperTitle,
    score,
    maxScore,
    parts: parts || [],
    submittedAt: new Date()
  });
  try {
    await settlePoints(student, target.lesson, str(target.activityId), paperTitle);
  } catch (error) {
    logger.error('考试系统练习积分发放失败', { student: str(student), error: error.message });
  }
  return doc;
}

module.exports = { PART_LABELS, partPercents, bestPercents, dailyMaps, sumMap, summaryOf, activityFor, settlePoints, recordSubmit };
