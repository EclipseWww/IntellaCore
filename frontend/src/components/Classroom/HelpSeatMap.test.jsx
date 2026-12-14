import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpSeatMap, { arcPath } from './HelpSeatMap';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { settingsList: jest.fn(), paths: jest.fn() }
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

test('弧线停在桌子边缘，来回两条分在两边', () => {
  const ab = arcPath('A1', 'C1', 0.2);
  const ba = arcPath('C1', 'A1', 0.2);
  expect(ab.d).toMatch(/^M[\d.]+,[\d.]+ Q[\d.]+,[\d.]+ [\d.]+,[\d.]+$/);
  expect(ab.head).toMatch(/Z$/);
  const controlY = d => Number(d.split(' Q')[1].split(' ')[0].split(',')[1]);
  expect(controlY(ab.d)).not.toBe(controlY(ba.d));
  expect(arcPath('A1', '', 0.2)).toBeNull();
});

test('画出座位和派单路径，点座位显示半径范围', async () => {
  helpAPI.settingsList.mockResolvedValue({ success: true, classes: [{ _id: 'c1', type: 'admin', grade: 2024, name: 1, isInClass: true }] });
  helpAPI.paths.mockResolvedValue({
    success: true,
    settings: { radius: 2 },
    room: { name: '一号机房', rows: 3, cols: 3, desks: [] },
    seats: [
      { seat: 'A1', name: '甲', raised: 2, byPeer: 1, byTeacher: 1, unhelped: 0, helped: 0, declined: 0, timeout: 0 },
      { seat: 'B1', name: '乙', raised: 0, byPeer: 0, byTeacher: 0, unhelped: 0, helped: 1, declined: 0, timeout: 0 },
      { seat: 'C3', name: '丙', raised: 0, byPeer: 0, byTeacher: 0, unhelped: 0, helped: 0, declined: 1, timeout: 0 }
    ],
    edges: [
      { from: 'B1', to: 'A1', basis: 'done', distance: 1, offered: 1, accepted: 1, declined: 0, timeout: 0, unsolved: 0, helped: 1 },
      { from: 'C3', to: 'A1', basis: 'done', distance: 2, offered: 1, accepted: 0, declined: 1, timeout: 0, unsolved: 0, helped: 0 }
    ],
    skipped: 0
  });
  await act(async () => { root.render(<HelpSeatMap />); });
  await flush();
  expect(helpAPI.paths).toHaveBeenCalledWith('c1', 7);
  const svg = container.querySelector('svg[aria-label="举手座位图"]');
  expect(svg.textContent).toContain('甲');
  expect(svg.textContent).toContain('举2');
  expect(svg.textContent).toContain('帮1');
  // 两条路径：帮好了（实线）、拒绝（虚线）
  expect(svg.querySelectorAll('g[data-outcome="helped"]').length).toBe(1);
  expect(svg.querySelectorAll('g[data-outcome="refused"] path[stroke-dasharray="3 4"]').length).toBe(1);
  expect(container.textContent).toContain('当前设置 2');

  const desk = svg.querySelectorAll('g.help-map-desk rect')[0]; // 第一张桌子 A1
  await act(async () => { desk.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(svg.querySelector('rect.help-map-ring')).not.toBeNull();

  // 取消选中后，鼠标移到座位上：只显示提示，其他座位和路径不变暗
  await act(async () => { desk.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  expect(svg.querySelector('rect.help-map-ring')).toBeNull();
  await act(async () => { desk.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
  expect([...svg.querySelectorAll('g.help-map-desk')].every(g => g.getAttribute('opacity') === '1')).toBe(true);
  expect([...svg.querySelectorAll('g.help-map-line')].every(g => Number(g.getAttribute('opacity')) >= 0.3)).toBe(true);
  const tip = document.body.querySelector('.help-map-tip');
  expect(tip.parentElement).toBe(document.body);
  expect(tip.textContent).toContain('举手 2');
  await act(async () => { svg.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 50, clientY: 60 })); });
  expect(tip.style.left).toBe('64px');
});
