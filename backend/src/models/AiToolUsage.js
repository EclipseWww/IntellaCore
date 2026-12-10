const mongoose = require('mongoose');

/** AI 工具的每次调用（用于每日次数限制和教师查看使用情况；只存摘要，不存完整内容） */
const aiToolUsageSchema = new mongoose.Schema({
  tool: { type: mongoose.Schema.Types.ObjectId, ref: 'AiTool', required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, default: 'student' },
  prompt: { type: String, default: '' }, // 最后一条用户消息的开头
  promptChars: { type: Number, default: 0 },
  outputChars: { type: Number, default: 0 },
  status: { type: String, enum: ['ok', 'error'], default: 'ok' },
  reason: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

aiToolUsageSchema.index({ tool: 1, user: 1, createdAt: -1 });
aiToolUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600 }); // 保留半年

module.exports = mongoose.model('AiToolUsage', aiToolUsageSchema);
