import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RandomPickModal from './RandomPickModal';

const students = [
  { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineToday: true },
  { _id: 'b', name: '李四', seatNumber: 'A2', isOnlineToday: false },
  { _id: 'c', name: '王五', seatNumber: 'B1', isOnlineToday: true }
];

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  window.getComputedStyle = originalStyle;
  await act(async () => root.unmount());
  container.remove();
  jest.useRealTimers();
  jest.clearAllMocks();
});

const findButton = (text) => Array.from(document.body.querySelectorAll('button'))
  .find(b => b.textContent.replace(/\s/g, '').includes(text));

test('点“抽一个”滚动约 1 秒后显示被抽中的姓名和座位号', async () => {
  const onPicked = jest.fn();
  await act(async () => {
    root.render(<RandomPickModal open students={students} pickedIds={['a']} onPicked={onPicked} onClose={() => {}} />);
  });
  expect(document.body.textContent).toContain('已抽 1/2');
  await act(async () => { findButton('抽一个').click(); });
  expect(document.body.querySelector('[data-testid="random-pick-rolling"]')).not.toBeNull();
  expect(onPicked).not.toHaveBeenCalled();
  await act(async () => { jest.advanceTimersByTime(1100); });
  expect(document.body.querySelector('[data-testid="random-pick-rolling"]')).toBeNull();
  expect(document.body.querySelector('[data-testid="random-pick-name"]').textContent).toBe('王五');
  expect(document.body.textContent).toContain('B1');
  expect(onPicked).toHaveBeenCalledWith(expect.objectContaining({ _id: 'c' }));
});

test('减少动态效果时直接出结果', async () => {
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: true, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  const onPicked = jest.fn();
  await act(async () => {
    root.render(<RandomPickModal open students={students} pickedIds={['c']} onPicked={onPicked} onClose={() => {}} />);
  });
  await act(async () => { findButton('抽一个').click(); });
  expect(document.body.querySelector('[data-testid="random-pick-name"]').textContent).toBe('张三');
  expect(onPicked).toHaveBeenCalledTimes(1);
});

test('全部抽过时显示提示，“抽一个”不可用，可重新开始', async () => {
  const onReset = jest.fn();
  await act(async () => {
    root.render(<RandomPickModal open students={students} pickedIds={['a', 'c']} onReset={onReset} onClose={() => {}} />);
  });
  expect(document.body.querySelector('[data-testid="random-pick-done"]').textContent).toBe('都抽过了');
  expect(document.body.textContent).toContain('已抽 2/2');
  expect(findButton('抽一个').disabled).toBe(true);
  await act(async () => { findButton('重新开始').click(); });
  expect(onReset).toHaveBeenCalledTimes(1);
});
