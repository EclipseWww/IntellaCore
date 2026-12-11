/**
 * 考试系统（itexamsys）联动
 *
 * 考试系统教师端是“桥”：学生在考试系统学生端举手、接单，教师端每 2~3 秒带着本场所有学生调用一次 /sync，
 * 平台按手动绑定 → 姓名 → 学号 → 电脑 IP 对上本班学生，返回每个人的关联状态与举手状态，
 * 教师端再转给各学生端；双方教师端与学生端都可以看到账号关联状态。
 * 学生在考试系统里评分（评分预览或交卷）的成绩也随 /sync 发来，平台据此判断谁做完了（可以帮别人）、
 * 帮忙的积分是否发放（求助者举手后分数提高了才发）。
 *
 * 认证：请求头 X-Exam-Key（教师在平台“举手设置 → 考试系统联动”生成），只能操作这位教师任教、正在上课的班级。
 *
 *   GET  /api/examsys/ping   检查密钥，返回教师姓名和正在上课的班级
 *   POST /api/examsys/sync   { session: { key, title, maxScore, previewOnly? }, clients: [...], scores: [...], actions: [...] }
 *   POST /api/examsys/bind   { classId, identityKey, examName, examNumber, ip, studentId } 手动关联/解除关联
 *   POST /api/examsys/papers { papers: [{ key, title }] } 试卷列表（课时里添加“考试系统练习”时选择）
 *   POST /api/examsys/redeem { ticket } 学生从平台一键打开考试系统时，用凭证换取学生身份
 *
 * 交卷成绩（scores[].kind = 'submit'）对应到课时里的“考试系统练习”活动，计入平日成绩和积分（services/examResults）。
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const ExamLink = require('../models/ExamLink');
const { ExamPractice, ExamAttempt, ExamBinding } = require('../models/ExamPractice');
const { recordAttempt } = require('../services/pointMastery');
const examResults = require('../services/examResults');
const ExamTicket = require('../models/ExamTicket');
const ExamResult = require('../models/ExamResult');
const HelpRequest = require('../models/HelpRequest');
const Class = require('../models/Class');
const User = require('../models/User');
const access = require('../services/teachingAccess');
const queue = require('../services/helpQueue');
const dispatch = require('../services/helpDispatch');
const help = require('./helpController');
const logger = require('../utils/logger');

const { ACTIVE } = dispatch;
const { studentState, recentRewards, canRaise } = help._internal;
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const sameId = (a, b) => a != null && b != null && str(a) === str(b);
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const cleanText = text => String(text || '').replace(/\s+/g, ' ').trim();
const hashKey = key => crypto.createHash('sha256').update(String(key)).digest('hex');

// ===== 密钥（教师在平台上管理） =====
const teacherOnly = (req, res) => {
  if (['teacher', 'admin'].includes(req.user.role)) return true;
  fail(res, 403, '只有教师可以操作');
  return false;
};
const teacherIdOf = req => str(req.user._id || req.user.id);

exports.keyInfo = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    const tid = teacherIdOf(req);
    const [link, recent] = await Promise.all([
      ExamLink.findOne({ teacher: tid }).lean(),
      ExamPractice.findOne({ teacher: tid, lastSyncAt: { $gte: new Date(Date.now() - 30e3) } })
        .sort({ lastSyncAt: -1 }).populate('class', 'type grade name title').lean()
    ]);
    const activeSession = recent ? {
      title: recent.title,
      className: recent.class ? classLabel(recent.class) : '',
      lastSyncAt: recent.lastSyncAt,
      matchedCount: (recent.links || []).filter(l => l.student).length,
      totalCount: (recent.links || []).length
    } : null;
    res.json({ success: true, exists: !!link, keyTail: link?.keyTail || '', lastUsedAt: link?.lastUsedAt || null, activeSession });
  } catch (error) {
    logger.error('获取考试系统密钥失败', { error: error.message });
    fail(res, 500, '获取失败');
  }
};

/** 生成（或重新生成）密钥：只在这一次返回明文，旧密钥立即失效 */
exports.createKey = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    const key = `icx_${crypto.randomBytes(24).toString('base64url')}`;
    await ExamLink.findOneAndUpdate(
      { teacher: teacherIdOf(req) },
      { $set: { keyHash: hashKey(key), keyTail: key.slice(-4), lastUsedAt: null } },
      { upsert: true }
    );
    res.json({ success: true, key, keyTail: key.slice(-4) });
  } catch (error) {
    logger.error('生成考试系统密钥失败', { error: error.message });
    fail(res, 500, '生成失败');
  }
};

