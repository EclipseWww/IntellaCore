const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// 只加载 lessonController 中的纯函数 activityForStudent，其余依赖用空对象代替
function loadLessonController() {
  const context = { module: { exports: {} }, require: () => ({}), console, Date, Map, Set, Number, String, Promise };
  context.exports = context.module.exports;
  vm.runInNewContext(fs.readFileSync(require.resolve('./lessonController'), 'utf8'), context);
  return context.module.exports;
}

const { activityForStudent } = loadLessonController();

test('学生端看不到填空的标准答案，只保留“有答案”的标记', () => {
  const activity = { type: 'fillblank', fillBlankSettings: { content: '端口是{{blank:80}}，备注{{blank:}}，协议{{blank: HTTPS }}', showCorrectAfterSubmit: true } };
  const result = activityForStudent(activity);
  assert.equal(result.fillBlankSettings.content, '端口是{{blank:*}}，备注{{blank:}}，协议{{blank:*}}');
  assert.equal(result.fillBlankSettings.showCorrectAfterSubmit, true);
  assert.equal(activity.fillBlankSettings.content.includes('80'), true, '不修改原数据');
});

test('学生端看不到流程图参考答案和活动参考答案', () => {
  const result = activityForStudent({ type: 'flowchart', referenceAnswer: 'x', flowchartSettings: { instructions: '画图', referenceAnswer: '{"nodes":[]}' } });
  assert.equal(result.referenceAnswer, undefined);
  assert.equal(result.flowchartSettings.referenceAnswer, undefined);
  assert.equal(result.flowchartSettings.instructions, '画图');
});
