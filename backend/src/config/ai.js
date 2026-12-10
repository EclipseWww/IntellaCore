const { Configuration, OpenAIApi } = require('openai');
const Setting = require('../models/Setting');
const logger = require('../utils/logger');
const { recordAiUsage } = require('../services/aiUsage');

// 动态AI配置缓存
let aiConfigCache = {
  value: null,
  loadedAt: 0
};
const AI_CONFIG_TTL_MS = 60 * 1000; // 60s
const DEFAULT_MODEL = 'qwen-turbo';

// SDK 会在 Base URL 后直接拼 /chat/completions：去掉末尾的 / 和误填的完整接口路径，避免 404
function normalizeBaseUrl(url) {
  return String(url || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '').replace(/\/+$/, '');
}

// 附加请求参数（管理员填写的 JSON 对象，如 {"thinking":{"type":"disabled"}}）；不能覆盖系统控制的字段
const RESERVED_BODY_KEYS = new Set(['model', 'messages', 'stream', 'stream_options', 'max_tokens', 'temperature', 'response_format']);
function parseExtraBody(raw) {
  if (raw === undefined || raw === null || raw === '') return {};
  let value = raw;
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw); } catch { return {}; }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([key]) => !RESERVED_BODY_KEYS.has(key)));
}

// 管理员保存 AI 设置后立即生效
function clearAIConfigCache() {
  aiConfigCache = { value: null, loadedAt: 0 };
}

async function loadAIConfig(force = false) {
  const now = Date.now();
  if (!force && aiConfigCache.value && now - aiConfigCache.loadedAt < AI_CONFIG_TTL_MS) {
    return aiConfigCache.value;
  }

  try {
    const [baseUrlDoc, apiKeyDoc, modelDoc, extraDoc] = await Promise.all([
      Setting.findOne({ key: 'ai.baseUrl' }),
      Setting.findOne({ key: 'ai.apiKey' }),
      Setting.findOne({ key: 'ai.model' }),
      Setting.findOne({ key: 'ai.extraBody' })
    ]);

    // 标准化配置，去除首尾空白，避免因粘贴多余空格导致 401
    const baseUrlRaw = (baseUrlDoc && baseUrlDoc.value) || process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1';
    const apiKeyRaw = (apiKeyDoc && apiKeyDoc.value) || process.env.DASHSCOPE_API_KEY || process.env.OPENAI_API_KEY || '';
    const modelRaw = (modelDoc && modelDoc.value) || process.env.MODEL || DEFAULT_MODEL;

    const baseUrl = normalizeBaseUrl(baseUrlRaw);
    const apiKey = typeof apiKeyRaw === 'string' ? apiKeyRaw.trim() : String(apiKeyRaw || '');
    const model = typeof modelRaw === 'string' ? modelRaw.trim() : String(modelRaw || '');

    const config = { baseUrl, apiKey, model, extraBody: parseExtraBody(extraDoc && extraDoc.value) };
    aiConfigCache = { value: config, loadedAt: now };

    logger.info('AI配置已加载', { baseUrl, hasApiKey: !!apiKey, model });
    return config;
  } catch (error) {
    logger.error('加载AI配置失败', { error: error.message });
    // 兜底返回环境变量
    return {
      baseUrl: process.env.AI_BASE_URL || 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: process.env.DASHSCOPE_API_KEY || process.env.OPENAI_API_KEY || '',
      model: process.env.MODEL || DEFAULT_MODEL,
      extraBody: {}
    };
  }
}

async function getOpenAIClient(override) {
  const cfg = override || await loadAIConfig();
  if (!cfg.apiKey) logger.warn('OpenAI客户端创建时发现空API Key');
  return new OpenAIApi(new Configuration({ apiKey: cfg.apiKey, basePath: cfg.baseUrl }));
}

async function getAIModel() {
  const cfg = await loadAIConfig();
  return cfg.model;
}

const STREAM_TIMEOUT_MS = 60 * 1000;
const RATE_LIMIT_RETRY_MAX_MS = 5000;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// 流式请求出错时 response.data 是流，读出服务商返回的错误内容
async function readErrorBody(data) {
  if (!data) return null;
  if (typeof data.on !== 'function' || typeof data[Symbol.asyncIterator] !== 'function') return data;
  let text = '';
  try {
    const reading = (async () => { for await (const chunk of data) { text += chunk.toString('utf8'); if (text.length > 4000) break; } })();
    await Promise.race([reading, sleep(2000)]);
  } catch { /* 读不到就只用状态码判断 */ }
  try { return JSON.parse(text); } catch { return text || null; }
}

