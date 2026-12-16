/**
 * 考试系统（itexamsys）联动
 *
 * 考试系统教师端是“桥”：学生在考试系统学生端举手、接单，教师端每 2~3 秒带着本场所有学生调用一次 /sync，
 * 平台按手动绑定 → 姓名 → 学号 → 电脑 IP 对上本班学生，返回每个人的关联状态与举手状态，
 * 教师端再转给各学生端；双方教师端与学生端都可以看到账号关联状态。
 * 学生在考试系统里评分（评分预览或交卷）的成绩也随 /sync 发来，平台据此判断谁做完了（可以帮别人）、
 * 帮忙的积分是否发放（求助者举手后分数提高了才发）。
 *
 * 认证：请求头 X-Exam-Key。密钥每个机房一把（管理员在“系统设置 → 考试系统联动”生成），
 * 平台在选了这个机房、正在上课的班级里找本场考试的班级（没有时在全校正在上课的班级里按姓名找），哪位老师上课都能用。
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
const { recordAttempt, recordSkills } = require('../services/pointMastery');
const examResults = require('../services/examResults');
const ExamTicket = require('../models/ExamTicket');
const ExamResult = require('../models/ExamResult');
const HelpRequest = require('../models/HelpRequest');
const Class = require('../models/Class');
const User = require('../models/User');
const ClassroomLayout = require('../models/ClassroomLayout');
const access = require('../services/teachingAccess');
const queue = require('../services/helpQueue');
const helpSkills = require('../services/helpSkills');
const dispatch = require('../services/helpDispatch');
const { ev } = require('../services/helpTimeline');
const help = require('./helpController');
const logger = require('../utils/logger');

const { ACTIVE } = dispatch;
const { studentState, recentRewards, canRaise } = help._internal;
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const sameId = (a, b) => a != null && b != null && str(a) === str(b);
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const cleanText = text => String(text || '').replace(/\s+/g, ' ').trim();
const hashKey = key => crypto.createHash('sha256').update(String(key)).digest('hex');

// ===== 密钥（管理员在后台为每个机房管理） =====
const teacherOnly = (req, res) => {
  if (['teacher', 'admin'].includes(req.user.role)) return true;
  fail(res, 403, '只有教师可以操作');
  return false;
};
const teacherIdOf = req => str(req.user._id || req.user.id);
const isAdmin = (req, res) => {
  if (req.user?.role === 'admin') return true;
  fail(res, 403, '需要管理员权限');
  return false;
};

// 每把密钥最近一次同步的结果（内存，管理员页面“当前联动”用；1 分钟内没有同步就不显示）
const linkStatus = new Map(); // linkId -> { at, state: 'exam' | 'lobby' | 'none', classLabel, teacher, title, matchedCount, totalCount, message }
const STATUS_MS = 60e3;

async function activeSessions(linkIds) {
  const now = Date.now();
  const fresh = linkIds.map(id => [str(id), linkStatus.get(str(id))]).filter(([, st]) => st && now - st.at < STATUS_MS);
  const teacherIds = [...new Set(fresh.map(([, st]) => st.teacher).filter(Boolean))];
  const teachers = teacherIds.length ? await User.find({ _id: { $in: teacherIds } }).select('name').lean() : [];
  const nameOf = new Map(teachers.map(t => [str(t._id), t.name]));
  return new Map(fresh.map(([id, st]) => [id, {
    state: st.state,
    className: st.classLabel || '',
    teacherName: nameOf.get(st.teacher) || '',
    title: st.title || '',
    matchedCount: st.matchedCount || 0,
    totalCount: st.totalCount || 0,
    message: st.message || '',
    lastSyncAt: new Date(st.at)
  }]));
}

const keyView = (link, sessions) => ({
  exists: !!link,
  keyTail: link?.keyTail || '',
  lastUsedAt: link?.lastUsedAt || null,
  activeSession: link ? sessions.get(str(link._id)) || null : null
});

/** 管理员：列出每个机房的密钥 */
exports.adminKeys = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;
    const [rooms, links] = await Promise.all([
      ClassroomLayout.find({}).select('name').sort({ name: 1 }).lean(),
      ExamLink.find({}).select('room keyTail lastUsedAt').lean()
    ]);
    const sessions = await activeSessions(links.map(l => l._id));
    const byRoom = new Map(links.map(l => [str(l.room), l]));
    res.json({
      success: true,
      rooms: rooms.map(r => ({ _id: str(r._id), name: r.name, ...keyView(byRoom.get(str(r._id)), sessions) }))
    });
  } catch (error) {
    logger.error('获取考试系统密钥失败', { error: error.message });
    fail(res, 500, '获取失败');
  }
};

/** 管理员：为机房生成（或重新生成）密钥，只在这一次返回明文，旧密钥立即失效 */
exports.adminCreateKey = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) return fail(res, 400, '机房不存在');
    const room = await ClassroomLayout.findById(roomId).select('name').lean();
    if (!room) return fail(res, 404, '机房不存在');
    const key = `icx_${crypto.randomBytes(24).toString('base64url')}`;
    await ExamLink.findOneAndUpdate(
      { room: roomId },
      { $set: { keyHash: hashKey(key), keyTail: key.slice(-4), lastUsedAt: null } },
      { upsert: true }
    );
    logger.info('管理员生成考试系统密钥', { admin: teacherIdOf(req), room: room.name });
    res.json({ success: true, key, keyTail: key.slice(-4) });
  } catch (error) {
    logger.error('生成考试系统密钥失败', { error: error.message });
    fail(res, 500, '生成失败');
  }
};

