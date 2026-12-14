import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClassroomTools from './ClassroomTools';

jest.mock('./classTimer', () => ({ ...jest.requireActual('./classTimer'), playBeep: jest.fn() }));

let container;
let root;
const originalStyle = window.getComputedStyle;
const originalWidth = window.innerWidth;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.localStorage.clear();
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
  window.innerWidth = originalWidth;
});

const handlers = { onSimulate: jest.fn(), onPick: jest.fn(), onGroup: jest.fn() };
const render = async (width, props = {}) => {
  window.innerWidth = width;
  await act(async () => {
    root.render(<ClassroomTools classId="c1" hasOnlineStudents {...handlers} {...props} />);
  });
};
const buttons = () => Array.from(container.querySelectorAll('button'));
const texts = () => buttons().map(b => b.textContent.replace(/\s/g, ''));
const names = () => buttons().map(b => b.getAttribute('aria-label'));
const resize = async (width) => {
  await act(async () => { window.innerWidth = width; window.dispatchEvent(new Event('resize')); });
};

test('宽屏显示文字，点击调用对应操作', async () => {
  await render(1366);
  expect(texts()).toEqual(['模拟学生', '抽问', '分组', '计时']);
  await act(async () => { buttons().slice(0, 3).forEach(b => b.click()); });
  expect(handlers.onSimulate).toHaveBeenCalled();
  expect(handlers.onPick).toHaveBeenCalled();
  expect(handlers.onGroup).toHaveBeenCalled();
});

test('窄屏只显示图标并带 aria-label，缩放窗口后切换', async () => {
  await render(1024);
  expect(texts()).toEqual(['', '', '', '']);
  expect(names()).toEqual(['模拟学生', '抽问', '分组', '计时']);
  await resize(1440);
  expect(texts()).toEqual(['模拟学生', '抽问', '分组', '计时']);
  await resize(1280);
  expect(texts()).toEqual(['', '', '', '']);
});

test('没有在线学生时抽问、分组禁用', async () => {
  await render(1024, { hasOnlineStudents: false });
  expect(buttons().map(b => b.disabled)).toEqual([false, true, true, false]);
});

test('窄屏下计时运行中仍显示剩余时间', async () => {
  await render(1024);
  await act(async () => { buttons()[3].click(); });
  const five = Array.from(document.body.querySelectorAll('.ant-modal button'))
    .find(b => b.textContent.replace(/\s/g, '') === '5分钟');
  await act(async () => { five.click(); });
  expect(texts()[3]).toBe('05:00');
  expect(names()[3]).toBe('计时 05:00');
});
