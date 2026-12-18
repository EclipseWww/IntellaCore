import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HelpProvider } from './HelpDesk';
import { ClassNoticeBell } from './ClassNotices';
import { helpAPI } from '../../services/api';
import { notifyPointsChange } from '../../services/achievementService';

jest.mock('../../services/api', () => ({
  POINTS_MAYBE_CHANGED: 'points-maybe-changed',
  helpAPI: { me: jest.fn(), readNotice: jest.fn() }
}));
jest.mock('../../services/achievementService', () => ({ notifyPointsChange: jest.fn() }));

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

const state = (notices, points = 120) => ({ success: true, now: Date.now(), enabled: false, notices, points, rewards: [] });
const at = new Date(2026, 11, 18, 9, 5).getTime();

const findButton = text => [...document.body.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);

test('未读的课堂通知弹窗显示，点“知道了”标记已读并关闭；积分随同一次查询更新', async () => {
  helpAPI.me.mockResolvedValue(state([
    { _id: 'n1', text: '请保存作品', at, read: true },
    { _id: 'n2', text: '还剩 5 分钟', at, read: false },
    { _id: 'n3', text: '请看大屏幕', at, read: false }
  ]));
  helpAPI.readNotice.mockResolvedValue({ success: true });
  await act(async () => { root.render(<HelpProvider><div /></HelpProvider>); });

  expect(notifyPointsChange).toHaveBeenCalledWith(120);
  const modal = document.body.querySelector('.class-notice-modal');
  expect(modal.textContent).toContain('还剩 5 分钟');
  expect(modal.textContent).toContain('请看大屏幕');
  expect(modal.textContent).not.toContain('请保存作品');

  await act(async () => { findButton('知道了').click(); });
  expect(helpAPI.readNotice.mock.calls.map(c => c[0])).toEqual(['n2', 'n3']);
  expect(findButton('知道了')).toBeUndefined();
});

test('没有未读通知时不弹窗', async () => {
  helpAPI.me.mockResolvedValue(state([{ _id: 'n1', text: '请保存作品', at, read: true }]));
  await act(async () => { root.render(<HelpProvider><div /></HelpProvider>); });
  expect(findButton('知道了')).toBeUndefined();
});

test('顶栏铃铛：没有通知时不显示，有通知时显示条数，点开可回看（新的在前）', async () => {
  await act(async () => { root.render(<ClassNoticeBell notices={[]} />); });
  expect(container.querySelector('.class-notice-bell')).toBeNull();

  await act(async () => {
    root.render(<ClassNoticeBell notices={[
      { _id: 'n1', text: '请保存作品', at, read: true },
      { _id: 'n2', text: '还剩 5 分钟', at, read: true }
    ]} />);
  });
  expect(container.textContent).toContain('2');
  await act(async () => { container.querySelector('.class-notice-bell').click(); });
  const texts = [...document.body.querySelectorAll('.class-notice-popover .class-notice-text')].map(n => n.textContent);
  expect(texts).toEqual(['还剩 5 分钟', '请保存作品']);
});