/** 管理员：删除机房的密钥 */
exports.adminDeleteKey = async (req, res) => {
  try {
    if (!isAdmin(req, res)) return;
    const { roomId } = req.params;
    if (!mongoose.isValidObjectId(roomId)) return fail(res, 400, '机房不存在');
    await ExamLink.deleteOne({ room: roomId });
    logger.info('管理员删除考试系统密钥', { admin: teacherIdOf(req), room: roomId });
    res.json({ success: true });
  } catch (error) {
    logger.error('删除考试系统密钥失败', { error: error.message });
    fail(res, 500, '删除失败');
  }
};

// ===== 考试系统调用的接口 =====
/** 认证：X-Exam-Key → req.examLink（哪个机房） */
exports.keyAuth = async (req, res, next) => {
  try {
    const key = String(req.get('x-exam-key') || '').trim();
    if (!key) return fail(res, 401, '缺少密钥');
    const link = await ExamLink.findOne({ keyHash: hashKey(key) }).lean();
    if (!link) return fail(res, 401, '密钥无效，请管理员在平台“系统设置 → 考试系统联动”重新生成');
    const room = await ClassroomLayout.findById(link.room).select('name').lean();
    if (!room) return fail(res, 401, '密钥对应的机房已删除');
    req.examLink = { _id: str(link._id), room: str(link.room), roomName: room.name };
    if (!link.lastUsedAt || Date.now() - new Date(link.lastUsedAt).getTime() > 60e3) {
      ExamLink.updateOne({ _id: link._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
    }
    next();
  } catch (error) {
    logger.error('考试系统认证失败', { error: error.message });
    fail(res, 500, '认证失败');
  }
};

const LIVE = { isInClass: true, status: { $ne: 'archived' } };
const LIVE_FIELDS = 'type grade name title teacher coTeachers selectedClassroomLayout';
/**
 * 密钥可以联动的正在上课的班级（老师在平台上点了“上课”的班级）。全校只有一个班在上课时直接用它；
 * 多个班同时上课时，按顺序找这个机房的班：
 *   room     在座位表里选了这个机房的班级
 *   unbound  没有选机房的班级（只有一个时直接用，多个时按考生姓名对）
 *   names    都没有时，选了其他机房的班级（考生姓名要对上一半以上才用，防止记到别的机房的班上）
 */
async function liveClasses(link) {
  return narrowClasses(await Class.find(LIVE).select(LIVE_FIELDS).lean(), link);
}
/** 下课 20 分钟内的班级（只用来记下课后交的卷），按同样的顺序找这个机房的班 */
async function endedClasses(link) {
  const ids = [...new Set((await examResults.endedSessions()).map(s => str(s.class)))];
  if (!ids.length) return { classes: [], mode: 'only' };
  return narrowClasses(await Class.find({ _id: { $in: ids }, isInClass: { $ne: true }, status: { $ne: 'archived' } }).select(LIVE_FIELDS).lean(), link);
}
function narrowClasses(all, link) {
  if (all.length <= 1) return { classes: all, mode: 'only' };
  const inRoom = all.filter(c => sameId(c.selectedClassroomLayout, link.room));
  if (inRoom.length) return { classes: inRoom, mode: 'room' };
  const unbound = all.filter(c => !c.selectedClassroomLayout);
  if (unbound.length) return { classes: unbound, mode: 'unbound' };
  return { classes: all, mode: 'names' };
}

/** 找不到班级时告诉考试系统原因 */
async function noClassMessage(mode, classes) {
  if (!classes.length) return '平台上没有正在上课的班级';
  if (mode === 'unbound') return `${classes.length} 个班同时在上课，还不能确定是哪个班（考生登录后按姓名确定）`;
  const rooms = await ClassroomLayout.find({ _id: { $in: classes.map(c => c.selectedClassroomLayout) } }).select('name').lean();
  const roomName = new Map(rooms.map(r => [str(r._id), r.name]));
  const list = classes.slice(0, 3).map(c => `${classLabel(c)}（${roomName.get(str(c.selectedClassroomLayout)) || '其他机房'}）`).join('、');
  return `${classes.length} 个班同时在上课，都不在本机房：${list}；请在座位表里选本机房`;
}

/** 密钥能否操作这个班（手动关联账号） */
function canUseClass(link, cls) {
  if (!cls) return false;
  return sameId(cls.selectedClassroomLayout, link.room) || !!cls.isInClass;
}

const classLabel = c => (c.type === 'elective' || c.title ? (c.title || '教学班') : `${c.grade}级${c.name}班`);

exports.ping = async (req, res) => {
  try {
    const link = req.examLink;
    const { classes, mode } = await liveClasses(link);
    const shown = mode === 'names' ? [] : classes;
    res.json({
      success: true,
      room: link.roomName,
      classes: shown.map(classLabel),
      classDetails: shown.map(c => ({ id: str(c._id), name: classLabel(c) })),
      message: shown.length ? '' : await noClassMessage(mode, classes)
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

/**
 * 选本场考试对应的班级：名单和考生姓名重合最多的一个。
 * @returns {{ cls, message }} 找不到时 cls 为 null，message 是原因
 */
async function pickClass(link, clients, { ended = false } = {}) {
  const { classes, mode } = await (ended ? endedClasses(link) : liveClasses(link));
  if (!classes.length) return { cls: null, message: await noClassMessage(mode, classes) };
  if (classes.length === 1 && mode !== 'names') return { cls: classes[0], message: '' };
  const names = new Set(clients.map(c => normName(c.name)).filter(Boolean));
  let best = classes[0];
  let bestCount = 0;
  for (const c of classes) {
    const students = await dispatch.rosterOf(c._id);
    const count = [...students.values()].filter(s => names.has(normName(s.name))).length;
    if (count > bestCount) {
      best = c;
      bestCount = count;
    }
  }
  const need = mode === 'room' ? 0 : mode === 'unbound' ? 1 : Math.max(1, Math.ceil(names.size / 2));
  if (bestCount < need) return { cls: null, message: await noClassMessage(mode, classes) };
  return { cls: best, message: '' };
}

// 每场练习对应的记录（减少写库：快照变化或超过 15 秒才写入）
const practiceCache = new Map(); // `${link}:${sessionKey}:${classId}` -> { at, id, title, linksSig }
async function practiceFor(link, cls, session) {
  const classId = str(cls._id);
  const key = `${link._id}:${session.key}:${classId}`;
  const hit = practiceCache.get(key);
  if (hit && Date.now() - hit.at < 15e3 && hit.title === session.title) return hit;
  const doc = await ExamPractice.findOneAndUpdate(
    { teacher: cls.teacher, sessionKey: session.key, class: classId },
    { $set: { link: link._id, title: session.title, paperKey: session.paperKey || '', maxScore: session.maxScore, lastSyncAt: new Date() } },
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
  // 新版考试系统：选的知识点 skills（表格、演示题最多 3 个，或“其他问题”）+ 备注 note；旧版：问题 text 和没得分的评分点 lost
  const fromNew = Array.isArray(action.skills) || action.skill != null;
  const content = fromNew
    ? helpSkills.composeRequest(helpSkills.ALL_GROUPS, action.skills ?? action.skill, action.note ?? action.text)
    : helpSkills.composeRequest([], [], action.text);
  if (content.error) return { ok: false, message: content.error };
  const { text, skills, note } = content;
  if (await HelpRequest.exists({ student: uid, status: { $in: ACTIVE } })) return { ok: false, message: '已有进行中的求助' };
  // 本节课撤销过两次以上：撤销后要等一会儿（越撤越久）；或老师禁用了举手
  const cancel = await dispatch.cancelStateOf(classId, uid);
  if (cancel.cooldownMs > 0) return { ok: false, message: queue.blockedText(cancel) };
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
    skills,
    note,
    tag: skills.length ? skills[0] : queue.tagFor(text, examples, lost[0] || ''),
    point: skills[0] || lost[0] || '',
    scoreAt: best.has(uid) ? best.get(uid).score : null,
    overLimit,
    teacherOnly: !!content.other, // 选了“其他问题”：只给老师
    events: [ev('raised', { role: 'student', by: uid, name: me.name, seat: me.seat, reason: content.other ? '找老师（考试系统）' : overLimit ? '超次数，只给老师（考试系统）' : '考试系统' })]
  });
  usedMap.set(uid, (usedMap.get(uid) || 0) + 1);
  await dispatch.advance(classId, { force: true });
  return { ok: true, message: cancel.notice }; // 本节课撤销过：提醒耐心等待（新版考试系统显示）
}

const remaining = (expiresAt, now) => (expiresAt ? Math.max(0, expiresAt - now) : 0);

/** 记一次评分：评分记录、评分点和知识点掌握情况；交卷的记到课时活动 */
async function saveScore({ s, uid, score, classId, practice, session }) {
  await ExamAttempt.create({
    practice: practice.id,
    class: classId,
    student: uid,
    score,
    maxScore: Math.max(0, Number(s.maxScore) || session.maxScore),
    kind: s.kind === 'submit' ? 'submit' : 'preview',
    lost: cleanLost(s.lost),
    passed: cleanLost(s.passed, 60),
    skills: cleanLost(s.skills?.passed, 60),
    parts: cleanParts(s.parts)
  });
  await recordAttempt({ classId, student: uid, paper: practice.title, passed: cleanLost(s.passed, 60), lost: cleanLost(s.lost) })
    .catch(error => logger.error('记录评分点掌握情况失败', { error: error.message }));
  if (s.skills) {
    await recordSkills({ classId, student: uid, paper: practice.title, passed: cleanLost(s.skills.passed, 60), lost: cleanLost(s.skills.lost, 60) })
      .catch(error => logger.error('记录知识点掌握情况失败', { error: error.message }));
  }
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
}

/** 下课 20 分钟内交的卷：只记成绩，不处理在线、举手 */
async function recordLateSubmits(link, cls, session, submits) {
  const classId = str(cls._id);
  const [students, bindings, practice] = await Promise.all([dispatch.rosterOf(classId), bindingsFor(classId), practiceFor(link, cls, session)]);
  let count = 0;
  for (const s of submits) {
    const { uid } = await matchStudent(s, classId, students, bindings);
    const score = Number(s.score);
    if (!uid || !Number.isFinite(score)) continue;
    await saveScore({ s, uid, score, classId, practice, session });
    count += 1;
  }
  if (count) {
    dispatch.invalidateExam(practice.id);
    logger.info('记录下课后交卷成绩', { class: classId, practice: practice.id, count });
  }
  return count;
}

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

    const { cls: target, message: noClass } = await pickClass(req.examLink, [...clients, ...scores, ...actions]);
    if (!target) {
      // 刚下课：交的卷仍记到这节课
      const submits = scores.filter(sc => sc.kind === 'submit');
      if (submits.length) {
        const { cls: ended } = await pickClass(req.examLink, submits, { ended: true });
        if (ended) await recordLateSubmits(req.examLink, ended, session, submits);
      }
      linkStatus.set(str(req.examLink._id), { at: Date.now(), state: 'none', message: noClass, totalCount: clients.length });
      return res.json({
        success: true,
        classId: null,
        message: noClass,
        states: {},
        roster: [],
        results: actions.map(a => ({ seq: a.seq, ok: false, message: noClass }))
      });
    }
    const classId = str(target._id);
    const [cls, students, bindings, practice] = await Promise.all([
      dispatch.classInfo(classId),
      dispatch.rosterOf(classId),
      bindingsFor(classId),
      previewOnly ? Promise.resolve(null) : practiceFor(req.examLink, target, session)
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
      await saveScore({ s, uid, score, classId, practice, session });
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
    const { best, submit } = practice ? await dispatch.examProgress(practice.id) : { best: new Map(), submit: new Map() };
    const now = Date.now();
    const active = await HelpRequest.find({ class: classId, status: { $in: ACTIVE } }).sort({ createdAt: 1 }).lean();
    const uids = [...new Set([...clientMatch.values()].map(m => m.uid).filter(Boolean))];
    const recent = await recentRewards(uids, now);
    const cancels = await dispatch.cancelsMap(classId);
    const states = {};
    const unmatched = [];
    const links = [];
    const examEnabled = canRaise(cls) && cls.settings.types.includes('examsys');

    for (const c of clients) {
      const cid = str(c.id);
      const m = clientMatch.get(cid) || { uid: null, matchBy: null, identityKey: identityKeyOf(c) };
      const uid = m.uid;
      const stu = uid ? students.get(uid) : null;
      // 交过卷显示交卷的最好成绩，否则显示评分预览的最好成绩
      const bestEntry = !uid ? null : submit.get(uid) ? { ...submit.get(uid), submitted: true } : best.get(uid);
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
        maxScore: bestEntry ? bestEntry.maxScore : (session.maxScore || null),
        submitted: !!bestEntry?.submitted // 交过卷时为交卷的最好成绩，否则为评分预览的最好成绩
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
      const state = studentState({ uid, cls, active, now, recent: recent.get(uid) || [], cancel: queue.cancelState({ ...(cancels.get(uid) || {}), now }) });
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
      const sig = JSON.stringify(links.map(l => [l.identityKey, l.student, l.matchBy, l.examStatus, l.score, l.submitted]));
      const cacheKey = `${req.examLink._id}:${session.key}:${classId}`;
      const hit = practiceCache.get(cacheKey);
      if (!hit || hit.linksSig !== sig) {
        await ExamPractice.updateOne({ _id: practice.id }, { $set: { links, lastSyncAt: new Date(now) } });
        if (hit) hit.linksSig = sig;
      }
    }

    const rosterList = [...students.entries()].map(([id, s]) => ({
      id, name: s.name || '', username: s.username || '', seat: s.seat || ''
    }));

    linkStatus.set(str(req.examLink._id), {
      at: Date.now(),
      state: previewOnly ? 'lobby' : 'exam',
      classLabel: classLabel(target),
      teacher: str(target.teacher),
      title: previewOnly ? '' : session.title,
      matchedCount: links.filter(l => l.student).length,
      totalCount: links.length
    });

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
    const cls = await Class.findById(classId).select('teacher coTeachers isInClass selectedClassroomLayout').lean();
    if (!canUseClass(req.examLink, cls)) return fail(res, 403, '无权操作该班级');
    const out = await saveBinding({
      classId,
      identityKey: body.identityKey,
      examName: body.examName,
      examNumber: body.examNumber,
      ip: body.ip,
      studentId: body.studentId || null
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
    await ExamLink.updateOne({ _id: req.examLink._id }, { $set: { papers, papersAt: new Date() } });
    res.json({ success: true, count: papers.length });
  } catch (error) {
    logger.error('同步考试系统试卷失败', { error: error.message });
    fail(res, 500, '同步试卷失败');
  }
};

/** 教师：考试系统里的试卷（课时编辑选择用）：各机房考试系统同步来的试卷合在一起，同一试卷只列一次 */
exports.teacherPapers = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    const links = await ExamLink.find({})
      .select('papers papersAt').sort({ papersAt: -1 }).lean();
    const seen = new Set();
    const papers = [];
    for (const p of links.flatMap(l => l.papers || [])) {
      if (seen.has(p.key)) continue;
      seen.add(p.key);
      papers.push(p);
    }
    res.json({ success: true, papers, papersAt: links[0]?.papersAt || null });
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
      .sort({ lastSyncAt: -1 }).select('teacher link title').lean()
    : null;
  return { uid, lesson, activity, paperKey, classId, practice };
}

/**
 * 本班今天这张试卷最近一次评分（还没有成绩记到本活动时用）
 *   kind = 'preview'：只评分没交卷（评分预览不计分）
 *   kind = 'submit'：交了卷，但成绩没有记到本活动（没对应上，需要老师补登）；记到了别的课时活动时不显示
 * @returns {{ kind, score, maxScore, at } | null}
 */
async function latestAttempt({ uid, classId, paperKey }) {
  if (!classId || !paperKey) return null;
  const practices = await ExamPractice.find({ class: classId, paperKey, lastSyncAt: { $gte: startOfToday() } }).select('_id').lean();
  if (!practices.length) return null;
  const last = await ExamAttempt.findOne({ practice: { $in: practices.map(p => p._id) }, student: uid })
    .sort({ at: -1 }).select('score maxScore at kind').lean();
  if (!last) return null;
  if (last.kind === 'submit') {
    const elsewhere = await ExamResult.exists({ student: uid, paperKey, manual: { $ne: true }, submittedAt: { $gte: new Date(new Date(last.at).getTime() - 10 * 60e3) } });
    if (elsewhere) return null;
  }
  return { kind: last.kind, score: last.score, maxScore: last.maxScore, at: last.at };
}

exports.activityStatus = async (req, res) => {
  try {
    const ctx = await examActivityContext(req, res);
    if (!ctx) return;
    const results = await ExamResult.find({ student: ctx.uid, lesson: ctx.lesson._id, activityId: str(ctx.activity._id) })
      .select('score maxScore parts submittedAt manual').lean();
    const summary = examResults.summaryOf(results);
    let result = null;
    if (summary) {
      // 每个计分项取最好一次，折算平日成绩（满分 10）
      const items = Object.entries(examResults.bestPercents(results)).map(([id, it]) => ({
        id, kind: it.kind, label: it.label, percent: Math.round(it.percent * 10) / 10,
        daily: Math.round(Math.min(10, it.percent / 10) * 10) / 10
      }));
      result = {
        score: summary.score,
        maxScore: summary.maxScore,
        percent: summary.percent,
        submitCount: results.filter(r => !r.manual).length,
        manual: results.some(r => r.manual),
        items,
        daily: Math.round(items.reduce((a, it) => a + it.daily, 0) * 10) / 10,
        at: results.reduce((m, r) => (new Date(r.submittedAt) > m ? new Date(r.submittedAt) : m), new Date(0))
      };
    }
    const attempt = results.length ? null : await latestAttempt(ctx);
    res.json({
      success: true,
      paperTitle: ctx.activity.examsysSettings?.paperTitle || '',
      running: !!ctx.practice,
      result,
      preview: attempt && attempt.kind === 'preview' ? attempt : null,
      unsynced: attempt && attempt.kind === 'submit' ? attempt : null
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
      link: ctx.practice.link || null,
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

/** 考试系统教师端用学生交来的凭证换取学生身份（只能用一次，只能由同步这场考试的考试系统换取） */
exports.redeem = async (req, res) => {
  try {
    const token = String((req.body && req.body.ticket) || '').trim();
    if (!token) return fail(res, 400, '缺少凭证');
    const now = new Date();
    const ticket = await ExamTicket.findOneAndUpdate(
      { tokenHash: hashKey(token), link: req.examLink._id, usedAt: null, expiresAt: { $gt: now } },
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

// ===== 作业评阅：考试系统练习的成绩明细 =====
const pct = (score, max) => (max > 0 ? Math.round((score / max) * 1000) / 10 : 0);

/** 交卷时本班平台上在上哪节课（判断交卷为什么没记到这个活动） */
async function lessonSessionAt(classId, at) {
  const LessonSession = require('../models/LessonSession');
  const t = new Date(at);
  const rows = await LessonSession.find({ class: classId, status: { $ne: 'skipped' }, startAt: { $lte: new Date(t.getTime() + 15 * 60e3) }, endAt: { $gte: new Date(t.getTime() - 6 * 3600e3) } })
    .select('lesson status startAt endAt startedAt endedAt').lean();
  return rows.find(r => {
    const from = new Date(r.startedAt || r.startAt).getTime();
    const to = new Date(r.status === 'in_progress' ? Date.now() : (r.endedAt || r.endAt)).getTime();
    return t.getTime() >= from && t.getTime() <= to;
  }) || null;
}

/**
 * 教师：课时里“考试系统练习”活动的成绩明细
 *   recorded   已记到本活动的学生：最好成绩、交卷次数、每个计分项的最好得分率、平日成绩分和已发积分
 *   unrecorded 在考试系统里交过同一试卷、但没有记到本活动的学生，附原因（活动未发布、当时没在上这节课、记到了其他课时……）
 *   previewOnly 只做过评分预览、没有交卷的学生（评分预览不计分）
 */
exports.activityReview = async (req, res) => {
  try {
    if (!teacherOnly(req, res)) return;
    const { lessonId, activityId } = req.params;
    if (!mongoose.isValidObjectId(lessonId)) return fail(res, 404, '活动不存在');
    const Lesson = require('../models/Lesson');
    const Achievement = require('../models/Achievement');
    const lesson = await Lesson.findById(lessonId).select('title course activities').lean();
    const activity = (lesson?.activities || []).find(a => sameId(a._id, activityId));
    if (!activity || activity.type !== 'examsys') return fail(res, 404, '活动不存在');
    if (!(await access.canMaintainCourseId(req.user, lesson.course))) return fail(res, 403, '无权查看该课程');

    const paperKey = activity.examsysSettings?.paperKey || '';
    const published = activity.isPublished !== false;
    const results = await ExamResult.find({ lesson: lesson._id, activityId: str(activity._id) })
      .select('student class score maxScore parts submittedAt manual').lean();

    // 在考试系统里交过同一试卷的记录（评分记录保留 30 天）
    const classIds = req.user.role === 'admin'
      ? null
      : (await Class.find(access.withClassAccess(req.user, {})).select('_id').lean()).map(c => c._id);
    const practices = paperKey
      ? await ExamPractice.find({ paperKey, ...(classIds ? { class: { $in: classIds } } : {}) }).select('_id class title').lean()
      : [];
    const attempts = practices.length
      ? await ExamAttempt.find({ practice: { $in: practices.map(p => p._id) } }).select('student class score maxScore kind at').limit(20000).lean()
      : [];

    const studentIds = [...new Set([...results.map(r => str(r.student)), ...attempts.map(a => str(a.student))])];
    const [users, achievements] = await Promise.all([
      User.find({ _id: { $in: studentIds } }).select('name username seatNumber classId').populate('classId', 'grade name type title').lean(),
      Achievement.find({ studentId: { $in: studentIds } }).select('studentId +examAwards').lean()
    ]);
    const userMap = new Map(users.map(u => [str(u._id), u]));
    const awardPrefix = `${str(lesson._id)}:${str(activity._id)}:`;
    const awardsOf = uid => {
      const a = achievements.find(x => sameId(x.studentId, uid));
      const map = a?.examAwards instanceof Map ? Object.fromEntries(a.examAwards) : (a?.examAwards || {});
      return Object.entries(map).filter(([k]) => k.startsWith(awardPrefix)).reduce((sum, [, v]) => sum + (Number(v) || 0), 0);
    };
    const studentOf = uid => {
      const u = userMap.get(uid) || {};
      const c = u.classId && typeof u.classId === 'object' ? u.classId : null;
      return { id: uid, name: u.name || '', username: u.username || '', seat: u.seatNumber || '', grade: c?.grade ?? null, className: c?.name ?? null, classLabel: c ? classLabel(c) : '' };
    };

    // 已记到本活动
    const byStudent = new Map();
    for (const r of results) {
      const k = str(r.student);
      if (!byStudent.has(k)) byStudent.set(k, []);
      byStudent.get(k).push(r);
    }
    const recorded = [...byStudent.entries()].map(([uid, list]) => {
      const summary = examResults.summaryOf(list);
      const items = Object.entries(examResults.bestPercents(list)).map(([id, it]) => ({
        id, kind: it.kind, label: it.label, percent: Math.round(it.percent * 10) / 10, daily: Math.round(Math.min(10, it.percent / 10) * 10) / 10
      }));
      const latest = list.reduce((a, b) => (new Date(b.submittedAt) > new Date(a.submittedAt) ? b : a));
      return {
        student: studentOf(uid),
        classId: str(latest.class),
        best: { score: summary.score, maxScore: summary.maxScore, percent: summary.percent },
        count: list.filter(r => !r.manual).length,
        manual: list.some(r => r.manual),
        lastAt: list.reduce((m, r) => (new Date(r.submittedAt) > m ? new Date(r.submittedAt) : m), new Date(0)),
        items,
        daily: Math.round(items.reduce((sum, it) => sum + it.daily, 0) * 10) / 10,
        points: awardsOf(uid)
      };
    });

    // 交过卷但没记到本活动 / 只做过评分预览
    const recordedIds = new Set(byStudent.keys());
    const attemptsBy = new Map();
    for (const a of attempts) {
      const k = str(a.student);
      if (recordedIds.has(k)) continue;
      if (!attemptsBy.has(k)) attemptsBy.set(k, []);
      attemptsBy.get(k).push(a);
    }
    const unrecorded = [];
    const previewOnly = [];
    const lessonTitles = new Map();
    const titleOf = async id => {
      const k = str(id);
      if (!lessonTitles.has(k)) lessonTitles.set(k, (await Lesson.findById(k).select('title').lean())?.title || '其他课时');
      return lessonTitles.get(k);
    };
    for (const [uid, list] of attemptsBy) {
      const submits = list.filter(a => a.kind === 'submit');
      const pool = submits.length ? submits : list;
      const best = pool.reduce((a, b) => (pct(b.score, b.maxScore) > pct(a.score, a.maxScore) ? b : a));
      const row = {
        student: studentOf(uid),
        classId: str(pool[0].class),
        best: { score: best.score, maxScore: best.maxScore, percent: pct(best.score, best.maxScore) },
        count: pool.length,
        lastAt: pool.reduce((m, a) => (new Date(a.at) > m ? new Date(a.at) : m), new Date(0))
      };
      if (!submits.length) {
        previewOnly.push({ ...row, reason: '只做了评分预览，没有交卷（评分预览不计平日成绩和积分）' });
        continue;
      }
      const last = submits.reduce((a, b) => (new Date(b.at) > new Date(a.at) ? b : a));
      let reason;
      const elsewhere = await ExamResult.findOne({ student: uid, paperKey, submittedAt: { $gte: new Date(new Date(last.at).getTime() - 10 * 60e3) } })
        .sort({ submittedAt: -1 }).select('lesson').lean();
      if (elsewhere) {
        reason = `成绩记到了其他课时「${await titleOf(elsewhere.lesson)}」的考试系统练习`;
      } else if (!published) {
        reason = '活动未发布：交卷时不会对应到未发布的活动';
      } else {
        const ls = await lessonSessionAt(last.class, last.at);
        if (!ls) reason = '交卷时本班在平台上没有在上课，且学生没有从平台“打开考试系统”进入';
        else if (!sameId(ls.lesson, lesson._id)) reason = `交卷时本班在平台上在上「${ls.lesson ? await titleOf(ls.lesson) : '未选课时'}」，不是这节课`;
        else reason = '交卷时没有对应到本活动（可能是交卷时还没有关联到平台账号）';
      }
      unrecorded.push({ ...row, reason });
    }

    const byName = (a, b) => String(a.student.seat || a.student.name).localeCompare(String(b.student.seat || b.student.name), 'zh-CN', { numeric: true });
    res.json({
      success: true,
      activity: { title: activity.title || '', paperKey, paperTitle: activity.examsysSettings?.paperTitle || '', published },
      recorded: recorded.sort(byName),
      unrecorded: unrecorded.sort(byName),
      previewOnly: previewOnly.sort(byName)
    });
  } catch (error) {
    logger.error('获取考试系统练习明细失败', { error: error.message });
    fail(res, 500, '获取明细失败');
  }
};

// ===== 教师补登：联动失败（没关联上账号、没对应到活动等）时在平台上手动登记成绩 =====
const deny = (res, status, message) => { fail(res, status, message); return null; };

async function manualContext(req, res) {
  if (!teacherOnly(req, res)) return null;
  const { lessonId, activityId, studentId } = req.params;
  if (!mongoose.isValidObjectId(lessonId) || !mongoose.isValidObjectId(studentId)) return deny(res, 404, '活动不存在');
  const Lesson = require('../models/Lesson');
  const roster = require('../services/classRoster');
  const lesson = await Lesson.findById(lessonId).select('title course activities').lean();
  const activity = (lesson?.activities || []).find(a => sameId(a._id, activityId));
  if (!activity || activity.type !== 'examsys') return deny(res, 404, '活动不存在');
  const student = await User.findById(studentId).select('name username seatNumber classId role').lean();
  if (!student || student.role !== 'student') return deny(res, 404, '学生不存在');
  const classId = str((req.body && req.body.classId) || req.query.classId || student.classId);
  if (!mongoose.isValidObjectId(classId)) return deny(res, 400, '班级无效');
  const cls = await Class.findById(classId).select('teacher coTeachers').lean();
  if (!cls) return deny(res, 404, '班级不存在');
  if (!access.canTeachClass(req.user, cls) && !(await access.canMaintainCourseId(req.user, lesson.course))) return deny(res, 403, '无权登记该班级的成绩');
  if (!(await roster.rosterIdSet([classId])).has(str(studentId))) return deny(res, 400, '学生不在该班级');
  return { lesson, activity, activityId: str(activity._id), student, classId, paperKey: activity.examsysSettings?.paperKey || '', paperTitle: activity.examsysSettings?.paperTitle || '' };
}

/** 试卷的计分项：试卷最近的分项 + 这个学生已有成绩里多出来的项 */
async function paperItems(ctx, own) {
  const samples = ctx.paperKey
    ? await ExamResult.find({ paperKey: ctx.paperKey, manual: { $ne: true } }).sort({ submittedAt: -1 }).limit(20).select('score maxScore parts submittedAt').lean()
    : [];
  const practices = ctx.paperKey ? await ExamPractice.find({ paperKey: ctx.paperKey }).select('_id').lean() : [];
  const attempts = practices.length
    ? await ExamAttempt.find({ practice: { $in: practices.map(p => p._id) }, kind: 'submit', 'parts.0': { $exists: true } }).sort({ at: -1 }).limit(5).select('score maxScore parts at').lean()
    : [];
  const auto = own.filter(r => !r.manual);
  const manual = own.find(r => r.manual) || null;
  const items = [];
  const seen = new Set();
  const add = p => {
    const id = examResults.itemIdOf(p);
    if (seen.has(id)) return;
    seen.add(id);
    items.push({ id, kind: p.kind, key: p.key || '', label: p.label || examResults.PART_LABELS[p.kind], maxScore: p.maxScore });
  };
  examResults.templateOf([...samples, ...attempts, ...auto]).forEach(add);
  for (const r of [...auto, ...(manual ? [manual] : [])]) {
    (r.parts && r.parts.length ? r.parts : [{ kind: 'operation', key: '', score: r.score, maxScore: r.maxScore }])
      .filter(p => examResults.PART_LABELS[p.kind] && p.maxScore > 0).forEach(add);
  }

  return items;
}

/** 补登表单：试卷的计分项、已计入的最好得分率、已有的补登、考试系统里的交卷记录（可一键带入） */
async function manualForm(ctx) {
  const Achievement = require('../models/Achievement');
  const own = await ExamResult.find({ student: ctx.student._id, lesson: ctx.lesson._id, activityId: ctx.activityId })
    .select('score maxScore parts manual enteredBy submittedAt updatedAt').lean();
  const practices = ctx.paperKey ? await ExamPractice.find({ paperKey: ctx.paperKey }).select('_id').lean() : [];
  const auto = own.filter(r => !r.manual);
  const manual = own.find(r => r.manual) || null;
  const items = await paperItems(ctx, own);

  const autoBest = examResults.bestPercents(auto);
  const mine = practices.length
    ? await ExamAttempt.find({ practice: { $in: practices.map(p => p._id) }, student: ctx.student._id, kind: 'submit' }).select('score maxScore parts at').lean()
    : [];
  const suggestion = mine.length ? mine.reduce((a, b) => (pct(b.score, b.maxScore) > pct(a.score, a.maxScore) ? b : a)) : null;
  const achievement = await Achievement.findOne({ studentId: ctx.student._id }).select('+examAwards').lean();
  const awards = achievement?.examAwards instanceof Map ? Object.fromEntries(achievement.examAwards) : (achievement?.examAwards || {});
  const prefix = `${str(ctx.lesson._id)}:${ctx.activityId}:`;
  const enteredBy = manual?.enteredBy ? await User.findById(manual.enteredBy).select('name').lean() : null;
  return {
    success: true,
    student: { id: str(ctx.student._id), name: ctx.student.name || '', seat: ctx.student.seatNumber || '' },
    activity: { title: ctx.activity.title || '', paperTitle: ctx.paperTitle },
    items: items.map(it => ({ ...it, auto: autoBest[it.id] ? Math.round(autoBest[it.id].percent * 10) / 10 : null })),
    autoCount: auto.length,
    manual: manual ? { parts: manual.parts || [], enteredBy: enteredBy?.name || '', updatedAt: manual.updatedAt } : null,
    suggestion: suggestion ? { score: suggestion.score, maxScore: suggestion.maxScore, parts: suggestion.parts || [], at: suggestion.at } : null,
    points: Object.entries(awards).filter(([k]) => k.startsWith(prefix)).reduce((sum, [, v]) => sum + (Number(v) || 0), 0)
  };
}

exports.manualEntry = async (req, res) => {
  try {
    const ctx = await manualContext(req, res);
    if (!ctx) return;
    res.json(await manualForm(ctx));
  } catch (error) {
    logger.error('获取补登成绩失败', { error: error.message });
    fail(res, 500, '获取失败');
  }
};

/** 保存补登：每项填考试系统里的得分和满分，按得分率计分（每项最高 10 分平日成绩、100 积分），与交卷成绩取每项最好 */
exports.saveManualEntry = async (req, res) => {
  try {
    const ctx = await manualContext(req, res);
    if (!ctx) return;
    const parts = (cleanParts(req.body && req.body.parts) || []).map(p => ({ ...p, score: Math.min(p.score, p.maxScore) }));
    if (!parts.length) return fail(res, 400, '请至少填写一项成绩');
    if (new Set(parts.map(examResults.itemIdOf)).size !== parts.length) return fail(res, 400, '计分项重复');
    const sum = k => Math.round(parts.reduce((a, p) => a + p[k], 0) * 100) / 100;
    // 满分记整张卷的（没填的题算 0 分），得分率才不会只按填了的题算
    const own = await ExamResult.find({ student: ctx.student._id, lesson: ctx.lesson._id, activityId: ctx.activityId }).select('score maxScore parts manual submittedAt').lean();
    const paperMax = Math.round((await paperItems(ctx, own)).reduce((a, it) => a + it.maxScore, 0) * 100) / 100;
    await ExamResult.findOneAndUpdate(
      { student: ctx.student._id, lesson: ctx.lesson._id, activityId: ctx.activityId, manual: true },
      {
        $set: { class: ctx.classId, paperKey: ctx.paperKey, paperTitle: ctx.paperTitle, score: sum('score'), maxScore: Math.max(sum('maxScore'), paperMax), parts, enteredBy: req.user._id || req.user.id },
        $setOnInsert: { submittedAt: new Date(), practice: null }
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    await examResults.settlePoints(ctx.student._id, ctx.lesson._id, ctx.activityId, ctx.paperTitle, { allowDecrease: true });
    logger.info('补登考试系统练习成绩', { teacher: teacherIdOf(req), student: str(ctx.student._id), lesson: str(ctx.lesson._id), activity: ctx.activityId });
    res.json(await manualForm(ctx));
  } catch (error) {
    logger.error('补登考试系统练习成绩失败', { error: error.message });
    fail(res, 500, '保存失败');
  }
};

/** 撤销补登：只删教师补登的成绩，交卷成绩不动；多发的积分扣回 */
exports.deleteManualEntry = async (req, res) => {
  try {
    const ctx = await manualContext(req, res);
    if (!ctx) return;
    await ExamResult.deleteMany({ student: ctx.student._id, lesson: ctx.lesson._id, activityId: ctx.activityId, manual: true });
    await examResults.settlePoints(ctx.student._id, ctx.lesson._id, ctx.activityId, ctx.paperTitle, { allowDecrease: true });
    logger.info('撤销补登考试系统练习成绩', { teacher: teacherIdOf(req), student: str(ctx.student._id), lesson: str(ctx.lesson._id), activity: ctx.activityId });
    res.json(await manualForm(ctx));
  } catch (error) {
    logger.error('撤销补登失败', { error: error.message });
    fail(res, 500, '撤销失败');
  }
};

exports._internal = { examSessionForClass, examLinkForStudent, saveBinding };
exports._test = { linkStatus, activeSessions, liveClasses, endedClasses, pickClass, recordLateSubmits, canUseClass, matchStudent, normName, normIp, identityKeys, identityKeyOf, ipCache, practiceCache, bindingsCache, liveLobby };
