const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/**
 * 学生在考试系统练习中的知识点掌握情况（学生首页“已掌握”）
 * 知识点由考试系统按评分点的检查类型归并（如所有“合并单元格 A2:E2”都算“合并单元格”），
 * 同一知识点的评分点在一次评分里全部得分才算做对；做对过一次就算掌握
 */
const skillMasterySchema = new mongoose.Schema({
  class: { type: ObjectId, ref: 'Class', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  paper: { type: String, required: true },  // 试卷（考试系统的考试名称）
  skill: { type: String, required: true },  // 知识点
  passed: { type: Boolean, default: false }, // 做对过
  passedAt: { type: Date, default: null },   // 第一次做对
  lostCount: { type: Number, default: 0 },   // 做对前没做对的次数
  lastAt: { type: Date, default: Date.now }
}, { timestamps: false });

skillMasterySchema.index({ class: 1, paper: 1, student: 1, skill: 1 }, { unique: true });
skillMasterySchema.index({ student: 1, passed: 1 });

module.exports = mongoose.model('SkillMastery', skillMasterySchema);
