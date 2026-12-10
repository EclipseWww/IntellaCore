import React, { useEffect, useMemo, useRef } from 'react';
import api from '../../services/api';
import { injectSdk, AI_TOOL_SANDBOX } from './intellaSdk';

// 读取服务器的 SSE（data: {...}），逐个事件回调
export async function readSse(response, onEvent) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop();
    for (const part of parts) {
      const line = part.split('\n').find(l => l.startsWith('data:'));
      if (!line) continue;
      try { onEvent(JSON.parse(line.slice(5).trim())); } catch { /* 忽略不完整的事件 */ }
    }
  }
}

// 把工具网页的请求转发到 /api/ai-tools/:id/chat，并把结果逐段传回网页
async function relayChat(toolId, payload, signal, reply) {
  let response;
  try {
    response = await fetch(`${api.defaults.baseURL}/ai-tools/${toolId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token') || ''}` },
      body: JSON.stringify(payload || {}),
      signal
    });
  } catch (error) {
    if (signal.aborted) return null;
    reply({ type: 'error', message: '网络连接失败', reason: 'network' });
    return null;
  }
  if (!response.ok || !response.body) {
    reply({ type: 'error', message: response.status === 401 ? '登录已过期，请重新登录' : '请求失败，请重试', reason: response.status === 401 ? 'auth' : 'server' });
    return null;
  }
  let finished = null;
  await readSse(response, event => {
    if (event.type === 'chunk') reply({ type: 'chunk', content: event.content });
    else if (event.type === 'done' || event.type === 'error') {
      finished = event;
      reply(event.type === 'done' ? { type: 'done', content: event.content } : { type: 'error', message: event.message, reason: event.reason });
    }
  }).catch(() => {});
  if (!finished && !signal.aborted) reply({ type: 'error', message: '连接中断，请重试', reason: 'network' });
  return finished;
}

/** 在隔离的 iframe 中运行 AI 工具网页；onCall 在每次调用结束时回调（ok: 是否成功） */
const AiToolFrame = ({ toolId, html, title, onCall, style }) => {
  const frameRef = useRef(null);
  const onCallRef = useRef(onCall);
  onCallRef.current = onCall;
  const srcDoc = useMemo(() => injectSdk(html), [html]);

  useEffect(() => {
    const controllers = new Set();
    const handleMessage = (event) => {
      const frameWindow = frameRef.current?.contentWindow;
      if (!frameWindow || event.source !== frameWindow) return;
      const data = event.data;
      if (!data || data.intellaAI !== 1 || data.type !== 'chat' || typeof data.id !== 'string') return;
      const controller = new AbortController();
      controllers.add(controller);
      const reply = (message) => {
        try { frameWindow.postMessage({ intellaAI: 1, id: data.id, ...message }, '*'); } catch { /* 网页已关闭 */ }
      };
      relayChat(toolId, data.payload, controller.signal, reply).then(result => {
        controllers.delete(controller);
        if (result) onCallRef.current?.({ ok: result.type === 'done', reason: result.reason });
      });
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      controllers.forEach(c => c.abort());
    };
  }, [toolId]);

  return (
    <iframe
      ref={frameRef}
      title={title || 'AI 工具'}
      srcDoc={srcDoc}
      sandbox={AI_TOOL_SANDBOX}
      allow="clipboard-write"
      style={{ width: '100%', height: '100%', border: 0, background: '#fff', display: 'block', ...style }}
    />
  );
};

export default AiToolFrame;
