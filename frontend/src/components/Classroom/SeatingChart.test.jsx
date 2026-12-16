import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SeatingChart from './SeatingChart';

jest.mock('../../services/api', () => ({
  __esModule: true,
  default: {},
  classAPI: { getClassDetails: jest.fn(() => Promise.resolve({ data: {} })) },
  classroomLayoutAPI: { getLayouts: jest.fn(() => Promise.resolve([])) }
}));
jest.mock('../../services/achievementService', () => ({ addStudentPoints: jest.fn() }));

const students = [
  { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineToday: true, isOnlineNow: true },
  { _id: 'b', name: '李四', seatNumber: 'B1', isOnlineToday: true, isOnlineNow: true }
];

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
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
});

const seat = (n) => container.querySelector(`[data-seat="${n}"]`);

test('传入 highlightStudentId 时只高亮该学生的座位', async () => {
  await act(async () => root.render(<SeatingChart students={students} highlightStudentId="b" />));
  expect(seat('B1').classList.contains('seat-pick-highlight')).toBe(true);
  expect(seat('A1').classList.contains('seat-pick-highlight')).toBe(false);
});

test('不传 highlightStudentId 时没有高亮', async () => {
  await act(async () => root.render(<SeatingChart students={students} />));
  expect(container.querySelectorAll('.seat-pick-highlight')).toHaveLength(0);
});

test('传入 groupBySeat 时座位显示组号标签', async () => {
  await act(async () => root.render(<SeatingChart students={students} groupBySeat={{ a: 1, b: 3 }} />));
  expect(seat('A1').querySelector('[data-group-tag]').textContent).toBe('1组');
  expect(seat('B1').querySelector('[data-group-tag]').textContent).toBe('3组');
});

test('不传 groupBySeat 时没有组号标签', async () => {
  await act(async () => root.render(<SeatingChart students={students} />));
  expect(container.querySelectorAll('[data-group-tag]')).toHaveLength(0);
});

test('组号标签与抽问高亮可同时存在', async () => {
  await act(async () => root.render(<SeatingChart students={students} groupBySeat={{ b: 2 }} highlightStudentId="b" />));
  expect(seat('B1').classList.contains('seat-pick-highlight')).toBe(true);
  expect(seat('B1').querySelector('[data-group-tag]').textContent).toBe('2组');
  expect(seat('A1').querySelector('[data-group-tag]')).toBeNull();
});
