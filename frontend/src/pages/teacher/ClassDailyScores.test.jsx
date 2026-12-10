import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClassDailyScores from './ClassDailyScores';
import { learningStatsAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  learningStatsAPI: { getClassDailyScores: jest.fn(), getClassLearningStats: jest.fn() },
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  learningStatsAPI.getClassDailyScores.mockReset();
  learningStatsAPI.getClassLearningStats.mockReset();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const score = (id, name, total, grade, rank, quiz, typing) => ({
  student: { id, name, username: `u${id}` }, dailyScore: total, grade, rank, isPassing: grade !== 'F',
  quiz: { score: quiz, count: quiz ? 2 : 0 }, typing: { score: typing, count: typing ? 1 : 0 },
  assignment: { score: 0, count: 0 }, python: { score: 0, count: 0 }, flowchart: { score: 0, count: 0 },
  fillblank: { score: 0, count: 0 }, spreadsheet: { score: 0, count: 0 },
});

test('one table merges daily scores and typing speed; row opens the student', async () => {
  learningStatsAPI.getClassDailyScores.mockResolvedValue({ success: true, data: {
    classStats: { totalStudents: 2, avgScore: 20, stdDev: 5, passingCount: 1, grades: { A: 1, F: 1 } },
    studentsScores: [score('s1', '张三', 25, 'A', 1, 18, 7), score('s2', '李四', 15, 'F', 2, 8, 0)],
  } });
  learningStatsAPI.getClassLearningStats.mockResolvedValue({ success: true, data: [
    { student: { id: 's1' }, typing: { totalRecords: 3, averageSpeed: 42, averageAccuracy: 98, totalPassedCount: 2 } },
    { student: { id: 's2' }, typing: { totalRecords: 0, averageSpeed: 0, averageAccuracy: 0, totalPassedCount: 0 } },
  ] });
  const onViewStudent = jest.fn();
  await act(async () => root.render(<ClassDailyScores classId="c1" semester="2026-2027-1" onViewStudent={onViewStudent} />));

  expect(learningStatsAPI.getClassLearningStats).toHaveBeenCalledWith('c1', { semester: '2026-2027-1' });
  const head = container.querySelector('thead').textContent;
  expect(head).toContain('测验');
  expect(head).toContain('打字');
  expect(head).not.toContain('Python');
  const text = container.textContent;
  expect(text).toContain('张三');
  expect(text).toContain('42');
  expect(text).toContain('1 / 2 人');

  const row = [...container.querySelectorAll('tbody tr')].find(tr => tr.textContent.includes('李四'));
  await act(async () => row.click());
  expect(onViewStudent).toHaveBeenCalledWith('s2');
});

test('class without students shows an empty state', async () => {
  learningStatsAPI.getClassDailyScores.mockRejectedValue({ response: { status: 404 } });
  learningStatsAPI.getClassLearningStats.mockRejectedValue({ response: { status: 404 } });
  await act(async () => root.render(<ClassDailyScores classId="c1" />));
  expect(container.textContent).toContain('班级还没有学生');
});
