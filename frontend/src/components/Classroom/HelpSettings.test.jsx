import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpSettings from './HelpSettings';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { settingsList: jest.fn(), updateSettings: jest.fn(), batchSettings: jest.fn(), examKey: jest.fn(), createExamKey: jest.fn(), deleteExamKey: jest.fn() }
}));

const settings = { enabled: false, peerEnabled: true, points: 50, radius: 2, offerSeconds: 15, maxMultiplier: 2, maxRequests: 3 };
let container;
let root;

const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom 的选择器引擎处理 antd 下拉框样式时会抛错，测试里忽略样式计算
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
  jest.clearAllMocks();
});

const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);

test('列出任教班级，可以按班开关、应用到其他班', async () => {
  helpAPI.settingsList.mockResolvedValue({
    success: true,
    classes: [
      { _id: 'c2', type: 'admin', grade: 2024, name: 2, isInClass: false, settings: { ...settings, points: 80 } },
      { _id: 'c1', type: 'admin', grade: 2024, name: 1, isInClass: true, settings }
    ]
  });
  helpAPI.examKey.mockResolvedValue({ success: true, exists: false });
  helpAPI.updateSettings.mockResolvedValue({ success: true });
  helpAPI.batchSettings.mockResolvedValue({ success: true, count: 1 });
  await act(async () => { root.render(<HelpSettings />); });
  await flush();

  const rows = container.querySelectorAll('tbody tr.ant-table-row');
  expect(rows).toHaveLength(2);
  expect(rows[0].textContent).toContain('2024级1班');
  expect(rows[0].textContent).toContain('上课中');

  await act(async () => { rows[0].querySelector('.ant-switch').click(); });
  await flush();
  expect(helpAPI.updateSettings).toHaveBeenCalledWith('c1', { enabled: true });

  await act(async () => { rows[1].querySelector('.ant-btn-link').click(); });
  await flush();
  await act(async () => { button('确定')?.click() || button('OK')?.click(); });
  await flush();
  expect(helpAPI.batchSettings).toHaveBeenCalledWith(['c1'], expect.objectContaining({ points: 80 }));
});

test('考试系统联动：生成密钥后显示一次，之后只显示末 4 位', async () => {
  helpAPI.settingsList.mockResolvedValue({ success: true, classes: [] });
  helpAPI.examKey.mockResolvedValueOnce({ success: true, exists: false }).mockResolvedValue({ success: true, exists: true, keyTail: 'wxyz', lastUsedAt: null });
  helpAPI.createExamKey.mockResolvedValue({ success: true, key: 'icx_abcdwxyz', keyTail: 'wxyz' });
  await act(async () => { root.render(<HelpSettings />); });
  await flush();
  expect(container.textContent).toContain('未生成');
  await act(async () => { button('生成密钥').click(); });
  await flush();
  expect(container.textContent).toContain('icx_abcdwxyz');
  expect(button('重新生成')).toBeTruthy();
});
