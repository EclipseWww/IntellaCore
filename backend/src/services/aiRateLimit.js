/**
 * AI 请求限流（进程内）：每个用户同时只能有一个请求，每分钟最多 perMinute 个。
 * 避免个别学生把服务商的限额用光。AI 助手和 AI 工具各用一个限流器。
 */
function createAiLimiter({ perMinute }) {
  const inFlight = new Set();
  const recent = new Map();
  return {
    claim(userId, now = Date.now()) {
      const key = String(userId);
      if (inFlight.has(key)) return '上一个请求还没完成';
      const list = (recent.get(key) || []).filter(t => now - t < 60 * 1000);
      if (list.length >= perMinute) { recent.set(key, list); return '请求太频繁，请稍后再试'; }
      list.push(now);
      recent.set(key, list);
      inFlight.add(key);
      return null;
    },
    release(userId) { inFlight.delete(String(userId)); }
  };
}

module.exports = { createAiLimiter };
