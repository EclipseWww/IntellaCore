/**
 * 课堂举手求助：派单与积分结算（访问数据库的部分）
 *
 * 学生在网页上每几秒查询一次自己的求助状态，同时登记“在线”（presence）；
 * 在考试系统里的学生由考试系统教师端代为查询、登记（来源 exam）。
 * 派单在这些查询和老师端查询时顺带进行（每个班每秒最多一次），不需要单独的定时任务：
 *   - 派单超时的，记为超时，这位同学 1 分钟内不再收到派单
 *   - 还没人处理、也没在派单中的求助，按 helpQueue.rankHelpers 挑一位空闲的同学派单
 * 每分钟的定时任务（sweep）关闭已下课班级的求助，并结算待发放的积分。
 */
const mongoose = require('mongoose');
const HelpRequest = require('../models/HelpRequest');
const Class = require('../models/Class');
const Lesson = require('../models/Lesson');
const Achievement = require('../models/Achievement');
const roster = require('./classRoster');
const { lessonProgress, sourceOf } = require('./lessonProgress');
const queue = require('./helpQueue');
const { ev } = require('./helpTimeline');
const logger = require('../utils/logger');

const ACTIVE = ['open', 'helping', 'teacher'];
const PRESENCE_MS = 12 * 1000;       // 这么久没查询的同学不派单
const TIMEOUT_COOLDOWN_MS = 60 * 1000;
const SETTLE_GRACE_MS = 10 * 60 * 1000; // 下课后再等 10 分钟（最后几分钟提交的作业）才作废
const MAX_OPEN_MS = 3 * 60 * 60 * 1000;  // 超过 3 小时的求助一律关闭
const PERIOD_MS = 45 * 60 * 1000;        // 一节课的长度（没有课节记录时用）

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const sameId = (a, b) => a != null && b != null && str(a) === str(b);

// ===== 内存缓存 =====
const presence = new Map(); // studentId -> { classId, sources: { web: { at, available }, exam: { at, available } } }
const cooldown = new Map(); // studentId -> until
const caches = {
  context: new Map(),  // studentId -> { at, value: { classId, name } }
  cls: new Map(),      // classId -> { at, value }
  roster: new Map(),   // classId -> { at, value: Map(id -> { name, seat }) }
  lesson: new Map(),   // lessonId -> { at, value }
  progress: new Map(), // `${classId}:${lessonId}` -> { at, value }
  period: new Map(),   // classId -> { at, value: 本节课开始时间 }
  grades: new Map(),   // classId -> { at, value: Map(id -> grade), promise }
  cancels: new Map(),  // classId -> { at, value: Map(studentId -> { count, lastAt }) }
  skill: new Map(),    // `${classId}:${知识点}` -> { at, value: Set(掌握了的同学) }
  exam: new Map(),     // practiceId -> { at, value: { practice, best: Map(id -> { score, at }) } }
  helped: new Map()    // classId -> { at, value: Map(id -> 本节课得到帮助次数) }
};
const TTL = { context: 30e3, cls: 5e3, roster: 60e3, lesson: 60e3, progress: 8e3, grades: 30 * 60e3, period: 30e3, exam: 5e3, skill: 60e3, cancels: 5e3, helped: 10e3 };

async function cached(name, key, load) {
  const map = caches[name];
  const hit = map.get(key);
  if (hit && Date.now() - hit.at < TTL[name]) return hit.value;
  const value = await load();
  map.set(key, { at: Date.now(), value });
  return value;
}

function invalidateClass(classId) {
  caches.helped.delete(str(classId));
  caches.cls.delete(str(classId));
}

function invalidateExam(practiceId) {
  caches.exam.delete(str(practiceId));
}

/**
 * 登记学生在线
 * @param {boolean} available 网页在前台、且不在测验或打字考核中（考试系统：连着教师端）：只派单给这样的同学
 * @param {string} source web（网页）或 exam（考试系统）；任何一个来源可以接单就算可以
 */
function touch(studentId, classId, available = true, source = 'web') {
  const key = str(studentId);
  const prev = presence.get(key);
  const sources = prev && prev.classId === str(classId) ? prev.sources : {};
  presence.set(key, { classId: str(classId), sources: { ...sources, [source]: { at: Date.now(), available: !!available } } });
}

