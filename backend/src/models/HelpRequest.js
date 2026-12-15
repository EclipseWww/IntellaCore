const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/**
 * 课堂举手求助
 *
 * 状态：
 *   open     还没人处理（offer 不为空时正在派给某位同学，等他接受）
 *   helping  同学已接单，正在帮忙
 *   teacher  老师正在辅导
 *   resolved / cancelled / expired  已结束（expired：下课时还没结束，系统关闭）
 *
 * 积分（只给帮忙的同学）：同学帮忙后求助者点“解决了”（或帮忙的同学点“帮好了”后 2 分钟没确认）记为 pending，
 * 求助者在举手之后提交了这个活动（考试系统练习：举手后评分且分数提高了）才发放；下课还没提交则作废。
 */
const offerSchema = new mongoose.Schema({
  helper: { type: ObjectId, ref: 'User', required: true },
  helperName: { type: String, default: '' },
  helperSeat: { type: String, default: '' },
  basis: { type: String, enum: ['point', 'done', 'grade', 'skill'], required: true }, // point=本活动里做对了求助选的评分点/知识点；done=已完成本活动；grade=平日成绩 A/A+；skill=考试系统练习记录里掌握了所选知识点
  points: { type: Number, default: 0 },
  at: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true }
}, { _id: false });

const offerLogSchema = new mongoose.Schema({
  helper: { type: ObjectId, ref: 'User', required: true },
  seat: { type: String, default: '' }, // 派单时这位同学的座位（以前的记录没有，用现在的座位）
  basis: { type: String, default: '' },
  points: { type: Number, default: 0 },
  at: { type: Date, default: Date.now },
  result: { type: String, enum: ['accepted', 'declined', 'timeout', 'withdrawn', 'abandoned', 'unsolved'], required: true }
}, { _id: false });

// 流转记录：从举手到积分发放的每一步（见 services/helpTimeline.js）
const eventSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  type: { type: String, required: true },
  role: { type: String, enum: ['student', 'helper', 'teacher', 'system'], default: 'system' },
  by: { type: ObjectId, ref: 'User', default: undefined },
  name: { type: String },
  seat: { type: String },
  helper: { type: ObjectId, ref: 'User', default: undefined },
  helperName: { type: String },
  basis: { type: String },
  points: { type: Number },
  minutes: { type: Number },
  reason: { type: String }
}, { _id: false });

const helpRequestSchema = new mongoose.Schema({
  class: { type: ObjectId, ref: 'Class', required: true },
  // 课时活动（lesson + activityId），或考试系统练习（practice；activityId 为练习的 id）
  lesson: { type: ObjectId, ref: 'Lesson', default: null, required() { return !this.practice; } },
  practice: { type: ObjectId, ref: 'ExamPractice', default: null },
  scoreAt: { type: Number, default: null },     // 举手时的得分（考试系统练习为最高分；没有时为 null），之后分数提高了才发积分
  point: { type: String, default: '' },         // 考试系统里举手：选的没得分的评分点；平台上表格、演示文稿类活动：选的知识点（优先派给通过或掌握了的同学）
  overLimit: { type: Boolean, default: false }, // 超过每节课举手次数：只给老师，不派给同学
  teacherOnly: { type: Boolean, default: false }, // 选了“其他问题”（找老师）：只给老师，不派给同学
  activityId: { type: String, required: true },
  activityTitle: { type: String, default: '' },
  student: { type: ObjectId, ref: 'User', required: true },
  studentName: { type: String, default: '' },
  seat: { type: String, default: '' },
  text: { type: String, required: true, maxlength: 120 }, // 显示用：选的知识点和备注，或学生写的问题
  skills: { type: [String], default: [] },       // 选的知识点（表格、演示文稿类活动，最多 3 个）
  note: { type: String, default: '', maxlength: 50 }, // 学生自己写的备注 / 问题（老师都能看到）
  tag: { type: String, default: '', maxlength: 20 },
  tagBy: { type: String, enum: ['auto', 'teacher'], default: 'auto' }, // teacher：老师改过或整理过（含 AI 生成后老师确认的）
  status: {
    type: String,
    enum: ['open', 'helping', 'teacher', 'resolved', 'cancelled', 'expired'],
    default: 'open'
  },
  offer: { type: offerSchema, default: null },
  offers: { type: [offerLogSchema], default: [] },
  events: { type: [eventSchema], default: [] },
  excluded: { type: [{ type: ObjectId, ref: 'User' }], default: [] }, // 不再派给这些同学
  helper: { type: ObjectId, ref: 'User', default: null },
  helperName: { type: String, default: '' },
  helperSeat: { type: String, default: '' },
  helperBasis: { type: String, default: '' },
  acceptedAt: { type: Date, default: null },
  helperDoneAt: { type: Date, default: null },   // 帮忙的同学点了“帮好了”，等求助者确认（2 分钟没确认按解决处理）
  takenAt: { type: Date, default: null },        // 老师点了“接手辅导”
  points: { type: Number, default: 0 },          // 接单时锁定的积分
  closedAt: { type: Date, default: null },
  closedBy: { type: String, enum: ['student', 'teacher', 'system', null], default: null },
  banUntil: { type: Date, default: null },       // 老师取消时禁用这位学生举手到什么时候（乱发求助）
  reward: {
    state: { type: String, enum: ['none', 'pending', 'awarded', 'void', 'revoked'], default: 'none' },
    points: { type: Number, default: 0 },
    reason: { type: String, default: '' },
    at: { type: Date, default: null }
  }
}, { timestamps: true });

helpRequestSchema.index({ status: 1 });
helpRequestSchema.index({ class: 1, status: 1, createdAt: 1 });
helpRequestSchema.index({ student: 1, status: 1 });
helpRequestSchema.index({ helper: 1, closedAt: -1 });
helpRequestSchema.index({ 'reward.state': 1 });
helpRequestSchema.index({ lesson: 1, activityId: 1, tagBy: 1, createdAt: -1 });

helpRequestSchema.statics.ACTIVE = ['open', 'helping', 'teacher'];

module.exports = mongoose.model('HelpRequest', helpRequestSchema);
