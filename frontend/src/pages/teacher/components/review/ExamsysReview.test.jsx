import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExamsysReview from './ExamsysReview';
import { helpAPI } from '../../../../services/api';

jest.mock('../../../../services/api', () => ({
  __esModule: true,
  helpAPI: { examReview: jest.fn() }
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
const stu = (id, name, classLabel = '2024级1班') => ({ id, name, seat: '', username: id, grade: 2024, className: classLabel.match(/级(.+)班/)[1], classLabel });

test('显示已计入的计分项和积分、未计入的原因、只做评分预览的学生', async () => {
  const onClasses = jest.fn();
  helpAPI.examReview.mockResolvedValue({
    success: true,
    activity: { title: '练习', paperKey: '7', paperTitle: '图表练习', published: false },
    recorded: [{
      student: stu('s1', '张三'), best: { score: 100, maxScore: 100, percent: 100 }, count: 2, lastAt: '2026-12-11T02:00:00Z',
      items: [{ id: 'operation:q1', kind: 'operation', label: '操作题 第1题', percent: 100, daily: 10 }], daily: 10, points: 100
    }],
    unrecorded: [{ student: stu('s2', '李四'), best: { score: 100, maxScore: 100, percent: 100 }, count: 1, lastAt: null, reason: '活动未发布：交卷时不会对应到未发布的活动' }],
    previewOnly: [{ student: stu('s3', '王五', '2024级2班'), best: { score: 60, maxScore: 100, percent: 60 }, count: 3, lastAt: null, reason: '只做了评分预览' }]
  });
  await act(async () => root.render(<ExamsysReview lessonId="l1" activityId="a1" onClassOptionsLoaded={onClasses} />));
  await flush();
  const text = container.textContent;
  expect(helpAPI.examReview).toHaveBeenCalledWith('l1', 'a1');
  expect(text).toContain('本活动未发布');
  expect(text).toContain('操作题 第1题 100% → 10 分');
  expect(text).toContain('张三');
  expect(text).toContain('活动未发布：交卷时不会对应到未发布的活动');
  expect(text).toContain('只做了评分预览（1 人）');
  expect(onClasses).toHaveBeenCalledWith(['2024级1班', '2024级2班']);
});

test('按班级筛选', async () => {
  helpAPI.examReview.mockResolvedValue({
    success: true,
    activity: { title: '练习', paperKey: '7', paperTitle: '图表练习', published: true },
    recorded: [],
    unrecorded: [],
    previewOnly: [{ student: stu('s3', '王五', '2024级2班'), best: { score: 60, maxScore: 100, percent: 60 }, count: 3, lastAt: null, reason: 'x' }]
  });
  await act(async () => root.render(<ExamsysReview lessonId="l1" activityId="a1" selectedClass="2024级1班" />));
  await flush();
  expect(container.textContent).not.toContain('王五');
  expect(container.textContent).not.toContain('本活动未发布');
});
