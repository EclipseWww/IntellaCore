import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SessionSummary from './SessionSummary';
import { scheduleAPI } from '../../services/scheduleAPI';

jest.mock('../../services/scheduleAPI', () => ({
  __esModule: true,
  scheduleAPI: { getSessionSummary: jest.fn() }
}));

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  global.ResizeObserver = global.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  window.getComputedStyle = originalStyle;
  await act(async () => root.unmount());
  container.remove();
  jest.clearAllMocks();
});
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

const base = {
  attendance: { present: 28, late: 1, absent: 2, leave: 1, taken: true },
  help: { requests: 7, solved: 5, topSkills: [{ skill: '循环', count: 3 }, { skill: '列表', count: 2 }] },
  points: { total: 120, students: 9 }
};

test('显示出勤、举手、积分和各活动完成进度，展开后看到未完成名单', async () => {
  scheduleAPI.getSessionSummary.mockResolvedValue({ success: true, data: {
    ...base,
    lesson: { id: 'l1', title: '第 3 课 循环结构' },
    activities: [
      { id: 'a1', title: '课堂练习', type: 'python', completed: 30, total: 32, missing: [{ _id: 's1', name: '张三', seatNumber: 'A3' }, { _id: 's2', name: '李四', seatNumber: '' }] },
      { id: 'a2', title: '课前阅读', type: 'reading', completed: 32, total: 32, missing: [] }
    ]
  } });
  await act(async () => { root.render(<SessionSummary sessionId="ss1" />); });
  await flush();
  expect(scheduleAPI.getSessionSummary).toHaveBeenCalledWith('ss1');
  const text = container.textContent;
  expect(text).toContain('29/ 32');
  expect(text).toContain('7');
  expect(text).toContain('循环 · 3');
  expect(text).toContain('120');
  expect(text).toContain('第 3 课 循环结构');
  expect(text).toContain('截至现在');
  expect(text).toContain('已完成 30/32');
  expect(text).toContain('已完成 32/32');
  expect(container.querySelectorAll('.ant-progress').length).toBe(2);
  expect(text).not.toContain('张三');

  const header = container.querySelectorAll('.ant-collapse-header')[0];
  await act(async () => { header.click(); });
  await flush();
  const missing = container.querySelector('[data-testid="missing-a1"]');
  expect(missing.textContent).toContain('A3 张三');
  expect(missing.textContent).toContain('李四');
});

test('没有指定课时时显示“未指定课时”', async () => {
  scheduleAPI.getSessionSummary.mockResolvedValue({ success: true, data: { ...base, lesson: null, activities: [] } });
  await act(async () => { root.render(<SessionSummary sessionId="ss2" />); });
  await flush();
  expect(container.textContent).toContain('未指定课时');
  expect(container.querySelector('.ant-collapse')).toBeNull();
});
