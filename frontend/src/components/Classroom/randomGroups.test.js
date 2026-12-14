import { makeGroups, groupsToText, sortBySeat, groupBySeatMap } from './randomGroups';

const mk = (id, seat, online = true) => ({ _id: id, name: `学生${id}`, seatNumber: seat, isOnlineToday: online });

// 两排各 4 人 + 1 人无座位 + 1 人离线
const students = [
  mk('a1', 'A1'), mk('b1', 'B1'), mk('c1', 'C1'), mk('d1', 'D1'),
  mk('a2', 'A2'), mk('b2', 'B2'), mk('c2', 'C2'), mk('d2', 'D2'),
  mk('x', null), mk('off', 'E1', false)
];
const ids = (groups) => groups.map(g => g.map(s => s._id));
const sizes = (groups) => groups.map(g => g.length);

test('只分今天在线的学生', () => {
  const all = makeGroups(students, { count: 3, mode: 'random' }).flat().map(s => s._id);
  expect(all).toHaveLength(9);
  expect(all).not.toContain('off');
  expect(new Set(all).size).toBe(9);
});

test('按组数分，各组人数差不超过 1', () => {
  for (let k = 1; k <= 9; k += 1) {
    const groups = makeGroups(students, { count: k, mode: 'random' });
    expect(groups).toHaveLength(k);
    expect(Math.max(...sizes(groups)) - Math.min(...sizes(groups))).toBeLessThanOrEqual(1);
  }
});

test('按每组人数分，组数为 ceil(人数/size)', () => {
  expect(makeGroups(students, { size: 2, mode: 'random' })).toHaveLength(5);
  expect(makeGroups(students, { size: 3, mode: 'random' })).toHaveLength(3);
  const g4 = makeGroups(students, { size: 4, mode: 'random' });
  expect(g4).toHaveLength(3);
  expect(sizes(g4)).toEqual([3, 3, 3]);
});

test('按座位相邻：同一排在同一组，无座位排最后', () => {
  const sorted = sortBySeat([mk('b2', 'B2'), mk('x', null), mk('a2', 'A2'), mk('c1', 'C1'), mk('a1', 'A1')]);
  expect(sorted.map(s => s._id)).toEqual(['a1', 'c1', 'a2', 'b2', 'x']);

  const eight = students.slice(0, 8);
  expect(ids(makeGroups(eight, { count: 2, mode: 'seat' }))).toEqual([
    ['a1', 'b1', 'c1', 'd1'],
    ['a2', 'b2', 'c2', 'd2']
  ]);
  const withNoSeat = makeGroups(students, { size: 4, mode: 'seat' });
  expect(withNoSeat[withNoSeat.length - 1].map(s => s._id)).toContain('x');
});

test('注入 rng 时结果确定', () => {
  const rng = () => 0;
  const a = ids(makeGroups(students, { count: 3, mode: 'random' }, rng));
  const b = ids(makeGroups(students, { count: 3, mode: 'random' }, rng));
  expect(a).toEqual(b);
  // rng 恒为 0：Fisher–Yates 每步与第 0 位交换
  expect(a.flat()).toEqual(['b1', 'c1', 'd1', 'a2', 'b2', 'c2', 'd2', 'x', 'a1']);
});

test('边界：无人在线返回 []，组数大于人数按人数封顶', () => {
  expect(makeGroups([], { count: 4 })).toEqual([]);
  expect(makeGroups(undefined, { count: 4 })).toEqual([]);
  expect(makeGroups([mk('off', 'A1', false)], { count: 2 })).toEqual([]);
  const three = students.slice(0, 3);
  const groups = makeGroups(three, { count: 10, mode: 'seat' });
  expect(sizes(groups)).toEqual([1, 1, 1]);
});

test('groupsToText 生成复制文本', () => {
  expect(groupsToText([[{ name: '张三' }, { name: '李四' }], [{ name: '王五' }]]))
    .toBe('第1组：张三、李四\n第2组：王五');
  expect(groupsToText([])).toBe('');
});

