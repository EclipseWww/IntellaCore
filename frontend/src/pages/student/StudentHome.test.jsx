import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import StudentHome, { formatWhen, formatDuration, submissionResult } from './StudentHome';
import { courseManagementAPI, typingAPI, classAPI } from '../../services/api';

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
  expect(rows()[0].textContent).toContain('今天 10:05');
  expect(rows()[1].textContent).toContain('昨天');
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
