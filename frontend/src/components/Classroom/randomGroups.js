import { onlineStudents } from './randomPick';

// 课堂随机分组：把今天在线的学生分成若干组。

const DEFAULT_COUNT = 4;

// 座位号形如 A3：字母是列、数字是行；无法解析返回 null
export function parseSeat(seatNumber) {
  const m = String(seatNumber || '').toUpperCase().match(/^([A-Z])(\d+)$/);
  if (!m) return null;
  return { col: m[1].charCodeAt(0) - 65, row: parseInt(m[2], 10) };
}

// 按座位排序：先行后列，没有座位的排在最后（保持原有顺序）
export function sortBySeat(students) {
  return students
    .map((s, i) => ({ s, i, seat: parseSeat(s.seatNumber) }))
    .sort((a, b) => {
      if (!a.seat || !b.seat) {
        if (a.seat) return -1;
        if (b.seat) return 1;
        return a.i - b.i;
      }
      return a.seat.row - b.seat.row || a.seat.col - b.seat.col || a.i - b.i;
    })
    .map(x => x.s);
}

// Fisher–Yates 洗牌，不改原数组
export function shuffle(list, rng = Math.random) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const r = Number(rng());
    const j = Math.min(i, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * (i + 1))));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const positiveInt = (v) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// 计算组数：给 count 按组数，给 size 按每组人数（组数 = ceil(人数/size)），按人数封顶
export function groupCount(total, { count, size } = {}) {
  if (total <= 0) return 0;
  const c = positiveInt(count);
  const s = positiveInt(size);
  const k = c || (s ? Math.ceil(total / s) : DEFAULT_COUNT);
  return Math.min(total, Math.max(1, k));
}

// 分组：只分今天在线的学生；各组人数相差不超过 1
export function makeGroups(students, options = {}, rng = Math.random) {
  const online = onlineStudents(students);
  const k = groupCount(online.length, options);
  if (k === 0) return [];
  const ordered = options.mode === 'seat' ? sortBySeat(online) : shuffle(online, rng);
  const base = Math.floor(ordered.length / k);
  const extra = ordered.length % k;
  const groups = [];
  let start = 0;
  for (let g = 0; g < k; g += 1) {
    const len = base + (g < extra ? 1 : 0);
    groups.push(ordered.slice(start, start + len));
    start += len;
  }
  return groups;
}

// 复制用文本：“第1组：张三、李四”
export const groupsToText = (groups) =>
  (Array.isArray(groups) ? groups : [])
    .map((g, i) => `第${i + 1}组：${(g || []).map(s => s?.name || '').join('、')}`)
    .join('\n');