describe('分组结果存储', () => {
  const React = require('react');
  const { act } = React;
  const { createRoot } = require('react-dom/client');
  // 简易 renderHook：用 createRoot 挂一个只调用 hook 的组件
  const renderHook = (hook, { initialProps } = {}) => {
    const result = { current: null };
    const container = document.createElement('div');
    const root = createRoot(container);
    const Probe = (props) => { result.current = hook(props); return null; };
    const rerender = (props) => act(() => root.render(React.createElement(Probe, props)));
    rerender(initialProps);
    return { result, rerender, unmount: () => act(() => root.unmount()) };
  };
  beforeAll(() => { global.IS_REACT_ACT_ENVIRONMENT = true; });
  const { loadGroupIds, saveGroupIds, groupsStorageKey, restoreGroups, useGroups } = require('./randomGroups');
  const { todayKey } = require('./randomPick');
  beforeEach(() => window.localStorage.clear());

  test('按班级和日期保存，换班或换天为空', () => {
    saveGroupIds('c1', [['a', 'b'], ['c']], '2026-12-14');
    expect(loadGroupIds('c1', '2026-12-14')).toEqual([['a', 'b'], ['c']]);
    expect(loadGroupIds('c2', '2026-12-14')).toEqual([]);
    expect(loadGroupIds('c1', '2026-12-15')).toEqual([]);
  });

  test('写入当天记录时清掉往日记录；存储损坏返回空', () => {
    saveGroupIds('c1', [['a']], '2026-12-13');
    saveGroupIds('c1', [['b']], '2026-12-14');
    expect(window.localStorage.getItem(groupsStorageKey('c1', '2026-12-13'))).toBeNull();
    window.localStorage.setItem(groupsStorageKey('c1', '2026-12-14'), '{bad');
    expect(loadGroupIds('c1', '2026-12-14')).toEqual([]);
  });

  test('还原时丢弃已不存在的学生和空组', () => {
    const list = [mk('a', 'A1'), mk('b', 'B1')];
    const groups = restoreGroups([['a', 'x'], ['y'], ['b']], list);
    expect(groups.map(g => g.map(s => s._id))).toEqual([['a'], ['b']]);
  });

  test('useGroups 只存 id，刷新后按当前名单还原，换班为空', () => {
    const list = [mk('a', 'A1'), mk('b', 'B1'), mk('c', 'C1')];
    const { result, unmount } = renderHook(({ cls }) => useGroups(cls, list), { initialProps: { cls: 'c1' } });
    act(() => result.current.setGroups([[list[0], list[1]], [list[2]]]));
    expect(JSON.parse(window.localStorage.getItem(groupsStorageKey('c1', todayKey())))).toEqual([['a', 'b'], ['c']]);
    unmount();

    const fewer = [list[0], list[2]];
    const again = renderHook(({ cls, students }) => useGroups(cls, students), { initialProps: { cls: 'c1', students: fewer } });
    expect(again.result.current.groups.map(g => g.map(s => s._id))).toEqual([['a'], ['c']]);
    again.rerender({ cls: 'c2', students: fewer });
    expect(again.result.current.groups).toEqual([]);
    again.rerender({ cls: 'c1', students: fewer });
    act(() => again.result.current.clearGroups());
    expect(again.result.current.groups).toEqual([]);
    expect(window.localStorage.getItem(groupsStorageKey('c1', todayKey()))).toBeNull();
  });
});

test('groupBySeatMap 生成学生 id → 组号', () => {
  expect(groupBySeatMap([[{ _id: 'a' }, { _id: 'b' }], [{ _id: 'c' }]])).toEqual({ a: 1, b: 1, c: 2 });
  expect(groupBySeatMap([])).toEqual({});
  expect(groupBySeatMap(null)).toEqual({});
});