const QUOTA_PATTERN = /arrear|insufficient|balance|billing|FreeTierOnly|欠费|余额|额度已用/i;

// 把服务商错误整理成管理员能看懂的原因（不含 API Key）
async function describeAIError(error) {
  if (error?.aiInfo) return error.aiInfo;
  const status = error?.response?.status;
  const body = await readErrorBody(error?.response?.data);
  const err = body && typeof body === 'object' ? (body.error || body) : null;
  const providerCode = String(err?.code || err?.type || '');
  const providerMessage = String(err?.message || (typeof body === 'string' ? body : '') || '').slice(0, 300);
  const text = `${providerCode} ${providerMessage}`;
  let reason;
  let message;
  if (!status) {
    reason = 'network';
    message = error?.code === 'ECONNABORTED' || /timeout/i.test(error?.message || '') ? 'AI 服务响应超时' : '无法连接 AI 服务';
  } else if (QUOTA_PATTERN.test(text)) {
    reason = 'quota';
    message = 'AI 服务额度已用完或账户欠费';
  } else if (status === 429) {
    reason = 'rate_limit';
    message = 'AI 服务繁忙，请稍后再试';
  } else if (status === 401 || status === 403) {
    reason = 'auth';
    message = 'AI 服务的 API Key 无效或无权限';
  } else if (status === 404) {
    reason = 'not_found';
    message = '模型名称或 Base URL 不正确';
  } else if (status === 400) {
    reason = 'bad_request';
    message = 'AI 服务拒绝了请求';
  } else {
    reason = 'server';
    message = 'AI 服务暂时不可用';
  }
  const info = { status: status || null, reason, message, providerCode, providerMessage };
  if (error) error.aiInfo = info;
  return info;
}

const retryAfterMs = (error) => {
  const value = Number(error?.response?.headers?.['retry-after']);
  return Number.isFinite(value) && value > 0 ? Math.min(value * 1000, RATE_LIMIT_RETRY_MAX_MS) : 1500;
};

// 解析 SSE：网络分片可能把一行切开，未结束的行留到下一片
function createSSEParser(onContent, onUsage) {
  let buffer = '';
  let finished = false;
  const handleLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return;
    const payload = trimmed.slice(5).trim();
    if (payload === '[DONE]') { finished = true; return; }
    try {
      const data = JSON.parse(payload);
      const content = data?.choices?.[0]?.delta?.content;
      if (content) onContent(content);
      if (data?.usage && onUsage) onUsage(data.usage);
    } catch (error) {
      logger.warn('AI流数据解析失败', { preview: payload.slice(0, 80) });
    }
  };
  return {
    push(chunk) {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) { if (!finished) handleLine(line); }
    },
    end() { if (!finished && buffer) handleLine(buffer); buffer = ''; },
    get finished() { return finished; }
  };
}

// 不支持 stream_options 的服务（返回 400）记下来，之后不再发送，改为按字数估算用量
const noStreamUsage = new Set();

/**
 * 流式调用。onData(片段) 逐段回调，结束时 onData(null)。
 * options.meta = { user, role, feature, tool } 时记录用量。返回 { content, usage }。
 */
async function generateAIResponse(prompt, onData, { maxTokens = 600, temperature = 0.7, meta = null } = {}) {
  const messages = Array.isArray(prompt) ? prompt : [{ role: 'user', content: prompt }];
  const cfg = await loadAIConfig();
  const openai = await getOpenAIClient(cfg);
  const model = cfg.model;
  const withUsage = () => !noStreamUsage.has(cfg.baseUrl);
  const request = () => openai.createChatCompletion(
    {
      ...cfg.extraBody,
      model, messages, temperature, max_tokens: maxTokens, stream: true,
      ...(withUsage() ? { stream_options: { include_usage: true } } : {})
    },
    { responseType: 'stream', timeout: STREAM_TIMEOUT_MS }
  );

  let content = '';
  let usage = null;
  try {
    let response;
    try {
      response = await request();
    } catch (error) {
      const info = await describeAIError(error);
      if (info.status === 400 && withUsage()) {
        // 可能不认识 stream_options：去掉后重试一次
        noStreamUsage.add(cfg.baseUrl);
        logger.warn('AI服务不支持 stream_options，改为估算用量', { baseUrl: cfg.baseUrl, providerMessage: info.providerMessage });
        delete error.aiInfo;
        response = await request();
      } else if (info.reason === 'rate_limit') {
        // 偶发限流重试一次；额度用完不重试
        logger.warn('AI服务限流，稍后重试一次', { status: info.status, providerCode: info.providerCode });
        await sleep(retryAfterMs(error));
        response = await request();
      } else {
        throw error;
      }
    }

    const parser = createSSEParser(piece => { content += piece; onData(piece); }, u => { usage = u; });
    for await (const chunk of response.data) {
      parser.push(chunk);
      if (parser.finished) break;
    }
    parser.end();
    onData(null);
    await recordAiUsage(meta, { model, usage, messages, output: content });
    return { content, usage };
  } catch (error) {
    const info = await describeAIError(error);
    logger.error('AI请求失败', { model, ...info });
    await recordAiUsage(meta, { model, usage, messages, output: content, status: 'error', reason: info.reason });
    throw error;
  }
}

