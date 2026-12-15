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

const item = (id, kind, label, percent) => ({ id, kind, label, percent, daily: percent / 10, points: percent });

test('正在进行时可以打开，显示最好成绩和每项折算的平日成绩、积分', async () => {
  helpAPI.examActivity.mockResolvedValue({
    success: true, paperTitle: '图表练习', running: true,
    result: {
      score: 80, maxScore: 100, percent: 80, submitCount: 2, manual: false, daily: 25, points: 250, at: '2026-12-11T02:00:00Z',
      items: [item('operation:q1', 'operation', '操作题 第1题', 100), item('operation:q2', 'operation', '操作题 第2题', 100), item('objective', 'objective', '选择判断题', 50)]
    }
  });
  helpAPI.examLaunch.mockResolvedValue({ success: true, url: '#itexam' });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  expect(container.textContent).toContain('考试系统正在进行这张试卷');
  expect(container.textContent).toContain('已交卷');
  expect(container.textContent).not.toContain('老师补登');
  expect(container.querySelector('[data-testid="examsys-preview"]')).toBeNull();
  const earned = container.querySelector('[data-testid="examsys-earned"]');
  expect(earned.textContent).toContain('平日成绩 25 分');
  expect(earned.textContent).toContain('积分 250');
  expect(container.textContent).toContain('操作题 第1题10/10');
  expect(container.textContent).toContain('选择判断题5/10');
  expect(openButton().disabled).toBe(false);
  await act(async () => { openButton().click(); });
  await flush();
  expect(helpAPI.examLaunch).toHaveBeenCalledWith('l1', 'a1');
});

test('老师补登的成绩标“老师补登”，没有交卷时不显示“已交卷”', async () => {
  helpAPI.examActivity.mockResolvedValue({
    success: true, paperTitle: '图表练习', running: false,
    result: { score: 8, maxScore: 10, percent: 80, submitCount: 0, manual: true, daily: 8, points: 80, at: '2026-12-11T02:00:00Z', items: [item('operation:q1', 'operation', '操作题 第1题', 80)] }
  });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  expect(container.textContent).toContain('老师补登');
  expect(container.textContent).not.toContain('已交卷');
  expect(container.textContent).toContain('平日成绩 8 分');
});

test('交了卷但成绩没同步时提示告诉老师', async () => {
  helpAPI.examActivity.mockResolvedValue({
    success: true, paperTitle: '图表练习', running: true, result: null, preview: null,
    unsynced: { kind: 'submit', score: 70, maxScore: 100, at: '2026-12-11T02:00:00Z' }
  });
  await act(async () => root.render(<ExamsysActivity lessonId="l1" activity={activity} />));
  await flush();
  const box = container.querySelector('[data-testid="examsys-unsynced"]');
  expect(box.textContent).toContain('70/ 100 分');
  expect(box.textContent).toContain('成绩未同步，请告诉老师');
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
