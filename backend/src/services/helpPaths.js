/**
 * 举手座位图（纯函数，便于测试）：全班谁帮了谁、派单派给了谁，老师据此调整派单半径等参数
 *
 * 输出：
 *   seats   每个座位：举手次数、同学解决、老师辅导、没人帮，帮别人次数、拒绝、超时
 *   edges   派单路径（帮忙的同学座位 → 求助者座位，按派单依据分开）：派单、接受、拒绝、超时、没帮好、帮好了
 *   skipped 没有座位、画不出路径的派单次数
 * 座位用举手时记下的座位；以前的派单记录没有同学的座位，用同学现在的座位
 */
const { seatDistance, parseSeat } = require('./helpQueue');

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));
const FAILED = new Set(['unsolved', 'abandoned']);

/**
 * @param {Array} requests HelpRequest 记录
 * @param {Map} roster 班级名单 id -> { name, seat }
 * @param {object} room 机房 { name, rows, cols, seats: [{ row, col }] }（没有时按座位推算大小）
 */
function helpPaths(requests = [], roster = new Map(), room = null) {
  const seats = new Map();
  const seatOf = label => {
    if (!seats.has(label)) {
      seats.set(label, { seat: label, name: '', raised: 0, byPeer: 0, byTeacher: 0, unhelped: 0, helped: 0, declined: 0, timeout: 0 });
    }
    return seats.get(label);
  };
  for (const s of roster.values()) {
    if (parseSeat(s.seat)) seatOf(s.seat).name = s.name || '';
  }
  const nameAt = (label, name) => {
    const node = seatOf(label);
    if (!node.name && name) node.name = name;
    return node;
  };

  const edges = new Map();
  let skipped = 0;
  const edgeOf = (from, to, basis) => {
    const key = `${from}>${to}>${basis}`;
    if (!edges.has(key)) {
      edges.set(key, { from, to, basis, distance: seatDistance(from, to), offered: 0, accepted: 0, declined: 0, timeout: 0, unsolved: 0, helped: 0 });
    }
    return edges.get(key);
  };
  const usable = (from, to) => parseSeat(from) && parseSeat(to) && from !== to;

  for (const r of requests) {
    const to = parseSeat(r.seat) ? r.seat : '';
    if (to) {
      const asker = nameAt(to, r.studentName);
      asker.raised += 1;
      if (r.status === 'resolved' && r.helper) asker.byPeer += 1;
      else if (r.takenAt) asker.byTeacher += 1;
      else if (!['open', 'helping', 'teacher'].includes(r.status)) asker.unhelped += 1;
    }

    for (const o of r.offers || []) {
      if (!['accepted', 'declined', 'timeout', 'unsolved', 'abandoned'].includes(o.result)) continue;
      const helper = roster.get(str(o.helper)) || {};
      const from = o.seat || helper.seat || '';
      if (parseSeat(from)) {
        const node = nameAt(from, helper.name);
        if (o.result === 'declined') node.declined += 1;
        if (o.result === 'timeout') node.timeout += 1;
      }
      if (!usable(from, to)) {
        if (o.result !== 'unsolved' && o.result !== 'abandoned') skipped += 1;
        continue;
      }
      const edge = edgeOf(from, to, o.basis || '');
      if (FAILED.has(o.result)) edge.unsolved += 1;
      else {
        edge[o.result] += 1;
        edge.offered += 1;
      }
    }

    if (r.status === 'resolved' && r.helper) {
      const helper = roster.get(str(r.helper)) || {};
      const from = r.helperSeat || helper.seat || '';
      if (parseSeat(from)) nameAt(from, r.helperName || helper.name).helped += 1;
      if (usable(from, to)) edgeOf(from, to, r.helperBasis || '').helped += 1;
    }
  }

  // 座位图大小：机房的行列数，座位超出时放大
  let rows = Number(room?.rows) || 0;
  let cols = Number(room?.cols) || 0;
  for (const label of seats.keys()) {
    const p = parseSeat(label);
    if (p) {
      rows = Math.max(rows, p.row + 1);
      cols = Math.max(cols, p.col + 1);
    }
  }
  const desks = (room?.seats || [])
    .filter(s => Number.isInteger(s.row) && Number.isInteger(s.col))
    .map(s => `${String.fromCharCode(65 + s.col)}${s.row + 1}`);

  return {
    room: { name: room?.name || '', rows, cols, desks: [...new Set(desks)] },
    seats: [...seats.values()].filter(s => parseSeat(s.seat)),
    edges: [...edges.values()],
    skipped
  };
}

module.exports = { helpPaths };
