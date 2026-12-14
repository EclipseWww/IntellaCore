const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/**
 * 一键打开考试系统的登录凭证：学生在课时页点“打开考试系统”时生成，
 * 考试系统学生端把它交给教师端，教师端向平台换取学生姓名后自动登录。2 分钟内有效，只能用一次
 */
const examTicketSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  student: { type: ObjectId, ref: 'User', required: true },
  class: { type: ObjectId, ref: 'Class', required: true },
  teacher: { type: ObjectId, ref: 'User', required: true },
  link: { type: ObjectId, ref: 'ExamLink', default: null }, // 只能由这把密钥对应的考试系统换取
  lesson: { type: ObjectId, ref: 'Lesson', required: true },
  activityId: { type: String, required: true },
  paperKey: { type: String, default: '' },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now }
});

examTicketSchema.index({ student: 1, paperKey: 1, usedAt: -1 });
// 用过或过期的凭证保留 1 天（成绩按最近使用的凭证对应到课时活动），之后自动删除
examTicketSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

module.exports = mongoose.model('ExamTicket', examTicketSchema);
