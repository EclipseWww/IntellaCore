import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import TypingPractice from './TypingPractice';
import { typingAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  typingAPI: { getTextById: jest.fn(), getTexts: jest.fn(), getRecords: jest.fn(), startSession: jest.fn(), recordTyping: jest.fn() },
}));
jest.mock('../../services/achievementService', () => ({ refreshPointBalance: jest.fn() }));
jest.mock('./TypingLeaderboard', () => () => null);

const TEXT = '春眠不觉晓处处闻啼鸟夜来风雨声花落知多少春眠不觉晓处处闻啼鸟夜来风雨声花落知多少';

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  Object.values(typingAPI).forEach(fn => fn.mockReset());
  typingAPI.getTextById.mockResolvedValue({ content: TEXT });
  typingAPI.getRecords.mockResolvedValue([]);
  typingAPI.startSession.mockResolvedValue({ sessionToken: 'token-1' });
  typingAPI.recordTyping.mockResolvedValue({ speed: 42, accuracy: 100, isPassed: true, recordId: 'r1', pointsEarned: 0 });
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const textarea = () => container.querySelector('textarea');
async function type(value) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  await act(async () => {
    setter.call(textarea(), value);
    textarea().dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function renderLesson() {
  await act(async () => {
    root.render(<TypingPractice mode="lesson" textId="t1" lessonId="l1" activityId="a1" />);
  });
}

test('a large chunk inserted in one input (paste with the listener removed) is ignored', async () => {
  await renderLesson();
  await type(TEXT);
  expect(textarea().value).toBe('');
  expect(typingAPI.startSession).not.toHaveBeenCalled();
  expect(typingAPI.recordTyping).not.toHaveBeenCalled();
});

test('typing starts a server session and submits its token', async () => {
  await renderLesson();
  for (let i = 10; i <= TEXT.length; i += 10) await type(TEXT.slice(0, i));
  if (TEXT.length % 10) await type(TEXT);
  expect(typingAPI.startSession).toHaveBeenCalledWith('t1');
  expect(typingAPI.recordTyping).toHaveBeenCalledTimes(1);
  expect(typingAPI.recordTyping.mock.calls[0][0].sessionToken).toBe('token-1');
});