/** 非流式调用（返回服务商的完整响应 data）；options.meta 时记录用量 */
async function completeChat(body, { meta = null, timeout = 60000 } = {}) {
  const cfg = await loadAIConfig();
  const openai = await getOpenAIClient(cfg);
  const request = { ...cfg.extraBody, model: cfg.model, ...body };
  try {
    const response = await openai.createChatCompletion(request, { timeout });
    const data = response.data || {};
    await recordAiUsage(meta, { model: cfg.model, usage: data.usage, messages: body.messages, output: data.choices?.[0]?.message?.content || '' });
    return data;
  } catch (error) {
    const info = await describeAIError(error);
    await recordAiUsage(meta, { model: cfg.model, messages: body.messages, status: 'error', reason: info.reason });
    throw error;
  }
}

// 管理员测试 AI 设置：发一个很短的请求，返回耗时或失败原因
async function testAIConnection(override = {}) {
  const saved = await loadAIConfig(true);
  const pick = (value, fallback) => (typeof value === 'string' && value.trim() ? value.trim() : fallback);
  const cfg = {
    baseUrl: normalizeBaseUrl(pick(override.baseUrl, saved.baseUrl)),
    apiKey: pick(override.apiKey, saved.apiKey),
    model: pick(override.model, saved.model),
    extraBody: override.extraBody !== undefined ? parseExtraBody(override.extraBody) : saved.extraBody
  };
  if (!cfg.apiKey) return { ok: false, model: cfg.model, reason: 'auth', message: '未设置 API Key' };
  const started = Date.now();
  try {
    const openai = await getOpenAIClient(cfg);
    await openai.createChatCompletion(
      { ...cfg.extraBody, model: cfg.model, messages: [{ role: 'user', content: '你好' }], max_tokens: 5 },
      { timeout: 20000 }
    );
    return { ok: true, model: cfg.model, latencyMs: Date.now() - started };
  } catch (error) {
    const info = await describeAIError(error);
    logger.warn('AI连接测试失败', { model: cfg.model, baseUrl: cfg.baseUrl, ...info });
    return { ok: false, model: cfg.model, ...info };
  }
}

