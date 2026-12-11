import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExamsysActivity from './ExamsysActivity';
import { helpAPI } from '../../../../services/api';

jest.mock('../../../../services/api', () => ({
  __esModule: true,
  helpAPI: { examActivity: jest.fn(), examLaunch: jest.fn() }
}));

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
  jest.clearAllMocks();
});
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const openButton = () => [...container.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '打开考试系统');
const activity = { _id: 'a1', type: 'examsys', examsysSettings: { paperKey: 'e7', paperTitle: '图表练习' } };

test('老师没开始这张试卷时不能打开', async () => {
  helpAPI.examActivity.mockResolvedValue({ success: true, paperTitle: '图表练习', running: false, result: null });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  expect(container.textContent).toContain('等待老师开始');
  expect(openButton().disabled).toBe(true);
});

test('正在进行时可以打开，显示最好成绩和各题型得分', async () => {
  helpAPI.examActivity.mockResolvedValue({
    success: true, paperTitle: '图表练习', running: true,
    result: { score: 80, maxScore: 100, percent: 80, count: 2, parts: [{ kind: 'operation', key: 'q1', label: '操作题 第1题', score: 30, maxScore: 30 }, { kind: 'operation', key: 'q2', label: '操作题 第2题', score: 30, maxScore: 30 }, { kind: 'objective', score: 20, maxScore: 40 }] }
  });
  helpAPI.examLaunch.mockResolvedValue({ success: true, url: '#itexam' });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  expect(container.textContent).toContain('考试系统正在进行这张试卷');
  expect(container.textContent).toContain('已交卷');
  expect(container.querySelector('[data-testid="examsys-preview"]')).toBeNull();
  expect(container.textContent).toContain('操作题 第1题30/30');
  expect(container.textContent).toContain('操作题 第2题30/30');
  expect(container.textContent).toContain('选择判断题20/40');
  expect(openButton().disabled).toBe(false);
  await act(async () => { openButton().click(); });
  await flush();
  expect(helpAPI.examLaunch).toHaveBeenCalledWith('l1', 'a1');
});

test('只评分没交卷时显示评分成绩并标明未交卷', async () => {
  helpAPI.examActivity.mockResolvedValue({
    success: true, paperTitle: '图表练习', running: true, result: null,
    preview: { score: 45, maxScore: 100, at: '2026-12-11T02:00:00Z' }
  });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  const preview = container.querySelector('[data-testid="examsys-preview"]');
  expect(preview.textContent).toContain('45/ 100 分');
  expect(preview.textContent).toContain('已评分，未交卷');
  expect(container.textContent).not.toContain('已交卷');
});
