import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClassNoticeButton from './ClassNoticeButton';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  helpAPI: { sendNotice: jest.fn(), revokeNotice: jest.fn() }
}));

let container;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = '';
  jest.clearAllMocks();
});

const findButton = text => [...document.body.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);

test('点常用语填入内容，发送后清空并刷新；已发通知显示已读人数', async () => {
  helpAPI.sendNotice.mockResolvedValue({ success: true });
  const onChange = jest.fn();
  const notices = [{ _id: 'n1', text: '请看大屏幕', at: Date.now(), readCount: 12, total: 40 }];
  await act(async () => { root.render(<ClassNoticeButton classId="c1" notices={notices} onChange={onChange} />); });
  await act(async () => { findButton('通知').click(); });

  expect(document.body.textContent).toContain('已读 12/40');
  expect(findButton('发送').disabled).toBe(true);

  await act(async () => { findButton('还剩5分钟').click(); });
  expect(document.body.querySelector('textarea').value).toBe('还剩 5 分钟');
  await act(async () => { findButton('发送').click(); });

  expect(helpAPI.sendNotice).toHaveBeenCalledWith('c1', '还剩 5 分钟');
  expect(onChange).toHaveBeenCalled();
  expect(document.body.querySelector('textarea').value).toBe('');
});
