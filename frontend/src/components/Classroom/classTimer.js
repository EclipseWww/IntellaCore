import { useCallback, useEffect, useRef, useState } from 'react';

// 课堂倒计时：运行中只记结束时刻 endAt，剩余时间按当前时间现算，刷新页面不漂移。
// 状态 { durationMs, endAt, pausedRemainingMs }：
//   未开始：endAt 和 pausedRemainingMs 都为 null
//   运行中：endAt 为结束时刻（毫秒时间戳）；剩余到 0 即为结束
//   暂停：pausedRemainingMs 为暂停时的剩余毫秒

const pad = (n) => String(n).padStart(2, '0');

// 剩余毫秒 → “MM:SS”，满 1 小时为“H:MM:SS”；不足 1 秒的部分向上取整，负数按 0
export function formatRemaining(ms) {
  const n = Number(ms);
  const total = Number.isFinite(n) && n > 0 ? Math.ceil(n / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

const toMs = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

export const resetTimer = () => ({ durationMs: 0, endAt: null, pausedRemainingMs: null });

export const isRunning = (state) => Boolean(state && state.endAt != null);
export const isPaused = (state) => Boolean(state && state.endAt == null && state.pausedRemainingMs != null);
export const isIdle = (state) => !isRunning(state) && !isPaused(state);

export function startTimer(ms, now = Date.now()) {
  const d = toMs(ms);
  if (!d) return resetTimer();
  return { durationMs: d, endAt: now + d, pausedRemainingMs: null };
}

export function remainingMs(state, now = Date.now()) {
  if (isRunning(state)) return Math.max(0, state.endAt - now);
  if (isPaused(state)) return Math.max(0, state.pausedRemainingMs);
  return 0;
}

// 已开始且剩余为 0
export const isFinished = (state, now = Date.now()) => !isIdle(state) && remainingMs(state, now) <= 0;

export function pauseTimer(state, now = Date.now()) {
  if (!isRunning(state) || isFinished(state, now)) return state;
  return { durationMs: state.durationMs, endAt: null, pausedRemainingMs: remainingMs(state, now) };
}

export function resumeTimer(state, now = Date.now()) {
  if (!isPaused(state)) return state;
  return { durationMs: state.durationMs, endAt: now + state.pausedRemainingMs, pausedRemainingMs: null };
}

// 加时：未开始时直接开始；已到 0 时从现在起再计 ms
export function addTime(state, ms, now = Date.now()) {
  const d = toMs(ms);
  if (!d) return state;
  if (isIdle(state)) return startTimer(d, now);
  const durationMs = toMs(state.durationMs) + d;
  if (isPaused(state)) return { durationMs, endAt: null, pausedRemainingMs: state.pausedRemainingMs + d };
  return { durationMs, endAt: Math.max(state.endAt, now) + d, pausedRemainingMs: null };
}

// ───── 存储：按班级存 localStorage，读写失败退回内存 ─────
const STORAGE_PREFIX = 'class-timer:';
export const timerStorageKey = (classId) => `${STORAGE_PREFIX}${classId}`;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function loadTimer(classId) {
  if (!classId) return resetTimer();
  try {
    const raw = window.localStorage.getItem(timerStorageKey(classId));
    const s = raw ? JSON.parse(raw) : null;
    if (!s || typeof s !== 'object') return resetTimer();
    const durationMs = isNum(s.durationMs) ? s.durationMs : 0;
    if (isNum(s.endAt)) return { durationMs, endAt: s.endAt, pausedRemainingMs: null };
    if (isNum(s.pausedRemainingMs)) return { durationMs, endAt: null, pausedRemainingMs: Math.max(0, s.pausedRemainingMs) };
    return resetTimer();
  } catch {
    return resetTimer();
  }
}

export function saveTimer(classId, state) {
  if (!classId) return;
  try {
    const key = timerStorageKey(classId);
    if (isIdle(state)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // 存储不可用时只保留在内存里
  }
}

const TICK_MS = 250;
const MINUTE = 60 * 1000;

// 当前班级的倒计时；运行中每 250ms 刷新一次剩余时间
export function useClassTimer(classId) {
  const [store, setStore] = useState(() => ({ classId, state: loadTimer(classId) }));
  const storeRef = useRef(store);
  storeRef.current = store;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (storeRef.current.classId !== classId) {
      const next = { classId, state: loadTimer(classId) };
      storeRef.current = next;
      setStore(next);
      setNow(Date.now());
    }
  }, [classId]);

  const state = store.classId === classId ? store.state : resetTimer();
  const ticking = isRunning(state) && !isFinished(state, now);

  useEffect(() => {
    if (!ticking) return undefined;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [ticking]);

  const update = useCallback((make) => {
    const t = Date.now();
    const cur = storeRef.current;
    const base = cur.classId === classId ? cur.state : loadTimer(classId);
    const nextState = make(base, t);
    saveTimer(classId, nextState);
    const next = { classId, state: nextState };
    storeRef.current = next;
    setStore(next);
    setNow(t);
  }, [classId]);

  const start = useCallback((ms) => update((_, t) => startTimer(ms, t)), [update]);
  const pause = useCallback(() => update(pauseTimer), [update]);
  const resume = useCallback(() => update(resumeTimer), [update]);
  const addMinute = useCallback(() => update((s, t) => addTime(s, MINUTE, t)), [update]);
  const reset = useCallback(() => update(() => resetTimer()), [update]);

  return {
    state,
    remaining: remainingMs(state, now),
    running: ticking,
    paused: isPaused(state) && !isFinished(state, now),
    finished: isFinished(state, now),
    start, pause, resume, addMinute, reset
  };
}

// 提示音：Web Audio 振荡器发 times 声短“嘀”，不依赖音频文件；不支持时静默返回 false
export function playBeep(times = 3) {
  try {
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return false;
    const ctx = new Ctx();
    const count = Math.max(1, Math.floor(Number(times) || 1));
    const beep = 0.2;
    const gap = 0.15;
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < count; i += 1) {
      const at = t0 + i * (beep + gap);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.3, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + beep);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + beep + 0.02);
    }
    const total = (count * (beep + gap) + 0.2) * 1000;
    setTimeout(() => { try { ctx.close(); } catch { /* 忽略 */ } }, total);
    return true;
  } catch {
    return false;
  }
}
