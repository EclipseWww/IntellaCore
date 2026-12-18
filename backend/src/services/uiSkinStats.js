const User = require('../models/User');
const Class = require('../models/Class');
const { formatClassName } = require('../utils/className');
const {
  SKINS, FIXED_PALETTE_SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PATTERN, PALETTE_PRICE,
} = require('../config/uiSkins');

/**
 * 界面皮肤使用统计（教师、管理员看）：在读的行政班学生各用什么外观、配色，多少人花积分买过配色。
 * 自定义颜色（#rrggbb）合并为 custom；固定配色的外观（像素、水墨、自定义皮肤）按 default 算配色。
 * spent 是买配色和解锁自定义皮肤一共花的积分，customUnlocked 是解锁了自定义皮肤的人数。
 * classId 不为空时只统计这个班。
 */
const skinOf = value => (SKINS.includes(value) ? value : DEFAULT_SKIN);
const paletteKey = (value) => {
  const v = typeof value === 'string' ? value.toLowerCase() : '';
  if (!PALETTE_PATTERN.test(v)) return DEFAULT_PALETTE;
  return v.startsWith('#') ? 'custom' : v;
};
const effectivePalette = u => (FIXED_PALETTE_SKINS.includes(skinOf(u.uiSkin)) ? DEFAULT_PALETTE : paletteKey(u.uiPalette));

const tally = (values) => {
  const map = new Map();
  values.forEach(v => map.set(v, (map.get(v) || 0) + 1));
  return map;
};
const sortedCounts = map => [...map].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);

function summarize(students) {
  const owned = u => (u.uiOwnedPalettes || []).filter(p => typeof p === 'string');
  const changed = u => skinOf(u.uiSkin) !== DEFAULT_SKIN || effectivePalette(u) !== DEFAULT_PALETTE;
  return {
    students: students.length,
    changed: students.filter(changed).length,
    buyers: students.filter(u => owned(u).length > 0).length,
    purchases: students.reduce((n, u) => n + owned(u).length, 0),
    spent: students.reduce((n, u) => n + (Number(u.uiSkinSpent) || 0), 0),
    customUnlocked: students.filter(u => u.uiCustomUnlocked === true).length,
  };
}

async function skinStats({ classId } = {}) {
  const classFilter = { status: { $ne: 'archived' }, type: { $ne: 'elective' }, ...(classId ? { _id: classId } : {}) };
  const classes = await Class.find(classFilter).select('grade name type title').sort({ grade: -1, name: 1 }).lean();
  const ids = classes.map(c => c._id);
  const students = await User.find({ role: 'student', isActive: { $ne: false }, classId: { $in: ids } })
    .select('classId uiSkin uiPalette uiOwnedPalettes uiSkinSpent uiCustomUnlocked').lean();

  const skinCounts = tally(students.map(u => skinOf(u.uiSkin)));
  const byClass = new Map(classes.map(c => [String(c._id), []]));
  students.forEach(u => byClass.get(String(u.classId))?.push(u));

  return {
    price: PALETTE_PRICE,
    ...summarize(students),
    skins: SKINS.map(value => ({ value, count: skinCounts.get(value) || 0 })).sort((a, b) => b.count - a.count),
    palettes: sortedCounts(tally(students.map(effectivePalette))),
    bought: sortedCounts(tally(students.flatMap(u => (u.uiOwnedPalettes || []).map(paletteKey)))),
    classes: classes
      .map(c => ({ id: String(c._id), name: formatClassName(c), ...summarize(byClass.get(String(c._id))) }))
      .filter(c => c.students > 0),
  };
}

module.exports = { skinStats, summarize, effectivePalette };
