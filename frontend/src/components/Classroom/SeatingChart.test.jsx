import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import SeatingChart, { submissionLevel } from './SeatingChart';
import api, { classAPI, helpAPI } from '../../services/api';
import { addStudentPoints } from '../../services/achievementService';

jest.mock('../../services/api', () => ({
  __esModule: true,
  default: { post: jest.fn(() => Promise.resolve({})) },
  classAPI: { getClassDetails: jest.fn(() => Promise.resolve({ data: {} })), forceLogoutStudent: jest.fn(() => Promise.resolve({})) },
  classroomLayoutAPI: { getLayouts: jest.fn(() => Promise.resolve([])) },
  helpAPI: { take: jest.fn(() => Promise.resolve({})), done: jest.fn(() => Promise.resolve({})), close: jest.fn(() => Promise.resolve({})) }
}));
jest.mock('../../services/achievementService', () => ({ addStudentPoints: jest.fn() }));

const students = [
  { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineToday: true, isOnlineNow: true },
  { _id: 'b', name: '李四', seatNumber: 'B1', isOnlineToday: true, isOnlineNow: true }
];
const teacher = () => localStorage.setItem('user', JSON.stringify({ role: 'teacher' }));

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
  localStorage.clear();
  jest.clearAllMocks();
  await act(async () => root.unmount());
  container.remove();
});

const seat = (n) => container.querySelector(`[data-seat="${n}"]`);

test('传入 highlightStudentId 时只高亮该学生的座位', async () => {
  await act(async () => root.render(<SeatingChart students={students} highlightStudentId="b" />));
  expect(seat('B1').classList.contains('seat-pick-highlight')).toBe(true);
  expect(seat('A1').classList.contains('seat-pick-highlight')).toBe(false);
});

test('不传 highlightStudentId 时没有高亮', async () => {
  await act(async () => root.render(<SeatingChart students={students} />));
  expect(container.querySelectorAll('.seat-pick-highlight')).toHaveLength(0);
});

test('传入 groupBySeat 时座位显示组号标签', async () => {
  await act(async () => root.render(<SeatingChart students={students} groupBySeat={{ a: 1, b: 3 }} />));
  expect(seat('A1').querySelector('[data-group-tag]').textContent).toBe('1组');
  expect(seat('B1').querySelector('[data-group-tag]').textContent).toBe('3组');
});

test('不传 groupBySeat 时没有组号标签', async () => {
  await act(async () => root.render(<SeatingChart students={students} />));
  expect(container.querySelectorAll('[data-group-tag]')).toHaveLength(0);
});

test('组号标签与抽问高亮可同时存在', async () => {
  await act(async () => root.render(<SeatingChart students={students} groupBySeat={{ b: 2 }} highlightStudentId="b" />));
  expect(seat('B1').classList.contains('seat-pick-highlight')).toBe(true);
  expect(seat('B1').querySelector('[data-group-tag]').textContent).toBe('2组');
  expect(seat('A1').querySelector('[data-group-tag]')).toBeNull();
});

test('作业完成情况分三档', () => {
  expect(submissionLevel({ submitted: 0, total: 0 })).toBeNull();
  expect(submissionLevel(undefined)).toBeNull();
  expect(submissionLevel({ submitted: 0, total: 3 })).toBe('none');
  expect(submissionLevel({ submitted: 2, total: 3 })).toBe('part');
  expect(submissionLevel({ submitted: 3, total: 3 })).toBe('done');
});

test('在线座位按作业上色，不在线的座位不上色', async () => {
  const list = [
    { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: true, submissionStats: { submitted: 3, total: 3 } },
    { _id: 'b', name: '李四', seatNumber: 'B1', isOnlineNow: true, submissionStats: { submitted: 1, total: 3 } },
    { _id: 'c', name: '王五', seatNumber: 'C1', isOnlineNow: false, submissionStats: { submitted: 0, total: 3 } }
  ];
  await act(async () => root.render(<SeatingChart students={list} />));
  expect(seat('A1').classList.contains('is-done')).toBe(true);
  expect(seat('B1').classList.contains('is-part')).toBe(true);
  expect(seat('C1').classList.contains('is-offline')).toBe(true);
  expect(seat('C1').classList.contains('is-none')).toBe(false);
  expect(seat('B1').textContent).toContain('1/3');
});

test('A1 排在讲台一侧的右下角', async () => {
  const list = [
    { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: true },
    { _id: 'b', name: '李四', seatNumber: 'B2', isOnlineNow: true }
  ];
  await act(async () => root.render(<SeatingChart students={list} />));
  expect(seat('A1').style.gridRow).toBe('2');
  expect(seat('A1').style.gridColumn).toBe('2');
  expect(seat('B2').style.gridRow).toBe('1');
  expect(seat('B2').style.gridColumn).toBe('1');
});

test('举手的座位显示序号和描边颜色', async () => {
  await act(async () => root.render(<SeatingChart students={students} helpBySeat={{ A1: { color: '#ff4d4f', order: 2, helperSeat: '', label: '等老师', text: '不会' } }} />));
  expect(seat('A1').classList.contains('has-help')).toBe(true);
  expect(seat('A1').querySelector('[data-help-badge]').textContent).toBe('2 · 等老师');
  expect(seat('B1').querySelector('[data-help-badge]')).toBeNull();
});

