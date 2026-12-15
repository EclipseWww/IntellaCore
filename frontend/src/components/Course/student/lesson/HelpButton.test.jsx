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
    finish: jest.fn()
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
  expect(button('提交求助').disabled).toBe(true);
  await click([...document.querySelectorAll('.help-tag')].find(t => t.textContent === '自动填充'));
  await click(button('提交求助'));
  expect(helpAPI.raise).toHaveBeenCalledWith({ lessonId: 'L1', activityId: 'A1', text: '自动填充' });
});

test('表格、演示文稿类活动先选知识点（可多选，最多 3 个），补充说明可不填；“其他问题”单独选且要写清楚', async () => {
  helpAPI.me.mockResolvedValue(state());
  helpAPI.raise.mockResolvedValue({ success: true });
  helpAPI.tags.mockResolvedValue({ success: true, tags: ['自动填充'], other: '其他问题', skillGroups: [{ name: '表格', skills: ['合并单元格', '条件格式', '图表', '筛选'] }] });
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('[data-testid="help-skills"]')).not.toBeNull();
  expect(document.body.textContent).toContain('需要帮助的知识点');
  expect(document.body.textContent).not.toContain('自动填充'); // 常见问题只在“其他问题”时显示
  expect(button('提交求助').disabled).toBe(true);
  const tag = text => [...document.querySelectorAll('.help-tag')].find(t => t.textContent === text);

  await click(tag('其他问题（找老师）'));
  expect(button('提交求助').disabled).toBe(true);
  expect(tag('自动填充')).toBeTruthy();

  await click(tag('合并单元格')); // 选知识点时取消“其他问题”
  await click(tag('条件格式'));
  await click(tag('图表'));
  expect(tag('其他问题（找老师）').className).not.toContain('on');
  expect(tag('筛选').disabled).toBe(true); // 已选 3 个
  await click(tag('图表')); // 再点取消
  expect(tag('筛选').disabled).toBe(false);
  expect(button('提交求助').disabled).toBe(false);
  await click(button('提交求助'));
  expect(helpAPI.raise).toHaveBeenCalledWith({ lessonId: 'L1', activityId: 'A1', text: '', skills: ['合并单元格', '条件格式'] });
});

test('同学接单前不显示派给了谁，没派给同学时显示排队位次和等待教师协助，接单后显示同学，可以选“未解决”', async () => {
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'open', text: '拖不出序列', activityTitle: '填充序列', offer: { expiresAt: Date.now() + 10000 }, position: 1 } }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('.help-panel').textContent).toContain('正在找合适的同学帮助你');
  expect(document.querySelector('.floating-help-btn').className).toContain('raised');

  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'open', text: '拖不出序列', activityTitle: '填充序列', offer: null, position: 2 } }));
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await flush();
  expect(document.querySelector('.help-panel').textContent).toContain('第 2 位 · 正在等待教师协助');

  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'helping', text: '拖不出序列', helperSeat: 'B2', helperName: '王同学' } }));
  helpAPI.resolve.mockResolvedValue({ success: true });
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await flush();
  expect(document.querySelector('.help-panel').textContent).toContain('B2 王同学 已确认，请等待');
  await click(button('未解决'));
  expect(helpAPI.resolve).toHaveBeenCalledWith('R1', false);
});

test('收到派单时显示积分和倒计时，可以接受', async () => {
  helpAPI.me.mockResolvedValue(state({ offer: { _id: 'R2', studentName: '张同学', seat: 'A2', activityTitle: '填充序列', text: '拖不出', points: 60, expiresAt: Date.now() + 10000, seconds: 15 } }));
  helpAPI.accept.mockResolvedValue({ success: true });
  await render();
  const card = document.querySelector('.help-offer');
  expect(card.textContent).toContain('求助请求 · A2 张同学');
  expect(card.textContent).toContain('+60 积分');
  await click(button('接单'));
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
  expect(document.querySelector('.help-offer').textContent).toContain('求助请求 · C1 李同学');
});

test('已经举手时，换到不能举手的活动也能看到状态', async () => {
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R1', status: 'teacher', text: '拖不出', activityTitle: '填充序列' } }));
  await render({ canRaise: false });
  expect(document.querySelector('.floating-help')).not.toBeNull();
});

