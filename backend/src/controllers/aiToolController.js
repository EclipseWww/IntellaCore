const mongoose = require('mongoose');
const AiTool = require('../models/AiTool');
const AiToolUsage = require('../models/AiToolUsage');
const Class = require('../models/Class');
const access = require('../services/teachingAccess');
const roster = require('../services/classRoster');
const logger = require('../utils/logger');
const { generateAIResponse, describeAIError } = require('../config/ai');
const { createAiLimiter } = require('../services/aiRateLimit');
const { studentAiAllowed } = require('./chatController');

/**
 * AI 工具接入标准（v1）
 * - 教师上传单个 HTML 网页，学生在隔离的 iframe 中使用（没有 allow-same-origin，读不到登录信息）。
 * - 网页通过 window.IntellaAI.chat() 或 OpenAI 兼容的 fetch('.../chat/completions') 调用大模型，
 *   请求经学生页面转发到 POST /api/ai-tools/:id/chat，由服务器用管理员配置的模型和 Key 完成。
 * - 服务器负责：班级是否开启 AI、工具是否发布给该学生、每人每天次数、并发和每分钟限流、回答长度上限、使用记录。
 */

const MAX_HTML_BYTES = 2 * 1024 * 1024;
const MAX_MESSAGES = 40;
const MAX_INPUT_CHARS = 120000;
const ROLES = new Set(['system', 'user', 'assistant']);
const toolLimiter = createAiLimiter({ perMinute: 10 });

const isStaff = user => user && (user.role === 'teacher' || user.role === 'admin');
const userIdOf = user => String(user?._id || user?.id || '');
const fail = (res, status, message) => res.status(status).json({ success: false, message });
const clampInt = (value, min, max, fallback) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// 网页里写死的 API Key（sk-...、Bearer ...）：保存时提醒教师删除
const API_KEY_PATTERN = /\bsk-[A-Za-z0-9_-]{16,}|Bearer\s+[A-Za-z0-9._-]{24,}/;
const containsApiKey = html => API_KEY_PATTERN.test(String(html || ''));

const canEdit = (user, tool) => user?.role === 'admin' || String(tool.createdBy?._id || tool.createdBy) === userIdOf(user);

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

/** 学生能用的工具的查询条件 */
async function studentToolFilter(user) {
  const classIds = await roster.classIdsOfStudent(userIdOf(user));
  return { enabled: true, classes: { $in: classIds } };
}

async function findAccessibleTool(user, id, withHtml = false) {
  if (!mongoose.isValidObjectId(id)) return null;
  const filter = isStaff(user) ? { _id: id } : { _id: id, ...(await studentToolFilter(user)) };
  let q = AiTool.findOne(filter);
  if (withHtml) q = q.select('+html');
  return q.lean();
}

/** 校验并整理表单；教师只能发布给自己任教的班级 */
async function normalizeInput(user, body, { requireHtml }) {
  const out = {};
  if (body.title !== undefined || requireHtml) {
    const title = String(body.title || '').trim();
    if (!title) return { error: '请填写名称' };
    if (title.length > 50) return { error: '名称不能超过 50 个字' };
    out.title = title;
  }
  if (body.description !== undefined) {
    const description = String(body.description || '').trim();
    if (description.length > 200) return { error: '简介不能超过 200 个字' };
    out.description = description;
  }
  if (body.html !== undefined || requireHtml) {
    const html = typeof body.html === 'string' ? body.html : '';
    if (!html.trim()) return { error: '请上传 HTML 文件' };
    const size = Buffer.byteLength(html, 'utf8');
    if (size > MAX_HTML_BYTES) return { error: 'HTML 文件不能超过 2 MB' };
    out.html = html;
    out.htmlSize = size;
  }
  if (body.classes !== undefined) {
    const ids = [...new Set((Array.isArray(body.classes) ? body.classes : []).map(String))].filter(id => mongoose.isValidObjectId(id));
    const query = { _id: { $in: ids }, status: { $ne: 'archived' } };
    const allowed = await Class.find(user.role === 'admin' ? query : access.withClassAccess(user, query)).distinct('_id');
    if (allowed.length !== ids.length) return { error: '只能发布给自己任教的班级' };
    out.classes = allowed;
  }
  if (body.enabled !== undefined) out.enabled = !!body.enabled;
  if (body.maxTokens !== undefined) out.maxTokens = clampInt(body.maxTokens, 256, 8192, 4096);
  if (body.dailyLimit !== undefined) out.dailyLimit = clampInt(body.dailyLimit, 1, 200, 20);
  return { value: out };
}

