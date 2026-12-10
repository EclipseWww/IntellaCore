# AI 工具接入标准 v1

教师可以把一个**单文件 HTML 网页**作为“AI 工具”上传到平台（教师端“教学 → AI 工具”），发布给自己任教的班级。学生在“工具 → AI 工具”中使用。网页调用大模型时由平台代为请求，使用管理员在“系统设置 → AI 模型设置”中配置的模型，**网页里不需要、也不应该写 API Key**。

## 运行环境

- 网页运行在隔离的 iframe 中（`sandbox="allow-scripts allow-modals allow-forms allow-downloads allow-popups"`，没有 `allow-same-origin`）：
  - 读不到学生的登录信息，也不能直接请求平台的其他接口；
  - `localStorage` / `sessionStorage` 换成了内存版，关闭工具后不保留；
  - 可以使用 `alert`、表单、文件选择（`<input type="file">`）、下载（`<a download>`）、打开新窗口。
- 只能是单个文件，不超过 2 MB。CSS、JS、图片请内联（图片用 data URL）。学生电脑可能无法访问外网，不要依赖 CDN。
- 学生电脑多为 Win7，emoji 显示不正常，请用文字或内联 SVG 图标。

## 调用大模型

平台在网页 `<head>` 的最前面注入脚本，提供两种调用方式，任选一种。

### 方式一：`IntellaAI.chat`（推荐）

```js
// 简单调用
const text = await IntellaAI.chat('用一句话解释什么是变量');

// 完整写法：OpenAI 格式的消息，可边生成边显示
const html = await IntellaAI.chat([
  { role: 'system', content: '你是前端老师，只输出完整的 HTML 文档。' },
  { role: 'user', content: studentHtml }
], {
  onChunk: (piece) => { output.textContent += piece; }, // 可选：逐段收到
  max_tokens: 4096,   // 可选：不超过工具设置的“单次最多输出”
  temperature: 0.6    // 可选：0–2，默认 0.7
});
```

失败时 Promise 被拒绝，`error.message` 是可以直接显示给学生的中文原因，`error.reason` 是原因代码（见下表）。

### 方式二：OpenAI 兼容（已有网页不用改代码）

网页里原有的 OpenAI 兼容写法会被自动接管：任何发往以 `/chat/completions` 结尾地址的 `fetch` 请求，都转给平台处理，地址、`model` 和 `Authorization` 被忽略。

```js
const r = await fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ messages, stream: false, max_tokens: 4096 })
});
const j = await r.json();
if (!r.ok) throw new Error(j.error.message);
console.log(j.choices[0].message.content);
```

- `stream: false`：返回 `chat.completion` 格式的 JSON。
- `stream: true`：返回 SSE（`data: {"choices":[{"delta":{"content":"..."}}]}`，最后是 `data: [DONE]`）。
- 失败时返回对应的 HTTP 状态码，内容为 `{"error":{"message","type","code"}}`。
- 只支持 `fetch`，不支持 `XMLHttpRequest`（含 jQuery.ajax、axios）。

原来网页里如果要求“必须填写 API Key”，把默认值改成任意文字（如 `intellacore`）即可，不要保留真实的 Key：上传的网页会发到学生电脑上，学生能看到其中的内容。保存时如果发现 `sk-...` 形式的 Key，平台会提醒。

## 限制和原因代码

| reason | HTTP | 说明 |
|---|---|---|
| `disabled` | 403 | 学生所在班级没有开启“允许 AI 辅助” |
| `not_found` | 404 | 工具不存在、已停用或没有发布给该学生的班级 |
| `daily_limit` | 429 | 今天的次数已用完（每人每天次数由教师设置，失败的调用不计） |
| `rate_limit` | 429 | 上一个请求还没完成，或请求太频繁（每人每分钟 10 次）；也可能是服务商限流 |
| `bad_request` | 400 | 消息格式不正确、没有内容或太长（最多 40 条、共 12 万字） |
| `quota` | 402 | 服务商额度已用完或账户欠费 |
| `auth` | 401 | 平台的 API Key 无效，或学生登录已过期 |
| `network` / `server` | 500 | 连接失败或服务暂时不可用 |

每次调用都会记录到 AI 用量（工具、学生、问题开头 200 字、输入和输出 token、是否成功），教师在工具列表中看到今天和累计的调用次数、使用人数和 token，在“教学 → AI 用量”中按学生查看。token 优先用服务商返回的值，不返回时按字数估算。

## 接口（平台内部）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/ai-tools` | 教师：全部工具和使用次数；学生：发布给自己班级的已启用工具 |
| GET | `/api/ai-tools/:id` | 工具网页内容；学生另外返回今天剩余次数 |
| POST / PUT / DELETE | `/api/ai-tools[/:id]` | 教师上传、修改、删除（只能改自己的，管理员不限） |
| POST | `/api/ai-tools/:id/chat` | 调用大模型，请求体为 `{ messages, max_tokens, temperature }`，返回 SSE：`chunk` / `done` / `error` |
