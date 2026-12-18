/**
 * 课堂通知：发送、撤回、已读，以及学生和老师看到的内容。
 * 学生端不单独轮询：随 GET /api/help/me 返回；老师端随 GET /api/help/class/:classId 返回。
 */
const ClassNotice = require('../models/ClassNotice');
const LessonSession = require('../models/LessonSession');

const MAX_LENGTH = 200;
const DEFAULT_MINUTES = 45;
const MIN_MINUTES = 5;
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const ms = d => (d ? new Date(d).getTime() : null);

const cleanText = text => String(text || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** 通知什么时候过期：本节课下课时间；没有课节记录时用班级的预期下课时间；都没有按 45 分钟。至少 5 分钟（拖堂） */
function expiryFor({ sessionEndAt, scheduledEndTime, now = Date.now() }) {
  const end = ms(sessionEndAt) || ms(scheduledEndTime) || now + DEFAULT_MINUTES * 60e3;
  return new Date(Math.max(end, now + MIN_MINUTES * 60e3));
}

/** 学生看到的：未撤回的通知，按发送时间先后，read 表示自己点过“知道了” */
function studentView(notices, uid) {
  return notices
    .filter(n => !n.revokedAt)
    .sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
    .map(n => ({ _id: str(n._id), text: n.text, at: ms(n.createdAt), read: (n.readBy || []).some(id => str(id) === str(uid)) }));
}

/** 老师看到的：本节课发过的通知（新的在前），已读人数 */
function teacherView(notices, total) {
  return notices
    .filter(n => !n.revokedAt)
    .sort((a, b) => ms(b.createdAt) - ms(a.createdAt))
    .map(n => ({ _id: str(n._id), text: n.text, at: ms(n.createdAt), readCount: (n.readBy || []).length, total }));
}

/** 本班现在有效的通知（含已撤回的由调用方过滤） */
function activeNotices(classId, { now = new Date(), select = 'text createdAt revokedAt readBy' } = {}) {
  return ClassNotice.find({ class: classId, expiresAt: { $gt: now }, revokedAt: null }).select(select).lean();
}

async function send({ cls, teacherId, text, now = new Date() }) {
  const clean = cleanText(text);
  if (!clean) return { error: '请输入通知内容' };
  if (clean.length > MAX_LENGTH) return { error: `通知最多 ${MAX_LENGTH} 字` };
  if (!cls.isInClass) return { error: '班级不在上课中' };
  const session = await LessonSession.findOne({ class: cls._id, status: 'in_progress' }).select('_id endAt').lean();
  const notice = await ClassNotice.create({
    class: cls._id,
    session: session ? session._id : null,
    teacher: teacherId,
    text: clean,
    expiresAt: expiryFor({ sessionEndAt: session && session.endAt, scheduledEndTime: cls.scheduledEndTime, now: now.getTime() })
  });
  return { notice };
}

/** 撤回：学生那边不再显示（已经弹出的也会关掉） */
async function revoke({ classId, noticeId, now = new Date() }) {
  const r = await ClassNotice.updateOne({ _id: noticeId, class: classId, revokedAt: null }, { $set: { revokedAt: now } });
  return r.matchedCount > 0;
}

/** 学生点“知道了” */
async function markRead({ classId, noticeId, uid }) {
  const r = await ClassNotice.updateOne({ _id: noticeId, class: classId }, { $addToSet: { readBy: uid } });
  return r.matchedCount > 0;
}

module.exports = { MAX_LENGTH, cleanText, expiryFor, studentView, teacherView, activeNotices, send, revoke, markRead };
