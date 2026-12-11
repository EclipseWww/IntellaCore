/**
 * 考试系统练习成绩：交卷后记录到课时里的“考试系统练习”活动，计入积分和平日成绩
 *
 * 按项计分（与平台其他活动一致，每项最高 10 分、100 积分，取最好一次）：
 *   每道操作题      得分率 × 10，算进“操作题”
 *   选择判断题合计   得分率 × 10，算进“测验”
 *   每道打字题      得分率 × 10，算进“打字”
 * 积分（与测验一致）：每项按最好一次的得分率给分（0~100），成绩提高了补发差额，不重复发
 */
const mongoose = require('mongoose');
const ExamResult = require('../models/ExamResult');
const ExamTicket = require('../models/ExamTicket');
const Achievement = require('../models/Achievement');
const logger = require('../utils/logger');

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const PART_LABELS = { operation: '操作题', objective: '选择判断题', typing: '打字题' };
const TICKET_LOOKBACK_MS = 4 * 60 * 60 * 1000;

/** 计分项编号：每道操作题、打字题为 `operation:q12`，选择判断题合计为 `objective` */
const itemIdOf = p => (p.key ? `${p.kind}:${p.key}` : p.kind);

/**
 * 每个计分项的得分率（0~100）：itemId -> { kind, label, percent }
 * 没有分项时整卷算一道操作题
 */
function partPercents(result) {
  const parts = result.parts && result.parts.length
    ? result.parts
    : [{ kind: 'operation', score: result.score, maxScore: result.maxScore }];
  const out = {};
  for (const p of parts) {
    if (!(p.maxScore > 0) || !PART_LABELS[p.kind]) continue;
    const percent = Math.max(0, Math.min(100, (p.score / p.maxScore) * 100));
    const id = itemIdOf(p);
    if (!out[id] || percent > out[id].percent) out[id] = { kind: p.kind, label: p.label || PART_LABELS[p.kind], percent };
  }
  return out;
}

/** 多次交卷取每一项最好的一次：itemId -> { kind, label, percent } */
function bestPercents(results) {
  const best = {};
  for (const r of results) {
    for (const [id, item] of Object.entries(partPercents(r))) {
      if (!best[id] || item.percent > best[id].percent) best[id] = item;
    }
  }
  return best;
}

/** 活动的平日成绩键前缀；完整的键是 `${前缀}:${计分项}` */
const dailyKeyBase = r => `${str(r.lesson)}_${r.activityId}_exam`;

/**
 * 平日成绩：每个计分项最高 10 分
 * @returns {{ operation: object, quiz: object, typing: object }} 各为 `${lesson}_${activity}_exam:${计分项}` -> 分数
 */
function dailyMaps(results) {
  const maps = { operation: {}, quiz: {}, typing: {} };
  const target = { operation: 'operation', objective: 'quiz', typing: 'typing' };
  for (const r of results) {
    for (const [id, item] of Object.entries(partPercents(r))) {
      const key = `${dailyKeyBase(r)}:${id}`;
      const map = maps[target[item.kind]];
      const s = Math.min(10, item.percent / 10);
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
  for (const [id, item] of Object.entries(best)) {
    const target = Math.round(item.percent);
    const awardKey = `${str(lesson)}:${activityId}:${id}`;
    const key = `examAwards.${awardKey}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      const achievement = await Achievement.findOne({ studentId: student }).select('+examAwards').lean();
      const tracked = achievement?.examAwards?.[awardKey];
      const delta = target - (tracked || 0);
      if (delta <= 0) break;
      const transaction = {
        _id: new mongoose.Types.ObjectId(),
        amount: delta,
        type: 'exam_reward',
        description: `考试系统练习${title ? `：${title}` : ''}（${item.label}）`,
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

module.exports = { PART_LABELS, itemIdOf, dailyKeyBase, partPercents, bestPercents, dailyMaps, sumMap, summaryOf, activityFor, settlePoints, recordSubmit };
