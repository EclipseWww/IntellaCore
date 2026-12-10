const mongoose = require('mongoose');

/**
 * 每次调用大模型的用量（AI 助手、AI 工具、AI 评阅、AI 解析题目、知识库备用回答）。
 * token 数优先用服务商返回的值；服务商不返回时按字数估算（estimated: true）。
 * 只存问题开头作为摘要，完整对话在各功能自己的记录里。
 */
const FEATURES = ['assistant', 'assistant_suggest', 'tool', 'code_review', 'question_parse', 'rag', 'help_tags'];

const aiUsageSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  role: { type: String, default: '' },
  feature: { type: String, enum: FEATURES, required: true },
  tool: { type: mongoose.Schema.Types.ObjectId, ref: 'AiTool', default: null },
  model: { type: String, default: '' },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  totalTokens: { type: Number, default: 0 },
  estimated: { type: Boolean, default: false },
  status: { type: String, enum: ['ok', 'error'], default: 'ok' },
  reason: { type: String, default: '' },
  prompt: { type: String, default: '' }
}, { timestamps: { createdAt: true, updatedAt: false } });

aiUsageSchema.index({ user: 1, createdAt: -1 });
aiUsageSchema.index({ tool: 1, user: 1, createdAt: -1 });
aiUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 24 * 3600 }); // 保留一年多，够按学年统计

module.exports = mongoose.model('AiUsage', aiUsageSchema);
module.exports.FEATURES = FEATURES;
