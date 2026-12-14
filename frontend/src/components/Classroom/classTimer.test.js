import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  formatRemaining, startTimer, pauseTimer, resumeTimer, addTime, resetTimer,
  remainingMs, isFinished, timerStorageKey, loadTimer, saveTimer, useClassTimer, playBeep
} from './classTimer';

const MIN = 60 * 1000;

test('formatRemaining 格式化边界', () => {
  expect(formatRemaining(0)).toBe('00:00');
  expect(formatRemaining(-5000)).toBe('00:00');
  expect(formatRemaining(NaN)).toBe('00:00');
  expect(formatRemaining(1)).toBe('00:01');
  expect(formatRemaining(59 * 1000)).toBe('00:59');
  expect(formatRemaining(5 * MIN)).toBe('05:00');
  expect(formatRemaining(5 * MIN - 1000)).toBe('04:59');
  expect(formatRemaining(60 * MIN - 1000)).toBe('59:59');
  expect(formatRemaining(60 * MIN)).toBe('1:00:00');
  expect(formatRemaining(90 * MIN + 5000)).toBe('1:30:05');
});

test('开始、暂停、继续、加 1 分钟、重置', () => {
  const t0 = 1_000_000;
  let s = startTimer(5 * MIN, t0);
  expect(s).toEqual({ durationMs: 5 * MIN, endAt: t0 + 5 * MIN, pausedRemainingMs: null });
  expect(remainingMs(s, t0 + 1000)).toBe(5 * MIN - 1000);

  s = pauseTimer(s, t0 + 2000);
  expect(s.endAt).toBeNull();
  expect(remainingMs(s, t0 + 60 * MIN)).toBe(5 * MIN - 2000);

  s = addTime(s, MIN, t0 + 3000);
  expect(remainingMs(s, t0 + 3000)).toBe(6 * MIN - 2000);
  expect(s.durationMs).toBe(6 * MIN);

  s = resumeTimer(s, t0 + 10_000);
  expect(remainingMs(s, t0 + 10_000)).toBe(6 * MIN - 2000);
  s = addTime(s, MIN, t0 + 10_000);
  expect(remainingMs(s, t0 + 10_000)).toBe(7 * MIN - 2000);

  expect(resetTimer()).toEqual({ durationMs: 0, endAt: null, pausedRemainingMs: null });
  expect(remainingMs(resetTimer(), t0)).toBe(0);
  expect(isFinished(resetTimer(), t0)).toBe(false);
  expect(startTimer(0, t0)).toEqual(resetTimer());
});

test('到 0 后 finished；结束后加时从现在算；未开始时加时即开始', () => {
  const t0 = 5000;
  const s = startTimer(MIN, t0);
  expect(isFinished(s, t0 + MIN - 1)).toBe(false);
  expect(isFinished(s, t0 + MIN)).toBe(true);
  expect(remainingMs(s, t0 + 2 * MIN)).toBe(0);
  expect(pauseTimer(s, t0 + 2 * MIN)).toBe(s);
  const more = addTime(s, MIN, t0 + 2 * MIN);
  expect(remainingMs(more, t0 + 2 * MIN)).toBe(MIN);
  expect(isFinished(more, t0 + 2 * MIN)).toBe(false);
  expect(addTime(resetTimer(), MIN, t0)).toEqual(startTimer(MIN, t0));
});

