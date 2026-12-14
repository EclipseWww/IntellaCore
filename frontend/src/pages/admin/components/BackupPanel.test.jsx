import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { message } from 'antd';
import BackupPanel from './BackupPanel';
import api, { backupAPI } from '../../../services/api';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn(), delete: jest.fn() },
  backupAPI: { previewBackup: jest.fn(), importBackup: jest.fn(), createBackup: jest.fn(), downloadBackup: jest.fn() }
}));

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  ['loading', 'success', 'error', 'info', 'destroy'].forEach(k => jest.spyOn(message, k).mockImplementation(() => {}));
  api.get.mockResolvedValue({ data: { backups: [] } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  window.getComputedStyle = originalStyle;
  await act(async () => root.unmount());
  container.remove();
  document.body.innerHTML = '';
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);
const modalRows = () => [...document.querySelectorAll('.ant-modal .ant-table-tbody tr.ant-table-row')];
const rowByLabel = label => modalRows().find(tr => tr.querySelector('td').textContent === label);

const selectFile = async () => {
  const input = container.querySelector('[data-testid="backup-file-input"]');
  const file = new File(['zip'], 'backup.zip', { type: 'application/zip' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await flush();
};

const PREVIEW = {
  previewId: 'backup-1700000000000-backup.zip',
  info: { format: 1, createdAt: '2026-12-01T08:00:00.000Z', appVersion: '1.20.0', counts: {} },
  collections: [
    { fileName: 'users.json', modelName: 'User', backupCount: 40, currentCount: 50, missing: false },
    { fileName: 'classes.json', modelName: 'Class', backupCount: 3, currentCount: 3, missing: false },
    { fileName: 'helpRequests.json', modelName: 'HelpRequest', backupCount: 12, currentCount: 5, missing: false },
    { fileName: 'gameSaves.json', modelName: 'GameSave', backupCount: null, currentCount: 7, missing: true }
  ],
  hasUploads: true,
  hasAssignments: false
};

test('选择文件后先预览：默认只列有差异的行，减少现有数据的行标红，缺失显示“无”', async () => {
  backupAPI.previewBackup.mockResolvedValue(PREVIEW);
  backupAPI.importBackup.mockResolvedValue({ message: 'ok' });
  const onImported = jest.fn();
  await act(async () => { root.render(<BackupPanel onImported={onImported} />); });
  await flush();

  await selectFile();
  expect(backupAPI.previewBackup).toHaveBeenCalledTimes(1);
  expect(backupAPI.previewBackup.mock.calls[0][0].get('backupFile').name).toBe('backup.zip');
  expect(backupAPI.importBackup).not.toHaveBeenCalled();

  const modal = document.querySelector('.ant-modal');
  expect(modal.textContent).toContain('v1.20.0');
  expect(modal.textContent).toContain('2 项有差异');

  // 默认只显示有差异的行
  expect(modalRows().map(tr => tr.querySelector('td').textContent)).toEqual(['用户', '举手记录']);
  const users = rowByLabel('用户');
  expect(users.textContent).toContain('-10');
  expect(users.style.background).not.toBe('');
  const help = rowByLabel('举手记录');
  expect(help.textContent).toContain('+7');
  expect(help.style.background).toBe('');

  // 显示全部后出现一致的行和缺失的行
  await act(async () => { document.querySelector('.ant-modal [role="switch"]').click(); });
  expect(modalRows()).toHaveLength(4);
  const saves = rowByLabel('gameSaves.json');
  expect(saves.querySelectorAll('td')[1].textContent).toBe('无');
  expect(saves.style.background).toBe('');

  // 确认后凭 previewId 导入，不再上传文件
  await act(async () => { button('导入并覆盖').click(); });
  await flush();
  expect(backupAPI.importBackup).toHaveBeenCalledWith({ previewId: PREVIEW.previewId, includeAssignments: true });
  expect(onImported).toHaveBeenCalled();
});

test('旧版备份没有元信息时显示短文案', async () => {
  backupAPI.previewBackup.mockResolvedValue({ ...PREVIEW, info: null, collections: [PREVIEW.collections[1]] });
  await act(async () => { root.render(<BackupPanel />); });
  await flush();
  await selectFile();
  const modal = document.querySelector('.ant-modal');
  expect(modal.textContent).toContain('旧版备份，无时间信息');
  expect(modal.textContent).toContain('条数与当前一致');
});
