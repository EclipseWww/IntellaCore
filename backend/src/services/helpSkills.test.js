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

test('composeRequest: up to 3 skills, note optional and kept separately; other needs a note and stands alone', () => {
  const { composeRequest } = require('./helpSkills');
  const groups = skillGroupsFor({ type: 'spreadsheet' });
  assert.deepEqual(composeRequest(groups, ['合并单元格', '条件格式'], ''), { skills: ['合并单元格', '条件格式'], note: '', text: '合并单元格、条件格式' });
  assert.deepEqual(composeRequest(groups, ['图表'], '  老师 快来 '), { skills: ['图表'], note: '老师 快来', text: '图表：老师 快来' });
  assert.deepEqual(composeRequest(groups, '图表', ''), { skills: ['图表'], note: '', text: '图表' }, 'old client sends one skill');
  assert.equal(composeRequest(groups, [], '不会').error, '请选择需要帮助的知识点');
  assert.equal(composeRequest(groups, ['动画'], '').error, '请选择需要帮助的知识点');
  assert.equal(composeRequest(groups, ['输入数据', '边框', '筛选', '图表'], '').error, '最多选 3 个知识点');
  assert.equal(composeRequest(groups, [OTHER], '').error, '请写清楚遇到的问题');
  assert.equal(composeRequest(groups, [OTHER, '图表'], 'x').error, '“其他问题”不能和知识点同时选');
  assert.deepEqual(composeRequest(groups, [OTHER], '文件打不开'), { skills: [], note: '文件打不开', text: '文件打不开', other: true }, 'other goes to the teacher only');
  assert.deepEqual(composeRequest([], undefined, '语法错误'), { skills: [], note: '语法错误', text: '语法错误' });
  assert.equal(composeRequest([], undefined, '').error, '请输入问题描述');
  assert.equal(composeRequest(groups, ['图表'], 'x'.repeat(51)).error, '最多 50 个字');
});