exports.deleteKey = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    await ExamLink.deleteOne({ teacher: teacherIdOf(req) });
    res.json({ success: true });
  } catch (error) {
    logger.error('删除考试系统密钥失败', { error: error.message });
    fail(res, 500, '删除失败');
  }
};

// ===== 考试系统调用的接口 =====
/** 认证：X-Exam-Key → 教师 */
exports.keyAuth = async (req, res, next) => {
  try {
    const key = String(req.get('x-exam-key') || '').trim();
    if (!key) return fail(res, 401, '缺少密钥');
    const link = await ExamLink.findOne({ keyHash: hashKey(key) }).lean();
    if (!link) return fail(res, 401, '密钥无效，请在平台“举手设置”里重新生成');
    const teacher = await User.findById(link.teacher).select('name role isActive').lean();
    if (!teacher || !['teacher', 'admin'].includes(teacher.role) || teacher.isActive === false) return fail(res, 401, '密钥对应的教师账号不可用');
    req.examTeacher = { _id: str(teacher._id), id: str(teacher._id), role: teacher.role, name: teacher.name };
    if (!link.lastUsedAt || Date.now() - new Date(link.lastUsedAt).getTime() > 60e3) {
      ExamLink.updateOne({ _id: link._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
    }
    next();
  } catch (error) {
    logger.error('考试系统认证失败', { error: error.message });
    fail(res, 500, '认证失败');
  }
};

const liveClasses = teacher => Class.find(access.withClassAccess(teacher, { isInClass: true, status: { $ne: 'archived' } }))
  .select('type grade name title').lean();

const classLabel = c => (c.type === 'elective' || c.title ? (c.title || '教学班') : `${c.grade}级${c.name}班`);

exports.ping = async (req, res) => {
  try {
    const classes = await liveClasses(req.examTeacher);
    res.json({
      success: true,
      teacher: req.examTeacher.name,
      classes: classes.map(classLabel),
      classDetails: classes.map(c => ({ id: str(c._id), name: classLabel(c) }))
    });
  } catch (error) {
    logger.error('考试系统检查连接失败', { error: error.message });
    fail(res, 500, '检查失败');
  }
};

// ===== 账号关联：手动确认 → 姓名相同 → 学号(用户名)相同 → 重名或未对上时按电脑 IP =====
const normName = name => String(name || '').replace(/\s+/g, '').trim();
const normIp = ip => String(ip || '').trim().replace(/^::ffff:/, '');

function identityKeys(identity = {}) {
  const num = cleanText(identity.studentNumber || identity.examNumber);
  const name = normName(identity.name || identity.examName);
  const ip = normIp(identity.ip);
  const keys = [];
  if (num) keys.push(`num:${num}`);
  if (name && ip) keys.push(`nameip:${name}|${ip}`);
  if (name) keys.push(`name:${name}`);
  if (ip) keys.push(`ip:${ip}`);
  return keys;
}

function identityKeyOf(identity = {}) {
  const keys = identityKeys(identity);
  if (keys.length) return keys[0];
  return `client:${cleanText(identity.id || identity.clientId)}`;
}

const ipCache = new Map(); // classId -> { at, value: Map(ip -> [studentId]) }
async function loginIps(classId, ids) {
  const hit = ipCache.get(str(classId));
  if (hit && Date.now() - hit.at < 30e3) return hit.value;
  const users = await User.find({ _id: { $in: ids } }).select('loginHistory').lean();
  const value = new Map();
  for (const u of users) {
    const ip = normIp(u.loginHistory && u.loginHistory[0] && u.loginHistory[0].ip);
    if (!ip) continue;
    if (!value.has(ip)) value.set(ip, []);
    value.get(ip).push(str(u._id));
  }
  ipCache.set(str(classId), { at: Date.now(), value });
  return value;
}

const bindingsCache = new Map(); // classId -> { at, value: Map(identityKey -> studentId) }
async function bindingsFor(classId) {
  const key = str(classId);
  const hit = bindingsCache.get(key);
  if (hit && Date.now() - hit.at < 30e3) return hit.value;
  const rows = await ExamBinding.find({ class: classId }).select('identityKey student').lean();
  const value = new Map(rows.map(r => [r.identityKey, str(r.student)]));
  bindingsCache.set(key, { at: Date.now(), value });
  return value;
}

/**
 * 考试系统里的学生 → 平台学生（对不上时 uid 为 null）
 * @param {Map} students 班级名单 id -> { name, seat, username }
 * @param {Map} bindings 手动关联 identityKey -> studentId
 * @returns {{ uid: string|null, matchBy: string|null, identityKey: string }}
 */
async function matchStudent(identity, classId, students, bindings = new Map()) {
  const identityKey = identityKeyOf(identity);
  const keys = identityKeys(identity);
  for (const k of keys) {
    const bound = bindings.get(k);
    if (bound && students.has(bound)) return { uid: bound, matchBy: 'manual', identityKey };
  }

  const name = normName(identity.name);
  const byName = name ? [...students].filter(([, s]) => normName(s.name) === name).map(([id]) => id) : [];
  if (byName.length === 1) return { uid: byName[0], matchBy: 'name', identityKey };

  const num = cleanText(identity.studentNumber);
  if (num && !byName.length) {
    const byUsername = [...students].filter(([, s]) => cleanText(s.username) === num).map(([id]) => id);
    if (byUsername.length === 1) return { uid: byUsername[0], matchBy: 'username', identityKey };
  }

  const ip = normIp(identity.ip);
  if (!ip) return { uid: null, matchBy: null, identityKey };
  const ips = await loginIps(classId, [...students.keys()]);
  const onIp = (ips.get(ip) || []).filter(id => students.has(id));
  const pool = byName.length ? onIp.filter(id => byName.includes(id)) : onIp;
  if (pool.length === 1) return { uid: pool[0], matchBy: 'ip', identityKey };
  return { uid: null, matchBy: null, identityKey };
}

/** 正在上课的班级里，选名单和考试系统学生姓名重合最多的一个 */
async function pickClass(teacher, clients) {
  const classes = await liveClasses(teacher);
  if (!classes.length) return null;
  if (classes.length === 1) return classes[0];
  const names = new Set(clients.map(c => normName(c.name)).filter(Boolean));
  let best = classes[0];
  let bestCount = -1;
  for (const c of classes) {
    const students = await dispatch.rosterOf(c._id);
    const count = [...students.values()].filter(s => names.has(normName(s.name))).length;
    if (count > bestCount) {
      best = c;
      bestCount = count;
    }
  }
  return best;
}

// 每场练习对应的记录（减少写库：快照变化或超过 15 秒才写入）
const practiceCache = new Map(); // `${teacher}:${sessionKey}:${classId}` -> { at, id, title, linksSig }
async function practiceFor(teacher, classId, session) {
  const key = `${teacher._id}:${session.key}:${str(classId)}`;
  const hit = practiceCache.get(key);
  if (hit && Date.now() - hit.at < 15e3 && hit.title === session.title) return hit;
  const doc = await ExamPractice.findOneAndUpdate(
    { teacher: teacher._id, sessionKey: session.key, class: classId },
    { $set: { title: session.title, paperKey: session.paperKey || '', maxScore: session.maxScore, lastSyncAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
  const value = { at: Date.now(), id: str(doc._id), title: doc.title, paperKey: doc.paperKey || '', linksSig: hit?.linksSig || '' };
  practiceCache.set(key, value);
  return value;
}

// 考前候考预览（尚未开考时也把已连上的学生关联情况暂存在内存 30 秒，供平台显示）
const liveLobby = new Map(); // classId -> { at, title, maxScore, links }

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

/** 供学习平台查看本班考试系统同步与账号关联情况（没有联动时返回 null） */
async function examSessionForClass(classId) {
  const cid = str(classId);
  const now = Date.now();
  const doc = await ExamPractice.findOne({ class: classId, lastSyncAt: { $gte: startOfToday() } })
    .sort({ lastSyncAt: -1 }).lean();
  const lobby = liveLobby.get(cid);
  const lobbyFresh = lobby && now - lobby.at < 30e3;
  // 若正在候考且比今天更早结束的那场更新，优先展示当前候考；否则展示最新的 ExamPractice
  if (lobbyFresh && (!doc || lobby.at > new Date(doc.lastSyncAt).getTime())) {
    return {
      _id: null,
      title: lobby.title || '考试系统（未开考）',
      maxScore: lobby.maxScore || 0,
      lastSyncAt: new Date(lobby.at),
      active: true,
      previewOnly: true,
      links: lobby.links
    };
  }
  if (!doc) return null;
  return {
    _id: doc._id,
    title: doc.title || '考试系统练习',
    maxScore: doc.maxScore || 0,
    lastSyncAt: doc.lastSyncAt,
    active: now - new Date(doc.lastSyncAt).getTime() < 30e3,
    previewOnly: false,
    links: doc.links || []
  };
}

/** 供学习平台学生端查看自己在当前考试系统练习中的关联情况 */
async function examLinkForStudent(uid, classId) {
  const session = await examSessionForClass(classId);
  if (!session) return null;
  const myLink = (session.links || []).find(l => sameId(l.student, uid)) || null;
  // 只有本班正在同步（30 秒内）或自己已关联且今天有过评分，才显示给学生
  if (!session.active && !myLink) return null;
  return {
    title: session.title,
    active: session.active,
    linked: !!myLink,
    examName: myLink?.examName || '',
    examNumber: myLink?.examNumber || '',
    ip: myLink?.ip || '',
    matchBy: myLink?.matchBy || null,
    score: myLink?.score ?? null,
    maxScore: myLink?.maxScore ?? session.maxScore ?? null
  };
}

/** 教师手动关联或解除关联 */
async function saveBinding({ classId, identityKey, examName = '', examNumber = '', ip = '', studentId = null, actorId = null }) {
  const key = cleanText(identityKey);
  if (!key) return { ok: false, status: 400, message: '缺少考试账号标识' };
  const students = await dispatch.rosterOf(classId);
  if (studentId) {
    if (!mongoose.isValidObjectId(str(studentId)) || !students.has(str(studentId))) {
      return { ok: false, status: 400, message: '所选学生不在这个班里' };
    }
    await ExamBinding.findOneAndUpdate(
      { class: classId, identityKey: key },
      {
        $set: {
          examName: cleanText(examName),
          examNumber: cleanText(examNumber),
          ip: normIp(ip),
          student: studentId,
          updatedBy: actorId || null
        }
      },
      { upsert: true, new: true }
    );
  } else {
    await ExamBinding.deleteOne({ class: classId, identityKey: key });
  }
  bindingsCache.delete(str(classId));

  // 立即更新最新快照，让页面立刻看到变化
  const s = studentId ? students.get(str(studentId)) : null;
  const applyToLinks = links => (links || []).map(l => {
    if (l.identityKey !== key) return l;
    return {
      ...l,
      student: studentId ? str(studentId) : null,
      studentName: s?.name || '',
      username: s?.username || '',
      seat: s?.seat || '',
      matchBy: studentId ? 'manual' : null
    };
  });
  const doc = await ExamPractice.findOne({ class: classId, lastSyncAt: { $gte: startOfToday() } })
    .sort({ lastSyncAt: -1 }).lean();
  if (doc) {
    await ExamPractice.updateOne({ _id: doc._id }, { $set: { links: applyToLinks(doc.links) } });
  }
  const lobby = liveLobby.get(str(classId));
  if (lobby) lobby.links = applyToLinks(lobby.links);
  return { ok: true };
}

// 用学生身份调用网页端的操作（取消、解决、接受、拒绝、帮好了、帮不了），检查逻辑完全相同
const STUDENT_ACTIONS = {
  cancel: help.cancel,
  resolve: help.resolve,
  accept: help.accept,
  decline: help.decline,
  finish: help.finish,
  abandon: help.abandon
};
async function runAs(handler, uid, id, body) {
  let status = 200;
  let payload = null;
  const res = {
    status(code) { status = code; return this; },
    json(data) { payload = data; return this; }
  };
  await handler({ user: { _id: uid, role: 'student' }, params: { id: str(id) }, body: body || {}, query: {} }, res);
  return { ok: status < 400 && payload?.success !== false, message: payload?.message || '' };
}

const cleanLost = (list, max = 20) => (Array.isArray(list) ? list : []).map(cleanText).filter(Boolean).slice(0, max).map(t => t.slice(0, 60));
const PART_KINDS = ['operation', 'objective', 'typing'];
/** 分项得分 [{ kind, key, label, score, maxScore }]；没有时为 undefined */
const cleanParts = list => {
  const parts = (Array.isArray(list) ? list : [])
    .filter(p => p && PART_KINDS.includes(p.kind) && Number(p.maxScore) > 0)
    .map(p => ({
      kind: p.kind,
      key: String(p.key || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40), // 题目编号：每道操作题、打字题各算一项
      label: cleanText(p.label).slice(0, 40),
      score: Math.max(0, Number(p.score) || 0),
      maxScore: Number(p.maxScore)
    }))
    .slice(0, 60);
  return parts.length ? parts : undefined;
};

/** 在考试系统里举手 */
async function raise({ uid, cls, classId, practice, students, action, usedMap }) {
  if (!canRaise(cls)) return { ok: false, message: cls.isInClass ? '求助功能已关闭' : '上课期间才能求助' };
  if (!cls.settings.types.includes('examsys')) return { ok: false, message: '本班未开启考试系统求助' };
  const text = cleanText(action.text);
  if (!text) return { ok: false, message: '请输入问题描述' };
  if (text.length > 50) return { ok: false, message: '最多 50 个字' };
  if (await HelpRequest.exists({ student: uid, status: { $in: ACTIVE } })) return { ok: false, message: '已有进行中的求助' };
  // 超过每节课举手次数：照常举手，但只给老师（不告诉学生）
  const max = cls.settings.maxRequests;
  const overLimit = max > 0 && (usedMap.get(uid) || 0) >= max;

  const { best } = await dispatch.examProgress(practice.id);
  const examples = await HelpRequest.find({ practice: practice.id, tagBy: 'teacher' }).sort({ createdAt: -1 }).limit(50).select('text tag').lean();
  const me = students.get(uid) || {};
  const lost = cleanLost(action.lost);
  await HelpRequest.create({
    class: classId,
    practice: practice.id,
    activityId: practice.id,
    activityTitle: practice.title,
    student: uid,
    studentName: me.name || '',
    seat: me.seat || '',
    text,
    tag: queue.tagFor(text, examples, lost[0] || ''),
    point: lost[0] || '',
    scoreAt: best.has(uid) ? best.get(uid).score : null,
    overLimit
  });
  usedMap.set(uid, (usedMap.get(uid) || 0) + 1);
  await dispatch.advance(classId, { force: true });
  return { ok: true, message: '' };
}

const remaining = (expiresAt, now) => (expiresAt ? Math.max(0, expiresAt - now) : 0);

exports.sync = async (req, res) => {
  try {
    const body = req.body || {};
    const previewOnly = !!body.session?.previewOnly;
    const session = {
      key: cleanText(body.session?.key).slice(0, 100),
      title: cleanText(body.session?.title).slice(0, 100) || '考试系统练习',
      paperKey: cleanText(body.session?.paperKey).slice(0, 100),
      maxScore: Math.max(0, Number(body.session?.maxScore) || 0)
    };
    if (!previewOnly && !session.key) return fail(res, 400, '缺少场次');
    const clients = (Array.isArray(body.clients) ? body.clients : []).slice(0, 200);
    const scores = previewOnly ? [] : (Array.isArray(body.scores) ? body.scores : []).slice(0, 200);
    const actions = previewOnly ? [] : (Array.isArray(body.actions) ? body.actions : []).slice(0, 200);

    const target = await pickClass(req.examTeacher, [...clients, ...scores, ...actions]);
    if (!target) {
      return res.json({
        success: true,
        classId: null,
        message: '平台上没有正在上课的班级',
        states: {},
        roster: [],
        results: actions.map(a => ({ seq: a.seq, ok: false, message: '平台上没有正在上课的班级' }))
      });
    }
    const classId = str(target._id);
    const [cls, students, bindings, practice] = await Promise.all([
      dispatch.classInfo(classId),
      dispatch.rosterOf(classId),
      bindingsFor(classId),
      previewOnly ? Promise.resolve(null) : practiceFor(req.examTeacher, classId, session)
    ]);

    // 对上平台学生（同一身份只查一次）
    const resolvedCache = new Map();
    const resolve = async identity => {
      const key = `${cleanText(identity.studentNumber)}|${normName(identity.name)}|${normIp(identity.ip)}`;
      if (!resolvedCache.has(key)) {
        resolvedCache.set(key, await matchStudent(identity, classId, students, bindings));
      }
      return resolvedCache.get(key);
    };

    // 成绩
    let scored = false;
    for (const s of scores) {
      const { uid } = await resolve(s);
      const score = Number(s.score);
      if (!uid || !Number.isFinite(score)) continue;
      await ExamAttempt.create({
        practice: practice.id,
        class: classId,
        student: uid,
        score,
        maxScore: Math.max(0, Number(s.maxScore) || session.maxScore),
        kind: s.kind === 'submit' ? 'submit' : 'preview',
        lost: cleanLost(s.lost),
        passed: cleanLost(s.passed, 60),
        parts: cleanParts(s.parts)
      });
      await recordAttempt({ classId, student: uid, paper: practice.title, passed: cleanLost(s.passed, 60), lost: cleanLost(s.lost) })
        .catch(error => logger.error('记录评分点掌握情况失败', { error: error.message }));
      if (s.kind === 'submit') {
        await examResults.recordSubmit({
          student: uid,
          classId,
          practice: practice.id,
          paperKey: practice.paperKey,
          paperTitle: practice.title,
          score,
          maxScore: Math.max(0, Number(s.maxScore) || session.maxScore),
          parts: cleanParts(s.parts)
        }).catch(error => logger.error('记录考试系统练习成绩失败', { error: error.message }));
      }
      scored = true;
      const pending = await HelpRequest.find({ practice: practice.id, student: uid, 'reward.state': 'pending' }).lean();
      for (const r of pending) await dispatch.settle(r).catch(error => logger.error('结算互助积分失败', { error: error.message }));
    }
    if (scored) dispatch.invalidateExam(practice.id);

    // 在线：连着考试系统的学生可以接单
    const clientMatch = new Map();
    for (const c of clients) {
      const m = await resolve(c);
      clientMatch.set(str(c.id), m);
      if (!previewOnly && m.uid && cls.isInClass) dispatch.touch(m.uid, classId, c.available !== false, 'exam');
    }

    // 学生的操作
    const usedMap = await dispatch.requestsUsedMap(classId);
    const results = [];
    for (const a of actions) {
      const { uid } = await resolve(a);
      let result;
      if (!uid) result = { ok: false, message: '未关联平台账号，请联系老师' };
      else if (a.action === 'raise') result = await raise({ uid, cls, classId, practice, students, action: a, usedMap });
      else if (STUDENT_ACTIONS[a.action] && mongoose.isValidObjectId(str(a.id))) result = await runAs(STUDENT_ACTIONS[a.action], uid, a.id, { solved: a.solved !== false });
      else result = { ok: false, message: '不支持的操作' };
      results.push({ seq: a.seq, ...result });
    }

    if (!previewOnly && cls.isInClass) await dispatch.advance(classId, { force: actions.length > 0 || scored });

    // 关联快照与每个学生的状态
    const { best } = practice ? await dispatch.examProgress(practice.id) : { best: new Map() };
    const now = Date.now();
    const active = await HelpRequest.find({ class: classId, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).lean();
    const uids = [...new Set([...clientMatch.values()].map(m => m.uid).filter(Boolean))];
    const recent = await recentRewards(uids, now);
    const states = {};
    const unmatched = [];
    const links = [];
    const examEnabled = canRaise(cls) && cls.settings.types.includes('examsys');

    for (const c of clients) {
      const cid = str(c.id);
      const m = clientMatch.get(cid) || { uid: null, matchBy: null, identityKey: identityKeyOf(c) };
      const uid = m.uid;
      const stu = uid ? students.get(uid) : null;
      const bestEntry = uid ? best.get(uid) : null;
      links.push({
        clientId: cid,
        identityKey: m.identityKey,
        examName: cleanText(c.name),
        examNumber: cleanText(c.studentNumber),
        ip: normIp(c.ip),
        machineId: cleanText(c.machineId),
        examStatus: cleanText(c.status),
        student: uid || null,
        studentName: stu?.name || '',
        username: stu?.username || '',
        seat: stu?.seat || '',
        matchBy: m.matchBy || null,
        score: bestEntry ? bestEntry.score : null,
        maxScore: bestEntry ? bestEntry.maxScore : (session.maxScore || null)
      });

      if (!uid) {
        unmatched.push(cleanText(c.name));
        states[cid] = {
          matched: false,
          matchBy: null,
          identityKey: m.identityKey,
          className: classLabel(target),
          examEnabled
        };
        continue;
      }
      const state = studentState({ uid, cls, active, now, recent: recent.get(uid) || [] });
      // 考试系统的电脑时间可能和服务器不一样：派单给剩余毫秒数
      if (state.offer) state.offer.remainingMs = remaining(state.offer.expiresAt, now);
      if (state.mine && state.mine.offer) state.mine.offer.remainingMs = remaining(state.mine.offer.expiresAt, now);
      states[cid] = {
        matched: true,
        matchBy: m.matchBy,
        identityKey: m.identityKey,
        studentId: uid,
        name: stu?.name || '',
        username: stu?.username || '',
        seat: stu?.seat || '',
        className: classLabel(target),
        examEnabled,
        ...state
      };
    }

    if (previewOnly) {
      liveLobby.set(classId, { at: now, title: session.title, maxScore: session.maxScore, links });
    } else if (practice) {
      const sig = JSON.stringify(links.map(l => [l.identityKey, l.student, l.matchBy, l.examStatus, l.score]));
      const cacheKey = `${req.examTeacher._id}:${session.key}:${classId}`;
      const hit = practiceCache.get(cacheKey);
      if (!hit || hit.linksSig !== sig) {
        await ExamPractice.updateOne({ _id: practice.id }, { $set: { links, lastSyncAt: new Date(now) } });
        if (hit) hit.linksSig = sig;
      }
    }

    const rosterList = [...students.entries()].map(([id, s]) => ({
      id, name: s.name || '', username: s.username || '', seat: s.seat || ''
    }));

    res.json({
      success: true,
      classId,
      className: classLabel(target),
      practiceId: practice ? practice.id : null,
      examEnabled,
      matchedCount: links.filter(l => l.student).length,
      totalCount: links.length,
      unmatched: unmatched.filter(Boolean),
      roster: rosterList,
      states,
      results
    });
  } catch (error) {
    logger.error('考试系统同步失败', { error: error.message });
    fail(res, 500, '同步失败');
  }
};

exports.bind = async (req, res) => {
  try {
    const body = req.body || {};
    const classId = str(body.classId);
    if (!mongoose.isValidObjectId(classId)) return fail(res, 400, '班级不存在');
    const cls = await Class.findById(classId).select('teacher coTeachers').lean();
    if (!cls || !access.canTeachClass(req.examTeacher, cls)) return fail(res, 403, '无权操作该班级');
    const out = await saveBinding({
      classId,
      identityKey: body.identityKey,
      examName: body.examName,
      examNumber: body.examNumber,
      ip: body.ip,
      studentId: body.studentId || null,
      actorId: req.examTeacher._id
    });
    if (!out.ok) return fail(res, out.status || 400, out.message);
    res.json({ success: true });
  } catch (error) {
    logger.error('保存考试系统账号关联失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

// ===== 试卷列表与一键打开考试系统 =====
const cleanPapers = list => {
  const seen = new Set();
  const out = [];
  for (const p of Array.isArray(list) ? list : []) {
    const key = cleanText(p && p.key).slice(0, 100);
    const title = cleanText(p && p.title).slice(0, 100);
    if (!key || !title || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, title });
    if (out.length >= 500) break;
  }
  return out;
};

/** 考试系统教师端同步试卷列表（课时里添加“考试系统练习”时选择） */
exports.papers = async (req, res) => {
  try {
    const papers = cleanPapers(req.body && req.body.papers);
    await ExamLink.updateOne({ teacher: req.examTeacher._id }, { $set: { papers, papersAt: new Date() } });
    res.json({ success: true, count: papers.length });
  } catch (error) {
    logger.error('同步考试系统试卷失败', { error: error.message });
    fail(res, 500, '同步试卷失败');
  }
};

/** 教师：考试系统里的试卷（课时编辑选择用） */
exports.teacherPapers = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    const link = await ExamLink.findOne({ teacher: teacherIdOf(req) }).select('papers papersAt').lean();
    res.json({ success: true, papers: link?.papers || [], papersAt: link?.papersAt || null });
  } catch (error) {
    logger.error('获取考试系统试卷失败', { error: error.message });
    fail(res, 500, '获取试卷失败');
  }
};

const RUNNING_MS = 30e3;
const TICKET_MS = 2 * 60 * 1000;

/** 学生课时页的考试系统练习活动：本班考试系统是否正在进行这张试卷 */
async function examActivityContext(req, res) {
  if (req.user.role !== 'student') {
    fail(res, 403, '仅限学生');
    return null;
  }
  const uid = str(req.user._id || req.user.id);
  if (!mongoose.isValidObjectId(req.params.lessonId)) {
    fail(res, 404, '活动不存在');
    return null;
  }
  const lesson = await dispatch.lessonOf(req.params.lessonId);
  const activity = dispatch.activityOf(lesson, req.params.activityId);
  if (!activity || activity.type !== 'examsys' || activity.isPublished === false) {
    fail(res, 404, '活动不存在');
    return null;
  }
  const paperKey = activity.examsysSettings?.paperKey || '';
  const { classId } = await dispatch.studentContext(uid);
  const cls = classId ? await dispatch.classInfo(classId) : null;
  const practice = cls && cls.isInClass && paperKey
    ? await ExamPractice.findOne({ class: classId, paperKey, lastSyncAt: { $gte: new Date(Date.now() - RUNNING_MS) } })
      .sort({ lastSyncAt: -1 }).select('teacher title').lean()
    : null;
  return { uid, lesson, activity, paperKey, classId, practice };
}

exports.activityStatus = async (req, res) => {
  try {
    const ctx = await examActivityContext(req, res);
    if (!ctx) return;
    const results = await ExamResult.find({ student: ctx.uid, lesson: ctx.lesson._id, activityId: str(ctx.activity._id) })
      .select('score maxScore parts submittedAt').lean();
    res.json({
      success: true,
      paperTitle: ctx.activity.examsysSettings?.paperTitle || '',
      running: !!ctx.practice,
      result: examResults.summaryOf(results)
    });
  } catch (error) {
    logger.error('获取考试系统练习状态失败', { error: error.message });
    fail(res, 500, '获取状态失败');
  }
};

/** 学生点“打开考试系统”：生成 2 分钟内有效的登录凭证，浏览器用 itexam:// 打开考试系统学生端 */
exports.launch = async (req, res) => {
  try {
    const ctx = await examActivityContext(req, res);
    if (!ctx) return;
    if (!ctx.practice) return fail(res, 409, '老师还没有在考试系统中开始这张试卷');
    const token = crypto.randomBytes(18).toString('base64url');
    await ExamTicket.create({
      tokenHash: hashKey(token),
      student: ctx.uid,
      class: ctx.classId,
      teacher: ctx.practice.teacher,
      lesson: ctx.lesson._id,
      activityId: str(ctx.activity._id),
      paperKey: ctx.paperKey,
      expiresAt: new Date(Date.now() + TICKET_MS)
    });
    res.json({ success: true, url: `itexam://login?t=${token}`, expiresIn: TICKET_MS / 1000 });
  } catch (error) {
    logger.error('生成考试系统登录凭证失败', { error: error.message });
    fail(res, 500, '打开考试系统失败');
  }
};

/** 考试系统教师端用学生交来的凭证换取学生身份（只能用一次，只能是这位教师的班级） */
exports.redeem = async (req, res) => {
  try {
    const token = String((req.body && req.body.ticket) || '').trim();
    if (!token) return fail(res, 400, '缺少凭证');
    const now = new Date();
    const ticket = await ExamTicket.findOneAndUpdate(
      { tokenHash: hashKey(token), teacher: req.examTeacher._id, usedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true }
    ).lean();
    if (!ticket) return fail(res, 404, '凭证无效或已过期，请在平台上重新打开');
    const user = await User.findById(ticket.student).select('name username seatNumber').lean();
    if (!user) return fail(res, 404, '学生不存在');
    res.json({ success: true, name: user.name || '', username: user.username || '', seat: user.seatNumber || '', paperKey: ticket.paperKey });
  } catch (error) {
    logger.error('考试系统凭证登录失败', { error: error.message });
    fail(res, 500, '凭证登录失败');
  }
};

exports._internal = { examSessionForClass, examLinkForStudent, saveBinding };
exports._test = { matchStudent, normName, normIp, identityKeys, identityKeyOf, ipCache, practiceCache, bindingsCache, liveLobby };
