const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const examLinkSnapshotSchema = new mongoose.Schema({
  clientId: { type: String, default: '' },
  identityKey: { type: String, default: '' },
  examName: { type: String, default: '' },
  examNumber: { type: String, default: '' },
  ip: { type: String, default: '' },
  machineId: { type: String, default: '' },
  examStatus: { type: String, default: '' },
  student: { type: ObjectId, ref: 'User', default: null },
  studentName: { type: String, default: '' },
  username: { type: String, default: '' },
  seat: { type: String, default: '' },
  matchBy: { type: String, enum: ['manual', 'name', 'username', 'ip', null], default: null },
  score: { type: Number, default: null },
  maxScore: { type: Number, default: null },
  submitted: { type: Boolean, default: false } // 交过卷（score 为交卷的最好成绩）；否则 score 为评分预览的成绩
}, { _id: false });

/**
 * 考试系统练习：考试系统里的一场考试（课堂练习），对应平台上一个正在上课的班级。
 * 学生在考试系统里举手、评分，平台按这里的成绩判断谁做完了（可以帮别人）、积分是否发放。
 */
const examPracticeSchema = new mongoose.Schema({
  teacher: { type: ObjectId, ref: 'User', required: true }, // 班级的负责教师
  link: { type: ObjectId, ref: 'ExamLink', default: null }, // 同步用的密钥（哪个机房的考试系统）
  class: { type: ObjectId, ref: 'Class', required: true },
  sessionKey: { type: String, required: true }, // 考试系统的场次（教师端的 session_id 等）
  title: { type: String, default: '' },
  paperKey: { type: String, default: '' }, // 考试系统的试卷编号（对应课时里的“考试系统练习”活动）
  maxScore: { type: Number, default: 0 },
  lastSyncAt: { type: Date, default: Date.now },
  links: { type: [examLinkSnapshotSchema], default: [] } // 最近一次同步的账号关联快照
}, { timestamps: true });

examPracticeSchema.index({ teacher: 1, sessionKey: 1, class: 1 }, { unique: true });
examPracticeSchema.index({ class: 1, lastSyncAt: -1 });

/**
 * 教师手动确认的考试账号与平台学生对应关系（按班记住，后续场次自动沿用）
 */
const examBindingSchema = new mongoose.Schema({
  class: { type: ObjectId, ref: 'Class', required: true },
  identityKey: { type: String, required: true },
  examName: { type: String, default: '' },
  examNumber: { type: String, default: '' },
  ip: { type: String, default: '' },
  student: { type: ObjectId, ref: 'User', required: true },
  updatedBy: { type: ObjectId, ref: 'User', default: null }
}, { timestamps: true });

examBindingSchema.index({ class: 1, identityKey: 1 }, { unique: true });

/** 学生在考试系统里的一次评分（评分预览或交卷） */
const examAttemptSchema = new mongoose.Schema({
  practice: { type: ObjectId, ref: 'ExamPractice', required: true },
  class: { type: ObjectId, ref: 'Class', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  score: { type: Number, required: true },
  maxScore: { type: Number, default: 0 },
  kind: { type: String, enum: ['preview', 'submit'], default: 'preview' },
  lost: { type: [String], default: [] },   // 没得分的评分点
  passed: { type: [String], default: [] }, // 得分的评分点
  skills: { type: [String], default: [] }, // 做对的知识点（评分点按检查类型归并）
  parts: {                                 // 分项得分：每道操作题、每道打字题、选择判断题合计
    type: [{ _id: false, kind: String, key: String, label: String, score: Number, maxScore: Number }],
    default: undefined
  },
  at: { type: Date, default: Date.now }
}, { timestamps: false });

examAttemptSchema.index({ practice: 1, student: 1, at: -1 });

// 评分记录只用于课堂上的互助，保留 30 天
examAttemptSchema.index({ at: 1 }, { expireAfterSeconds: 30 * 86400 });

module.exports = {
  ExamPractice: mongoose.model('ExamPractice', examPracticeSchema),
  ExamAttempt: mongoose.model('ExamAttempt', examAttemptSchema),
  ExamBinding: mongoose.model('ExamBinding', examBindingSchema)
};
