import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import QuizResult from './QuizResult';

jest.mock('../../shared/MarkdownRenderer', () => ({ __esModule: true, default: ({ content }) => <span>{content}</span> }));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const quiz = {
  settings: { showAnswerAfterSubmit: true, showScoreAfterSubmit: true },
  questions: [
    { originalQuestionId: 'q1', type: 'SINGLE_CHOICE', content: '1+1=?', explanation: '基本加法', options: [{ _id: 'a', content: '2', isCorrect: true }, { _id: 'b', content: '3', isCorrect: false }] },
    { originalQuestionId: 'q2', type: 'TRUE_FALSE', content: '地球是平的', options: [{ _id: 'c', content: '正确', isCorrect: false }, { _id: 'd', content: '错误', isCorrect: true }] },
  ],
};
const submission = {
  score: 5,
  submitTime: '2026-12-09T08:00:00Z',
  answers: [
    { questionId: 'q1', selectedOption: 'a', isCorrect: true },
    { questionId: 'q2', selectedOption: 'c', isCorrect: false },
  ],
};

test('shows score summary, answer sheet, correct/wrong marks and explanations', async () => {
  await act(async () => root.render(<QuizResult submission={submission} quiz={quiz} />));
  expect(container.textContent).toContain('答对 1');
  expect(container.textContent).toContain('答错 1');
  expect(container.querySelectorAll('.qr-sheet-cell.is-correct')).toHaveLength(1);
  expect(container.querySelectorAll('.qr-sheet-cell.is-wrong')).toHaveLength(1);
  expect(container.querySelectorAll('.qr-option.is-wrong')).toHaveLength(1);
  expect(container.querySelectorAll('.qr-option.is-correct')).toHaveLength(2);
  expect(container.textContent).toContain('基本加法');
  expect(container.textContent).not.toMatch(/[✓✗]/);
});

test('wrong-only filter hides correctly answered questions', async () => {
  await act(async () => root.render(<QuizResult submission={submission} quiz={quiz} />));
  const wrongOnly = [...container.querySelectorAll('.ant-segmented-item-input')][1];
  await act(async () => Simulate.change(wrongOnly, { target: { checked: true } }));
  await act(async () => Simulate.click(wrongOnly));
  const sections = container.querySelectorAll('.qr-question');
  expect(sections.length).toBe(1);
  expect(sections[0].textContent).toContain('地球是平的');
});

test('without answers only the student choice is marked and no correct answer is revealed', async () => {
  await act(async () => root.render(<QuizResult submission={submission} quiz={quiz} settings={{ showAnswerAfterSubmit: false, showScoreAfterSubmit: true }} />));
  expect(container.querySelectorAll('.qr-option.is-correct')).toHaveLength(0);
  expect(container.querySelectorAll('.qr-option.is-picked')).toHaveLength(2);
  expect(container.textContent).not.toContain('基本加法');
});

test('hidden score shows only the submitted state', async () => {
  await act(async () => root.render(<QuizResult submission={submission} quiz={quiz} settings={{ showAnswerAfterSubmit: false, showScoreAfterSubmit: false }} />));
  expect(container.textContent).toContain('成绩暂未公布');
  expect(container.querySelector('.qr-question')).toBeNull();
});

describe('QuizHistory', () => {
  // eslint-disable-next-line global-require
  const QuizHistory = require('./QuizHistory').default;
  const subs = [4, 2, 5, 3].map((score, i) => ({ _id: `s${i}`, attemptNumber: 4 - i, score, startTime: '2026-12-09T08:00:00Z', submitTime: '2026-12-09T08:03:20Z' }));

  test('shows score bars, the best attempt and collapses long lists', async () => {
    const onView = jest.fn();
    await act(async () => root.render(<QuizHistory submissions={subs} totalCount={5} showScore onView={onView} />));
    expect(container.textContent).toContain('最佳 5/5');
    expect(container.querySelectorAll('.quiz-history-item')).toHaveLength(3);
    expect(container.textContent).toContain('用时 3 分 20 秒');
    await act(async () => Simulate.click(container.querySelector('.quiz-history-more')));
    expect(container.querySelectorAll('.quiz-history-item')).toHaveLength(4);
    await act(async () => Simulate.click(container.querySelector('.quiz-history-view')));
    expect(onView).toHaveBeenCalledWith(subs[0]);
  });

  test('hides scores when they are not published', async () => {
    await act(async () => root.render(<QuizHistory submissions={subs} totalCount={5} showScore={false} onView={() => {}} />));
    expect(container.textContent).toContain('分数未公布');
    expect(container.textContent).not.toContain('最佳');
  });
});
