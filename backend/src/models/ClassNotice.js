const mongoose = require('mongoose');

/**
 * 课堂通知：老师在上课时发给本班学生，学生必须点“知道了”，本节课内可以回看。
 * 不挂在 LessonSession 上：不在课表时间里手动上课时可能没有课节记录。
 * expiresAt 取本节课下课时间，过期或班级下课后学生不再看到。
 */
const classNoticeSchema = new mongoose.Schema({
  class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class', required: true },
  session: { type: mongoose.Schema.Types.ObjectId, ref: 'LessonSession', default: null },
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 200 },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });

classNoticeSchema.index({ class: 1, expiresAt: -1 });

module.exports = mongoose.model('ClassNotice', classNoticeSchema);
