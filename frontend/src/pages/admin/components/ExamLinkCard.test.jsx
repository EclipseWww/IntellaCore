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

test('管理员为机房生成考试系统密钥，明文只显示一次，列表只显示末 4 位', async () => {
  helpAPI.examKeys
    .mockResolvedValueOnce({ success: true, rooms: [{ _id: 'r1', name: '一号机房', exists: false }] })
    .mockResolvedValue({
      success: true,
      rooms: [{ _id: 'r1', name: '一号机房', exists: true, keyTail: 'wxyz', lastUsedAt: null, activeSession: { state: 'lobby', className: '2024级1班', teacherName: '王老师', matchedCount: 0, totalCount: 0 } }]
    });
  helpAPI.createExamKey.mockResolvedValue({ success: true, key: 'icx_abcdwxyz', keyTail: 'wxyz' });
  helpAPI.deleteExamKey.mockResolvedValue({ success: true });
  await act(async () => { root.render(<ExamLinkCard />); });
  await flush();
  expect(container.textContent).toContain('一号机房');
  expect(container.textContent).toContain('未生成');

  await act(async () => { button('生成密钥').click(); });
  await flush();
  expect(helpAPI.createExamKey).toHaveBeenCalledWith('r1');
  expect(document.body.textContent).toContain('icx_abcdwxyz');
  expect(container.textContent).toContain('…wxyz');
  expect(container.textContent).toContain('候考');
  expect(container.textContent).toContain('2024级1班');
  expect(button('重新生成')).toBeTruthy();

  await act(async () => { button('删除').click(); });
  await flush();
  // 气泡确认框的确定按钮（生成密钥的提示框也有一个，取最后出现的）
  const confirm = [...document.querySelectorAll('.ant-popconfirm .ant-btn-primary')].pop();
  await act(async () => { confirm.click(); });
  await flush();
  expect(helpAPI.deleteExamKey).toHaveBeenCalledWith('r1');
});
