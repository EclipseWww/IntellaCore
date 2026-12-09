import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import StudentHome, { formatWhen, formatDuration, submissionResult, toHistorySubmission, dayLabel, accuracyTier, submissionSummary } from './StudentHome';
import { isManualGrade } from '../../utils/submissionGrading';
import { courseManagementAPI, typingAPI, classAPI } from '../../services/api';

jest.mock('react-syntax-highlighter', () => ({ Light: Object.assign(({ children }) => <pre>{children}</pre>, { registerLanguage() {} }) }));
jest.mock('react-syntax-highlighter/dist/esm/languages/hljs/python', () => ({}));
jest.mock('react-syntax-highlighter/dist/esm/styles/hljs', () => ({ docco: {} }));
jest.mock('../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  courseManagementAPI: { getStudentSubmissions: jest.fn(), getStudentCourseDetails: jest.fn() },
  typingAPI: { getRecords: jest.fn(), getStats: jest.fn() },
  classAPI: { getUserClassSettings: jest.fn() },
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  localStorage.setItem('user', JSON.stringify({ id: 'u1' }));
  jest.clearAllMocks();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); localStorage.clear(); });

const now = new Date();
const daysAgo = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 10, 5).toISOString();

const setup = ({ submissions = [], records = [], failSubmissions = false } = {}) => {
  classAPI.getUserClassSettings.mockResolvedValue({ currentCourse: 'c1' });
  courseManagementAPI.getStudentCourseDetails.mockResolvedValue({
    success: true,
    data: {
      course: { _id: 'c1', title: '信息技术' },
      units: [{ _id: 'u1', title: '第一单元', lessons: [{ _id: 'l1', title: '认识网络' }] }],
      currentLessonId: 'l1', currentUnitId: 'u1',
    },
  });
  if (failSubmissions) courseManagementAPI.getStudentSubmissions.mockRejectedValueOnce(new Error('x'));
  courseManagementAPI.getStudentSubmissions.mockResolvedValue({ success: true, data: submissions });
  typingAPI.getRecords.mockResolvedValue(records);
  typingAPI.getStats.mockResolvedValue({
    totalCount: records.length, totalPracticeTime: 3900,
    averages: { avgSpeed: 42.4, avgAccuracy: 96.2 },
    bestRecord: records[0] ? { speed: 60, accuracy: 98, startTime: records[0].startTime } : null,
  });
};

const render = async () => {
  await act(async () => root.render(<MemoryRouter><StudentHome onViewDetail={() => {}} onOpenTyping={() => {}} /></MemoryRouter>));
};

test('formatters', () => {
  const ref = new Date(2026, 11, 9, 15, 0);
  expect(formatWhen(new Date(2026, 11, 9, 8, 3), ref)).toBe('今天 08:03');
  expect(formatWhen(new Date(2026, 11, 8, 23, 59), ref)).toBe('昨天 23:59');
  expect(formatWhen(new Date(2026, 2, 3), ref)).toBe('3月3日');
  expect(formatWhen(new Date(2025, 11, 3), ref)).toBe('2025年12月3日');
  expect(formatWhen('not a date', ref)).toBe('');
  expect(formatDuration(3900)).toEqual({ value: '1.1', unit: '小时' });
  expect(formatDuration(125)).toEqual({ value: '2', unit: '分钟' });
  expect(submissionResult({ score: 0 })).toEqual({ score: 0 });
  expect(submissionResult({ status: 'graded' })).toEqual({ text: '已完成' });
  expect(submissionResult({ status: 'weird' })).toEqual({ text: '已提交' });
});

test('shows compact course row, newest submissions first and collapses long lists', async () => {
  const submissions = Array.from({ length: 10 }, (_, i) => ({
    id: `s${i}`, type: 'quiz', title: `测验${i}`, lessonName: '认识网络', status: 'submitted',
    score: i === 9 ? 8 : undefined, submitTime: daysAgo(i),
  }));
  setup({ submissions });
  await render();
  const text = container.textContent;
  expect(text).toContain('认识网络');
  expect(text).toContain('信息技术');
  expect(text).toContain('第一单元');
  expect(text).toContain('继续学习');
  const rows = () => container.querySelectorAll('[data-testid="sh-submission"]');
  expect(rows().length).toBe(8);
  expect(rows()[0].textContent).toContain('测验0');
  expect(rows()[0].textContent).toContain('10:05');
  const days = [...container.querySelectorAll('.sh-day-label')].map(d => d.textContent);
  expect(days.slice(0, 2)).toEqual(['今天', '昨天']);
  const more = [...container.querySelectorAll('.sh-more')][0];
  expect(more.textContent).toBe('显示全部 10 条');
  await act(async () => more.click());
  expect(rows().length).toBe(10);
  expect(rows()[9].textContent).toContain('8分');
});

test('typing panel shows stats, chart and last five sessions; empty and retry states', async () => {
  const records = Array.from({ length: 7 }, (_, i) => ({
    _id: `t${i}`, startTime: daysAgo(i), speed: 40 + i, accuracy: 95, targetSpeed: 42, targetAccuracy: 90, isPassed: 40 + i >= 42,
  }));
  setup({ records, failSubmissions: true });
  await render();
  const text = container.textContent;
  expect(text).toContain('最快速度');
  expect(text).toContain('60');
  expect(text).toContain('1.1小时');
  expect(container.querySelector('[data-testid="sh-speed-chart"]')).not.toBeNull();
  const rows = container.querySelectorAll('[data-testid="sh-typing-row"]');
  expect(rows.length).toBe(5);
  expect(rows[0].querySelector('.is-below')).not.toBeNull();
  expect(rows[2].textContent).toContain('达标');

  // 提交记录加载失败：显示重试，重试后恢复
  expect(text).toContain('加载失败');
  const retry = [...container.querySelectorAll('button')].find(b => b.textContent === '重试');
  await act(async () => retry.click());
  expect(container.textContent).toContain('暂无提交记录');
});