const isPresent = (p, now) => Object.values(p.sources || {}).some(x => x.available && now - x.at <= PRESENCE_MS);

/** 学生本次登录所在的班级和姓名 */
function studentContext(studentId) {
  return cached('context', str(studentId), async () => {
    const user = await mongoose.model('User').findById(studentId).select('name classId sessionClassId role').lean();
    if (!user || user.role !== 'student') return { classId: null, name: '' };
    return { classId: str(roster.contextClassId(user)) || null, name: user.name || '' };
  });
}

/** 班级：是否在上课、求助设置 */
function classInfo(classId) {
  return cached('cls', str(classId), async () => {
    const cls = await Class.findById(classId).select('type isInClass helpSettings teacher coTeachers status').lean();
    if (!cls) return null;
    return { ...cls, settings: queue.normalizeSettings(cls.helpSettings) };
  });
}

/** 班级学生：id -> { name, seat, username }（教学班的座位取成员记录） */
function rosterOf(classId) {
  return cached('roster', str(classId), async () => {
    const list = await roster.findRoster(classId, { select: 'name seatNumber username' });
    return new Map(list.map(s => [str(s._id), { name: s.name || '', seat: s.seatNumber || '', username: s.username || '' }]));
  });
}

function lessonOf(lessonId) {
  return cached('lesson', str(lessonId), () => Lesson.findById(lessonId).select('title activities').lean());
}

const activityOf = (lesson, activityId) => (lesson?.activities || []).find(a => sameId(a._id, activityId)) || null;

/** 考试系统练习：每位学生的最高得分、最后一次评分时间和通过过的评分点 */
function examProgress(practiceId) {
  return cached('exam', str(practiceId), async () => {
    const { ExamPractice, ExamAttempt } = require('../models/ExamPractice');
    const practice = await ExamPractice.findById(practiceId).lean();
    const best = new Map();   // 最好成绩（评分预览和交卷都算，用于判断做完了没有）
    const submit = new Map(); // 交卷的最好成绩
    const passed = new Map(); // studentId -> 通过过的评分点和做对过的知识点
    if (practice) {
      const rows = await ExamAttempt.find({ practice: practice._id }).select('student score maxScore at passed skills kind').lean();
      for (const a of rows) {
        const key = str(a.student);
        const cur = best.get(key);
        if (!cur || a.score > cur.score) best.set(key, { score: a.score, maxScore: a.maxScore, at: a.at });
        if (a.kind === 'submit') {
          const s = submit.get(key);
          if (!s || a.score > s.score) submit.set(key, { score: a.score, maxScore: a.maxScore, at: a.at });
        }
        // 求助选的可能是评分点（旧版考试系统）或知识点
        const got = [...(a.passed || []), ...(a.skills || [])];
        if (got.length) {
          if (!passed.has(key)) passed.set(key, new Set());
          for (const p of got) passed.get(key).add(p);
        }
      }
    }
    return { practice, best, submit, passed };
  });
}

const examDone = (entry, passPercent) => !!entry && entry.maxScore > 0 && entry.score / entry.maxScore * 100 >= passPercent - 1e-9;

/** 求助对应的“任务”：课时活动或考试系统练习。done(id) 这位同学完成了没有 */
async function taskOf(r, classId, settings) {
  // 求助选的知识点：考试系统练习记录里掌握了的同学（最后的备选）
  const need = r.skills?.length ? r.skills : [];
  const masters = need.length ? await Promise.all(need.map(s => skillMasters(classId, s))) : null;
  const mastered = masters ? id => masters.every(m => m.has(id)) : undefined;
  if (r.practice) {
    const { best, passed } = await examProgress(r.practice);
    return {
      peer: true,
      mastered,
      done: id => examDone(best.get(id), settings.examPass),
      // 选了几个知识点时，派给这几个都做对过的同学；旧版选的是一个评分点
      match: id => {
        const need = r.skills?.length ? r.skills : (r.point ? [r.point] : []);
        const got = passed.get(id);
        return need.length > 0 && !!got && need.every(p => got.has(p));
      }
    };
  }
  const lesson = await lessonOf(r.lesson);
  const activity = activityOf(lesson, r.activityId);
  if (!queue.peerAllowed(activity)) return { peer: false };
  const progress = lesson && sourceOf(activity) ? await classProgress(classId, lesson) : {};
  return { peer: true, mastered, done: id => !!progress[id]?.[r.activityId]?.done };
}

