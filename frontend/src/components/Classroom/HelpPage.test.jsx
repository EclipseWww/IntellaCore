import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpPage from './HelpPage';

jest.mock('./HelpStats', () => () => <div>stats-panel</div>);
jest.mock('./HelpSettings', () => () => <div>settings-panel</div>);
jest.mock('./HelpSeatMap', () => () => <div>map-panel</div>);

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
});

test('举手页默认显示统计，标签顺序为统计、座位图、设置', async () => {
  const onTabChange = jest.fn();
  await act(async () => { root.render(<HelpPage onTabChange={onTabChange} />); });
  const tabs = [...container.querySelectorAll('.ant-tabs-tab')].map(t => t.textContent);
  expect(tabs).toEqual(['统计', '座位图', '设置']);
  expect(container.textContent).toContain('stats-panel');
  expect(container.textContent).not.toContain('settings-panel');

  await act(async () => { container.querySelectorAll('.ant-tabs-tab-btn')[2].click(); });
  expect(onTabChange).toHaveBeenCalledWith('settings');
});

test('地址里指定设置时打开设置', async () => {
  await act(async () => { root.render(<HelpPage tab="settings" />); });
  expect(container.textContent).toContain('settings-panel');
});
