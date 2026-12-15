/**
 * 举手时可选的知识点（表格、演示文稿类活动）
 * 与考试系统 common/platform_bridge.py 的 SKILL_OF_CHECK 一致：考试系统把评分点按检查类型归成这些知识点，
 * 学生首页“已掌握”也用这些名称；改名时两边一起改
 */
const EXCEL_SKILLS = [
  '输入数据', '公式与函数', '字体设置', '填充颜色', '边框', '对齐方式', '数字格式', '合并单元格', '工作表操作',
  '行高和列宽', '冻结窗格', '条件格式', '数据验证', '图表', '定义名称', '清除内容和格式', '筛选'
];
const PPT_SKILLS = [
  '幻灯片的增删和复制', '输入文字', '文字格式', '插入和编辑对象', '插入图片', '插入音频和视频', '表格',
  '幻灯片版式', '备注', '动画', '切换效果', '超链接', '幻灯片背景', '放映设置'
];
const OTHER = '其他问题';
const GROUPS = { excel: { name: '表格', skills: EXCEL_SKILLS }, ppt: { name: '演示文稿', skills: PPT_SKILLS } };

/**
 * 活动用哪几组知识点：在线表格为表格；练习按允许提交的格式和自动评分设置；
 * 考试系统练习按这张试卷记录过的知识点（还没有记录时两组都给）
 * @param {object} activity 课时活动
 * @param {string[]} paperSkills 考试系统练习：这张试卷记录过的知识点
 * @returns {Array<{ name, skills }>} 不是表格、演示文稿类活动时为 []
 */
function skillGroupsFor(activity, paperSkills = []) {
  if (!activity) return [];
  if (activity.type === 'spreadsheet') return [GROUPS.excel];
  if (activity.type === 'practice') {
    const formats = (activity.allowedFormats || []).map(f => String(f).toUpperCase());
    const out = [];
    if (formats.some(f => f === 'XLS' || f === 'XLSX') || activity.excelGradingSettings?.enabled) out.push(GROUPS.excel);
    if (formats.some(f => f === 'PPT' || f === 'PPTX') || activity.pptGradingSettings?.enabled) out.push(GROUPS.ppt);
    return out;
  }
  if (activity.type === 'examsys') {
    const out = [GROUPS.excel, GROUPS.ppt].filter(g => g.skills.some(s => paperSkills.includes(s)));
    return out.length ? out : [GROUPS.excel, GROUPS.ppt];
  }
  return [];
}

/** 这道活动要求选知识点时，学生提交的知识点是否有效（含“其他问题”） */
const validSkill = (groups, skill) => skill === OTHER || groups.some(g => g.skills.includes(skill));

const MAX_SKILLS = 3;
const clean = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();

/**
 * 举手内容：选的知识点（最多 3 个，“其他问题”不能和知识点同时选）+ 学生自己写的备注
 * @param {Array} groups 可选的知识点分组；为空时不要求选知识点，只看备注
 * @param {string[]|string} skills 选的知识点（旧版客户端传单个 skill）
 * @param {string} note 备注（最多 50 字）
 * @returns {{ error } | { skills, note, text }} text 为显示用：“知识点1、知识点2：备注”
 */
function composeRequest(groups, skills, note) {
  const n = clean(note);
  if (n.length > 50) return { error: '最多 50 个字' };
  const picked = [...new Set((Array.isArray(skills) ? skills : [skills]).map(clean).filter(Boolean))];
  if (!groups.length) return n ? { skills: [], note: n, text: n } : { error: '请输入问题描述' };
  if (!picked.length || picked.some(s => !validSkill(groups, s))) return { error: '请选择需要帮助的知识点' };
  if (picked.includes(OTHER)) {
    if (picked.length > 1) return { error: '“其他问题”不能和知识点同时选' };
    return n ? { skills: [], note: n, text: n, other: true } : { error: '请写清楚遇到的问题' };
  }
  if (picked.length > MAX_SKILLS) return { error: `最多选 ${MAX_SKILLS} 个知识点` };
  return { skills: picked, note: n, text: `${picked.join('、')}${n ? `：${n}` : ''}` };
}

/** 考试系统练习这张试卷记录过的知识点（知识点按考试名称记录，用试卷编号找到用过这张试卷的考试） */
async function paperSkillsOf(activity) {
  const paperKey = activity?.type === 'examsys' ? String(activity.examsysSettings?.paperKey || '') : '';
  if (!paperKey) return [];
  const { ExamPractice } = require('../models/ExamPractice');
  const SkillMastery = require('../models/SkillMastery');
  const titles = await ExamPractice.distinct('title', { paperKey });
  return titles.length ? SkillMastery.distinct('skill', { paper: { $in: titles } }) : [];
}

const ALL_GROUPS = [GROUPS.excel, GROUPS.ppt];

module.exports = { EXCEL_SKILLS, PPT_SKILLS, OTHER, MAX_SKILLS, ALL_GROUPS, skillGroupsFor, validSkill, composeRequest, paperSkillsOf };