/** 整理网页发来的 OpenAI 格式消息 */
function normalizeMessages(raw) {
  if (!Array.isArray(raw) || raw.length === 0) return { error: '没有要发送的内容' };
  if (raw.length > MAX_MESSAGES) return { error: `消息不能超过 ${MAX_MESSAGES} 条` };
  const messages = [];
  let total = 0;
  for (const m of raw) {
    if (!m || !ROLES.has(m.role)) return { error: '消息格式不正确' };
    // 兼容 content 为分段数组（只取文字）
    const content = Array.isArray(m.content)
      ? m.content.filter(p => p && p.type === 'text').map(p => String(p.text || '')).join('\n')
      : String(m.content ?? '');
    total += content.length;
    messages.push({ role: m.role, content });
  }
  if (total > MAX_INPUT_CHARS) return { error: '内容太长' };
  if (!messages.some(m => m.role === 'user' && m.content.trim())) return { error: '没有要发送的内容' };
  return { value: messages, totalChars: total };
}

const sseWrite = (res, payload) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`); };

const aiToolController = {
  // 列表：教师看全部（含使用次数），学生看发布给自己班级的
  async list(req, res) {
    try {
      const user = req.user;
      if (!isStaff(user)) {
        const [tools, aiEnabled] = await Promise.all([
          AiTool.find(await studentToolFilter(user)).select('title description updatedAt').sort({ updatedAt: -1 }).lean(),
          studentAiAllowed(userIdOf(user))
        ]);
        return res.json({ success: true, data: { tools, aiEnabled } });
      }
      const tools = await AiTool.find({})
        .select('title description htmlSize createdBy classes enabled maxTokens dailyLimit updatedAt')
        .populate('createdBy', 'name username')
        .populate('classes', 'grade name title type')
        .sort({ updatedAt: -1 })
        .lean();
      const ids = tools.map(t => t._id);
      const today = startOfToday();
      const stats = await AiToolUsage.aggregate([
        { $match: { tool: { $in: ids }, role: 'student', status: 'ok' } },
        { $group: {
          _id: '$tool',
          total: { $sum: 1 },
          today: { $sum: { $cond: [{ $gte: ['$createdAt', today] }, 1, 0] } },
          students: { $addToSet: '$user' }
        } }
      ]);
      const byId = new Map(stats.map(s => [String(s._id), { total: s.total, today: s.today, students: s.students.length }]));
      res.json({
        success: true,
        data: {
          tools: tools.map(t => ({
            ...t,
            canEdit: canEdit(user, t),
            usage: byId.get(String(t._id)) || { total: 0, today: 0, students: 0 }
          }))
        }
      });
    } catch (error) {
      logger.error('获取AI工具列表失败', { error: error.message });
      fail(res, 500, '获取AI工具失败');
    }
  },

  // 打开工具（含网页内容）
  async get(req, res) {
    try {
      const tool = await findAccessibleTool(req.user, req.params.id, true);
      if (!tool) return fail(res, 404, '工具不存在或未发布');
      const data = { _id: tool._id, title: tool.title, description: tool.description, html: tool.html };
      if (isStaff(req.user)) {
        Object.assign(data, {
          classes: tool.classes, enabled: tool.enabled, maxTokens: tool.maxTokens, dailyLimit: tool.dailyLimit,
          canEdit: canEdit(req.user, tool), apiKeyFound: containsApiKey(tool.html)
        });
      } else {
        const used = await AiToolUsage.countDocuments({ tool: tool._id, user: userIdOf(req.user), createdAt: { $gte: startOfToday() }, status: 'ok' });
        data.remaining = Math.max(0, tool.dailyLimit - used);
      }
      res.json({ success: true, data });
    } catch (error) {
      logger.error('获取AI工具失败', { error: error.message, id: req.params.id });
      fail(res, 500, '获取AI工具失败');
    }
  },

  async create(req, res) {
    try {
      const { value, error } = await normalizeInput(req.user, req.body || {}, { requireHtml: true });
      if (error) return fail(res, 400, error);
      const tool = await AiTool.create({ ...value, createdBy: userIdOf(req.user) });
      logger.info('创建AI工具', { id: tool._id, by: userIdOf(req.user) });
      res.status(201).json({ success: true, data: { _id: tool._id, apiKeyFound: containsApiKey(value.html) } });
    } catch (error) {
      logger.error('创建AI工具失败', { error: error.message });
      fail(res, 500, '保存失败');
    }
  },

  async update(req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, '工具不存在');
      const tool = await AiTool.findById(req.params.id);
      if (!tool) return fail(res, 404, '工具不存在');
      if (!canEdit(req.user, tool)) return fail(res, 403, '只能修改自己上传的工具');
      const { value, error } = await normalizeInput(req.user, req.body || {}, { requireHtml: false });
      if (error) return fail(res, 400, error);
      Object.assign(tool, value);
      await tool.save();
      res.json({ success: true, data: { _id: tool._id, apiKeyFound: value.html !== undefined ? containsApiKey(value.html) : undefined } });
    } catch (error) {
      logger.error('修改AI工具失败', { error: error.message, id: req.params.id });
      fail(res, 500, '保存失败');
    }
  },

  async remove(req, res) {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) return fail(res, 404, '工具不存在');
      const tool = await AiTool.findById(req.params.id).select('createdBy');
      if (!tool) return fail(res, 404, '工具不存在');
      if (!canEdit(req.user, tool)) return fail(res, 403, '只能删除自己上传的工具');
      await AiTool.deleteOne({ _id: tool._id });
      await AiToolUsage.deleteMany({ tool: tool._id });
      res.json({ success: true });
    } catch (error) {
      logger.error('删除AI工具失败', { error: error.message, id: req.params.id });
      fail(res, 500, '删除失败');
    }
  },

  // 工具网页调用大模型（SSE：chunk / done / error）
  async chat(req, res) {
    const user = req.user;
    const userId = userIdOf(user);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    const end = (message, reason) => { sseWrite(res, { type: 'error', message, reason }); res.end(); };

    let tool;
    let messages;
    try {
      tool = await findAccessibleTool(user, req.params.id);
      if (!tool) return end('工具不存在或未发布', 'not_found');
      if (!isStaff(user)) {
        if (!(await studentAiAllowed(userId))) return end('AI 暂未开启', 'disabled');
        const used = await AiToolUsage.countDocuments({ tool: tool._id, user: userId, createdAt: { $gte: startOfToday() }, status: 'ok' });
        if (used >= tool.dailyLimit) return end(`今天的 ${tool.dailyLimit} 次已用完`, 'daily_limit');
      }
      const parsed = normalizeMessages(req.body?.messages);
      if (parsed.error) return end(parsed.error, 'bad_request');
      messages = parsed.value;
    } catch (error) {
      logger.error('AI工具请求检查失败', { error: error.message, id: req.params.id });
      return end('请求失败，请重试');
    }

    const busy = toolLimiter.claim(userId);
    if (busy) return end(busy, 'rate_limit');

    const lastUser = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const usage = { tool: tool._id, user: userId, role: user.role, prompt: lastUser.slice(0, 200), promptChars: messages.reduce((n, m) => n + m.content.length, 0) };
    const maxTokens = clampInt(req.body?.max_tokens ?? req.body?.maxTokens, 1, tool.maxTokens, tool.maxTokens);
    const temperature = Math.min(2, Math.max(0, Number.isFinite(Number(req.body?.temperature)) ? Number(req.body.temperature) : 0.7));

    let output = '';
    try {
      await generateAIResponse(messages, (chunk) => {
        if (chunk === null) return;
        output += chunk;
        sseWrite(res, { type: 'chunk', content: chunk });
      }, { maxTokens, temperature });
      sseWrite(res, { type: 'done', content: output });
      res.end();
      await AiToolUsage.create({ ...usage, outputChars: output.length, status: 'ok' }).catch(() => {});
    } catch (error) {
      const info = error?.aiInfo || error?.response || error?.isAxiosError ? await describeAIError(error) : null;
      logger.error('AI工具调用失败', { id: String(tool._id), userId, error: error.message, ...(info || {}) });
      end(info ? info.message : '请求失败，请重试', info?.reason);
      // 服务商额度、限流等失败不计入学生的每日次数
      await AiToolUsage.create({ ...usage, outputChars: output.length, status: 'error', reason: info?.reason || 'server' }).catch(() => {});
    } finally {
      toolLimiter.release(userId);
    }
  }
};

module.exports = aiToolController;
module.exports._test = { normalizeMessages, containsApiKey, normalizeInput };