test('帮忙的同学只有“完成协助”（没有“转交他人”）；求助者在任何页面都能点“已解决”“未解决”', async () => {
  helpAPI.me.mockResolvedValue(state({ helping: { _id: 'R4', studentName: '张同学', seat: 'A2', activityTitle: '填充序列', text: '拖不出', points: 50 } }));
  helpAPI.finish.mockResolvedValue({ success: true });
  await render();
  const card = document.querySelector('.help-helping');
  expect(card.textContent).toContain('协助中 · A2 张同学');
  expect([...card.querySelectorAll('button')].map(b => b.textContent.replace(/\s/g, ''))).toEqual(['完成协助']);
  await click(button('完成协助'));
  expect(helpAPI.finish).toHaveBeenCalledWith('R4');

  await act(async () => root.unmount());
  root = createRoot(container);
  helpAPI.me.mockResolvedValue(state({ mine: { _id: 'R4', status: 'helping', text: '拖不出', helperSeat: 'B2', helperName: '王同学' } }));
  helpAPI.resolve.mockResolvedValue({ success: true });
  await act(async () => { root.render(<HelpProvider><div>游戏中心</div></HelpProvider>); });
  await flush();
  expect(document.querySelector('.help-cards').textContent).toContain('B2 王同学 已确认，请等待');
  expect(button('未解决')).toBeTruthy();
  await click(button('已解决'));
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
  await click(button('接单'));
  expect(helpAPI.accept).toHaveBeenCalledWith('R5');
  focus.mockRestore();
});

test('不向学生显示剩余举手次数', async () => {
  helpAPI.me.mockResolvedValue(state({ left: 0 }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('.help-panel').textContent).not.toContain('次');
  expect(button('提交求助')).toBeTruthy();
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

test('撤销过一次：再举手时提醒，再撤销要确认', async () => {
  helpAPI.me.mockResolvedValue(state({ cancels: 1, cooldownMs: 0, notice: '老师和同学会按顺序来帮你，请耐心等待；再撤销的话，要等 1 分钟才能再举手' }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('[data-testid="help-notice"]').textContent).toContain('请耐心等待');

  helpAPI.me.mockResolvedValue(state({ cancels: 1, mine: { _id: 'R1', status: 'open', text: '拖不出', activityTitle: '填充序列', position: 1 } }));
  helpAPI.cancel.mockResolvedValue({ success: true });
  await act(async () => { root.unmount(); });
  root = createRoot(container);
  await render();
  await click(document.querySelector('.floating-help-btn'));
  await click(button('撤销求助'));
  expect(helpAPI.cancel).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('撤销后 1 分钟内不能再举手');
  await click(button('撤销'));
  expect(helpAPI.cancel).toHaveBeenCalledWith('R1');
});

test('冷却中不能提交，显示倒计时', async () => {
  helpAPI.me.mockResolvedValue(state({ cancels: 2, cooldownMs: 40000, notice: 'x' }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('[data-testid="help-cooldown"]').textContent).toContain('40 秒后可以再举手');
  await act(async () => {
    const input = document.querySelector('textarea');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
    setter.call(input, '不会');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(button('提交求助').disabled).toBe(true);
});

test('撤销多次后冷却按分钟显示，再撤销要确认的时长随之变长', async () => {
  helpAPI.me.mockResolvedValue(state({ cancels: 3, cooldownMs: 100000, nextMinutes: 5 }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('[data-testid="help-cooldown"]').textContent).toContain('2 分钟后可以再举手');

  helpAPI.me.mockResolvedValue(state({ cancels: 3, nextMinutes: 5, mine: { _id: 'R1', status: 'open', text: '拖不出', activityTitle: '填充序列', position: 1 } }));
  await act(async () => { root.unmount(); });
  root = createRoot(container);
  await render();
  await click(document.querySelector('.floating-help-btn'));
  await click(button('撤销求助'));
  expect(document.body.textContent).toContain('撤销后 5 分钟内不能再举手');
});

test('撤销过一次后，还没人来就点“已解决”也要确认（算作撤销）', async () => {
  helpAPI.me.mockResolvedValue(state({ cancels: 1, nextMinutes: 1, mine: { _id: 'R1', status: 'open', text: '拖不出', activityTitle: '填充序列', position: 1 } }));
  helpAPI.resolve.mockResolvedValue({ success: true });
  await render();
  await click(document.querySelector('.floating-help-btn'));
  await click(button('已解决'));
  expect(helpAPI.resolve).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('算作撤销');
  const ok = [...document.querySelectorAll('.ant-popconfirm button')].find(b => b.textContent.replace(/\s/g, '') === '已解决');
  await click(ok);
  expect(helpAPI.resolve).toHaveBeenCalledWith('R1', true);
});

test('老师禁用举手时显示剩余分钟，不能提交', async () => {
  helpAPI.me.mockResolvedValue(state({ cancels: 0, cooldownMs: 150000, banned: true }));
  await render();
  await click(document.querySelector('.floating-help-btn'));
  expect(document.querySelector('[data-testid="help-cooldown"]').textContent).toBe('老师暂停了你的举手，3 分钟后可以再举手');
  expect(button('提交求助').disabled).toBe(true);
});
