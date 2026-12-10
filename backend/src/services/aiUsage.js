const logger = require('../utils/logger');

// 粗略估算 token：汉字约 1 个，其他字符约 4 个 1 个（服务商不返回用量时使用）
function estimateTokens(text) {
  const s = String(text || '');
  const cjk = (s.match(/[　-鿿＀-￯]/g) || []).length;
  return cjk + Math.ceil((s.length - cjk) / 4);
}

const messagesText = messages => (Array.isArray(messages) ? messages.map(m => String(m?.content ?? '')).join('\n') : String(messages || ''));

/** 整理 token 数：有服务商的 usage 用它，否则按输入输出估算 */
function tokensOf({ usage, messages, output }) {
  if (usage && Number.isFinite(Number(usage.total_tokens ?? usage.totalTokens))) {
    const prompt = Number(usage.prompt_tokens ?? usage.promptTokens) || 0;
    const completion = Number(usage.completion_tokens ?? usage.completionTokens) || 0;
    return { promptTokens: prompt, completionTokens: completion, totalTokens: Number(usage.total_tokens ?? usage.totalTokens) || prompt + completion, estimated: false };
  }
  const promptTokens = estimateTokens(messagesText(messages));
  const completionTokens = estimateTokens(output);
  return { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens, estimated: true };
}

/**
 * 记录一次调用。meta: { user, role, feature, tool }；没有 meta 时不记录。
 * 失败的调用（没有输出）记 0 token，只记次数和原因。记录失败不影响功能。
 */
async function recordAiUsage(meta, { model, usage, messages, output, status = 'ok', reason = '' }) {
  if (!meta || !meta.feature) return null;
  try {
    const AiUsage = require('../models/AiUsage');
    const failedEmpty = status === 'error' && !output && !usage;
    const tokens = failedEmpty ? { promptTokens: 0, completionTokens: 0, totalTokens: 0, estimated: false } : tokensOf({ usage, messages, output });
    const lastUser = Array.isArray(messages) ? [...messages].reverse().find(m => m?.role === 'user')?.content : messages;
    return await AiUsage.create({
      user: meta.user || null,
      role: meta.role || '',
      feature: meta.feature,
      tool: meta.tool || null,
      model: model || '',
      ...tokens,
      status,
      reason: reason || '',
      prompt: String(lastUser || '').slice(0, 200)
    });
  } catch (error) {
    logger.warn('记录AI用量失败', { error: error.message, feature: meta.feature });
    return null;
  }
}

module.exports = { estimateTokens, tokensOf, recordAiUsage };
