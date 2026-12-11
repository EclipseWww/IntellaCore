import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpStats from './HelpStats';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { settingsList: jest.fn(), stats: jest.fn() }
}));

let container;
let root;
const originalStyle = window.getComputedStyle;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  global.ResizeObserver = global.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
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

test('默认显示正在上课的班级近 7 天的举手统计', async () => {
  helpAPI.settingsList.mockResolvedValue({ success: true, classes: [
    { _id: 'c1', type: 'admin', grade: 2024, name: 1, isInClass: false },
    { _id: 'c2', type: 'admin', grade: 2024, name: 2, isInClass: true }
  ] });
  helpAPI.stats.mockResolvedValue({
    success: true,
    settings: { maxRequests: 3 },
    summary: { total: 10, byPeer: 6, byTeacher: 3, self: 1, expired: 0, overLimit: 2, offers: 8, accepted: 6, declined: 1, timeout: 1, awarded: 300, awardedCount: 5, voidCount: 1, revokedCount: 0, pendingCount: 0, waitMedianSec: 75, helpMedianSec: 130 },
    daily: [{ day: '2026-12-10', count: 10 }],
    students: [{ id: 's1', seat: 'B1', name: '乙', raised: 0, overLimit: 0, helped: 5, points: 300, declined: 1, timeout: 0 }],
    points: [{ label: '0', count: 0 }, { label: '1–50', count: 0 }, { label: '51–100', count: 0 }, { label: '101–200', count: 0 }, { label: '201–500', count: 1 }, { label: '500+', count: 0 }],
    helperCount: 1,
    tags: [{ tag: '自动填充', count: 4 }],
    voidReasons: [{ reason: '对方举手后没有提交', count: 1 }]
  });
  await act(async () => { root.render(<HelpStats />); });
  await flush();
  expect(helpAPI.stats).toHaveBeenCalledWith('c2', 7);
  const text = container.textContent;
  expect(text).toContain('同学解决');
  expect(text).toContain('60%');
  expect(text).toContain('75%');
  expect(text).toContain('1 分 15 秒');
  expect(text).toContain('自动填充 · 4');
  expect(text).toContain('对方举手后没有提交 · 1');
  expect(container.querySelectorAll('tbody tr.ant-table-row')).toHaveLength(1);
});
