import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HelpRecordsDrawer, eventText, gapText } from './HelpTimeline';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { timeline: jest.fn(), records: jest.fn() }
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
  jest.clearAllMocks();
});
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

test('每一步的文字', () => {
  expect(eventText({ type: 'offered', role: 'system', seat: 'B2', name: '王同学', basis: 'done', points: 55 })).toBe('派单给 B2 王同学（已完成本活动，55 积分）');
  expect(eventText({ type: 'unsolved', role: 'student', helperName: '王同学' })).toBe('点了“未解决”，换一位同学（不再派给 王同学）');
  expect(eventText({ type: 'cancelled', role: 'teacher', minutes: 10, reason: '本节课第 3 次被取消，自动禁用' })).toBe('取消求助，禁用举手 10 分钟（本节课第 3 次被取消，自动禁用）');
  expect(eventText({ type: 'reward_void', helperName: '王同学', reason: '对方举手后分数没有提高' })).toBe('王同学 的积分作废：对方举手后分数没有提高');
  expect(gapText(500)).toBe('');
  expect(gapText(80000)).toBe('1 分 20 秒');
});

test('学生的求助记录：标出举手和派给他的，点“流转”看每一步', async () => {
  const at = new Date('2026-12-16T09:00:00+08:00').getTime();
  helpAPI.records.mockResolvedValue({ success: true, records: [
    { _id: 'R1', student: 's1', studentName: '张同学', seat: 'A1', activityTitle: '填充序列', text: '拖不出', status: 'resolved', helperName: '王同学', helperSeat: 'B2', createdAt: at, reward: { state: 'awarded', points: 55 } },
    { _id: 'R2', student: 's9', studentName: '赵同学', seat: 'C3', activityTitle: '填充序列', text: '求和', status: 'cancelled', closedBy: 'student', createdAt: at }
  ] });
  helpAPI.timeline.mockResolvedValue({
    success: true,
    request: { _id: 'R1', studentName: '张同学', seat: 'A1', activityTitle: '填充序列', text: '拖不出', status: 'resolved', helperName: '王同学', helperSeat: 'B2', createdAt: at, reward: { state: 'awarded', points: 55 } },
    timeline: [
      { at, type: 'raised', role: 'student', name: '张同学', seat: 'A1' },
      { at: at + 1000, type: 'offered', role: 'system', name: '王同学', seat: 'B2', basis: 'done', points: 55 },
      { at: at + 6000, type: 'accepted', role: 'helper', name: '王同学', seat: 'B2', points: 55 },
      { at: at + 186000, type: 'resolved', role: 'student', name: '张同学', seat: 'A1', helperName: '王同学' },
      { at: at + 186000, type: 'reward_pending', role: 'system', helperName: '王同学', points: 55 },
      { at: at + 400000, type: 'reward_awarded', role: 'system', helperName: '王同学', points: 55, reason: '对方举手后提交了这个活动' }
    ]
  });
  await act(async () => { root.render(<HelpRecordsDrawer classId="c1" days={7} student={{ id: 's1', name: '张同学', seat: 'A1' }} open onClose={() => {}} />); });
  await flush();
  expect(helpAPI.records).toHaveBeenCalledWith('c1', 7, 's1');
  const rows = document.querySelectorAll('[data-testid="help-record"]');
  expect(rows.length).toBe(2);
  expect(rows[0].textContent).toContain('举手');
  expect(rows[1].textContent).toContain('派给他');

  const link = [...rows[0].querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '流转');
  await act(async () => { link.click(); });
  await flush();
  expect(helpAPI.timeline).toHaveBeenCalledWith('R1');
  const steps = [...document.querySelectorAll('[data-testid="help-step"]')].map(s => s.textContent);
  expect(steps.length).toBe(6);
  expect(steps[1]).toContain('派单给 B2 王同学');
  expect(steps[2]).toContain('+5 秒');
  expect(steps[3]).toContain('确认已解决（王同学 帮忙）');
  expect(steps[5]).toContain('发放 王同学 55 积分（对方举手后提交了这个活动）');
});
