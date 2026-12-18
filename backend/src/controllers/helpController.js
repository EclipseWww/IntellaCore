/**
 * 课堂举手求助
 *
 * 学生（课时页）：
 *   GET  /api/help/me                  自己的求助、收到的派单、正在帮的同学（顺带登记在线并派单）；
 *                                      顺带返回积分余额 points 和本节课的课堂通知 notices（学生端只有这一个定时请求）
 *   POST /api/help/notices/:id/read    课堂通知点“知道了”
 *   GET  /api/help/tags                本活动常见问题（快捷标签）
 *   POST /api/help                     举手
 *   POST /api/help/:id/cancel          取消
 *   POST /api/help/:id/resolve         { solved }：解决了 / 没解决（没解决时重新派单）
 *   POST /api/help/:id/accept|decline  接受 / 拒绝派单
 *   POST /api/help/:id/finish          帮好了（等求助者确认，2 分钟没确认按解决处理）
 *   POST /api/help/:id/abandon         帮不了，交回
 * 教师（上课页）：
 *   GET  /api/help/class/:classId      进行中的求助、今天的记录、共性问题、设置
 *   PUT  /api/help/class/:classId/settings
 *   POST /api/help/class/:classId/batch-done  { ids }
 *   POST /api/help/class/:classId/notices      { text }：给正在上课的本班发课堂通知
 *   POST /api/help/class/:classId/notices/:id/revoke  撤回课堂通知
 *   POST /api/help/:id/take|done|close        接手辅导 / 完成 / 取消（close 可带 { banMinutes }：禁用举手几分钟）
 *   PUT  /api/help/:id/tag             { tag }：同一活动同样标签的进行中求助一起改
 *   GET  /api/help/class/:classId/tags          今天的标签分组
 *   POST /api/help/class/:classId/tags/suggest  AI 生成建议标签（老师点击时才调用）
 *   POST /api/help/class/:classId/tags/apply    { items: [{ activityId, from, to }] }
 *   POST /api/help/:id/revoke          撤销积分
 *   GET  /api/help/:id/timeline        流转记录：从举手到积分发放的每一步
 *   GET  /api/help/class/:classId/records?days=&student=  一段时间的求助记录（按学生筛选：他举手的和他帮忙的）
 */
const mongoose = require('mongoose');
const HelpRequest = require('../models/HelpRequest');
const Class = require('../models/Class');
const access = require('../services/teachingAccess');
const queue = require('../services/helpQueue');
const helpSkills = require('../services/helpSkills');
const { lessonProgress, sourceOf } = require('../services/lessonProgress');
const dispatch = require('../services/helpDispatch');
const { ev, timelineOf } = require('../services/helpTimeline');
const notices = require('../services/classNotices');
const Achievement = require('../models/Achievement');
const { roundPoints } = require('../utils/pointPrecision');
const logger = require('../utils/logger');

const { ACTIVE } = dispatch;
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const sameId = (a, b) => a != null && b != null && str(a) === str(b);
const userIdOf = req => str(req.user && (req.user._id || req.user.id));
const validId = id => mongoose.isValidObjectId(String(id || ''));
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const cleanText = text => String(text || '').replace(/\s+/g, ' ').trim();

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** 老师操作时记下是谁 */
async function teacherActor(req) {
  const User = require('../models/User');
  const id = userIdOf(req);
  const u = validId(id) ? await User.findById(id).select('name').lean() : null;
  return { by: id || undefined, name: u?.name || '老师' };
}

// ===== 给前端的数据 =====
const ms = d => (d ? new Date(d).getTime() : null);
/** 同学看到的求助内容：只有知识点（备注和自己写的问题只给老师看，免得借举手给同学传话） */
const peerText = r => (r.skills && r.skills.length ? r.skills.join('、') : '');

function teacherView(r) {
  return {
    _id: r._id,
    student: r.student,
    studentName: r.studentName,
    seat: r.seat,
    lesson: r.lesson,
    activityId: r.activityId,
    activityTitle: r.activityTitle,
    text: r.text,
    skills: r.skills || [],
    note: r.note || '',
    tag: r.tag,
    tagBy: r.tagBy,
    status: r.status,
    offer: r.offer ? { helperName: r.offer.helperName, helperSeat: r.offer.helperSeat, basis: r.offer.basis, points: r.offer.points, expiresAt: ms(r.offer.expiresAt) } : null,
    helperName: r.helperName,
    helperSeat: r.helperSeat,
    helperBasis: r.helperBasis,
    points: r.points,
    overLimit: !!r.overLimit,
    teacherOnly: !!r.teacherOnly,
    declined: (r.offers || []).filter(o => o.result === 'declined' || o.result === 'timeout').length,
    createdAt: ms(r.createdAt),
    acceptedAt: ms(r.acceptedAt),
    helperDoneAt: ms(r.helperDoneAt),
    closedAt: ms(r.closedAt),
    closedBy: r.closedBy,
    banMinutes: r.banUntil && r.closedAt ? Math.round((ms(r.banUntil) - ms(r.closedAt)) / 60e3) : 0,
    reward: r.reward
  };
}

