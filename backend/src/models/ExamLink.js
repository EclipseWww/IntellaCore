const mongoose = require('mongoose');

/**
 * 考试系统（itexamsys）联动密钥：每个机房一把，由管理员在“系统设置 → 考试系统联动”生成。
 * 机房的考试系统教师端填一次密钥，哪位老师在这个机房上课都能联动：平台在选了这个机房、正在上课的班级里找本场考试的班级。
 * 旧版本按教师生成的密钥（teacher）继续有效，只能操作这位教师任教的班级；不再新建。只保存密钥的哈希。
 */
const examLinkSchema = new mongoose.Schema({
  room: { type: mongoose.Schema.Types.ObjectId, ref: 'ClassroomLayout', default: undefined },
  teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: undefined }, // 旧版本：教师密钥
  keyHash: { type: String, required: true, unique: true },
  keyTail: { type: String, default: '' }, // 密钥最后 4 位，界面上提示用的是哪一把
  lastUsedAt: { type: Date, default: null },
  // 考试系统教师端同步过来的试卷列表（课时里添加“考试系统练习”时选择）
  papers: { type: [{ _id: false, key: String, title: String }], default: [] },
  papersAt: { type: Date, default: null }
}, { timestamps: true });

examLinkSchema.index({ room: 1 }, { unique: true, partialFilterExpression: { room: { $type: 'objectId' } } });
examLinkSchema.index({ teacher: 1 }, { unique: true, partialFilterExpression: { teacher: { $type: 'objectId' } } });

module.exports = mongoose.model('ExamLink', examLinkSchema);
