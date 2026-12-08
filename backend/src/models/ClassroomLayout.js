const mongoose = require('mongoose');

// 座位与电脑 IP 的对应关系（机房电脑 IP 固定）。座位号 = 列字母 + 行号，如 row 0、col 1 为 B1
// status：pending=自动记录、待老师确认（不用于自动调座位）；confirmed=老师已确认
// source：student=学生首次选座；teacher=老师在座位图调整在线学生的座位；legacy=旧版本由原有座位生成；manual=老师在机房页填写；import=老师导入 IP 表
const seatConfigSchema = new mongoose.Schema({
  index: { type: Number, required: true },
  ip: { type: String, required: true },
  row: { type: Number, required: true },
  col: { type: Number, required: true },
  status: { type: String, enum: ['pending', 'confirmed'], default: 'pending' },
  source: { type: String, enum: ['student', 'teacher', 'legacy', 'manual', 'import'], default: undefined },
  note: { type: String, default: undefined },
  updatedAt: { type: Date, default: Date.now }
}, { _id: false });

const classroomLayoutSchema = new mongoose.Schema({
  name: { type: String, required: true }, // 机房名称
  description: { type: String }, // 机房描述
  rows: { type: Number, required: true }, // 行数
  cols: { type: Number, required: true }, // 列数
  seats: [seatConfigSchema], // 座位配置
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // 创建者（机房全校共用，只作记录）
  class: { type: mongoose.Schema.Types.ObjectId, ref: 'Class' }, // 关联的班级（可选）
}, {
  timestamps: true
});

// 机房全校共用：名称全校唯一；按电脑 IP 查座位
classroomLayoutSchema.index({ name: 1 }, { unique: true });
classroomLayoutSchema.index({ 'seats.ip': 1 });

const ClassroomLayout = mongoose.model('ClassroomLayout', classroomLayoutSchema);

module.exports = ClassroomLayout; 