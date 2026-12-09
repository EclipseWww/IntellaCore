// 打字练习防作弊：开始时间由服务器记录，速度和正确率由服务器按原文重新计算，不信任前端上报的数值。
const crypto = require('crypto');

const SESSION_TTL_MS = 3 * 60 * 60 * 1000; // 开始令牌 3 小时内有效
const MAX_PLAUSIBLE_SPEED = 300;           // 字/分钟，超过视为异常（粘贴、伪造请求）
const MIN_DURATION_MS = 1000;

function secret() {
  return `${process.env.JWT_SECRET || ''}:typing-session`;
}

function sign(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

/** 学生开始打字时签发，记下服务器时间。令牌和用户、文本绑定。 */
function createSessionToken({ userId, textId, now = Date.now() }) {
  const payload = Buffer.from(JSON.stringify({ u: String(userId), t: String(textId), s: now })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** 校验令牌，返回服务器记录的开始时间（毫秒）；无效、过期或不匹配返回 null。 */
function verifySessionToken(token, { userId, textId, now = Date.now() }) {
  if (typeof token !== 'string') return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (signature.length !== expected.length
    || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  } catch {
    return null;
  }
  if (data.u !== String(userId) || data.t !== String(textId) || !Number.isFinite(data.s)) return null;
  if (data.s > now || now - data.s > SESSION_TTL_MS) return null;
  return data.s;
}

/**
 * 按原文计算成绩。用时取服务器计时和前端上报用时中较长的一个（前端只能把自己算慢，不能算快）。
 * confirmedLength：输入法未上屏的拼音不计入，只能缩短输入。
 */
function scoreTyping({ input, content, confirmedLength, serverElapsedMs, clientDurationMs }) {
  const raw = typeof input === 'string' ? input : '';
  const len = Number.isInteger(confirmedLength) && confirmedLength >= 0 && confirmedLength < raw.length
    ? confirmedLength : raw.length;
  const typed = raw.slice(0, len);
  const text = content || '';

  const compared = Math.min(typed.length, text.length);
  let correct = 0;
  for (let i = 0; i < compared; i++) {
    if (typed[i] === text[i]) correct++;
  }

  const client = Number.isFinite(clientDurationMs) && clientDurationMs > 0 ? clientDurationMs : 0;
  const durationMs = Math.max(serverElapsedMs, client, MIN_DURATION_MS);
  const speed = Math.round(correct / (durationMs / 60000));
  const accuracy = compared > 0 ? Math.round((correct / compared) * 100) : 0;

  return { speed, accuracy, durationMs, plausible: speed <= MAX_PLAUSIBLE_SPEED };
}

module.exports = { createSessionToken, verifySessionToken, scoreTyping, MAX_PLAUSIBLE_SPEED };