async function generateCodeReview(codeContent, lessonInfo, meta = null) {
  try {

    const systemPrompt = `你是一个专门面向初中生的Python编程老师。你需要以鼓励和引导的方式对学生的代码进行分析和评分。评分时要严格考虑到学生的当前学习阶段，重点关注功能实现和对本节课学习目标相关概念的掌握。
请严格按照以下JSON格式输出，所有字段都必须存在，不要输出任何其他内容。评分必须严格遵循以下规则：
1. 所有分数字段只能是 0、2、4、6、8、10 中的一个
2. 总分计算规则：如果功能实现得分为10分，总分就是10分；否则，以三个维度的平均值四舍五入到最近的偶数作为总分
3. 如果学生提交的代码与题目要求完全不相关（例如提交了错误的Python文件），所有维度必须给0分

评分标准：
- 10分：完全达到要求，代码能实现功能
- 8分：基本达到要求，有小瑕疵
- 6分：达到要求，但有明显不足
- 4分：基本功能实现，但问题较多
- 2分：代码有严重问题，但有尝试
- 0分：完全没有完成要求或提交了错误的文件

{
  "score": number,        // 总体评分，只能是 0、2、4、6、8、10
                         // 如果功能实现得分为10分，总分就是10分
  "feedback": string,     // 总体评价，使用鼓励性的语言，指出亮点，对不足之处给出具体改进建议。
                         // 如果提交了错误的文件，需要明确指出这一点。
  "analysis": {
    "codeQuality": {
      "score": number,    // 基础规范得分，只能是 0、2、4、6、8、10
      "feedback": string  // 评价以下几点：
                         // 1. 代码缩进是否整齐（0-无缩进，10-完全正确）
                         // 2. 变量名是否有意义好理解（0-完全不合理，10-非常合理）
    },
    "functionality": {
      "score": number,    // 功能实现得分，只能是 0、2、4、6、8、10
      "feedback": string  // 评价以下几点：
                         // 1. 程序是否能正常运行（0-不能运行，10-完全正常）
                         // 2. 是否完成了题目要求的功能（0-未完成，10-全部完成）
                         // 3. 输入输出是否符合要求（0-完全不符合，10-完全符合）
                         // 4. 如果提交了错误的文件，说明代码与题目要求不符
                         // 注意：如果代码能完成题目要求的功能，这一项必须给10分
    },
    "basicConcepts": {
      "score": number,    // 基础概念掌握得分，只能是 0、2、4、6、8、10
      "feedback": string  // 评价以下几点：
                         // 1. 是否正确使用了本节学习目标相关的概念
    },
    "logicClarity": {
      "score": number,    // 逻辑清晰度得分，只能是 0、2、4、6、8、10
      "feedback": string  // 评价以下几点：
                         // 1. 代码逻辑是否清晰易懂（0-混乱，10-非常清晰）
                         // 2. 代码结构是否有条理（0-杂乱无章，10-结构合理）
                         // 3. 解决问题的思路是否正确（0-完全错误，10-思路正确）
    }
  },
  "suggestions": string[] // 改进建议数组，每条建议要具体且易于理解，适合初学者的水平。
                         // 如果提交了错误的文件，第一条建议应该是提醒学生检查是否提交了正确的文件。
                         // 不要建议学生添加注释
                         // 重要：所有建议必须严格围绕本节课的学习目标，不要提及或建议使用学生尚未学习的概念
}

示例输出：
{
  "score": 10,
  "feedback": "你在这次'变量与输出'的练习中出色地完成了任务！你的代码使用了正确的变量赋值和print语句，完美实现了要求的功能。你的解决方法简单直接，非常符合初学者阶段的编程思路。",
  "analysis": {
    "codeQuality": {
      "score": 8,
      "feedback": "代码的基本结构很好，缩进保持一致。变量名 'name' 和 'age' 非常直观，很容易理解它们的用途，这是一个很好的编程习惯。"
    },
    "functionality": {
      "score": 10,
      "feedback": "程序能够完全正常运行，成功实现了获取用户姓名和年龄并输出问候语的功能。输入和输出的格式也符合要求，完全符合题目的要求。"
    },
    "basicConcepts": {
      "score": 8,
      "feedback": "你正确使用了变量赋值和字符串连接，很好地应用了input()函数获取用户输入和print()函数输出结果。你对本课所学Python基本语法的理解很扎实。"
    },
    "logicClarity": {
      "score": 8,
      "feedback": "代码逻辑清晰，解决问题的思路正确。你获取输入并构建输出的方式直接有效。代码结构简单明了，很容易理解你的解题思路。"
    }
  },
  "suggestions": [
    "可以添加一个欢迎信息，让程序使用体验更友好",
    "考虑添加对年龄的简单验证，确保输入的是有效数字"
  ]
}`;

    const userPrompt = `本节课的学习目标是：${lessonInfo.objectives && lessonInfo.objectives.length > 0 ? lessonInfo.objectives.join('、') : '无'}

题目要求：${lessonInfo.description || '无'}

参考答案：
${lessonInfo.referenceAnswer || '无'}

学生答案：
${codeContent}

请对学生的代码进行评审，输出json格式的评审结果。评审时请注意：
1. 对比参考答案，检查学生是否实现了所有要求的功能
2. 重点关注本节课的学习目标是否达成
3. 给出具体的改进建议，帮助学生提高
4. 如果题目要求为空或参考答案为空，说明数据获取可能有问题，请在反馈中提醒教师检查课程配置
5. 重要：如果学生的代码可以正确实现要求的功能，即使代码风格或结构有问题，也必须给功能实现维度满分（10分）
6. 极其重要：所有评分和建议必须严格基于本节课的学习目标和题目要求，不要提及或建议使用超出当前学习阶段的概念或技术。例如，如果本节课只教了print和变量，不要建议使用循环或函数`;


    const data = await completeChat({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
      max_tokens: 2000
    }, { meta });

    return JSON.parse(data.choices[0].message.content);
  } catch (error) {
    const isAxios = !!error?.isAxiosError;
    const status = error?.response?.status;
    const data = error?.response?.data;
    logger.error('Error in generateCodeReview:', {
      message: error?.message,
      isAxiosError: isAxios,
      status,
      data
    });
    throw error;
  }
}

module.exports = {
  generateAIResponse,
  completeChat,
  parseExtraBody,
  describeAIError,
  normalizeBaseUrl,
  createSSEParser,
  testAIConnection,
  clearAIConfigCache,
  generateCodeReview,
  getOpenAIClient,
  getAIModel,
  loadAIConfig
};