// ===== 学生 =====
async function studentSide(req, res) {
  if (req.user.role !== 'student') {
    fail(res, 403, '只有学生可以举手');
    return null;
  }
  const uid = userIdOf(req);
  const ctx = await dispatch.studentContext(uid);
  if (!ctx.classId) {
    fail(res, 403, '没有找到你的班级');
    return null;
  }
  const cls = await dispatch.classInfo(ctx.classId);
  if (!cls) {
    fail(res, 403, '没有找到你的班级');
    return null;
  }
  return { uid, ctx, cls };
}

const canRaise = cls => !!(cls && cls.isInClass && cls.settings.enabled);

/**
 * 一位学生看到的举手状态（网页 /api/help/me 和考试系统共用）
 * @param {Array} active 本班进行中的求助
 * @param {Array} recent 这位同学最近 30 分钟有积分结果的帮忙
 */
function studentState({ uid, cls, active, now, recent = [], cancel = null }) {
  const enabled = canRaise(cls);
  const mine = active.find(r => sameId(r.student, uid)) || null;
  const offer = active.find(r => r.status === 'open' && r.offer && sameId(r.offer.helper, uid) && ms(r.offer.expiresAt) > now) || null;
  // 点了“帮好了”的不再显示（等对方确认），可以接下一单
  const helping = active.find(r => r.status === 'helping' && sameId(r.helper, uid) && !r.helperDoneAt) || null;
  let position = null;
  if (mine && mine.status === 'open') {
    position = active.filter(r => r.status === 'open').findIndex(r => sameId(r._id, mine._id)) + 1;
  }
  return {
    now,
    enabled,
    peer: enabled && cls.settings.peerEnabled,
    types: cls.settings.types,
    // 撤销求助：本节课撤销了几次、还要等多久才能再举手、再举手时的提醒
    cancels: cancel ? cancel.cancels : 0,
    cooldownMs: cancel ? cancel.cooldownMs : 0,
    notice: cancel ? cancel.notice : '',
    banned: cancel ? !!cancel.banned : false,
    nextMinutes: cancel ? cancel.nextMinutes : 0,
    mine: mine && {
      _id: mine._id,
      status: mine.status,
      text: mine.text,
      teacherOnly: !!mine.teacherOnly,
      activityId: mine.activityId,
      activityTitle: mine.activityTitle,
      lesson: mine.lesson,
      practice: mine.practice,
      helperName: mine.helperName,
      helperSeat: mine.helperSeat,
      helperDone: !!mine.helperDoneAt,
      // 同学接单前不告诉求助者派给了谁
      offer: mine.offer ? { expiresAt: ms(mine.offer.expiresAt) } : null,
      position,
      createdAt: ms(mine.createdAt)
    },
    offer: offer && {
      _id: offer._id,
      studentName: offer.studentName,
      seat: offer.seat,
      activityTitle: offer.activityTitle,
      text: peerText(offer),
      points: offer.offer.points,
      basis: offer.offer.basis,
      expiresAt: ms(offer.offer.expiresAt),
      seconds: cls.settings.offerSeconds
    },
    helping: helping && {
      _id: helping._id,
      studentName: helping.studentName,
      seat: helping.seat,
      activityTitle: helping.activityTitle,
      text: peerText(helping),
      points: helping.points
    },
    rewards: recent.map(r => ({ _id: r._id, state: r.reward.state, points: r.reward.points, reason: r.reward.reason, studentName: r.studentName }))
  };
}

/** 最近 30 分钟有积分结果的帮忙（按帮忙的同学分组） */
async function recentRewards(helperIds, now = Date.now()) {
  const rows = await HelpRequest.find({ helper: { $in: helperIds }, closedAt: { $gte: new Date(now - 30 * 60 * 1000) }, 'reward.state': { $ne: 'none' } })
    .select('helper reward studentName closedAt').sort({ closedAt: -1 }).limit(200).lean();
  const byHelper = new Map();
  for (const r of rows) {
    const key = str(r.helper);
    if (!byHelper.has(key)) byHelper.set(key, []);
    if (byHelper.get(key).length < 10) byHelper.get(key).push(r);
  }
  return byHelper;
}

