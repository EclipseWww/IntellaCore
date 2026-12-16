import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { message } from 'antd';
import RandomGroupModal from './RandomGroupModal';

const students = [
  { _id: 'a', name: '张三', seatNumber: 'A1', isOnlineToday: true },
  { _id: 'b', name: '李四', seatNumber: 'A2', isOnlineToday: true },
  { _id: 'c', name: '王五', seatNumber: 'B1', isOnlineToday: true },
  { _id: 'd', name: '赵六', seatNumber: 'B2', isOnlineToday: true },
  { _id: 'e', name: '孙七', seatNumber: 'C1', isOnlineToday: true },
  { _id: 'f', name: '周八', seatNumber: 'C2', isOnlineToday: false }
];

let container;
let root;
const originalStyle = window.getComputedStyle;
const originalClipboard = navigator.clipboard;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  jest.spyOn(message, 'success').mockImplementation(() => {});
  jest.spyOn(message, 'error').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  window.getComputedStyle = originalStyle;
  Object.defineProperty(navigator, 'clipboard', { value: originalClipboard, configurable: true });
  await act(async () => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const findButton = (text) => Array.from(document.body.querySelectorAll('button'))
  .find(b => b.textContent.replace(/\s/g, '') === text);

const groups = [
  [students[0], students[1]],
  [students[2], students[3], students[4]]
];

test('注入 groups 时显示各组组名、人数和姓名，按钮为“重新分组”', async () => {
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={groups} onGroups={() => {}} onClose={() => {}} />);
  });
  const cards = document.body.querySelectorAll('[data-testid="random-group-card"]');
  expect(cards).toHaveLength(2);
  expect(cards[0].textContent).toContain('第1组');
  expect(cards[0].textContent).toContain('2人');
  expect(cards[0].textContent).toContain('张三');
  expect(cards[1].textContent).toContain('3人');
  expect(cards[1].textContent).toContain('孙七');
  expect(findButton('重新分组')).toBeTruthy();
});

test('点“分组”调用 onGroups，默认 4 组，只分在线学生', async () => {
  const onGroups = jest.fn();
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={[]} onGroups={onGroups} onClose={() => {}} />);
  });
  expect(document.body.querySelector('[data-testid="random-group-grid"]')).toBeNull();
  await act(async () => { findButton('分组').click(); });
  expect(onGroups).toHaveBeenCalledTimes(1);
  const result = onGroups.mock.calls[0][0];
  expect(result).toHaveLength(4);
  const ids = result.flat().map(s => s._id).sort();
  expect(ids).toEqual(['a', 'b', 'c', 'd', 'e']);
});

test('按每组人数分：每组 2 人时 5 人分成 3 组', async () => {
  const onGroups = jest.fn();
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={[]} onGroups={onGroups} onClose={() => {}} />);
  });
  const option = Array.from(document.body.querySelectorAll('.ant-segmented-item'))
    .find(el => el.textContent === '按每组人数');
  await act(async () => { option.querySelector('input').click(); });
  const input = document.body.querySelector('input[aria-label="每组人数"]');
  expect(input).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  await act(async () => {
    setter.call(input, '2');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => { findButton('分组').click(); });
  expect(onGroups.mock.calls[0][0]).toHaveLength(3);
});

test('复制把分组文本写入剪贴板并提示“已复制”', async () => {
  const writeText = jest.fn().mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={groups} onGroups={() => {}} onClose={() => {}} />);
  });
  await act(async () => { findButton('复制').click(); });
  expect(writeText).toHaveBeenCalledWith('第1组：张三、李四\n第2组：王五、赵六、孙七');
  expect(message.success).toHaveBeenCalledWith('已复制');
});

test('剪贴板不可用时退回 execCommand', async () => {
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  document.execCommand = jest.fn().mockReturnValue(true);
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={groups} onGroups={() => {}} onClose={() => {}} />);
  });
  await act(async () => { findButton('复制').click(); });
  expect(document.execCommand).toHaveBeenCalledWith('copy');
  expect(message.success).toHaveBeenCalledWith('已复制');
  expect(document.body.querySelector('textarea')).toBeNull();
});

test('“清除分组”调用 onClear，没有结果时禁用', async () => {
  const onClear = jest.fn();
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={groups} onGroups={() => {}} onClear={onClear} onClose={() => {}} />);
  });
  await act(async () => { findButton('清除分组').click(); });
  expect(onClear).toHaveBeenCalledTimes(1);
  await act(async () => {
    root.render(<RandomGroupModal open students={students} groups={[]} onGroups={() => {}} onClear={onClear} onClose={() => {}} />);
  });
  expect(findButton('清除分组').disabled).toBe(true);
});
