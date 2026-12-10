const mongoose = require('mongoose');

/**
 * AI 工具：教师上传的单个 HTML 网页，在学生页面的隔离框架中运行，
 * 通过 IntellaAI 接口（或 OpenAI 兼容的 /chat/completions 请求）调用系统配置的大模型，
 * 网页里不需要也不应该放 API Key。
 */
const aiToolSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 50 },
  description: { type: String, default: '', trim: true, maxlength: 200 },
  html: { type: String, required: true, select: false },
  htmlSize: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  classes: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Class' }], default: [] }, // 发布给哪些班级
  enabled: { type: Boolean, default: true },
  maxTokens: { type: Number, default: 4096, min: 256, max: 8192 }, // 单次回答最多 token
  dailyLimit: { type: Number, default: 20, min: 1, max: 200 } // 每个学生每天最多调用次数
}, { timestamps: true });

aiToolSchema.index({ classes: 1, enabled: 1 });

module.exports = mongoose.model('AiTool', aiToolSchema);
