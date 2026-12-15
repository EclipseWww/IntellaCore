/**
 * 举手座位图：派单路径的筛选、合并和按距离统计（纯函数）
 * edges 来自后端 /help/class/:id/paths：{ from, to, basis, distance, offered, accepted, declined, timeout, unsolved, helped }
 */

export const BASIS_OPTIONS = [
  { value: 'point', label: '做对了' },
  { value: 'done', label: '已完成' },
  { value: 'grade', label: '成绩 A' },
  { value: 'skill', label: '掌握知识点' }
];

/** 路径的三种结果：帮好了、接单后没帮好、拒绝或超时 */
export const OUTCOMES = [
  { key: 'helped', label: '帮好了', color: '#2563eb' },
  { key: 'unsolved', label: '没帮好', color: '#94a3b8' },
  { key: 'refused', label: '拒绝或超时', color: '#b6bec9' }
];

const SEAT_RE = /^([A-Z])([0-9]+)$/;
export function parseSeat(label) {
  const m = SEAT_RE.exec(String(label || '').toUpperCase());
  return m ? { col: m[1].charCodeAt(0) - 65, row: Number(m[2]) - 1 } : null;
}

/** 与后端派单一致：座位之间的直线距离（相邻 1，斜对角约 1.4） */
export function seatDistance(a, b) {
  const p = parseSeat(a);
  const q = parseSeat(b);
  if (!p || !q) return Infinity;
  return Math.hypot(p.row - q.row, p.col - q.col);
}

/** 距离的显示：保留一位小数（1、1.4、2、2.2） */
export const distanceText = d => String(Math.round(d * 10) / 10);

/** 按派单依据筛选（bases 为空时不筛选），再把同一对座位合并成一条 */
export function mergePairs(edges = [], bases = []) {
  const pairs = new Map();
  for (const e of edges) {
    if (bases.length && !bases.includes(e.basis)) continue;
    const key = `${e.from}>${e.to}`;
    if (!pairs.has(key)) pairs.set(key, { from: e.from, to: e.to, distance: e.distance, offered: 0, accepted: 0, helped: 0, unsolved: 0, refused: 0 });
    const p = pairs.get(key);
    p.offered += e.offered || 0;
    p.accepted += e.accepted || 0;
    p.helped += e.helped || 0;
    p.unsolved += e.unsolved || 0;
    p.refused += (e.declined || 0) + (e.timeout || 0);
  }
  return [...pairs.values()];
}

/** 每个距离的派单情况：[{ distance, label, offered, accepted, helped, unsolved, refused, rate }] */
export function byDistance(pairs = []) {
  const rows = new Map();
  for (const p of pairs) {
    if (!Number.isFinite(p.distance)) continue;
    if (!rows.has(p.distance)) rows.set(p.distance, { distance: p.distance, label: distanceText(p.distance), offered: 0, accepted: 0, helped: 0, unsolved: 0, refused: 0 });
    const r = rows.get(p.distance);
    for (const k of ['offered', 'accepted', 'helped', 'unsolved', 'refused']) r[k] += p[k];
  }
  return [...rows.values()]
    .sort((a, b) => a.distance - b.distance)
    .map(r => ({ ...r, rate: r.offered ? Math.round((r.accepted / r.offered) * 100) : null }));
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);

/**
 * 半径试算：直线距离 radius 以内（0 = 不限）
 *   helpedIn  帮好的路径里，在半径内的占比
 *   offersIn  派单里，在半径内的占比
 *   rateIn / rateOut  半径内、外的接单率
 */
export function radiusCheck(rows = [], radius = 0) {
  const inside = r => radius === 0 || r.distance <= radius;
  const sum = (list, k) => list.reduce((n, r) => n + r[k], 0);
  const ins = rows.filter(inside);
  const outs = rows.filter(r => !inside(r));
  return {
    helpedIn: pct(sum(ins, 'helped'), sum(rows, 'helped')),
    offersIn: pct(sum(ins, 'offered'), sum(rows, 'offered')),
    rateIn: pct(sum(ins, 'accepted'), sum(ins, 'offered')),
    rateOut: pct(sum(outs, 'accepted'), sum(outs, 'offered'))
  };
}
