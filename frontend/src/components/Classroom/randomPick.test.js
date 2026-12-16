import { pickRandom } from './randomPick';

const students = [
  { _id: 'a', name: '张三', isOnlineToday: true },
  { _id: 'b', name: '李四', isOnlineToday: false },
  { _id: 'c', name: '王五', isOnlineToday: true },
  { _id: 'd', name: '赵六', isOnlineToday: true }
];

test('只从在线学生里抽', () => {
  for (let i = 0; i < 50; i += 1) {
    expect(pickRandom(students, [])._id).not.toBe('b');
  }
});

test('排除已抽过的学生', () => {
  for (let i = 0; i < 50; i += 1) {
    expect(pickRandom(students, ['a', 'c'])._id).toBe('d');
  }
});

test('全部抽过或无人在线时返回 null', () => {
  expect(pickRandom(students, ['a', 'c', 'd'])).toBeNull();
  expect(pickRandom([{ _id: 'x', isOnlineToday: false }], [])).toBeNull();
  expect(pickRandom(undefined, [])).toBeNull();
});

test('注入 rng 时结果确定', () => {
  expect(pickRandom(students, [], () => 0)._id).toBe('a');
  expect(pickRandom(students, [], () => 0.5)._id).toBe('c');
  expect(pickRandom(students, [], () => 0.999)._id).toBe('d');
  expect(pickRandom(students, ['a'], () => 0)._id).toBe('c');
});

describe('已抽名单存储', () => {
  const { loadPickedIds, savePickedIds, pickStorageKey } = require('./randomPick');
  beforeEach(() => window.localStorage.clear());

  test('按班级和日期保存，换班或换天互不影响', () => {
    savePickedIds('c1', ['a', 'b'], '2026-12-14');
    expect(loadPickedIds('c1', '2026-12-14')).toEqual(['a', 'b']);
    expect(loadPickedIds('c2', '2026-12-14')).toEqual([]);
    expect(loadPickedIds('c1', '2026-12-15')).toEqual([]);
  });

  test('写入当天记录时清掉往日记录', () => {
    savePickedIds('c1', ['a'], '2026-12-13');
    savePickedIds('c1', ['b'], '2026-12-14');
    expect(window.localStorage.getItem(pickStorageKey('c1', '2026-12-13'))).toBeNull();
    expect(loadPickedIds('c1', '2026-12-14')).toEqual(['b']);
  });

  test('存储损坏时返回空名单', () => {
    window.localStorage.setItem(pickStorageKey('c1', '2026-12-14'), '{bad');
    expect(loadPickedIds('c1', '2026-12-14')).toEqual([]);
  });
});