describe('存储与 useClassTimer', () => {
  const renderHook = (hook, { initialProps } = {}) => {
    const result = { current: null };
    const container = document.createElement('div');
    const root = createRoot(container);
    const Probe = (props) => { result.current = hook(props); return null; };
    const rerender = (props) => act(() => root.render(React.createElement(Probe, props)));
    rerender(initialProps);
    return { result, rerender, unmount: () => act(() => root.unmount()) };
  };
  beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
  beforeEach(() => {
    window.localStorage.clear();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-14T08:00:00'));
  });
  afterEach(() => jest.useRealTimers());

  test('按班级存取，存储损坏或未开始为空', () => {
    saveTimer('c1', startTimer(MIN, 1000));
    expect(loadTimer('c1')).toEqual(startTimer(MIN, 1000));
    expect(loadTimer('c2')).toEqual(resetTimer());
    saveTimer('c1', resetTimer());
    expect(window.localStorage.getItem(timerStorageKey('c1'))).toBeNull();
    window.localStorage.setItem(timerStorageKey('c1'), '{bad');
    expect(loadTimer('c1')).toEqual(resetTimer());
    expect(loadTimer(null)).toEqual(resetTimer());
  });

  test('hook：计时、暂停、加时、刷新不丢、换班、到 0 结束', () => {
    const { result, rerender, unmount } = renderHook(({ cls }) => useClassTimer(cls), { initialProps: { cls: 'c1' } });
    expect(result.current.running).toBe(false);
    expect(result.current.remaining).toBe(0);

    act(() => result.current.start(2 * MIN));
    expect(formatRemaining(result.current.remaining)).toBe('02:00');
    expect(result.current.running).toBe(true);
    act(() => { jest.advanceTimersByTime(1000); });
    expect(formatRemaining(result.current.remaining)).toBe('01:59');

    act(() => result.current.pause());
    expect(result.current.paused).toBe(true);
    act(() => { jest.advanceTimersByTime(5000); });
    expect(formatRemaining(result.current.remaining)).toBe('01:59');
    act(() => result.current.addMinute());
    expect(formatRemaining(result.current.remaining)).toBe('02:59');
    act(() => result.current.resume());
    expect(result.current.running).toBe(true);
    unmount();

    // “刷新页面”：重新挂载后按 endAt 算剩余，期间流逝的时间也算进去
    jest.advanceTimersByTime(10_000);
    const again = renderHook(({ cls }) => useClassTimer(cls), { initialProps: { cls: 'c1' } });
    expect(formatRemaining(again.result.current.remaining)).toBe('02:49');
    expect(again.result.current.running).toBe(true);

    again.rerender({ cls: 'c2' });
    expect(again.result.current.remaining).toBe(0);
    expect(again.result.current.running).toBe(false);
    again.rerender({ cls: 'c1' });
    expect(formatRemaining(again.result.current.remaining)).toBe('02:49');

    act(() => { jest.advanceTimersByTime(3 * MIN); });
    expect(again.result.current.finished).toBe(true);
    expect(again.result.current.running).toBe(false);
    expect(again.result.current.remaining).toBe(0);

    act(() => again.result.current.reset());
    expect(again.result.current.finished).toBe(false);
    expect(window.localStorage.getItem(timerStorageKey('c1'))).toBeNull();
    again.unmount();
  });

  test('存储不可用时退回内存', () => {
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    const { result, unmount } = renderHook(({ cls }) => useClassTimer(cls), { initialProps: { cls: 'c1' } });
    act(() => result.current.start(MIN));
    expect(formatRemaining(result.current.remaining)).toBe('01:00');
    spy.mockRestore();
    unmount();
  });
});

describe('playBeep', () => {
  const original = window.AudioContext;
  afterEach(() => { window.AudioContext = original; });

  test('不支持 Web Audio 时静默返回 false', () => {
    window.AudioContext = undefined;
    expect(playBeep()).toBe(false);
  });

  test('按次数创建振荡器', () => {
    jest.useFakeTimers();
    const param = () => ({ setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() });
    const oscs = [];
    const close = jest.fn();
    window.AudioContext = jest.fn(() => ({
      currentTime: 0,
      destination: {},
      close,
      createOscillator: () => {
        const o = { frequency: param(), connect: jest.fn(), start: jest.fn(), stop: jest.fn() };
        oscs.push(o);
        return o;
      },
      createGain: () => ({ gain: param(), connect: jest.fn() })
    }));
    expect(playBeep(3)).toBe(true);
    expect(oscs).toHaveLength(3);
    oscs.forEach(o => expect(o.start).toHaveBeenCalled());
    jest.runAllTimers();
    expect(close).toHaveBeenCalled();
    jest.useRealTimers();
  });
});