exports.me = async (req, res) => {
  try {
    const side = await studentSide(req, res);
    if (!side) return;
    const { uid, ctx, cls } = side;
    if (cls.isInClass) {
      dispatch.touch(uid, ctx.classId, req.query.available !== '0');
      await dispatch.advance(ctx.classId);
    }
    const now = Date.now();
    const active = await HelpRequest.find({ class: ctx.classId, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).lean();
    const examsys = require('./examsysController');
    const [recent, examLink, cancel, classNotices, achievement] = await Promise.all([
      recentRewards([uid], now),
      examsys._internal.examLinkForStudent(uid, ctx.classId),
      dispatch.cancelStateOf(ctx.classId, uid, now),
      cls.isInClass ? notices.activeNotices(ctx.classId) : [],
      Achievement.findOne({ studentId: uid }).select('totalPoints').lean()
    ]);
    res.json({
      success: true,
      ...studentState({ uid, cls, active, now, recent: recent.get(uid) || [], cancel }),
      examLink,
      notices: notices.studentView(classNotices, uid),
      points: roundPoints(achievement ? achievement.totalPoints : 0)
    });
  } catch (error) {
    logger.error('获取举手状态失败', { error: error.message });
    fail(res, 500, '获取举手状态失败');
  }
};

/**
 * 本活动的常见问题：预设关键词标签或老师改过的标签，按次数排列；
 * 表格、演示文稿类活动另给可选的知识点 skillGroups [{ name, skills }]（学生必须选一个，或选“其他问题”）
 */
exports.tags = async (req, res) => {
  try {
    const { lessonId, activityId } = req.query;
    if (!validId(lessonId) || !activityId) return res.json({ success: true, tags: [], skillGroups: [] });
    const lesson = await dispatch.lessonOf(lessonId);
    const activity = dispatch.activityOf(lesson, activityId);
    const skillGroups = activity ? helpSkills.skillGroupsFor(activity, await helpSkills.paperSkillsOf(activity)) : [];
    const rows = await HelpRequest.aggregate([
      { $match: { lesson: new mongoose.Types.ObjectId(String(lessonId)), activityId: String(activityId), tag: { $ne: '' }, createdAt: { $gte: new Date(Date.now() - 180 * 86400000) } } },
      { $group: { _id: '$tag', count: { $sum: 1 }, teacher: { $max: { $cond: [{ $eq: ['$tagBy', 'teacher'] }, 1, 0] } } } },
      { $sort: { count: -1 } },
      { $limit: 30 }
    ]);
    // 学生的原话不给别的同学看：只列预设标签和老师定的标签
    const tags = rows.filter(r => r.teacher || queue.PRESET_TAGS.has(r._id)).slice(0, 6).map(r => r._id);
    res.json({ success: true, tags, skillGroups, other: helpSkills.OTHER });
  } catch (error) {
    logger.error('获取常见问题失败', { error: error.message });
    fail(res, 500, '获取常见问题失败');
  }
};

exports.create = async (req, res) => {
  try {
    const side = await studentSide(req, res);
    if (!side) return;
    const { uid, ctx, cls } = side;
    if (!canRaise(cls)) return fail(res, 403, cls.isInClass ? '求助功能已关闭' : '上课期间才能求助');
    const { lessonId, activityId } = req.body || {};
    if (!validId(lessonId) || !activityId) return fail(res, 400, '请先打开一个活动');

    const existing = await HelpRequest.findOne({ student: uid, status: { $in: ACTIVE } }).lean();
    if (existing) return fail(res, 409, '已有进行中的求助');
    // 本节课撤销过两次以上：撤销后要等一会儿（越撤越久）；或老师禁用了举手
    const cancel = await dispatch.cancelStateOf(ctx.classId, uid);
    if (cancel.cooldownMs > 0) return fail(res, 429, queue.blockedText(cancel));

    const lesson = await dispatch.lessonOf(lessonId);
    const activity = dispatch.activityOf(lesson, activityId);
    if (!lesson || !activity) return fail(res, 404, '活动不存在');
    if (!queue.helpAllowed(activity, cls.settings.types)) return fail(res, 400, '该活动不支持求助');
    // 表格、演示文稿类活动：必须选需要帮助的知识点（最多 3 个，补充说明可不填），选“其他问题”时要写清楚
    const skillGroups = helpSkills.skillGroupsFor(activity, await helpSkills.paperSkillsOf(activity));
    const content = helpSkills.composeRequest(skillGroups, req.body?.skills ?? req.body?.skill, req.body?.text);
    if (content.error) return fail(res, 400, content.error);
    const { text, skills, note } = content;
    const teacherOnly = !!content.other; // 选了“其他问题”：只给老师
    // 举手时的得分：之后分数提高了才给帮忙的同学发积分
    let scoreAt = null;
    if (sourceOf(activity)) {
      const entry = (await lessonProgress(lesson, [uid]))[String(uid)]?.[String(activityId)];
      if (entry?.done && entry.score != null && Number.isFinite(Number(entry.score))) scoreAt = Number(entry.score);
    }
    // 超过每节课举手次数：照常举手，但只给老师、不派给同学（不告诉学生）
    const max = cls.settings.maxRequests;
    const overLimit = max > 0 && await dispatch.requestsUsed(uid, ctx.classId) >= max;

    const students = await dispatch.rosterOf(ctx.classId);
    const me = students.get(uid) || {};
    const examples = await HelpRequest.find({ lesson: lessonId, activityId: String(activityId), tagBy: 'teacher' })
      .sort({ createdAt: -1 }).limit(50).select('text tag').lean();

    const doc = await HelpRequest.create({
      class: ctx.classId,
      lesson: lessonId,
      activityId: String(activityId),
      activityTitle: activity.title || '',
      student: uid,
      studentName: me.name || ctx.name,
      seat: me.seat || '',
      text,
      skills,
      note,
      tag: skills.length ? skills[0] : queue.tagFor(text, examples),
      point: skills[0] || '',
      scoreAt,
      overLimit,
      teacherOnly,
      events: [ev('raised', { role: 'student', by: uid, name: me.name || ctx.name, seat: me.seat, reason: teacherOnly ? '找老师' : overLimit ? '超次数，只给老师' : '' })]
    });
    await dispatch.advance(ctx.classId, { force: true });
    res.json({ success: true, id: doc._id, peer: !overLimit && !teacherOnly && cls.settings.peerEnabled && dispatch.peerAllowed(activity), notice: cancel.notice });
  } catch (error) {
    logger.error('举手失败', { error: error.message });
    fail(res, 500, '举手失败');
  }
};

async function ownRequest(req, res) {
  if (req.user.role !== 'student') {
    fail(res, 403, '只有学生可以操作');
    return null;
  }
  if (!validId(req.params.id)) {
    fail(res, 404, '求助不存在');
    return null;
  }
  return userIdOf(req);
}

exports.cancel = async (req, res) => {
  try {
    const uid = await ownRequest(req, res);
    if (!uid) return;
    const r = await HelpRequest.findOneAndUpdate(
      { _id: req.params.id, student: uid, status: { $in: ACTIVE } },
      { $set: { status: 'cancelled', offer: null, closedAt: new Date(), closedBy: 'student' } }
    );
    if (!r) return fail(res, 404, '求助已结束');
    await HelpRequest.updateOne({ _id: r._id }, { $push: { events: ev('cancelled', { role: 'student', by: uid, name: r.studentName, seat: r.seat, helper: r.helper || undefined, helperName: r.helperName }) } });
    dispatch.invalidateCancels(r.class);
    res.json({ success: true });
  } catch (error) {
    logger.error('取消举手失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.resolve = async (req, res) => {
  try {
    const uid = await ownRequest(req, res);
    if (!uid) return;
    const solved = req.body?.solved !== false;
    const r = await HelpRequest.findOne({ _id: req.params.id, student: uid, status: { $in: ACTIVE } }).lean();
    if (!r) return fail(res, 404, '求助已结束');

    if (r.status === 'helping' && solved) {
      if (!await dispatch.closeHelped(r, 'student')) return fail(res, 409, '状态已变化，请重试');
      return res.json({ success: true });
    }
    if (r.status === 'helping') {
      // 没解决：换一位同学（这位不再派）
      const back = await HelpRequest.updateOne(
        { _id: r._id, status: 'helping', helper: r.helper },
        {
          $set: { status: 'open', helper: null, helperName: '', helperSeat: '', helperBasis: '', acceptedAt: null, helperDoneAt: null, points: 0 },
          $addToSet: { excluded: r.helper },
          $push: {
            offers: { helper: r.helper, seat: r.helperSeat || '', basis: r.helperBasis, points: r.points, at: new Date(), result: 'unsolved' },
            events: ev('unsolved', { role: 'student', by: uid, name: r.studentName, seat: r.seat, helper: r.helper, helperName: r.helperName })
          }
        }
      );
      if (!back.modifiedCount) return fail(res, 409, '状态已变化，请重试');
      await dispatch.advance(r.class, { force: true });
      return res.json({ success: true });
    }
    // 还没人帮或老师在辅导：自己解决了
    await HelpRequest.updateOne(
      { _id: r._id, status: { $in: ACTIVE } },
      {
        $set: { status: solved ? 'resolved' : 'cancelled', offer: null, closedAt: new Date(), closedBy: 'student' },
        $push: { events: ev(solved ? 'resolved' : 'cancelled', { role: 'student', by: uid, name: r.studentName, seat: r.seat, reason: solved ? (r.status === 'teacher' ? '老师辅导后点“已解决”' : '还没人来，自己解决了') : '' }) }
      }
    );
    dispatch.invalidateCancels(r.class);
    res.json({ success: true });
  } catch (error) {
    logger.error('结束举手失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.accept = async (req, res) => {
  try {
    const uid = await ownRequest(req, res);
    if (!uid) return;
    const r = await HelpRequest.findOne({ _id: req.params.id, status: 'open', 'offer.helper': uid }).lean();
    if (!r || ms(r.offer.expiresAt) <= Date.now()) return fail(res, 409, '请求已超时');
    const now = new Date();
    const updated = await HelpRequest.updateOne(
      { _id: r._id, status: 'open', 'offer.helper': uid, 'offer.expiresAt': { $gt: now } },
      {
        $set: {
          status: 'helping',
          offer: null,
          helper: uid,
          helperName: r.offer.helperName,
          helperSeat: r.offer.helperSeat,
          helperBasis: r.offer.basis,
          acceptedAt: now,
          points: r.offer.points
        },
        $push: {
          offers: { helper: uid, seat: r.offer.helperSeat || '', basis: r.offer.basis, points: r.offer.points, at: now, result: 'accepted' },
          events: ev('accepted', { at: now, role: 'helper', by: uid, name: r.offer.helperName, seat: r.offer.helperSeat, points: r.offer.points })
        }
      }
    );
    if (!updated.modifiedCount) return fail(res, 409, '请求已超时');
    res.json({ success: true });
  } catch (error) {
    logger.error('接受派单失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.decline = async (req, res) => {
  try {
    const uid = await ownRequest(req, res);
    if (!uid) return;
    const r = await HelpRequest.findOne({ _id: req.params.id, status: 'open', 'offer.helper': uid }).lean();
    if (!r) return res.json({ success: true });
    await HelpRequest.updateOne(
      { _id: r._id, status: 'open', 'offer.helper': uid },
      {
        $set: { offer: null },
        $addToSet: { excluded: uid },
        $push: {
          offers: { helper: uid, seat: r.offer.helperSeat || '', basis: r.offer.basis, points: r.offer.points, at: new Date(), result: 'declined' },
          events: ev('declined', { role: 'helper', by: uid, name: r.offer.helperName, seat: r.offer.helperSeat })
        }
      }
    );
    await dispatch.advance(r.class, { force: true });
    res.json({ success: true });
  } catch (error) {
    logger.error('拒绝派单失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

/**
 * 帮忙的同学点“完成协助”：只让自己可以接下一单，求助是否解决由求助者在自己电脑上点“已解决”“未解决”（2 分钟没确认按解决处理）。
 * 帮忙时人不在座位上，这个按钮被别人点了也不影响结果：求助者还在被帮时可以晚点确认，没帮好点“未解决”
 */
exports.finish = async (req, res) => {
  try {
    const uid = await ownRequest(req, res);
    if (!uid) return;
    const r = await HelpRequest.findOneAndUpdate(
      { _id: req.params.id, status: 'helping', helper: uid, helperDoneAt: null },
      { $set: { helperDoneAt: new Date() }, $push: { events: ev('finished', { role: 'helper', by: uid }) } },
      { new: true }
    ).lean();
    if (!r) return fail(res, 409, '求助已结束');
    await dispatch.advance(r.class, { force: true });
    res.json({ success: true });
  } catch (error) {
    logger.error('帮好了操作失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};


/** “转交他人”不再处理（旧版考试系统还有这个按钮）：帮忙时人不在座位上，被别人点了会把正在帮的单丢掉；没帮好由求助者点“未解决”换人 */
exports.abandon = (req, res) => fail(res, 400, '请让求助的同学点“未解决”');

// ===== 教师 =====
async function teacherClass(req, res, classId) {
  if (!['teacher', 'admin'].includes(req.user.role)) {
    fail(res, 403, '只有教师可以操作');
    return null;
  }
  if (!validId(classId)) {
    fail(res, 404, '班级不存在');
    return null;
  }
  const cls = await Class.findById(classId).select('teacher coTeachers isInClass scheduledEndTime helpSettings').lean();
  if (!cls || !access.canTeachClass(req.user, cls)) {
    fail(res, 404, '未找到该班级或无权操作');
    return null;
  }
  return cls;
}

async function teacherRequest(req, res) {
  if (!validId(req.params.id)) {
    fail(res, 404, '求助不存在');
    return null;
  }
  const r = await HelpRequest.findById(req.params.id).lean();
  if (!r) {
    fail(res, 404, '求助不存在');
    return null;
  }
  const cls = await teacherClass(req, res, r.class);
  return cls ? r : null;
}

exports.classList = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    await dispatch.advance(cls._id);
    const examsys = require('./examsysController');
    const [active, closed, examSession, helped, classNotices, roster] = await Promise.all([
      HelpRequest.find({ class: cls._id, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).lean(),
      HelpRequest.find({ class: cls._id, status: { $nin: ACTIVE }, createdAt: { $gte: startOfToday() } }).sort({ closedAt: -1 }).limit(200).lean(),
      examsys._internal.examSessionForClass(cls._id),
      dispatch.helpedMap(cls._id),
      cls.isInClass ? notices.activeNotices(cls._id) : [],
      cls.isInClass ? dispatch.rosterOf(cls._id) : null
    ]);
    res.json({
      success: true,
      now: Date.now(),
      inClass: !!cls.isInClass,
      settings: queue.normalizeSettings(cls.helpSettings),
      active: queue.queueOrder(active, helped).map(r => ({ ...teacherView(r), helped: helped.get(String(r.student)) || 0 })),
      closed: closed.map(teacherView),
      clusters: queue.clusters(active),
      examSession,
      notices: notices.teacherView(classNotices, roster ? roster.size : 0)
    });
  } catch (error) {
    logger.error('获取举手列表失败', { error: error.message });
    fail(res, 500, '获取举手列表失败');
  }
};

// ===== 课堂通知 =====
exports.sendNotice = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const result = await notices.send({ cls, teacherId: userIdOf(req), text: req.body && req.body.text });
    if (result.error) return fail(res, 400, result.error);
    res.json({ success: true, data: { _id: result.notice._id } });
  } catch (error) {
    logger.error('发送课堂通知失败', { error: error.message });
    fail(res, 500, '发送课堂通知失败');
  }
};

exports.revokeNotice = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    if (!validId(req.params.id) || !await notices.revoke({ classId: cls._id, noticeId: req.params.id })) {
      return fail(res, 404, '通知不存在或已撤回');
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('撤回课堂通知失败', { error: error.message });
    fail(res, 500, '撤回课堂通知失败');
  }
};

exports.readNotice = async (req, res) => {
  try {
    const side = await studentSide(req, res);
    if (!side) return;
    if (!validId(req.params.id) || !await notices.markRead({ classId: side.ctx.classId, noticeId: req.params.id, uid: side.uid })) {
      return fail(res, 404, '通知不存在');
    }
    res.json({ success: true });
  } catch (error) {
    logger.error('课堂通知标记已读失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

/** 教师手动把考试系统里的某位考生关联到本班平台学生（或解除关联） */
exports.examBind = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const examsys = require('./examsysController');
    const body = req.body || {};
    const out = await examsys._internal.saveBinding({
      classId: cls._id,
      identityKey: body.identityKey,
      examName: body.examName,
      examNumber: body.examNumber,
      ip: body.ip,
      studentId: body.studentId || null,
      actorId: req.user._id || req.user.id
    });
    if (!out.ok) return fail(res, out.status || 400, out.message);
    res.json({ success: true });
  } catch (error) {
    logger.error('保存考试系统账号关联失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

/** 本人任教的班级（未归档）及举手设置，用于“举手设置”页 */
exports.settingsList = async (req, res) => {
  try {
    if (!['teacher', 'admin'].includes(req.user.role)) return fail(res, 403, '只有教师可以操作');
    const classes = await Class.find(access.withClassAccess(req.user, { status: { $ne: 'archived' } }))
      .select('type grade name title isInClass helpSettings').lean();
    res.json({
      success: true,
      classes: classes.map(c => ({
        _id: c._id, type: c.type, grade: c.grade, name: c.name, title: c.title,
        isInClass: !!c.isInClass,
        settings: queue.normalizeSettings(c.helpSettings)
      }))
    });
  } catch (error) {
    logger.error('获取举手设置失败', { error: error.message });
    fail(res, 500, '获取举手设置失败');
  }
};

/** 保存一个班的设置；关闭举手时结束还没结束的求助 */
async function saveSettings(cls, patch, actor = {}) {
  const settings = queue.normalizeSettings({ ...queue.normalizeSettings(cls.helpSettings), ...(patch || {}) });
  await Class.updateOne({ _id: cls._id }, { $set: { helpSettings: settings } });
  dispatch.invalidateClass(cls._id);
  if (!settings.enabled) {
    await HelpRequest.updateMany(
      { class: cls._id, status: { $in: ACTIVE } },
      { $set: { status: 'expired', offer: null, closedAt: new Date(), closedBy: 'teacher' }, $push: { events: ev('expired', { role: 'teacher', ...actor, reason: '老师关闭了举手' }) } }
    );
  }
  return settings;
}

/** 把同一组参数保存到多个任教班级（不改各班的开关） */
exports.batchSettings = async (req, res) => {
  try {
    if (!['teacher', 'admin'].includes(req.user.role)) return fail(res, 403, '只有教师可以操作');
    const ids = (Array.isArray(req.body?.classIds) ? req.body.classIds : []).filter(validId);
    if (!ids.length) return fail(res, 400, '请选择班级');
    const patch = { ...(req.body?.settings || {}) };
    delete patch.enabled;
    const classes = await Class.find(access.withClassAccess(req.user, { _id: { $in: ids } }))
      .select('teacher coTeachers helpSettings').lean();
    for (const cls of classes) await saveSettings(cls, patch);
    res.json({ success: true, count: classes.length });
  } catch (error) {
    logger.error('批量保存举手设置失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const settings = await saveSettings(cls, req.body, await teacherActor(req));
    res.json({ success: true, settings });
  } catch (error) {
    logger.error('保存举手设置失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

exports.take = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    if (!['open', 'helping'].includes(r.status)) return fail(res, 409, '求助已结束');
    const log = r.status === 'helping'
      ? { helper: r.helper, seat: r.helperSeat || '', basis: r.helperBasis, points: r.points, at: new Date(), result: 'withdrawn' }
      : r.offer && { helper: r.offer.helper, seat: r.offer.helperSeat || '', basis: r.offer.basis, points: r.offer.points, at: new Date(), result: 'withdrawn' };
    const back = r.status === 'helping' ? { helper: r.helper, helperName: r.helperName } : r.offer ? { helper: r.offer.helper, helperName: r.offer.helperName } : {};
    const event = ev('taken', { role: 'teacher', ...await teacherActor(req), ...back });
    await HelpRequest.updateOne(
      { _id: r._id, status: r.status },
      {
        $set: { status: 'teacher', offer: null, helper: null, helperName: '', helperSeat: '', helperBasis: '', acceptedAt: null, helperDoneAt: null, points: 0, takenAt: new Date() },
        $push: { events: event, ...(log ? { offers: log } : {}) }
      }
    );
    res.json({ success: true });
  } catch (error) {
    logger.error('接手求助失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

/** 老师点“完成”：同学正在帮的，按同学帮忙解决结算积分 */
async function teacherDone(r, actor = {}) {
  if (r.status === 'helping') return !!await dispatch.closeHelped(r, 'teacher', { actor, reason: '老师点“完成”' });
  const res = await HelpRequest.updateOne(
    { _id: r._id, status: { $in: ['open', 'teacher'] } },
    { $set: { status: 'resolved', offer: null, closedAt: new Date(), closedBy: 'teacher' }, $push: { events: ev('resolved', { role: 'teacher', ...actor, reason: '老师点“完成”' }) } }
  );
  return res.modifiedCount > 0;
}

exports.done = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    if (!ACTIVE.includes(r.status)) return fail(res, 409, '求助已结束');
    await teacherDone(r, await teacherActor(req));
    res.json({ success: true });
  } catch (error) {
    logger.error('完成求助失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.close = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    if (!ACTIVE.includes(r.status)) return fail(res, 409, '求助已结束');
    // banMinutes：同时禁用这位学生举手几分钟（乱发求助）；没选时，本节课被老师取消到第 3 次起自动禁用 10 分钟
    let minutes = queue.banMinutes(req.body?.banMinutes);
    let auto = false;
    if (!minutes) {
      const since = await dispatch.periodStart(r.class);
      const before = await HelpRequest.countDocuments({ class: r.class, student: r.student, status: 'cancelled', closedBy: 'teacher', closedAt: { $gte: since } });
      minutes = queue.autoBanMinutes(before + 1);
      auto = minutes > 0;
    }
    const now = new Date();
    const out = await HelpRequest.updateOne(
      { _id: r._id, status: { $in: ACTIVE } },
      {
        $set: { status: 'cancelled', offer: null, closedAt: now, closedBy: 'teacher', ...(minutes ? { banUntil: new Date(now.getTime() + minutes * 60e3) } : {}) },
        $push: { events: ev('cancelled', { at: now, role: 'teacher', ...await teacherActor(req), minutes, reason: auto ? '本节课第 3 次被取消，自动禁用' : '' }) }
      }
    );
    if (!out.modifiedCount) return fail(res, 409, '求助已结束');
    if (minutes) dispatch.invalidateCancels(r.class);
    res.json({ success: true, banMinutes: minutes, auto });
  } catch (error) {
    logger.error('取消求助失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.batchDone = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter(validId).slice(0, 100);
    const list = await HelpRequest.find({ _id: { $in: ids }, class: cls._id, status: { $in: ACTIVE } }).lean();
    let count = 0;
    const actor = await teacherActor(req);
    for (const r of list) {
      if (await teacherDone(r, actor)) count++;
    }
    res.json({ success: true, count });
  } catch (error) {
    logger.error('批量完成求助失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

exports.setTag = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    const tag = cleanText(req.body?.tag).slice(0, 20);
    if (!tag) return fail(res, 400, '请输入标签');
    await HelpRequest.updateOne({ _id: r._id }, { $set: { tag, tagBy: 'teacher' } });
    let others = 0;
    if (r.tag && r.tag !== tag) {
      const result = await HelpRequest.updateMany(
        { _id: { $ne: r._id }, class: r.class, activityId: r.activityId, tag: r.tag, status: { $in: ACTIVE } },
        { $set: { tag, tagBy: 'teacher' } }
      );
      others = result.modifiedCount || 0;
    }
    res.json({ success: true, tag, others });
  } catch (error) {
    logger.error('修改求助标签失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

// ===== 整理标签：本班今天的求助按活动、标签分组；老师点“AI 生成”时才调用大模型 =====
const todayRequests = classId => HelpRequest.find({ class: classId, createdAt: { $gte: startOfToday() } })
  .select('activityId activityTitle tag text').sort({ createdAt: 1 }).lean();

exports.tagGroups = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    res.json({ success: true, groups: queue.tagGroups(await todayRequests(cls._id)) });
  } catch (error) {
    logger.error('获取求助标签失败', { error: error.message });
    fail(res, 500, '获取标签失败');
  }
};

exports.suggestTags = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const groups = queue.tagGroups(await todayRequests(cls._id));
    if (!groups.length) return res.json({ success: true, groups });
    const { completeChat, describeAIError } = require('../config/ai');
    let data;
    try {
      data = await completeChat({ messages: queue.tidyMessages(groups), temperature: 0.2, max_tokens: 800 }, {
        timeout: 30000,
        meta: { user: userIdOf(req), role: req.user.role, feature: 'help_tags' }
      });
    } catch (error) {
      const info = await describeAIError(error);
      return fail(res, 502, info.message || 'AI 服务暂时不可用');
    }
    const suggested = queue.parseTidy(data?.choices?.[0]?.message?.content, groups);
    if (!suggested.some(Boolean)) return fail(res, 502, 'AI 没有给出标签，请重试');
    res.json({ success: true, groups: groups.map((g, i) => ({ ...g, suggested: suggested[i] || '' })) });
  } catch (error) {
    logger.error('AI 整理求助标签失败', { error: error.message });
    fail(res, 500, '整理失败');
  }
};

/** 应用整理结果：{ items: [{ activityId, from, to }] }，改本班今天这个活动中标签为 from 的求助 */
exports.applyTags = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const items = (Array.isArray(req.body?.items) ? req.body.items : []).slice(0, 200);
    let count = 0;
    for (const item of items) {
      const to = cleanText(item?.to).slice(0, 20);
      const from = cleanText(item?.from);
      if (!to || !item?.activityId || to === from) continue;
      const result = await HelpRequest.updateMany(
        { class: cls._id, activityId: String(item.activityId), tag: from, createdAt: { $gte: startOfToday() } },
        { $set: { tag: to, tagBy: 'teacher' } }
      );
      count += result.modifiedCount || 0;
    }
    res.json({ success: true, count });
  } catch (error) {
    logger.error('保存求助标签失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

exports.revoke = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    if (!await dispatch.revoke(r, await teacherActor(req))) return fail(res, 409, '没有可撤销的积分');
    res.json({ success: true });
  } catch (error) {
    logger.error('撤销互助积分失败', { error: error.message });
    fail(res, 500, '操作失败');
  }
};

/** 流转记录：GET /api/help/:id/timeline */
exports.timeline = async (req, res) => {
  try {
    const r = await teacherRequest(req, res);
    if (!r) return;
    const roster = await dispatch.rosterOf(r.class);
    res.json({ success: true, request: teacherView(r), timeline: timelineOf(r, roster) });
  } catch (error) {
    logger.error('获取求助流转记录失败', { error: error.message });
    fail(res, 500, '获取流转记录失败');
  }
};

/** 一段时间的求助记录：GET /api/help/class/:classId/records?days=1|7|30|120&student=（他举手的和他帮忙的，最多 300 条） */
exports.records = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const days = [1, 7, 30, 120].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    const since = startOfToday();
    since.setDate(since.getDate() - (days - 1));
    const filter = { class: cls._id, createdAt: { $gte: since } };
    const student = req.query.student;
    if (student) {
      if (!validId(student)) return fail(res, 400, '学生不存在');
      filter.$or = [{ student }, { helper: student }, { 'offers.helper': student }];
    }
    const list = await HelpRequest.find(filter).sort({ createdAt: -1 }).limit(300).lean();
    res.json({ success: true, records: list.map(teacherView) });
  } catch (error) {
    logger.error('获取求助记录失败', { error: error.message });
    fail(res, 500, '获取求助记录失败');
  }
};

// 考试系统联动（examsysController）共用
exports._internal = { peerText, studentState, recentRewards, canRaise, teacherView };

/** 举手统计：GET /api/help/class/:classId/stats?days=1|7|30|120 */
exports.stats = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const days = [1, 7, 30, 120].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    const since = startOfToday();
    since.setDate(since.getDate() - (days - 1));
    const [requests, roster] = await Promise.all([
      HelpRequest.find({ class: cls._id, createdAt: { $gte: since } })
        .select('student studentName seat status helper helperName helperSeat offers.helper offers.result createdAt acceptedAt takenAt closedAt tag reward overLimit')
        .limit(20000).lean(),
      dispatch.rosterOf(cls._id)
    ]);
    const { helpStats } = require('../services/helpStats');
    res.json({ success: true, days, since, settings: queue.normalizeSettings(cls.helpSettings), ...helpStats(requests, roster) });
  } catch (error) {
    logger.error('获取举手统计失败', { error: error.message });
    fail(res, 500, '获取举手统计失败');
  }
};

/** 举手座位图：一段时间内本班的派单路径（谁帮了谁、派给谁被拒绝或超时） */
exports.paths = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const days = [1, 7, 30, 120].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    const since = startOfToday();
    since.setDate(since.getDate() - (days - 1));
    const { roomForClass } = require('../services/roomSeats');
    const [requests, roster, room] = await Promise.all([
      HelpRequest.find({ class: cls._id, createdAt: { $gte: since } })
        .select('student studentName seat status helper helperName helperSeat helperBasis takenAt offers.helper offers.seat offers.basis offers.result')
        .limit(20000).lean(),
      dispatch.rosterOf(cls._id),
      roomForClass(cls._id)
    ]);
    const { helpPaths } = require('../services/helpPaths');
    res.json({ success: true, days, settings: queue.normalizeSettings(cls.helpSettings), ...helpPaths(requests, roster, room) });
  } catch (error) {
    logger.error('获取举手座位图失败', { error: error.message });
    fail(res, 500, '获取举手座位图失败');
  }
};

/** 评分点掌握情况（考试系统）：按试卷看全班每个评分点的掌握情况 */
exports.mastery = async (req, res) => {
  try {
    const cls = await teacherClass(req, res, req.params.classId);
    if (!cls) return;
    const PointMastery = require('../models/PointMastery');
    const { ExamPractice } = require('../models/ExamPractice');
    const { summarize } = require('../services/pointMastery');
    const papers = await PointMastery.aggregate([
      { $match: { class: cls._id } },
      { $group: { _id: '$paper', lastAt: { $max: '$lastAt' } } },
      { $sort: { lastAt: -1 } },
      { $limit: 100 }
    ]);
    const titles = papers.map(p => p._id);
    const paper = titles.includes(req.query.paper) ? req.query.paper : titles[0] || '';
    if (!paper) return res.json({ success: true, papers: [], paper: '', points: [], students: [] });
    const practices = await ExamPractice.find({ class: cls._id, title: paper }).select('_id').lean();
    const [rows, roster, asked] = await Promise.all([
      PointMastery.find({ class: cls._id, paper }).select('student point passed lostCount').limit(50000).lean(),
      dispatch.rosterOf(cls._id),
      HelpRequest.find({ class: cls._id, practice: { $in: practices.map(p => p._id) } }).select('student tag').limit(20000).lean()
    ]);
    res.json({ success: true, papers: titles, paper, ...summarize(rows, roster, asked) });
  } catch (error) {
    logger.error('获取掌握情况失败', { error: error.message });
    fail(res, 500, '获取掌握情况失败');
  }
};

/** 学生自己已掌握的知识点（按试卷；知识点由考试系统按评分点的检查类型归并，不显示细碎的评分点） */
exports.myMastery = async (req, res) => {
  try {
    if (req.user.role !== 'student') return fail(res, 403, '仅限学生');
    const SkillMastery = require('../models/SkillMastery');
    const rows = await SkillMastery.find({ student: userIdOf(req), passed: true })
      .select('paper skill passedAt').sort({ passedAt: -1 }).limit(2000).lean();
    const papers = new Map();
    for (const r of rows) {
      if (!papers.has(r.paper)) papers.set(r.paper, []);
      const list = papers.get(r.paper);
      if (!list.includes(r.skill)) list.push(r.skill); // 同一试卷在不同班级做过时只算一次
    }
    res.json({ success: true, papers: [...papers.entries()].map(([paper, points]) => ({ paper, points })) });
  } catch (error) {
    logger.error('获取已掌握评分点失败', { error: error.message });
    fail(res, 500, '获取失败');
  }
};
