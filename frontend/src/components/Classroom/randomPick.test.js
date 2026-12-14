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
