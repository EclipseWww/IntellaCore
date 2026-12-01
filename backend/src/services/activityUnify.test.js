const test = require('node:test');
const assert = require('node:assert/strict');
const { unifyActivity } = require('./activityUnify');

test('练习保持练习类型，description 移到 AI 提示词', () => {
  const { set, unset } = unifyActivity({ type: 'practice', content: '完成表格', description: '检查公式' });
  assert.equal(set.type, undefined);
  assert.equal(set.aiPrompt, '检查公式');
  assert.deepEqual(unset, ['description']);
});

test('各类型设置中的说明移到活动说明，已有内容时追加在后面且不重复', () => {
  assert.equal(unifyActivity({ type: 'python', pythonSettings: { instructions: '写一个循环' } }).set.content, '写一个循环');
  assert.equal(unifyActivity({ type: 'html', content: '旧说明', htmlSettings: { instructions: '新提示' } }).set.content, '旧说明\n\n新提示');
  const same = unifyActivity({ type: 'flowchart', content: '画流程图', flowchartSettings: { instructions: '画流程图' } });
  assert.equal(same.set.content, undefined);
  assert.deepEqual(same.unset, ['flowchartSettings.instructions']);
});

test('已统一的活动没有修改；已有 AI 提示词时不覆盖', () => {
  assert.deepEqual(unifyActivity({ type: 'reading', content: 'x' }).changes, []);
  assert.equal(unifyActivity({ type: 'reading', aiPrompt: '新', description: '旧' }).set.aiPrompt, undefined);
  assert.equal(unifyActivity({ type: 'discussion' }).set.type, 'reading');
});
