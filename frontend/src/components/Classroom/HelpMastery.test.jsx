import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpMastery from './HelpMastery';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { settingsList: jest.fn(), mastery: jest.fn() }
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

test('按试卷显示评分点通过率和每位学生未掌握的评分点', async () => {
  helpAPI.settingsList.mockResolvedValue({ success: true, classes: [{ _id: 'c1', type: 'admin', grade: 2024, name: 1, isInClass: true }] });
  helpAPI.mastery.mockResolvedValue({
    success: true,
    papers: ['图表练习', 'Excel 练习'],
    paper: '图表练习',
    points: [{ point: '插入图表', passed: 1, tried: 3, rate: 33 }, { point: '合并居中', passed: 2, tried: 2, rate: 100 }],
    students: [
      { id: 's1', name: '李同学', seat: 'A1', passed: ['合并居中'], lost: ['插入图表'], asked: [{ tag: '图表', count: 2 }] },
      { id: 's2', name: '王同学', seat: 'A2', passed: [], lost: [], asked: [] }
    ]
  });
  await act(async () => root.render(<HelpMastery />));
  await flush(); await flush();
  expect(helpAPI.mastery).toHaveBeenCalledWith('c1', '');
  const text = container.textContent;
  expect(text).toContain('评分点通过率');
  expect(text).toContain('插入图表');
  expect(text).toContain('1/3');
  expect(text).toContain('1 / 2');
  expect(text).toContain('图表 ×2');
  expect(text).toContain('未评分');
});

test('没有评分记录时提示', async () => {
  helpAPI.settingsList.mockResolvedValue({ success: true, classes: [{ _id: 'c1', type: 'admin', grade: 2024, name: 1 }] });
  helpAPI.mastery.mockResolvedValue({ success: true, papers: [], paper: '', points: [], students: [] });
  await act(async () => root.render(<HelpMastery />));
  await flush(); await flush();
  expect(container.textContent).toContain('还没有考试系统评分记录');
});
