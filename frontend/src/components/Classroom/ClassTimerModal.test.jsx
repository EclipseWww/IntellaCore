import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClassTimerModal from './ClassTimerModal';
import { useClassTimer, playBeep, saveTimer } from './classTimer';

jest.mock('./classTimer', () => ({ ...jest.requireActual('./classTimer'), playBeep: jest.fn() }));

function Harness({ classId = 'c1', open = true }) {
  const timer = useClassTimer(classId);
  return <ClassTimerModal open={open} onClose={() => {}} timer={timer} />;
}

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.localStorage.clear();
  playBeep.mockClear();
  jest.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
  window.getComputedStyle = originalStyle;
});

const render = async (props) => { await act(async () => { root.render(<Harness {...props} />); }); };
const advance = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const display = () => document.body.querySelector('[data-testid="class-timer-display"]');
const click = async (text) => {
  const button = Array.from(document.body.querySelectorAll('button'))
    .find(b => b.textContent.replace(/\s/g, '') === text);
  if (!button) throw new Error(`没有按钮：${text}`);
  await act(async () => { button.click(); });
};

test('点“5 分钟”开始倒计时，暂停后不变，继续后接着走', async () => {
  await render();
  expect(display()).toBeNull();
  await click('5分钟');
  expect(display().textContent).toBe('05:00');
  await advance(1000);
  expect(display().textContent).toBe('04:59');
  await click('暂停');
  await advance(10000);
  expect(display().textContent).toBe('04:59');
  await click('继续');
  await advance(1000);
  expect(display().textContent).toBe('04:58');
  await click('1分钟');
  expect(display().textContent).toBe('05:58');
  await click('重置');
  expect(display()).toBeNull();
});

test('最后 60 秒变橙色，到 0 显示“时间到”且提示音只响一次', async () => {
  await render();
  await click('3分钟');
  expect(display().style.color).toBe('rgb(31, 31, 31)');
  await advance(2 * 60 * 1000);
  expect(display().textContent).toBe('01:00');
  expect(display().style.color).toBe('rgb(212, 107, 8)');
  expect(playBeep).not.toHaveBeenCalled();
  await advance(61 * 1000);
  expect(display().textContent).toBe('时间到');
  expect(display().style.color).toBe('rgb(207, 19, 34)');
  expect(display().className).toBe('class-timer-blink');
  await advance(5000);
  await render({ open: false });
  await render({ open: true });
  expect(playBeep).toHaveBeenCalledTimes(1);
});

test('弹窗关着时到 0 也响一次', async () => {
  await render();
  await click('1分钟');
  await render({ open: false });
  await advance(61 * 1000);
  expect(playBeep).toHaveBeenCalledTimes(1);
});

test('打开时已结束的计时、换班看到的已结束计时都不响', async () => {
  saveTimer('done', { durationMs: 60000, endAt: Date.now() - 1000, pausedRemainingMs: null });
  await render({ classId: 'done' });
  expect(display().textContent).toBe('时间到');
  await render({ classId: 'c1' });
  await click('5分钟');
  await render({ classId: 'done' });
  expect(display().textContent).toBe('时间到');
  expect(playBeep).not.toHaveBeenCalled();
});

test('自定义分钟数开始', async () => {
  await render();
  await click('开始');
  expect(display().textContent).toBe('20:00');
});