test('座位上没有强制下线按钮，点座位弹出学生卡片，下线要确认', async () => {
  teacher();
  await act(async () => root.render(<SeatingChart students={students} classId="c1" />));
  expect(seat('A1').querySelector('[title="强制下线"]')).toBeNull();
  await act(async () => { seat('A1').click(); });
  const card = document.querySelector('[data-student-card="a"]');
  expect(card).not.toBeNull();
  expect(card.textContent).toContain('张三');
  const logout = [...card.querySelectorAll('button')].find(b => b.textContent.includes('下线'));
  await act(async () => { logout.click(); });
  expect(classAPI.forceLogoutStudent).not.toHaveBeenCalled();
  const ok = [...document.querySelectorAll('.ant-popconfirm button')].find(b => b.textContent.replace(/\s/g, '') === '下线');
  await act(async () => { ok.click(); });
  expect(classAPI.forceLogoutStudent).toHaveBeenCalledWith('c1', 'a');
});

test('不在线的学生卡片没有下线按钮', async () => {
  teacher();
  const list = [{ _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: false }];
  await act(async () => root.render(<SeatingChart students={list} classId="c1" />));
  await act(async () => { seat('A1').click(); });
  const card = document.querySelector('[data-student-card="a"]');
  expect([...card.querySelectorAll('button')].some(b => b.textContent.includes('下线'))).toBe(false);
});

test('未在线和未分配座位的学生显示在右侧名单里', async () => {
  const list = [
    { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: false },
    { _id: 'b', name: '李四', isOnlineNow: true }
  ];
  await act(async () => root.render(<SeatingChart students={list} />));
  expect(container.querySelector('[data-student-chip="a"]').textContent).toContain('张三');
  expect(container.querySelector('[data-student-chip="b"]').textContent).toContain('李四');
});

test('座位显示等级，卡片列出各活动得分和平日成绩', async () => {
  const list = [{
    _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: true, dailyScore: 87.46, grade: 'A',
    submissionStats: { submitted: 2, total: 3, items: [
      { id: 'q', title: '测验', done: true, text: '85%', tone: 'success' },
      { id: 'k', title: '打字练习', done: true, text: '28字/分', tone: 'warning' },
      { id: 't', title: '打字', done: false, text: '未完成' }
    ] }
  }];
  await act(async () => root.render(<SeatingChart students={list} />));
  expect(seat('A1').querySelector('[data-seat-grade]').textContent).toBe('A');
  await act(async () => { seat('A1').click(); });
  const card = document.querySelector('[data-student-card="a"]');
  expect(card.querySelector('[data-daily-score]').textContent).toBe('平日成绩 87.5A');
  expect(card.textContent).toContain('测验85%');
  expect(card.textContent).toContain('打字练习28字/分');
  expect([...card.querySelectorAll('.sc-card-item-val')].map(e => e.className)).toEqual(expect.arrayContaining([expect.stringContaining('is-success'), expect.stringContaining('is-warning')]));
  expect(card.textContent).toContain('打字未完成');
});

test('没有成绩时座位不显示等级', async () => {
  await act(async () => root.render(<SeatingChart students={students} />));
  expect(seat('A1').querySelector('[data-seat-grade]')).toBeNull();
});

test('未在线学生点座位只弹出一张卡片（名单里的不跟着弹出）', async () => {
  const list = [{ _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: false }];
  await act(async () => root.render(<SeatingChart students={list} />));
  expect(container.querySelector('[data-student-chip="a"]')).not.toBeNull();
  await act(async () => { seat('A1').click(); });
  expect(document.querySelectorAll('[data-student-card="a"]')).toHaveLength(1);
});

test('卡片第一行依次是姓名、座位号、在线状态、平日成绩', async () => {
  const list = [{ _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: true, dailyScore: 80, grade: 'B' }];
  await act(async () => root.render(<SeatingChart students={list} />));
  await act(async () => { seat('A1').click(); });
  const head = document.querySelector('[data-student-card="a"] .sc-card-head');
  expect([...head.children].map(e => e.textContent)).toEqual(['张三', 'A1', '在线', '平日成绩 80.0B']);
});

test('举手的座位点开后可以直接处理求助', async () => {
  teacher();
  const reload = jest.fn();
  const request = { _id: 'R1', seat: 'A1', studentName: '张三', status: 'open', activityTitle: '表格', text: '公式不会', createdAt: Date.now() - 65000 };
  await act(async () => root.render(
    <SeatingChart students={students} classId="c1" onHelpChanged={reload}
      helpBySeat={{ A1: { color: '#ff4d4f', order: 1, label: '等老师', text: '公式不会', request } }} />
  ));
  await act(async () => { seat('A1').click(); });
  const panel = document.querySelector('[data-student-card="a"] [data-help-panel]');
  expect(panel.textContent).toContain('等老师');
  expect(panel.textContent).toContain('公式不会');
  const done = [...panel.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '完成');
  await act(async () => { done.click(); });
  expect(helpAPI.done).toHaveBeenCalledWith('R1');
  expect(reload).toHaveBeenCalled();
});