/** 本班掌握了某个知识点的同学（考试系统练习记录） */
function skillMasters(classId, skill) {
  return cached('skill', `${str(classId)}:${skill}`, async () => {
    const SkillMastery = require('../models/SkillMastery');
    const ids = await SkillMastery.distinct('student', { class: classId, skill, passed: true });
    return new Set(ids.map(str));
  });
}

/** 全班在这个课时的完成情况 */
async function classProgress(classId, lesson) {
  return cached('progress', `${str(classId)}:${str(lesson._id)}`, async () => {
    const ids = [...(await rosterOf(classId)).keys()];
    return lessonProgress(lesson, ids);
  });
}

/** 本学期平日成绩等级（A+、A…）；全班成绩都一样（如学期刚开始）时没有等级 */
async function classGrades(classId) {
  const key = str(classId);
  const hit = caches.grades.get(key);
  if (hit && hit.value && Date.now() - hit.at < TTL.grades) return hit.value;
  if (hit && hit.promise) return hit.promise;
  const promise = (async () => {
    try {
      const ids = [...(await rosterOf(classId)).keys()];
      if (ids.length < 2) return new Map();
      const { calculateDailyScoresForStudents } = require('../controllers/analyticsController');
      const { getCurrentSemester } = require('../utils/semesterUtils');
      const scores = await calculateDailyScoresForStudents(ids, getCurrentSemester());
      const distinct = new Set(scores.map(s => s.dailyScore));
      if (distinct.size < 2) return new Map();
      return new Map(scores.map(s => [str(s.studentId), s.grade]));
    } catch (error) {
      logger.warn('举手派单：读取平日成绩失败', { classId: key, error: error.message });
      return new Map();
    }
  })();
  caches.grades.set(key, { at: Date.now(), value: null, promise });
  const value = await promise;
  caches.grades.set(key, { at: Date.now(), value });
  return value;
}

// ===== 派单 =====
const offerLog = (offer, result) => ({ helper: offer.helper, seat: offer.helperSeat || '', basis: offer.basis, points: offer.points, at: new Date(), result });

