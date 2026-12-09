import { describeDiff, formatDuration } from './SystemTimeCard';

test('formats time differences briefly', () => {
  expect(formatDuration(3000)).toBe('3 秒');
  expect(formatDuration(-123000)).toBe('2 分 3 秒');
  expect(formatDuration(3600 * 1000 + 5 * 60000)).toBe('1 小时 5 分');
  expect(formatDuration(3 * 86400000 + 2 * 3600000)).toBe('3 天 2 小时');
});

test('describes server clock as fast, slow or matching', () => {
  expect(describeDiff(1500)).toEqual({ text: '一致', ok: true });
  expect(describeDiff(90000)).toEqual({ text: '服务器快 1 分 30 秒', ok: false });
  expect(describeDiff(-5000)).toEqual({ text: '服务器慢 5 秒', ok: false });
});
