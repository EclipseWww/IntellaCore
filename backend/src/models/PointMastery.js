const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/**
 * 学生对考试系统评分点的掌握情况（按班、试卷、评分点汇总，学期内一直保留）
 * 每次评分（评分预览或交卷）时更新：得分记为“已掌握”，一直没得分的为“未掌握”
 */
const pointMasterySchema = new mongoose.Schema({
  class: { type: ObjectId, ref: 'Class', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  paper: { type: String, required: true },  // 试卷（考试系统的考试名称）
  point: { type: String, required: true },  // 评分点
  passed: { type: Boolean, default: false }, // 得过分
  passedAt: { type: Date, default: null },   // 第一次得分
  lostCount: { type: Number, default: 0 },   // 得分前没得分的次数
  lastAt: { type: Date, default: Date.now }
}, { timestamps: false });

pointMasterySchema.index({ class: 1, paper: 1, student: 1, point: 1 }, { unique: true });
pointMasterySchema.index({ student: 1, passed: 1 });

module.exports = mongoose.model('PointMastery', pointMasterySchema);
