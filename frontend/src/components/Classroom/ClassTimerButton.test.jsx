import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { message } from 'antd';
import ClassTimerButton from './ClassTimerButton';
import { playBeep } from './classTimer';

jest.mock('./classTimer', () => ({ ...jest.requireActual('./classTimer'), playBeep: jest.fn() }));

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.localStorage.clear();
  playBeep.mockClear();
  jest.spyOn(message, 'warning').mockImplementation(() => {});
  jest.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
  window.getComputedStyle = originalStyle;
});

const render = async (classId = 'c1') => { await act(async () => { root.render(<ClassTimerButton classId={classId} />); }); };
const advance = async (ms) => { await act(async () => { jest.advanceTimersByTime(ms); }); };
const trigger = () => container.querySelector('[data-testid="class-timer-button"]');
const label = () => trigger().textContent.replace(/\s/g, '');
const open = async () => { await act(async () => { trigger().click(); }); };
const close = async () => { await act(async () => { document.body.querySelector('.ant-modal-close').click(); }); };
const click = async (text) => {
  const button = Array.from(document.body.querySelectorAll('.ant-modal button'))
    .find(b => b.textContent.replace(/\s/g, '') === text);
  if (!button) throw new Error(`没有按钮：${text}`);
  await act(async () => { button.click(); });
};

test('没选班级时按钮禁用', async () => {
  await render(null);
  expect(trigger().disabled).toBe(true);
  expect(label()).toBe('计时');
});

test('计时运行时关闭弹窗，按钮显示剩余时间，最后 60 秒橙色，点击重新打开', async () => {
  await render();
  expect(label()).toBe('计时');
  await open();
  await click('5分钟');
  await close();
  await advance(28 * 1000);
  expect(label()).toBe('04:32');
  expect(trigger().style.color).toBe('');
  await advance(212 * 1000);
  expect(label()).toBe('01:00');
  expect(trigger().style.color).toBe('rgb(212, 107, 8)');
  await open();
  expect(document.body.querySelector('[data-testid="class-timer-display"]').textContent).toBe('01:00');
});

test('弹窗关着时到 0：响铃和提醒各一次，按钮显示“时间到”直到点开', async () => {
  await render();
  await open();
  await click('1分钟');
  await close();
  await advance(61 * 1000);
  expect(label()).toBe('时间到');
  await advance(5000);
  expect(playBeep).toHaveBeenCalledTimes(1);
  expect(message.warning).toHaveBeenCalledTimes(1);
  expect(message.warning).toHaveBeenCalledWith('时间到');
  await open();
  await close();
  expect(label()).toBe('计时');
  expect(message.warning).toHaveBeenCalledTimes(1);
});

test('弹窗开着时到 0 不弹文字提醒；重置后按钮恢复', async () => {
  await render();
  await open();
  await click('1分钟');
  await advance(61 * 1000);
  expect(playBeep).toHaveBeenCalledTimes(1);
  expect(message.warning).not.toHaveBeenCalled();
  await click('重置');
  await close();
  expect(label()).toBe('计时');
});
