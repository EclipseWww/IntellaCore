import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ExamLinkCard from './ExamLinkCard';
import { helpAPI } from '../../../services/api';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  helpAPI: { examKeys: jest.fn(), createExamKey: jest.fn(), deleteExamKey: jest.fn() }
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
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);

test('管理员为教师生成考试系统密钥，明文只显示一次，列表只显示末 4 位', async () => {
  helpAPI.examKeys
    .mockResolvedValueOnce({ success: true, teachers: [{ _id: 't1', name: '王老师', username: 'T01', role: 'teacher', isActive: true, exists: false }] })
    .mockResolvedValue({ success: true, teachers: [{ _id: 't1', name: '王老师', username: 'T01', role: 'teacher', isActive: true, exists: true, keyTail: 'wxyz', lastUsedAt: null }] });
  helpAPI.createExamKey.mockResolvedValue({ success: true, key: 'icx_abcdwxyz', keyTail: 'wxyz' });
  await act(async () => { root.render(<ExamLinkCard />); });
  await flush();
  expect(container.textContent).toContain('王老师');
  expect(container.textContent).toContain('未生成');

  await act(async () => { button('生成密钥').click(); });
  await flush();
  expect(helpAPI.createExamKey).toHaveBeenCalledWith('t1');
  expect(document.body.textContent).toContain('icx_abcdwxyz');
  expect(container.textContent).toContain('…wxyz');
  expect(button('重新生成')).toBeTruthy();
});
