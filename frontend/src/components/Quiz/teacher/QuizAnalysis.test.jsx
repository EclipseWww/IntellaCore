import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import QuizAnalysis, { accuracyTier, formatDuration } from './QuizAnalysis';
import { quizAPI, classAPI } from '../../../services/api';

jest.mock('react-markdown', () => ({ __esModule: true, default: ({ children }) => <span>{children}</span> }));
jest.mock('../../Quiz/student/QuizResult', () => ({ __esModule: true, default: () => null }));
jest.mock('recharts', () => {
  const Stub = ({ children }) => <div>{children}</div>;
  return { BarChart: Stub, Bar: Stub, XAxis: Stub, YAxis: Stub, CartesianGrid: Stub, Tooltip: Stub, ResponsiveContainer: Stub, Cell: Stub };
});
jest.mock('../../../hooks/usePageTitle', () => () => {});
jest.mock('../../../services/api', () => ({
  quizAPI: {
    quizzes: { getList: jest.fn(), getById: jest.fn() },
    analytics: { getQuizAnalytics: jest.fn() },
    submissions: { delete: jest.fn(), exportToExcel: jest.fn(), getById: jest.fn() },
  },
  classAPI: { getTeacherClasses: jest.fn() },
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  // jsdom 的选择器引擎处理 antd 样式会抛错，下拉定位只需要空样式
  jest.spyOn(window, 'getComputedStyle').mockImplementation(() => new Proxy({}, {
    get: (_t, key) => (key === 'getPropertyValue' ? () => '' : ''),
  }));
  quizAPI.quizzes.getList.mockResolvedValue({ data: [{ _id: 'q1', title: '第一单元测验', status: 'PUBLISHED' }] });
  classAPI.getTeacherClasses.mockResolvedValue({ data: [] });
  quizAPI.analytics.getQuizAnalytics.mockReset();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); document.body.innerHTML = ''; jest.restoreAllMocks(); });

const selectQuiz = async () => {
  const selector = container.querySelector('.qa-quiz-select .ant-select-selector');
  await act(async () => {
    selector.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  });
  const option = document.querySelector('.ant-select-item-option');
  await act(async () => { option.click(); });
};

const clickText = async (text) => {
  const el = [...document.querySelectorAll('.ant-tabs-tab, .ant-segmented-item')].find(n => n.textContent.includes(text));
  await act(async () => { el.click(); });
};

test('a quiz without submissions shows an empty state, not an error', async () => {
  quizAPI.analytics.getQuizAnalytics.mockResolvedValue({ success: true, data: { empty: true, analytics: null, submissions: [] } });
  await act(async () => root.render(<QuizAnalysis />));
  await selectQuiz();
  expect(container.textContent).toContain('还没有学生提交');
  expect(container.textContent).not.toContain('失败');
});

const question = (id, content, total, correct) => ({ questionId: id, totalAttempts: total, correctAttempts: correct, optionDistribution: { [`${id}a`]: correct, [`${id}b`]: total - correct } });
const detail = (id, content) => ({ content, type: 'SINGLE_CHOICE', options: [{ _id: `${id}a`, content: '对', isCorrect: true }, { _id: `${id}b`, content: '错', isCorrect: false }] });
const sub = (id, sid, score) => ({ id, student: { id: sid, name: sid }, score, attemptNumber: 1, startTime: '2026-12-01T08:00:00Z', submitTime: '2026-12-01T08:02:30Z' });

test('shows students and attempts separately and sorts questions by accuracy', async () => {
  quizAPI.analytics.getQuizAnalytics.mockResolvedValue({ success: true, data: {
    analytics: { questionAnalytics: [question('x', '题甲', 3, 3), question('y', '题乙', 3, 1), question('z', '题丙', 3, 2)] },
    stats: { scoreDistribution: {}, durationDistribution: {} },
    questionDetails: { x: detail('x', '题甲'), y: detail('y', '题乙'), z: detail('z', '题丙') },
    studentCount: 2,
    submissions: [sub('s1', '张三', 3), sub('s2', '张三', 2), sub('s3', '李四', 1)],
  } });
  await act(async () => root.render(<QuizAnalysis />));
  await selectQuiz();
  expect(container.textContent).toContain('作答学生2人');
  expect(container.textContent).toContain('共 3 人次');
  expect(container.textContent).toContain('2分30秒');

  await clickText('题目分析');
  const order = () => [...container.querySelectorAll('[data-testid="qa-question"] .qa-question-no')].map(n => n.textContent);
  expect(order()).toEqual(['第 1 题', '第 2 题', '第 3 题']);
  expect(container.textContent).toContain('3 人次作答');

  await clickText('正确率从低到高');
  expect(order()).toEqual(['第 2 题', '第 3 题', '第 1 题']);
  await clickText('正确率从高到低');
  expect(order()).toEqual(['第 1 题', '第 3 题', '第 2 题']);
});

test('helpers', () => {
  expect(formatDuration(45)).toBe('45秒');
  expect(formatDuration(150)).toBe('2分30秒');
  expect(formatDuration(120)).toBe('2分');
  expect(accuracyTier(85)).toBe('good');
  expect(accuracyTier(60)).toBe('mid');
  expect(accuracyTier(10)).toBe('low');
});
