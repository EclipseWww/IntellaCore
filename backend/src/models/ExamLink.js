const mongoose = require('mongoose');

/**
 * 考试系统（itexamsys）联动密钥：每位教师一个，由管理员在“系统设置 → 考试系统联动”生成。
 * 考试系统教师端带着密钥调用 /api/examsys，只能操作这位教师任教的班级。只保存密钥的哈希。
 */
const examLinkSchema = new mongoose.Schema({
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  keyHash: { type: String, required: true, unique: true },
  keyTail: { type: String, default: '' }, // 密钥最后 4 位，界面上提示用的是哪一把
  lastUsedAt: { type: Date, default: null },
  // 考试系统教师端同步过来的试卷列表（课时里添加“考试系统练习”时选择）
  papers: { type: [{ _id: false, key: String, title: String }], default: [] },
  papersAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('ExamLink', examLinkSchema);
