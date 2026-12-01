const test = require('node:test');
const assert = require('node:assert/strict');
const { extractCorrectAnswers, blankResults } = require('./fillBlankRoutes');

test('填空逐空判分：忽略大小写和首尾空格，没有标准答案的空返回 null', () => {
  const correct = extractCorrectAnswers('A{{blank:HTTP}} B{{blank:}} C{{blank:443}}');
  assert.deepEqual(correct, ['HTTP', '', '443']);
  assert.deepEqual(blankResults(correct, { 0: ' http ', 1: '随便', 2: '80' }), [true, null, false]);
  assert.deepEqual(blankResults(correct, new Map([['2', '443']])), [false, null, true]);
});
