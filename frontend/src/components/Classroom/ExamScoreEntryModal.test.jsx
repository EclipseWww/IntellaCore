import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExamScoreEntryModal from './ExamScoreEntryModal';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { examManual: jest.fn(), saveExamManual: jest.fn(), deleteExamManual: jest.fn() }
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
  document.body.innerHTML = '';
  jest.clearAllMocks();
});
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

const form = {
  success: true,
  student: { id: 's1', name: '张三', seat: '12' },
  activity: { title: '练习', paperTitle: '图表练习' },
  items: [
    { id: 'operation:q1', kind: 'operation', key: 'q1', label: '操作题 第1题', maxScore: 30, auto: null },
    { id: 'objective', kind: 'objective', key: '', label: '选择判断题', maxScore: 20, auto: 50 }
  ],
  autoCount: 0,
  manual: null,
  suggestion: { score: 39, maxScore: 50, at: '2026-12-11T02:00:00Z', parts: [
    { kind: 'operation', key: 'q1', label: '操作题 第1题', score: 24, maxScore: 30 },
    { kind: 'objective', key: '', label: '选择判断题', score: 15, maxScore: 20 }
  ] },
  points: 0
};

test('带入考试系统成绩后按每项折算平日成绩和积分，保存提交每项得分', async () => {
  helpAPI.examManual.mockResolvedValue(form);
  helpAPI.saveExamManual.mockResolvedValue({ ...form, manual: { parts: [] } });
  const onSaved = jest.fn();
  const onClose = jest.fn();
  await act(async () => root.render(
    <ExamScoreEntryModal open lessonId="L" activityId="A" studentId="s1" classId="C" onSaved={onSaved} onClose={onClose} />
  ));
  await flush();
  expect(helpAPI.examManual).toHaveBeenCalledWith('L', 'A', 's1', 'C');
  const text = () => document.body.textContent;
  expect(text()).toContain('12 张三');
  expect(text()).toContain('5 分'); // 选择判断题交卷已得 50% → 5 分

  const bring = [...document.querySelectorAll('button')].find(b => b.textContent.includes('带入考试系统成绩'));
  await act(async () => bring.click());
  expect(text()).toContain('8 / 10');   // 24/30
  expect(text()).toContain('80 / 100');
  expect(text()).toContain('7.5 / 10'); // 15/20
  expect(text()).toContain('155');      // 合计积分 80 + 75

  const save = [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '保存');
  await act(async () => save.click());
  await flush();
  expect(helpAPI.saveExamManual).toHaveBeenCalledWith('L', 'A', 's1', {
    classId: 'C',
    parts: [
      { kind: 'operation', key: 'q1', label: '操作题 第1题', score: 24, maxScore: 30 },
      { kind: 'objective', key: '', label: '选择判断题', score: 15, maxScore: 20 }
    ]
  });
  expect(onSaved).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});
