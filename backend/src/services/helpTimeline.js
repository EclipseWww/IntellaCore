/**
 * 举手求助的流转记录（纯函数，便于测试）：从举手到积分发放的每一步，谁、什么时候、做了什么
 *
 * 每一步：{ at, type, role, by, name, seat, helperName, basis, points, minutes, reason }
 *   role：student 求助者 / helper 帮忙的同学 / teacher 老师 / system 系统
 *   type：
 *     raised     举手（reason：找老师 / 超次数）
 *     offered    派给同学（name、seat 为被派的同学，basis、points）
 *     accepted / declined / timeout  同学接单 / 暂不接单 / 超时未接
 *     finished   帮忙的同学点“完成协助”
 *     unsolved   求助者点“未解决”，换一位同学（helper、helperName）
 *     abandoned  帮忙的同学点“转交他人”（以前的版本）
 *     resolved   结束：已解决（role 为求助者、老师，或系统自动确认；helperName 为帮忙的同学）
 *     cancelled  撤销（求助者）/ 取消（老师，minutes 为禁用举手的分钟数）
 *     taken      老师点“接手辅导”（helperName：被收回的同学）
 *     expired    系统关闭（reason）
 *     reward_pending / reward_awarded / reward_void / reward_revoked  积分待发放 / 发放 / 作废（reason）/ 老师撤销
 *
 * 以前的记录没有 events：按记录里的时间和派单记录推算（没有派单时间，只有结果）
 */

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));

/** 一步记录（写入数据库用） */
function ev(type, fields = {}) {
  const out = { at: fields.at || new Date(), type };
  for (const key of ['role', 'by', 'name', 'seat', 'helper', 'helperName', 'basis', 'points', 'minutes', 'reason']) {
    if (fields[key] !== undefined && fields[key] !== null && fields[key] !== '') out[key] = fields[key];
  }
  if (!out.role) out.role = 'system';
  return out;
}

const OFFER_TYPES = { accepted: 'accepted', declined: 'declined', timeout: 'timeout', unsolved: 'unsolved', withdrawn: 'taken', abandoned: 'abandoned' };

/** 以前的记录：按字段推算 */
function derive(r) {
  const list = [];
  const student = { by: r.student, name: r.studentName, seat: r.seat };
  list.push(ev('raised', { at: r.createdAt, role: 'student', ...student, reason: r.teacherOnly ? '找老师' : r.overLimit ? '超次数' : '' }));
  for (const o of r.offers || []) {
    const type = OFFER_TYPES[o.result];
    if (!type) continue;
    if (type === 'unsolved') list.push(ev('unsolved', { at: o.at, role: 'student', ...student, helper: o.helper }));
    else if (type === 'taken') list.push(ev('taken', { at: o.at, role: 'teacher', helper: o.helper }));
    else list.push(ev(type, { at: o.at, role: 'helper', by: o.helper, seat: o.seat, basis: o.basis, points: o.points }));
  }
  if (r.helperDoneAt) list.push(ev('finished', { at: r.helperDoneAt, role: 'helper', by: r.helper, name: r.helperName, seat: r.helperSeat }));
  if (r.takenAt && !(r.offers || []).some(o => o.result === 'withdrawn')) list.push(ev('taken', { at: r.takenAt, role: 'teacher' }));
  if (r.closedAt) {
    const role = r.closedBy === 'student' ? 'student' : r.closedBy === 'teacher' ? 'teacher' : 'system';
    const who = role === 'student' ? student : {};
    if (r.status === 'resolved') list.push(ev('resolved', { at: r.closedAt, role, ...who, helperName: r.helperName }));
    else if (r.status === 'cancelled') {
      const minutes = r.banUntil ? Math.round((new Date(r.banUntil) - new Date(r.closedAt)) / 60e3) : 0;
      list.push(ev('cancelled', { at: r.closedAt, role, ...who, minutes }));
    } else if (r.status === 'expired') list.push(ev('expired', { at: r.closedAt, role, reason: role === 'teacher' ? '老师关闭举手' : '下课自动关闭' }));
  }
  const reward = r.reward || {};
  if (reward.state && reward.state !== 'none') {
    list.push(ev('reward_pending', { at: r.closedAt || r.updatedAt, helperName: r.helperName, points: reward.points }));
    const type = { awarded: 'reward_awarded', void: 'reward_void', revoked: 'reward_revoked' }[reward.state];
    if (type && reward.at) list.push(ev(type, { at: reward.at, role: type === 'reward_revoked' ? 'teacher' : 'system', helperName: r.helperName, points: reward.points, reason: reward.reason }));
  }
  return list;
}

/**
 * 一条求助的流转记录（按时间排序），同学的名字按名单补齐
 * @param {object} r HelpRequest
 * @param {Map} roster 班级名单 id -> { name, seat }（可选）
 */
function timelineOf(r, roster = new Map()) {
  const raw = (r.events && r.events.length) ? r.events.map(e => ({ ...e })) : derive(r);
  return raw
    .map(e => {
      const person = e.by ? roster.get(str(e.by)) : null;
      const helper = e.helper ? roster.get(str(e.helper)) : null;
      return {
        at: e.at ? new Date(e.at).getTime() : null,
        type: e.type,
        role: e.role || 'system',
        name: e.name || person?.name || '',
        seat: e.seat || person?.seat || '',
        helperName: e.helperName || helper?.name || '',
        basis: e.basis || '',
        points: e.points ?? null,
        minutes: e.minutes || 0,
        reason: e.reason || ''
      };
    })
    .sort((a, b) => (a.at || 0) - (b.at || 0));
}

module.exports = { ev, timelineOf, derive };
