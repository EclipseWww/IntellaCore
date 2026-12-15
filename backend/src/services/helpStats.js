/**
 * 举手统计（纯函数，便于测试）：老师据此调整举手参数
 *
 * 输入一段时间内本班的求助记录（HelpRequest，lean），输出：
 *   summary  总数、各结局人次、同学/老师解决占比、派单接受率、等待与辅导时长中位数、积分
 *   daily    每天的求助数
 *   students 每位学生：举手次数、超次数、帮助他人次数、获得积分、拒绝/超时
 *   points   帮忙积分的分布（按每人获得积分分段）
 *   tags     最常见的问题标签
 */
const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const ms = d => (d ? new Date(d).getTime() : null);

function median(list) {
  const xs = list.filter(x => Number.isFinite(x)).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2);
}

/** 当地日期 yyyy-mm-dd */
function dayKey(d) {
  const t = new Date(d);
  const pad = n => String(n).padStart(2, '0');
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

/** 积分分段：0、1–50、51–100、101–200、201–500、500 以上 */
const POINT_BUCKETS = [
  { label: '0', min: 0, max: 0 },
  { label: '1–50', min: 1, max: 50 },
  { label: '51–100', min: 51, max: 100 },
  { label: '101–200', min: 101, max: 200 },
  { label: '201–500', min: 201, max: 500 },
  { label: '500+', min: 501, max: Infinity }
];

/**
 * @param {Array} requests HelpRequest 记录
 * @param {Map} roster 班级名单 id -> { name, seat }（没有求助、没有帮忙的学生也列出，积分算 0）
 */
function helpStats(requests = [], roster = new Map()) {
  const students = new Map();
  const studentOf = (id, name = '', seat = '') => {
    const key = str(id);
    if (!students.has(key)) {
      const r = roster.get(key) || {};
      students.set(key, { id: key, name: r.name || name, seat: r.seat || seat, raised: 0, overLimit: 0, helped: 0, points: 0, declined: 0, timeout: 0 });
    }
    return students.get(key);
  };
  for (const [id, s] of roster) studentOf(id, s.name, s.seat);

  const summary = {
    total: requests.length,
    byPeer: 0,          // 同学帮忙解决
    byTeacher: 0,       // 老师辅导后结束
    self: 0,            // 自己解决或撤销（没人来）
    expired: 0,         // 下课或关闭时还没结束
    active: 0,          // 进行中
    overLimit: 0,
    offers: 0,          // 派单次数
    accepted: 0,
    declined: 0,
    timeout: 0,
    awarded: 0,         // 发放的积分
    awardedCount: 0,
    voidCount: 0,
    revokedCount: 0,
    pendingCount: 0,
    waitMedianSec: null,  // 举手到有人接（同学接单或老师“接手辅导”）
    helpMedianSec: null   // 接单到结束
  };
  const waits = [];
  const helps = [];
  const daily = new Map();
  const tags = new Map();
  const voidReasons = new Map();

  for (const r of requests) {
    const asker = studentOf(r.student, r.studentName, r.seat);
    asker.raised += 1;
    if (r.overLimit) {
      asker.overLimit += 1;
      summary.overLimit += 1;
    }
    const day = dayKey(r.createdAt);
    daily.set(day, (daily.get(day) || 0) + 1);
    if (r.tag) tags.set(r.tag, (tags.get(r.tag) || 0) + 1);

    for (const o of r.offers || []) {
      if (o.result === 'accepted') summary.accepted += 1;
      if (o.result === 'declined') {
        summary.declined += 1;
        studentOf(o.helper).declined += 1;
      }
      if (o.result === 'timeout') {
        summary.timeout += 1;
        studentOf(o.helper).timeout += 1;
      }
    }

    const start = ms(r.createdAt);
    const firstTouch = [ms(r.acceptedAt), ms(r.takenAt)].filter(Boolean).sort((a, b) => a - b)[0];
    if (start && firstTouch) waits.push(Math.round((firstTouch - start) / 1000));
    if (r.acceptedAt && r.closedAt && r.helper) helps.push(Math.round((ms(r.closedAt) - ms(r.acceptedAt)) / 1000));

    if (['open', 'helping', 'teacher'].includes(r.status)) summary.active += 1;
    else if (r.status === 'expired') summary.expired += 1;
    else if (r.status === 'resolved' && r.helper) {
      summary.byPeer += 1;
      studentOf(r.helper, r.helperName, r.helperSeat).helped += 1;
    } else if (r.takenAt) summary.byTeacher += 1;
    else summary.self += 1;

    const reward = r.reward || {};
    if (reward.state === 'awarded') {
      summary.awarded += reward.points || 0;
      summary.awardedCount += 1;
      if (r.helper) studentOf(r.helper, r.helperName, r.helperSeat).points += reward.points || 0;
    } else if (reward.state === 'void') {
      summary.voidCount += 1;
      if (reward.reason) voidReasons.set(reward.reason, (voidReasons.get(reward.reason) || 0) + 1);
    } else if (reward.state === 'revoked') summary.revokedCount += 1;
    else if (reward.state === 'pending') summary.pendingCount += 1;
  }
  summary.offers = summary.accepted + summary.declined + summary.timeout;
  summary.waitMedianSec = median(waits);
  summary.helpMedianSec = median(helps);

  const list = [...students.values()];
  const helpers = list.filter(s => s.helped > 0 || s.points > 0);
  const points = POINT_BUCKETS.map(b => ({
    label: b.label,
    count: list.filter(s => s.points >= b.min && s.points <= b.max).length
  }));

  return {
    summary,
    daily: [...daily].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count })),
    students: list.sort((a, b) => b.points - a.points || b.helped - a.helped || b.raised - a.raised || String(a.seat).localeCompare(String(b.seat))),
    points,
    helperCount: helpers.length,
    tags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([tag, count]) => ({ tag, count })),
    voidReasons: [...voidReasons].sort((a, b) => b[1] - a[1]).map(([reason, count]) => ({ reason, count }))
  };
}

module.exports = { helpStats, median, dayKey, POINT_BUCKETS };
