import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import HelpButton from './HelpButton';
import { HelpProvider } from '../../../Help/HelpDesk';
import { helpAPI } from '../../../../services/api';

jest.mock('../../../../services/api', () => ({
  __esModule: true,
  helpAPI: {
    me: jest.fn(),
    tags: jest.fn(),
    raise: jest.fn(),
    cancel: jest.fn(),
    resolve: jest.fn(),
    accept: jest.fn(),
    decline: jest.fn(),
    finish: jest.fn(),
    abandon: jest.fn()
  }
}));

const activity = { _id: 'A1', title: '填充序列', type: 'practice' };
let container;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  sessionStorage.clear();
  helpAPI.tags.mockResolvedValue({ success: true, tags: ['自动填充'] });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const render = async (props = {}) => {
  await act(async () => { root.render(<HelpProvider><HelpButton lessonId="L1" activity={activity} {...props} /></HelpProvider>); });
  await flush();
};
const click = async element => { await act(async () => { element.click(); }); await flush(); };
const button = text => [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);
const state = (extra = {}) => ({ success: true, now: Date.now(), enabled: true, peer: true, mine: null, offer: null, helping: null, rewards: [], ...extra });

test('不在上课（不能举手）时不显示按钮', async () => {
  helpAPI.me.mockResolvedValue(state({ enabled: false }));
  await render();
  expect(document.querySelector('.floating-help')).toBeNull();
});

test('写下卡在哪里后举手，常见问题可以一键填入', async () => {
  helpAPI.me.mockResolvedValue(state());
  helpAPI.raise.mockResolvedValue({ success: true });
  await render({ stacked: true });
  expect(document.querySelector('.floating-help.stacked')).not.toBeNull();
  await click(document.querySelector('.floating-help-btn'));
  expect(helpAPI.tags).toHaveBeenCalledWith('L1', 'A1');
  expect(button('举手').disabled).toBe(true);
  await click([...document.querySelectorAll('.help-tag')].find(t => t.textContent === '自动填充'));
  await click(button('举手'));
  expect(helpAPI.raise).toHaveBeenCalledWith({ lessonId: 'L1', activityId: 'A1', text: '自动填充' });
});

test('举手后显示派给了谁，同学帮忙时可以选“没解决”', async () => {
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'open', text: '拖不出序列', activityTitle: '填充序列', offer: { helperSeat: 'B2', helperName: '王同学' }, position: 1 } }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('.help-panel').textContent).toContain('正在请 B2 王同学');
  expect(document.querySelector('.floating-help-btn').className).toContain('raised');

  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'helping', text: '拖不出序列', helperSeat: 'B2', helperName: '王同学' } }));
  helpAPI.resolve.mockResolvedValue({ success: true });
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await flush();
  expect(document.querySelector('.help-panel').textContent).toContain('B2 王同学 正在过来');
  await click(button('没解决'));
  expect(helpAPI.resolve).toHaveBeenCalledWith('R1', false);
});

test('收到派单时显示积分和倒计时，可以接受', async () => {
  helpAPI.me.mockResolvedValue(state({ offer: { _id: 'R2', studentName: '张同学', seat: 'A2', activityTitle: '填充序列', text: '拖不出', points: 60, expiresAt: Date.now() + 10000, seconds: 15 } }));
  helpAPI.accept.mockResolvedValue({ success: true });
  await render();
  const card = document.querySelector('.help-offer');
  expect(card.textContent).toContain('A2 张同学 求助');
  expect(card.textContent).toContain('+60 积分');
  await click(button('接受'));
  expect(helpAPI.accept).toHaveBeenCalledWith('R2');
});

test('在测验等活动中查询时告诉服务器不能接单', async () => {
  helpAPI.me.mockResolvedValue(state());
  await render({ available: false });
  expect(helpAPI.me).toHaveBeenCalledWith(false);
});

test('阅读等不能举手的活动不显示按钮，但别人的求助照样弹出', async () => {
  helpAPI.me.mockResolvedValue(state({ offer: { _id: 'R3', studentName: '李同学', seat: 'C1', activityTitle: '表格', text: '公式', points: 50, expiresAt: Date.now() + 9000, seconds: 15 } }));
  await render({ canRaise: false });
  expect(document.querySelector('.floating-help')).toBeNull();
  expect(document.querySelector('.help-offer').textContent).toContain('C1 李同学 求助');
});

test('已经举手时，换到不能举手的活动也能看到状态', async () => {
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'teacher', text: '拖不出', activityTitle: '填充序列' } }));
  await render({ canRaise: false });
  expect(document.querySelector('.floating-help')).not.toBeNull();
});

test('帮忙的同学点“帮好了”；求助者在任何页面弹出确认卡片', async () => {
  helpAPI.me.mockResolvedValue(state({ helping: { _id: 'R4', studentName: '张同学', seat: 'A2', activityTitle: '填充序列', text: '拖不出', points: 50 } }));
  helpAPI.finish.mockResolvedValue({ success: true });
  await render();
  await click(button('帮好了'));
  expect(helpAPI.finish).toHaveBeenCalledWith('R4');

  await act(async () => root.unmount());
  root = createRoot(container);
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R4', status: 'helping', helperDone: true, text: '拖不出', helperSeat: 'B2', helperName: '王同学' } }));
  helpAPI.resolve.mockResolvedValue({ success: true });
  await act(async () => { root.render(<HelpProvider><div>游戏中心</div></HelpProvider>); });
  await flush();
  expect(document.querySelector('.help-cards').textContent).toContain('B2 王同学 说帮好了');
  await click(button('解决了'));
  expect(helpAPI.resolve).toHaveBeenCalledWith('R4', true);
});

test('不在课时页（如游戏中心）也能收到派单并接受', async () => {
  helpAPI.me.mockResolvedValue(state({ offer: { _id: 'R5', studentName: '李同学', seat: 'C1', activityTitle: '填充序列', text: '求和', points: 55, seconds: 15, expiresAt: Date.now() + 10000 } }));
  helpAPI.accept.mockResolvedValue({ success: true });
  const focus = jest.spyOn(document, 'hasFocus').mockReturnValue(true);
  await act(async () => { root.render(<HelpProvider><div>游戏中心</div></HelpProvider>); });
  await flush();
  expect(helpAPI.me).toHaveBeenCalledWith(true);
  expect(document.querySelector('.help-offer').textContent).toContain('+55 积分');
  await click(button('接受'));
  expect(helpAPI.accept).toHaveBeenCalledWith('R5');
  focus.mockRestore();
});

test('显示本节课还能举手几次，用完后不能再举手', async () => {
  helpAPI.me.mockResolvedValue(state({ left: 2 }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('.help-panel').textContent).toContain('还能举手 2 次');

  helpAPI.me.mockResolvedValue(state({ left: 0 }));
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await flush();
  expect(document.querySelector('.help-panel').textContent).toContain('举手次数用完了');
  expect(button('举手')).toBeUndefined();
});

test('不是老师选的活动类型时不显示举手按钮', async () => {
  helpAPI.me.mockResolvedValue(state({ types: ['python'] }));
  await render();
  expect(document.querySelector('.floating-help')).toBeNull();
  helpAPI.me.mockResolvedValue(state({ types: ['practice', 'python'] }));
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await flush();
  expect(document.querySelector('.floating-help')).not.toBeNull();
});
