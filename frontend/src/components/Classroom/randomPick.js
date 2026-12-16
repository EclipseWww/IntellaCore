import { useCallback, useEffect, useRef, useState } from 'react';

// 课堂随机抽问：从今天在线的学生里随机抽一人。

export const studentKey = (student) => String(student?._id ?? student?.id ?? '');

// 今天在线、可被抽到的学生
export const onlineStudents = (students) =>
  (Array.isArray(students) ? students : []).filter(s => s && s.isOnlineToday && studentKey(s));

// 从在线且未被抽过的学生里随机抽一人；全部抽过（或无人在线）时返回 null
export function pickRandom(students, pickedIds = [], rng = Math.random) {
  const picked = new Set((pickedIds || []).map(String));
  const pool = onlineStudents(students).filter(s => !picked.has(studentKey(s)));
  if (pool.length === 0) return null;
  const r = Number(rng());
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)));
  return pool[idx];
}

// ───── 已抽名单：按“班级 + 当天日期”存 localStorage，第二天或换班自动重新开始 ─────
const STORAGE_PREFIX = 'random-pick:';

const pad = (n) => String(n).padStart(2, '0');
export const todayKey = (now = new Date()) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export const pickStorageKey = (classId, day = todayKey()) => `${STORAGE_PREFIX}${classId}:${day}`;

export function loadPickedIds(classId, day = todayKey()) {
  if (!classId) return [];
  try {
    const raw = window.localStorage.getItem(pickStorageKey(classId, day));
    const ids = raw ? JSON.parse(raw) : [];
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}

export function savePickedIds(classId, ids, day = todayKey()) {
  if (!classId) return;
  try {
    const key = pickStorageKey(classId, day);
    const ls = window.localStorage;
    // 顺带清掉往日的记录，避免越积越多
    for (let i = ls.length - 1; i >= 0; i -= 1) {
      const k = ls.key(i);
      if (k && k.startsWith(STORAGE_PREFIX) && !k.endsWith(`:${day}`)) ls.removeItem(k);
    }
    if (ids.length) ls.setItem(key, JSON.stringify(ids));
    else ls.removeItem(key);
  } catch {
    // 存储不可用时只保留在内存里
  }
}

// 当前班级今天已抽过的学生 id；读写失败时退回内存
export function usePickedIds(classId) {
  const [state, setState] = useState(() => ({ classId, day: todayKey(), ids: loadPickedIds(classId) }));
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const day = todayKey();
    if (stateRef.current.classId !== classId || stateRef.current.day !== day) {
      setState({ classId, day, ids: loadPickedIds(classId, day) });
    }
  }, [classId]);

  const update = useCallback((makeIds) => {
    const day = todayKey();
    const cur = stateRef.current;
    const base = cur.classId === classId && cur.day === day ? cur.ids : loadPickedIds(classId, day);
    const ids = makeIds(base);
    savePickedIds(classId, ids, day);
    const next = { classId, day, ids };
    stateRef.current = next;
    setState(next);
  }, [classId]);

  const addPicked = useCallback((id) => update(ids => (ids.includes(String(id)) ? ids : [...ids, String(id)])), [update]);
  const resetPicked = useCallback(() => update(() => []), [update]);

  // 过了零点仍停留在页面上：取用时按当天重新判断
  const ids = state.classId === classId && state.day === todayKey() ? state.ids : [];
  return { pickedIds: ids, addPicked, resetPicked };
}
