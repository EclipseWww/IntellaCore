const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeExtensions, DEFAULT_RESOURCE_EXTENSIONS, BLOCKED_RESOURCE_EXTENSIONS } = require('./resourceFileTypes');

test('整理管理员填写的类型：小写、补点、去重、去空', () => {
  assert.deepEqual(normalizeExtensions(['PDF', '.docx', ' html ', '.pdf', '']).extensions, ['.pdf', '.docx', '.html']);
});

test('拒绝可执行程序、脚本和无效的扩展名', () => {
  for (const ext of ['exe', '.BAT', '.js', '.hta', '.lnk']) {
    assert.match(normalizeExtensions(['.pdf', ext]).error, /不允许上传/);
  }
  assert.match(normalizeExtensions(['.p df']).error, /不是有效的扩展名/);
  assert.match(normalizeExtensions(['../x']).error, /不是有效的扩展名/);
  assert.match(normalizeExtensions([]).error, /至少保留/);
  assert.match(normalizeExtensions('.pdf').error, /列表/);
  assert.match(normalizeExtensions([1]).error, /文字/);
  assert.match(normalizeExtensions(Array.from({ length: 101 }, (_, i) => `.x${i}`)).error, /最多/);
});

test('默认列表包含 HTML 网页且不含被禁止的类型', () => {
  assert.ok(DEFAULT_RESOURCE_EXTENSIONS.includes('.html'));
  assert.ok(DEFAULT_RESOURCE_EXTENSIONS.every(ext => !BLOCKED_RESOURCE_EXTENSIONS.includes(ext)));
  assert.deepEqual(normalizeExtensions(DEFAULT_RESOURCE_EXTENSIONS).extensions, DEFAULT_RESOURCE_EXTENSIONS);
});
