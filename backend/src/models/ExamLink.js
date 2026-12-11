const mongoose = require('mongoose');

/**
 * 考试系统（itexamsys）联动密钥：每位教师一个。
 * 考试系统教师端带着密钥调用 /api/examsys，只能操作这位教师任教的班级。只保存密钥的哈希。
 */
const examLinkSchema = new mongoose.Schema({
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  keyHash: { type: String, required: true, unique: true },
  keyTail: { type: String, default: '' }, // 密钥最后 4 位，界面上提示用的是哪一把
  lastUsedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('ExamLink', examLinkSchema);
