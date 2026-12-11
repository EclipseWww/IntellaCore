const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/**
 * 考试系统练习的成绩（课时里的“考试系统练习”活动，学生在考试系统里交卷后记录）
 * 计入平日成绩和积分：操作题单独算一项，选择判断题按测验算，打字题按打字算（每项最高 10 分）
 */
const examResultSchema = new mongoose.Schema({
  student: { type: ObjectId, ref: 'User', required: true },
  class: { type: ObjectId, ref: 'Class', required: true },
  lesson: { type: ObjectId, ref: 'Lesson', required: true },
  activityId: { type: String, required: true },
  practice: { type: ObjectId, ref: 'ExamPractice', default: null },
  paperKey: { type: String, default: '' },
  paperTitle: { type: String, default: '' },
  score: { type: Number, required: true },
  maxScore: { type: Number, required: true },
  parts: {
    type: [{ _id: false, kind: { type: String, enum: ['operation', 'objective', 'typing'] }, score: Number, maxScore: Number }],
    default: []
  },
  submittedAt: { type: Date, default: Date.now }
}, { timestamps: true });

examResultSchema.index({ student: 1, lesson: 1, activityId: 1 });
examResultSchema.index({ lesson: 1, activityId: 1 });
examResultSchema.index({ student: 1, submittedAt: -1 });

module.exports = mongoose.model('ExamResult', examResultSchema);
