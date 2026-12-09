import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import StudentDailyScore, { gradeTone, itemTier } from './StudentDailyScore';
import { learningStatsAPI } from '../../services/api';

jest.mock('../../hooks/usePageTitle', () => () => {});
jest.mock('../../services/api', () => ({
  learningStatsAPI: { getStudentDailyScore: jest.fn(), getClassDailyScores: jest.fn() },
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  learningStatsAPI.getStudentDailyScore.mockReset();
  learningStatsAPI.getClassDailyScores.mockReset();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const data = {
  student: { id: 's1', name: '张三' },
  semester: '2026-2027-1',
  dailyScore: 25.5, grade: 'B+', isPassing: true,
  classStats: { avg: 22.3, stdDev: 4.1, count: 40 },
  typing: { score: 7.5, count: 1 },
  quiz: { score: 18, count: 2 },
  assignment: { score: 0, count: 0 },
  items: [
    { type: 'quiz', lessonTitle: '第二课', activityTitle: '课堂小测', score: 10, time: '2026-12-05T00:00:00Z' },
    { type: 'quiz', lessonTitle: '第一课', activityTitle: '', score: 8, time: '2026-12-03T00:00:00Z' },
    { type: 'typing', lessonTitle: '第一课', activityTitle: '打字热身', score: 7.5, time: '2026-12-01T00:00:00Z' },
  ],
};

test('student view shows total, grade, class comparison and score items', async () => {
  learningStatsAPI.getStudentDailyScore.mockResolvedValue({ success: true, data });
  await act(async () => root.render(<StudentDailyScore studentId="s1" hideNavigation studentView />));
  const text = container.textContent;
  expect(text).toContain('我的平日成绩');
  expect(text).toContain('2026-2027 学年第1学期');
  expect(text).toContain('25.5');
  expect(text).toContain('B+ · 良好');
  expect(text).toContain('比班级平均高 3.2 分');
  expect(text).not.toContain('标准差');
  expect(text).not.toContain('作业');
  expect(container.querySelectorAll('[data-testid="ds-item"]').length).toBe(3);
  expect(text).toContain('课堂小测');

  // 点构成里的“打字”只看打字明细
  const typing = [...container.querySelectorAll('.ds-legend-item')].find(b => b.textContent.includes('打字'));
  await act(async () => typing.click());
  expect(container.querySelectorAll('[data-testid="ds-item"]').length).toBe(1);
  expect(learningStatsAPI.getClassDailyScores).not.toHaveBeenCalled();
});

test('teacher view shows rank and std dev; load failure offers retry', async () => {
  learningStatsAPI.getStudentDailyScore.mockRejectedValueOnce(new Error('x')).mockResolvedValue({ success: true, data });
  learningStatsAPI.getClassDailyScores.mockResolvedValue({ success: true, data: { studentsScores: [
    { student: { id: 's0', name: '李四' } }, { student: { id: 's1', name: '张三' } },
  ] } });
  await act(async () => root.render(<StudentDailyScore studentId="s1" classId="c1" onGoBack={() => {}} />));
  expect(container.textContent).toContain('成绩加载失败');
  const retry = [...container.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '重试');
  await act(async () => retry.click());
  expect(container.textContent).toContain('张三 的平日成绩');
  expect(container.textContent).toContain('标准差 4.1');
  expect(container.textContent).toContain('第 2 名');
  expect(container.textContent).toContain('2 / 2');
});

test('helpers', () => {
  expect(gradeTone('A+')).toBe('good');
  expect(gradeTone('C')).toBe('mid');
  expect(gradeTone('F')).toBe('low');
  expect(itemTier(8)).toBe('good');
  expect(itemTier(6.5)).toBe('mid');
  expect(itemTier(3)).toBe('low');
});
