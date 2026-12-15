import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { message } from 'antd';
import Quiz from './Quiz';
import { quizAPI } from '../../../services/api';

jest.mock('react-markdown', () => ({ __esModule: true, default: ({ children }) => <span>{children}</span> }));
jest.mock('../../shared/MarkdownRenderer', () => ({ __esModule: true, default: ({ content }) => <span>{content}</span> }));
jest.mock('../../../services/api', () => ({
  quizAPI: {
    quizzes: { getById: jest.fn() },
    submissions: { getByQuiz: jest.fn() },
  },
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  jest.spyOn(message, 'error').mockImplementation(() => {});
  quizAPI.quizzes.getById.mockReset();
  quizAPI.submissions.getByQuiz.mockReset().mockResolvedValue({ data: [] });
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); jest.restoreAllMocks(); });

test('a draft quiz shows “测验未开始” to students instead of an error', async () => {
  quizAPI.quizzes.getById.mockRejectedValue({ response: { status: 403, data: { success: false, message: '测验未发布' } } });
  await act(async () => root.render(<Quiz quizId="q1" mode="embedded" />));
  expect(container.textContent).toContain('测验未开始');
  expect(message.error).not.toHaveBeenCalled();
});

test('other load failures show a retry instead of a blank area', async () => {
  quizAPI.quizzes.getById.mockRejectedValueOnce({ response: { status: 500, data: { message: '获取测验失败' } } });
  await act(async () => root.render(<Quiz quizId="q1" mode="embedded" />));
  expect(container.textContent).toContain('测验加载失败');
  expect(message.error).toHaveBeenCalledWith('获取测验失败');

  quizAPI.quizzes.getById.mockRejectedValueOnce({ response: { status: 403, data: { message: '测验未发布' } } });
  const retry = [...container.querySelectorAll('button')].find(b => b.textContent.includes('重试'));
  await act(async () => retry.click());
  expect(container.textContent).toContain('测验未开始');
});

test('passes lessonId and activityId when fetching quiz and shows specific 403 access reason', async () => {
  const reason = '无权访问此测验：所在课时仍为草稿，请老师发布课时';
  quizAPI.quizzes.getById.mockRejectedValueOnce({ response: { status: 403, data: { success: false, message: reason } } });
  await act(async () => root.render(<Quiz quizId="q1" lessonId="l1" activityId="a1" mode="embedded" />));
  expect(quizAPI.quizzes.getById).toHaveBeenCalledWith('q1', { lessonId: 'l1', activityId: 'a1' });
  expect(message.error).toHaveBeenCalledWith(reason);
  expect(container.textContent).toContain(reason);
});