test('no typing records shows a single empty state', async () => {
  setup();
  await render();
  expect(container.textContent.match(/暂无打字记录/g).length).toBe(1);
  expect(container.querySelector('[data-testid="sh-speed-chart"]')).toBeNull();
});

test('toHistorySubmission keeps teacher and automatic grades apart', () => {
  const manual = toHistorySubmission({ id: 'a', teacherScore: 90, teacherFeedback: '好', gradeSource: 'manual' });
  expect(manual.grade).toEqual({ score: 90, feedback: '好', source: 'manual' });
  expect(isManualGrade(manual)).toBe(true);
  expect(isManualGrade(toHistorySubmission({ id: 'b', teacherScore: 80, gradeSource: 'automatic' }))).toBe(false);
  expect(toHistorySubmission({ id: 'c', aiGrade: { score: 7 } }).grade).toBeUndefined();
});

test('clicking a file assignment opens the detail modal with activity, file, score and comment', async () => {
  setup({ submissions: [{
    id: 's1', type: 'assignment', title: '网络拓扑图', courseName: '信息科技', lessonName: '第 2 课', status: 'graded',
    score: 95, feedback: '结构清楚', gradeSource: 'manual', submitTime: daysAgo(0),
    content: { file: { originalName: 'topo.pptx', path: 'uploads/assignments/x.pptx', size: 204800 } },
  }] });
  await render();
  await act(async () => container.querySelector('[data-testid="sh-submission"]').click());
  const modal = document.querySelector('.assignment-feedback-modal');
  expect(modal).not.toBeNull();
  const text = modal.textContent;
  expect(text).toContain('作业得分详情');
  expect(text).toContain('网络拓扑图');
  expect(text).toContain('信息科技 · 第 2 课');
  expect(text).toContain('topo.pptx');
  expect(text).toContain('200 KB');
  expect(text).toContain('95');
  expect(text).toContain('老师评语');
  expect(text).toContain('结构清楚');
  expect(text).not.toContain('AI 评分');
});

test('day labels, accuracy tiers and summary', () => {
  const ref = new Date(2026, 11, 9, 15, 0);
  expect(dayLabel(new Date(2026, 11, 9, 8), ref)).toBe('今天');
  expect(dayLabel(new Date(2026, 11, 8, 8), ref)).toBe('昨天');
  expect(dayLabel(new Date(2026, 11, 6, 8), ref)).toBe('12月6日 周日');
  expect(dayLabel(new Date(2025, 11, 6), ref)).toBe('2025年12月6日');
  expect([accuracyTier(80), accuracyTier(79), accuracyTier(59)]).toEqual(['good', 'fine', 'low']);
  expect(submissionResult({ accuracy: 75, score: 6 })).toEqual({ accuracy: 75 });
  expect(submissionResult({ scoreHidden: true, score: 6 })).toEqual({ text: '已提交' });
  const sum = submissionSummary([
    { submittedAt: new Date(2026, 11, 9), accuracy: 90 },
    { submittedAt: new Date(2026, 11, 3), accuracy: 70 },
    { submittedAt: new Date(2026, 11, 1), score: 8 },
    { submittedAt: new Date(2026, 11, 9), status: 'submitted' },
  ], ref);
  expect(sum).toEqual({ recent: 3, avgAccuracy: 80, graded: 3 });
});

test('quizzes show correct rate ring; hidden scores show 已提交; type chips filter rows', async () => {
  setup({ submissions: [
    { id: 'q1', type: 'quiz', title: '课堂小测', status: 'submitted', score: 6, accuracy: 75, correctCount: 3, questionCount: 4, submitTime: daysAgo(0) },
    { id: 'q2', type: 'quiz', title: '隐藏分数', status: 'submitted', scoreHidden: true, submitTime: daysAgo(0) },
    { id: 'p1', type: 'python', title: '计算平均分', status: 'graded', score: 10, submitTime: daysAgo(1) },
  ] });
  await render();
  const rows = () => [...container.querySelectorAll('[data-testid="sh-submission"]')];
  expect(rows()[0].querySelector('.sh-ring.is-fine').textContent).toBe('75%');
  expect(rows()[0].textContent).toContain('答对 3/4 题');
  expect(rows()[0].textContent).not.toContain('6分');
  expect(rows()[1].textContent).toContain('已提交');
  expect(rows()[2].textContent).toContain('10分');
  expect(rows()[0].querySelector('.sh-row-icon').className).toContain('is-answer');
  expect(rows()[2].querySelector('.sh-row-icon').className).toContain('is-code');
  expect(container.textContent).toContain('测验平均正确率');
  const chips = [...container.querySelectorAll('.sh-chip')].map(c => c.textContent);
  expect(chips).toEqual(['全部', '测验', 'Python']);
  await act(async () => container.querySelectorAll('.sh-chip')[2].click());
  expect(rows().length).toBe(1);
  expect(rows()[0].textContent).toContain('计算平均分');
});