async function runAdvance(classId) {
  const cls = await classInfo(classId);
  const now = Date.now();
  const active = await HelpRequest.find({ class: classId, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).lean();

  // 派单超时
  for (const r of active) {
    if (r.status !== 'open' || !r.offer || new Date(r.offer.expiresAt).getTime() > now) continue;
    const res = await HelpRequest.updateOne(
      { _id: r._id, status: 'open', 'offer.helper': r.offer.helper, 'offer.expiresAt': r.offer.expiresAt },
      {
        $set: { offer: null },
        $push: { offers: offerLog(r.offer, 'timeout'), events: ev('timeout', { role: 'helper', by: r.offer.helper, name: r.offer.helperName, seat: r.offer.helperSeat }) },
        $addToSet: { excluded: r.offer.helper }
      }
    );
    if (res.modifiedCount) {
      cooldown.set(str(r.offer.helper), now + TIMEOUT_COOLDOWN_MS);
      r.excluded = [...(r.excluded || []), r.offer.helper];
      r.offers = [...(r.offers || []), offerLog(r.offer, 'timeout')];
      r.offer = null;
    }
  }

  // 帮忙的同学点了“帮好了”，求助者 2 分钟没确认：按解决处理
  for (const r of active) {
    if (r.status !== 'helping' || !r.helperDoneAt || now - new Date(r.helperDoneAt).getTime() < queue.AUTO_CONFIRM_MS) continue;
    if (await closeHelped(r, 'system', { reason: '完成协助后 2 分钟未确认，自动按已解决处理' })) r.status = 'resolved';
  }

  if (!cls || !cls.isInClass || !cls.settings.enabled || !cls.settings.peerEnabled) return;
  const pending = queue.queueOrder(active.filter(r => r.status === 'open' && !r.offer), await helpedMap(classId), now);
  if (!pending.length) return;

  const busy = new Set();
  for (const r of active) {
    if (r.status === 'resolved') continue;
    busy.add(str(r.student));
    // 点了“帮好了”的同学可以接下一单，不用等对方确认
    if (r.helper && !r.helperDoneAt) busy.add(str(r.helper));
    if (r.offer) busy.add(str(r.offer.helper));
  }
  const students = await rosterOf(classId);
  const present = [];
  for (const [id, p] of presence) {
    if (p.classId !== str(classId) || !isPresent(p, now)) continue;
    if ((cooldown.get(id) || 0) > now || !students.has(id)) continue;
    present.push(id);
  }
  const waiting = active.filter(r => r.status === 'open').length;
  const settings = cls.settings;

  for (const r of pending) {
    const excluded = new Set((r.excluded || []).map(str));
    const available = present.filter(id => !busy.has(id) && !excluded.has(id));
    if (!available.length) continue;
    if (r.overLimit || r.teacherOnly) continue; // 超过每节课举手次数的、选了“其他问题”的只给老师
    const task = await taskOf(r, classId, settings);
    if (!task.peer) continue;
    const candidates = available.map(id => ({
      id,
      name: students.get(id).name,
      seat: students.get(id).seat,
      done: task.done(id),
      match: task.match ? task.match(id) : false,
      mastered: task.mastered ? task.mastered(id) : false
    }));
    let ranked = queue.rankHelpers({ seat: r.seat, candidates, radius: settings.radius });
    // 附近没有做到的同学：看平日成绩 A+、A（成绩只在需要时读），再看掌握了知识点的
    if (!ranked.length || ranked[0].basis === 'skill') {
      const grades = await classGrades(classId);
      ranked = queue.rankHelpers({ seat: r.seat, candidates: candidates.map(c => ({ ...c, grade: grades.get(c.id) })), radius: settings.radius });
    }
    if (!ranked.length) continue;
    const pick = ranked[0];
    const attempts = (r.offers || []).filter(o => o.result === 'declined' || o.result === 'timeout').length;
    const points = queue.rewardPoints({
      base: settings.points,
      attempts,
      waitedMs: now - new Date(r.createdAt).getTime(),
      waiting,
      available: available.length,
      maxMultiplier: settings.maxMultiplier
    });
    const offer = {
      helper: pick.id,
      helperName: pick.name,
      helperSeat: pick.seat,
      basis: pick.basis,
      points,
      at: new Date(now),
      expiresAt: new Date(now + settings.offerSeconds * 1000)
    };
    const res = await HelpRequest.updateOne(
      { _id: r._id, status: 'open', offer: null },
      { $set: { offer }, $push: { events: ev('offered', { at: offer.at, by: pick.id, name: pick.name, seat: pick.seat, basis: pick.basis, points }) } }
    );
    if (res.modifiedCount) busy.add(pick.id);
  }
}

// 每个班每秒最多派单一次（定时查询）；正在进行时，后来的查询等它完成。
// 举手、拒绝等操作用 force：等进行中的完成后再派一次，不受每秒一次的限制
const advancing = new Map();
function advance(classId, { force = false } = {}) {
  const key = str(classId);
  if (!key) return Promise.resolve();
  const entry = advancing.get(key);
  if (entry && !entry.done) return force ? entry.promise.then(() => advance(key, { force: true })) : entry.promise;
  if (entry && !force && Date.now() - entry.at < 1000) return entry.promise;
  const next = { at: Date.now(), done: false };
  next.promise = runAdvance(key)
    .catch(error => logger.error('举手派单失败', { classId: key, error: error.message }))
    .finally(() => { next.done = true; });
  advancing.set(key, next);
  return next.promise;
}

/**
 * 同学帮完后结束（求助者点“解决了”、老师点“完成”、或“帮好了”后 2 分钟没确认）：进入积分结算
 * @returns 结束后的记录；状态已变化时为 null
 */
async function closeHelped(r, closedBy, { actor = {}, reason = '' } = {}) {
  const now = new Date();
  const role = closedBy === 'student' ? 'student' : closedBy === 'teacher' ? 'teacher' : 'system';
  const who = role === 'student' ? { by: r.student, name: r.studentName, seat: r.seat } : actor;
  const done = await HelpRequest.findOneAndUpdate(
    { _id: r._id, status: 'helping', helper: r.helper },
    {
      $set: { status: 'resolved', closedAt: now, closedBy, reward: { state: 'pending', points: r.points || 0, reason: '', at: null } },
      $push: {
        events: {
          $each: [
            ev('resolved', { at: now, role, ...who, helper: r.helper, helperName: r.helperName, reason }),
            ev('reward_pending', { at: now, helper: r.helper, helperName: r.helperName, points: r.points || 0, reason: '等对方提交这个活动' })
          ]
        }
      }
    },
    { new: true }
  ).lean();
  if (done) {
    try {
      await settle(done);
    } catch (error) {
      logger.error('结算互助积分失败', { requestId: str(r._id), error: error.message });
    }
  }
  return done;
}

// ===== 撤销求助的冷却 =====
/** 本节课每位学生自己撤销求助的次数、最近一次时间和老师禁用到什么时候：Map(studentId -> { count, lastAt, bannedUntil }) */
function cancelsMap(classId) {
  return cached('cancels', str(classId), async () => {
    const since = await periodStart(classId);
    const own = { $and: [{ $eq: ['$closedBy', 'student'] }, { $or: [
      { $eq: ['$status', 'cancelled'] },
      { $and: [{ $eq: ['$status', 'resolved'] }, { $eq: [{ $ifNull: ['$helper', null] }, null] }, { $eq: [{ $ifNull: ['$takenAt', null] }, null] }] }
    ] }] };
    const rows = await HelpRequest.aggregate([
      { $match: { class: new mongoose.Types.ObjectId(str(classId)), closedAt: { $gte: since }, $or: [
        { closedBy: 'student', status: { $in: ['cancelled', 'resolved'] } },
        { banUntil: { $gt: since } }
      ] } },
      { $group: {
        _id: '$student',
        count: { $sum: { $cond: [own, 1, 0] } },
        lastAt: { $max: { $cond: [own, '$closedAt', null] } },
        bannedUntil: { $max: '$banUntil' }
      } }
    ]);
    return new Map(rows.map(r => [str(r._id), { count: r.count, lastAt: r.lastAt, bannedUntil: r.bannedUntil }]));
  });
}

/** 一位学生的撤销冷却：{ cancels, cooldownMs, notice } */
async function cancelStateOf(classId, studentId, now = Date.now()) {
  const info = (await cancelsMap(classId)).get(str(studentId)) || {};
  return queue.cancelState({ ...info, now });
}

const invalidateCancels = classId => caches.cancels.delete(str(classId));

// ===== 每节课最多举手几次 =====
/** 本节课从什么时候开始：进行中的课节；没有课节（手动上课没对上节次）时按预定下课时间往前 45 分钟 */
function periodStart(classId) {
  return cached('period', str(classId), async () => {
    const LessonSession = require('../models/LessonSession');
    const session = await LessonSession.findOne({ class: classId, status: 'in_progress' }).sort({ startAt: -1 }).select('startAt startedAt').lean();
    if (session) return new Date(session.startedAt || session.startAt);
    const cls = await Class.findById(classId).select('scheduledEndTime').lean();
    const end = cls && cls.scheduledEndTime ? new Date(cls.scheduledEndTime).getTime() : Date.now();
    return new Date(Math.min(end, Date.now()) - PERIOD_MS);
  });
}

/** 这位学生本节课已经举手几次（自己取消、没叫来任何人的不算） */
async function requestsUsed(studentId, classId) {
  const since = await periodStart(classId);
  const list = await HelpRequest.find({ student: studentId, class: classId, createdAt: { $gte: since } })
    .select('status offers.result offer helper takenAt closedBy').lean();
  return list.filter(queue.countsTowardLimit).length;
}

/** 本节课全班每人已经举手几次：studentId -> 次数 */
async function requestsUsedMap(classId) {
  const since = await periodStart(classId);
  const list = await HelpRequest.find({ class: classId, createdAt: { $gte: since } })
    .select('student status offers.result offer helper takenAt closedBy').lean();
  const used = new Map();
  for (const r of list) {
    if (!queue.countsTowardLimit(r)) continue;
    used.set(str(r.student), (used.get(str(r.student)) || 0) + 1);
  }
  return used;
}

/** 本节课全班每人已经得到帮助几次：studentId -> 次数（排队时少的优先） */
function helpedMap(classId) {
  return cached('helped', str(classId), async () => {
    const since = await periodStart(classId);
    const list = await HelpRequest.find({ class: classId, status: 'resolved', createdAt: { $gte: since } })
      .select('student status helper takenAt closedBy').lean();
    const helped = new Map();
    for (const r of list) {
      if (queue.wasHelped(r)) helped.set(str(r.student), (helped.get(str(r.student)) || 0) + 1);
    }
    return helped;
  });
}

// ===== 积分 =====
const rewardText = r => `帮助同学：${r.studentName || ''}${r.activityTitle ? `（${r.activityTitle}）` : ''}`;

/**
 * 结算一条待发放的积分
 * @param {object} r HelpRequest（lean 或文档）
 * @param {boolean} ended 已下课超过宽限时间
 */
async function settle(r, { ended = false } = {}) {
  if (!r || r.reward?.state !== 'pending') return r?.reward?.state;
  let decision;
  if (r.practice) {
    // 考试系统练习：举手之后评过分，而且比举手时的最高分高
    const { ExamAttempt } = require('../models/ExamPractice');
    const improved = await ExamAttempt.exists({
      practice: r.practice,
      student: r.student,
      at: { $gt: r.createdAt },
      score: { $gt: r.scoreAt == null ? -1 : r.scoreAt }
    });
    decision = queue.settleReward({ tracked: true, submittedAfter: !!improved, ended, voidReason: '对方举手后分数没有提高' });
  } else {
    const lesson = await lessonOf(r.lesson);
    const activity = activityOf(lesson, r.activityId);
    const tracked = !!(lesson && sourceOf(activity));
    const progress = tracked ? await lessonProgress(lesson, [r.student]) : {};
    // 举手之后提交了，而且分数比举手时高（举手前没有得分时提交就算）
    decision = queue.lessonReward({ tracked, entry: progress[str(r.student)]?.[r.activityId], createdAt: r.createdAt, scoreAt: r.scoreAt, ended });
  }
  if (decision.state === 'pending') return 'pending';

  if (decision.state === 'void') {
    await HelpRequest.updateOne(
      { _id: r._id, 'reward.state': 'pending' },
      {
        $set: { 'reward.state': 'void', 'reward.reason': decision.reason, 'reward.at': new Date() },
        $push: { events: ev('reward_void', { helper: r.helper, helperName: r.helperName, points: r.reward.points, reason: decision.reason }) }
      }
    );
    return 'void';
  }
  const claimed = await HelpRequest.findOneAndUpdate(
    { _id: r._id, 'reward.state': 'pending' },
    { $set: { 'reward.state': 'awarded', 'reward.at': new Date() } },
    { new: true }
  ).lean();
  if (!claimed) return 'awarded';
  try {
    if (claimed.reward.points > 0) {
      await Achievement.addPointTransaction(claimed.helper, claimed.reward.points, 'peer_help', rewardText(claimed), claimed._id);
    }
  } catch (error) {
    await HelpRequest.updateOne({ _id: r._id }, { $set: { 'reward.state': 'pending', 'reward.at': null } });
    logger.error('发放互助积分失败', { requestId: str(r._id), error: error.message });
    return 'pending';
  }
  await HelpRequest.updateOne(
    { _id: r._id },
    { $push: { events: ev('reward_awarded', { at: claimed.reward.at, helper: claimed.helper, helperName: claimed.helperName, points: claimed.reward.points, reason: r.practice ? '对方举手后分数提高了' : '对方举手后提交了这个活动' }) } }
  );
  return 'awarded';
}

/** 撤销积分：已发放的扣回，待发放的作废 */
async function revoke(r, actor = {}) {
  const event = () => ev('reward_revoked', { role: 'teacher', ...actor, helper: r.helper, helperName: r.helperName, points: r.reward?.points, reason: r.reward?.state === 'awarded' ? '已发放的积分扣回' : '待发放的积分作废' });
  if (r.reward?.state === 'pending') {
    const res = await HelpRequest.updateOne(
      { _id: r._id, 'reward.state': 'pending' },
      { $set: { 'reward.state': 'revoked', 'reward.reason': '老师撤销', 'reward.at': new Date() }, $push: { events: event() } }
    );
    return res.modifiedCount > 0;
  }
  if (r.reward?.state !== 'awarded') return false;
  const claimed = await HelpRequest.findOneAndUpdate(
    { _id: r._id, 'reward.state': 'awarded' },
    { $set: { 'reward.state': 'revoked', 'reward.reason': '老师撤销', 'reward.at': new Date() }, $push: { events: event() } },
    { new: true }
  ).lean();
  if (!claimed) return false;
  if (claimed.reward.points > 0) {
    await Achievement.addPointTransaction(claimed.helper, -claimed.reward.points, 'peer_help_revoked', `撤销${rewardText(claimed)}`, claimed._id);
  }
  return true;
}

/** 每分钟：关闭已下课班级的求助，结算待发放的积分 */
async function sweep(now = new Date()) {
  let active = await HelpRequest.find({ status: { $in: ACTIVE } }).select('class createdAt status helper helperName helperDoneAt points').lean();
  if (!active.length && !(await HelpRequest.exists({ 'reward.state': 'pending' }))) return;

  const activeClassIds = [...new Set(active.map(r => str(r.class)))];
  const inClassActive = new Set((await Class.find({ _id: { $in: activeClassIds }, isInClass: true }).select('_id').lean()).map(c => str(c._id)));

  // 点了“帮好了”的：2 分钟没确认、或已经下课，按解决处理（帮忙的同学不会因为对方忘了点而拿不到积分）
  const confirmed = new Set();
  for (const r of active) {
    if (r.status !== 'helping' || !r.helperDoneAt) continue;
    const timedOut = now - new Date(r.helperDoneAt) >= queue.AUTO_CONFIRM_MS;
    const reason = timedOut ? '完成协助后 2 分钟未确认，自动按已解决处理' : '下课，自动按已解决处理';
    if ((timedOut || !inClassActive.has(str(r.class))) && await closeHelped(r, 'system', { reason })) confirmed.add(str(r._id));
  }
  active = active.filter(r => !confirmed.has(str(r._id)));

  const pending = await HelpRequest.find({ 'reward.state': 'pending' }).lean();
  const classIds = [...new Set([...activeClassIds, ...pending.map(r => str(r.class))])];
  const inClass = new Set((await Class.find({ _id: { $in: classIds }, isInClass: true }).select('_id').lean()).map(c => str(c._id)));

  const ended = active.filter(r => !inClass.has(str(r.class))).map(r => r._id);
  const tooLong = active.filter(r => inClass.has(str(r.class)) && now - new Date(r.createdAt) > MAX_OPEN_MS).map(r => r._id);
  for (const [ids, reason] of [[ended, '下课自动关闭'], [tooLong, '等待过久，系统关闭']]) {
    if (!ids.length) continue;
    await HelpRequest.updateMany(
      { _id: { $in: ids }, status: { $in: ACTIVE } },
      { $set: { status: 'expired', offer: null, closedAt: now, closedBy: 'system' }, $push: { events: ev('expired', { at: now, reason }) } }
    );
  }

  for (const r of pending) {
    const closed = new Date(r.closedAt || r.updatedAt);
    const ended = (!inClass.has(str(r.class)) && now - closed > SETTLE_GRACE_MS) || now - closed > MAX_OPEN_MS;
    try {
      await settle(r, { ended });
    } catch (error) {
      logger.error('结算互助积分失败', { requestId: str(r._id), error: error.message });
    }
  }
}

module.exports = {
  ACTIVE,
  cancelsMap,
  cancelStateOf,
  invalidateCancels,
  touch,
  studentContext,
  classInfo,
  rosterOf,
  lessonOf,
  activityOf,
  examProgress,
  examDone,
  peerAllowed: queue.peerAllowed,
  invalidateClass,
  invalidateExam,
  advance,
  closeHelped,
  periodStart,
  requestsUsed,
  requestsUsedMap,
  helpedMap,
  settle,
  revoke,
  sweep,
  _test: { presence, cooldown, caches }
};
