const test = require('node:test');
const assert = require('node:assert/strict');
const { skillGroupsFor, validSkill, OTHER } = require('./helpSkills');

const names = groups => groups.map(g => g.name);

test('skillGroupsFor: spreadsheet / practice by formats or auto grading / examsys by recorded skills / others none', () => {
  assert.deepEqual(names(skillGroupsFor({ type: 'spreadsheet' })), ['表格']);
  assert.deepEqual(names(skillGroupsFor({ type: 'practice', allowedFormats: ['XLSX'] })), ['表格']);
  assert.deepEqual(names(skillGroupsFor({ type: 'practice', allowedFormats: ['ppt'] })), ['演示文稿']);
  assert.deepEqual(names(skillGroupsFor({ type: 'practice', allowedFormats: [], pptGradingSettings: { enabled: true } })), ['演示文稿']);
  assert.deepEqual(names(skillGroupsFor({ type: 'practice', allowedFormats: ['XLS', 'PPTX'] })), ['表格', '演示文稿']);
  assert.deepEqual(names(skillGroupsFor({ type: 'practice', allowedFormats: ['PY'] })), []);
  assert.deepEqual(names(skillGroupsFor({ type: 'examsys' }, ['动画', '切换效果'])), ['演示文稿']);
  assert.deepEqual(names(skillGroupsFor({ type: 'examsys' }, [])), ['表格', '演示文稿'], 'paper not graded yet: both');
  assert.deepEqual(names(skillGroupsFor({ type: 'python' })), []);
  assert.deepEqual(skillGroupsFor(null), []);
});

test('validSkill accepts listed skills and the other option only', () => {
  const groups = skillGroupsFor({ type: 'spreadsheet' });
  assert.equal(validSkill(groups, '合并单元格'), true);
  assert.equal(validSkill(groups, OTHER), true);
  assert.equal(validSkill(groups, '动画'), false);
  assert.equal(validSkill(groups, ''), false);
});
