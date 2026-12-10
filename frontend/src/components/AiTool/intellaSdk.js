// AI 工具接入标准 v1：注入到工具网页里的脚本（ES5，在隔离的 iframe 中运行）。
// 网页可以用两种方式调用大模型，都不需要 API Key：
//   1. IntellaAI.chat(messages, { onChunk, max_tokens, temperature }) -> Promise<string>
//   2. 原有的 OpenAI 兼容写法 fetch('任意地址/chat/completions', { body: { messages, stream } })，
//      请求会被转到本系统，返回 OpenAI 格式的结果（stream: true 时返回 SSE）。
// 请求经父页面转发到 POST /api/ai-tools/:id/chat。注意：本文件内容会作为字符串放进 <script>，不能出现结束标签。
export const SDK_SOURCE = `(function () {
  if (window.IntellaAI) return;
  var parentWin = window.parent;
  var seq = 0;
  var pending = {};

  window.addEventListener('message', function (e) {
    if (e.source !== parentWin) return;
    var d = e.data;
    if (!d || d.intellaAI !== 1 || !pending[d.id]) return;
    var p = pending[d.id];
    if (d.type === 'chunk') {
      if (p.onChunk) { try { p.onChunk(d.content); } catch (err) { if (window.console) console.error(err); } }
      return;
    }
    delete pending[d.id];
    if (d.type === 'done') { p.resolve(d.content); return; }
    var error = new Error(d.message || 'AI 请求失败');
    error.reason = d.reason || 'error';
    p.reject(error);
  });

  function chat(messages, options) {
    if (messages && !Array.isArray(messages) && typeof messages === 'object') { options = messages; messages = messages.messages; }
    if (typeof messages === 'string') messages = [{ role: 'user', content: messages }];
    options = options || {};
    return new Promise(function (resolve, reject) {
      var id = 'r' + (++seq);
      pending[id] = { resolve: resolve, reject: reject, onChunk: options.onChunk };
      try {
        parentWin.postMessage({
          intellaAI: 1, type: 'chat', id: id,
          payload: { messages: messages || [], max_tokens: options.max_tokens || options.maxTokens, temperature: options.temperature }
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.IntellaAI = { version: 1, chat: chat };

  // OpenAI 兼容：拦截发往 .../chat/completions 的 fetch
  var STATUS = { bad_request: 400, auth: 401, quota: 402, disabled: 403, not_found: 404, daily_limit: 429, rate_limit: 429 };
  function jsonResponse(status, obj) {
    return new Response(JSON.stringify(obj), { status: status, headers: { 'Content-Type': 'application/json' } });
  }
  function errorBody(err) { return { error: { message: err.message, type: err.reason, code: err.reason } }; }
  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!/\\/chat\\/completions\\/?(\\?.*)?$/.test(url)) return nativeFetch.apply(this, arguments);
    var body = {};
    try { body = JSON.parse((init && init.body) || '{}'); } catch (e) { body = {}; }
    var opts = { max_tokens: body.max_tokens || body.max_completion_tokens, temperature: body.temperature };
    var model = body.model || 'intellacore';
    if (!body.stream) {
      return chat(body.messages || [], opts).then(function (content) {
        return jsonResponse(200, {
          id: 'intella-' + Date.now(), object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: model,
          choices: [{ index: 0, message: { role: 'assistant', content: content }, finish_reason: 'stop' }]
        });
      }, function (err) { return jsonResponse(STATUS[err.reason] || 500, errorBody(err)); });
    }
    return new Promise(function (resolve) {
      var encoder = new TextEncoder();
      var controller = null;
      function open() {
        if (controller) return;
        resolve(new Response(new ReadableStream({ start: function (c) { controller = c; } }), {
          status: 200, headers: { 'Content-Type': 'text/event-stream' }
        }));
      }
      function emit(obj) { controller.enqueue(encoder.encode('data: ' + JSON.stringify(obj) + '\\n\\n')); }
      opts.onChunk = function (text) {
        open();
        emit({ object: 'chat.completion.chunk', model: model, choices: [{ index: 0, delta: { content: text }, finish_reason: null }] });
      };
      chat(body.messages || [], opts).then(function () {
        open();
        emit({ object: 'chat.completion.chunk', model: model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
        controller.enqueue(encoder.encode('data: [DONE]\\n\\n'));
        controller.close();
      }, function (err) {
        if (!controller) { resolve(jsonResponse(STATUS[err.reason] || 500, errorBody(err))); return; }
        emit(errorBody(err));
        controller.close();
      });
    });
  };

  // 隔离环境里不能用 localStorage / sessionStorage：换成内存版，避免网页报错（关闭后不保留）
  function memoryStorage() {
    var data = {};
    var store = {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      clear: function () { data = {}; },
      key: function (i) { return Object.keys(data)[i] || null; }
    };
    Object.defineProperty(store, 'length', { get: function () { return Object.keys(data).length; } });
    return store;
  }
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try { window[name].getItem('__intella'); } catch (e) {
      try { Object.defineProperty(window, name, { value: memoryStorage(), configurable: true }); } catch (e2) { /* 保持原样 */ }
    }
  });
})();`;

// 在 <head> 开头注入（没有 head 时放在 <html> 或 DOCTYPE 之后，避免触发怪异模式）
export function injectSdk(html) {
  const source = String(html || '');
  const tag = `<script>${SDK_SOURCE}</script>`;
  const anchor = source.match(/<head(\s[^>]*)?>/i) || source.match(/<html(\s[^>]*)?>/i) || source.match(/^\s*<!doctype[^>]*>/i);
  if (!anchor) return tag + source;
  const at = anchor.index + anchor[0].length;
  return source.slice(0, at) + tag + source.slice(at);
}

// iframe 权限：能运行脚本、弹窗提示、提交表单、下载文件、打开新窗口；不给 allow-same-origin，读不到登录信息
export const AI_TOOL_SANDBOX = 'allow-scripts allow-modals allow-forms allow-downloads allow-popups';