const req = (id, seatNo, status, createdAt, extra = {}) => ({ _id: id, seat: seatNo, studentName: 'x', status, activityTitle: '表格', text: '问题' + id, createdAt, ...extra });

test('自动弹出最需要老师处理的举手：等老师里等得最久的一条', async () => {
  const now = Date.now();
  const list = [
    { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineNow: true },
    { _id: 'b', name: '李四', seatNumber: 'B1', isOnlineNow: true },
    { _id: 'c', name: '王五', seatNumber: 'C1', isOnlineNow: true }
  ];
  const help = {
    A1: { kind: 'peer', color: '#1677ff', order: 1, label: 'D1 帮忙', request: req('R1', 'A1', 'helping', now - 900000, { helperSeat: 'D1' }) },
    B1: { kind: 'waiting', color: '#ff4d4f', order: 2, label: '等老师', request: req('R2', 'B1', 'open', now - 300000) },
    C1: { kind: 'waiting', color: '#ff4d4f', order: 3, label: '等老师', request: req('R3', 'C1', 'open', now - 60000) }
  };
  await act(async () => root.render(<SeatingChart students={list} helpBySeat={help} />));
  const shown = document.querySelectorAll('[data-urgent-help]');
  expect(shown).toHaveLength(1);
  expect(shown[0].getAttribute('data-urgent-help')).toBe('b');
  expect(shown[0].textContent).toContain('问题R2');

  // 点收起后不再自动弹出这一条，换成下一条等老师的
  await act(async () => { shown[0].querySelector('.sc-urgent-close').click(); });
  const visible = [...document.querySelectorAll('[data-urgent-help]')].filter(e => !e.closest('.ant-popover-hidden'));
  expect(visible.map(e => e.getAttribute('data-urgent-help'))).toEqual(['c']);
  expect(document.querySelector('[data-student-card]')).toBeNull();
});

test('打开学生卡片时自动弹出的举手先收起', async () => {
  const help = { B1: { kind: 'waiting', color: '#ff4d4f', order: 1, label: '等老师', request: req('R2', 'B1', 'open', Date.now()) } };
  await act(async () => root.render(<SeatingChart students={students} helpBySeat={help} />));
  expect(document.querySelector('[data-urgent-help="b"]').closest('.ant-popover-hidden')).toBeNull();
  await act(async () => { seat('A1').click(); });
  expect(document.querySelector('[data-urgent-help="b"]').closest('.ant-popover-hidden')).not.toBeNull();
});

test('没有等老师的举手时不自动弹出', async () => {
  const help = { A1: { kind: 'teacher', color: '#52c41a', order: 1, label: '老师辅导', request: req('R1', 'A1', 'teacher', Date.now()) } };
  await act(async () => root.render(<SeatingChart students={students} helpBySeat={help} />));
  expect(document.querySelectorAll('[data-urgent-help]')).toHaveLength(0);
});

const setInput = (input, value) => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const cardButton = (card, text) => [...card.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);

test('卡片里直接换座位，不再弹出窗口', async () => {
  teacher();
  const onUpdateSeat = jest.fn();
  await act(async () => root.render(<SeatingChart students={students} classId="c1" onUpdateSeat={onUpdateSeat} />));
  await act(async () => { seat('A1').click(); });
  const card = document.querySelector('[data-student-card="a"]');
  await act(async () => { cardButton(card, '换座位').click(); });
  const form = card.querySelector('[data-card-form="seat"]');
  // 被占用的座位不能换
  await act(async () => { setInput(form.querySelector('input'), 'b1'); });
  await act(async () => { cardButton(form, '确定').click(); });
  expect(api.post).not.toHaveBeenCalled();
  await act(async () => { setInput(form.querySelector('input'), 'c2'); });
  await act(async () => { cardButton(form, '确定').click(); });
  expect(api.post).toHaveBeenCalledWith('/auth/update-seat', { userId: 'a', classId: 'c1', seatNumber: 'C2' });
  expect(onUpdateSeat.mock.calls[0][0].find(s => s._id === 'a').seatNumber).toBe('C2');
  expect(document.querySelector('.ant-modal')).toBeNull();
});

test('卡片里直接调积分', async () => {
  teacher();
  addStudentPoints.mockResolvedValue({ success: true, newBalance: 120 });
  await act(async () => root.render(<SeatingChart students={students} classId="c1" />));
  await act(async () => { seat('B1').click(); });
  const card = document.querySelector('[data-student-card="b"]');
  await act(async () => { cardButton(card, '调积分').click(); });
  const form = card.querySelector('[data-card-form="points"]');
  await act(async () => { form.querySelectorAll('.ant-segmented-item')[1].click(); });
  const reason = form.querySelector('input[placeholder="原因（可不填）"]');
  await act(async () => { setInput(reason, '上课说话'); });
  await act(async () => { cardButton(form, '确定').click(); });
  expect(addStudentPoints).toHaveBeenCalledWith('b', -10, '上课说话');
});
