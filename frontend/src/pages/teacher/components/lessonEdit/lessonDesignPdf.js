// 导出教学设计：把课时（已保存的内容）排成 A4 文档，用浏览器的打印“另存为 PDF”生成 PDF。
// 不引入 PDF 库：中文字体由浏览器排版，文件小、清晰，图片和代码也能正常显示。
import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import { getActivityInstructions, getActivityTypeLabel } from '../../../../utils/activityTypes';
import { renderBlanksForPreview } from './lessonEditHelpers';

const md = new MarkdownIt({ html: true, linkify: true, typographer: true });

const DEFAULT_PYTHON_STARTER = '# 在这里编写你的Python代码';
const CODE_MAX_LINES = 60;
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';

export const escapeHtml = (text) => String(text ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const hasText = (text) => typeof text === 'string' && text.trim() !== '';

// Markdown → 安全的 HTML；视频、音频、内嵌网页在纸上没法播放，换成一个占位标记
export const renderMarkdown = (text) => {
  if (!hasText(text)) return '';
  const html = DOMPurify.sanitize(md.render(text), { ADD_ATTR: ['target'] });
  return html
    .replace(/<video[\s\S]*?<\/video>/gi, '<span class="media-tag">视频</span>')
    .replace(/<audio[\s\S]*?<\/audio>/gi, '<span class="media-tag">音频</span>')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '<span class="media-tag">内嵌网页</span>')
    // 任务清单 - [ ] / - [x]（学生端按 GFM 显示成勾选框）
    .replace(/<li>(<p>)?\[( |x|X)\]\s*/g, (m, p, mark) => `<li class="task">${p || ''}<span class="task-box${mark === ' ' ? '' : ' done'}"></span>`);
};

const codeBlock = (code) => {
  const lines = String(code).replace(/\s+$/, '').split('\n');
  const shown = lines.slice(0, CODE_MAX_LINES).join('\n');
  const more = lines.length > CODE_MAX_LINES ? `<div class="code-more">…… 共 ${lines.length} 行，此处显示前 ${CODE_MAX_LINES} 行</div>` : '';
  return `<pre class="code"><code>${escapeHtml(shown)}</code></pre>${more}`;
};

const findName = (list, id, field) => {
  if (!id) return '';
  if (typeof id === 'object') return id[field] || '';
  return list.find(item => item._id === id)?.[field] || '';
};

const clip = (text, size) => (text.length > size ? `${text.slice(0, size)}…` : text);

/** 活动的要点（概览表和活动标题下的标签），只列有值的项 */
export const activityFacts = (activity, { quizzes = [], typingTexts = [], spreadsheets = [] } = {}) => {
  const facts = [];
  switch (activity.type) {
    case 'practice': {
      const formats = activity.allowedFormats || [];
      facts.push(formats.length ? `提交 ${formats.join('、')}` : '提交作业文件');
      const rules = [activity.pptGradingSettings, activity.excelGradingSettings]
        .filter(s => s?.enabled)
        .reduce((sum, s) => sum + (s.rules?.length || 0), 0);
      if (rules) facts.push(`自动评分 ${rules} 个得分点`);
      break;
    }
    case 'quiz': {
      const s = activity.quizSettings || {};
      const name = findName(quizzes, s.quiz, 'title');
      if (name) facts.push(`测验：${name}`);
      if (s.timeLimit) facts.push(`限时 ${s.timeLimit} 分钟`);
      if (s.allowMultipleAttempts && s.maxAttempts > 1) facts.push(`可作答 ${s.maxAttempts} 次`);
      break;
    }
    case 'typing': {
      const s = activity.typingSettings || {};
      const text = findName(typingTexts, s.text, 'content');
      if (text) facts.push(`文本：${clip(text, 16)}（${text.length} 字）`);
      if (s.targetSpeed) facts.push(`目标 ${s.targetSpeed} 字/分钟`);
      if (s.targetAccuracy) facts.push(`准确率 ${s.targetAccuracy}%`);
      if (s.timeLimit) facts.push(`限时 ${s.timeLimit} 分钟`);
      break;
    }
    case 'spreadsheet': {
      const s = activity.spreadsheetSettings || {};
      const name = findName(spreadsheets, s.spreadsheetId, 'name');
      if (name) facts.push(`表格：${name}`);
      if (s.timeLimit) facts.push(`限时 ${s.timeLimit} 分钟`);
      break;
    }
    case 'examsys':
      if (activity.examsysSettings?.paperTitle) facts.push(`试卷：${activity.examsysSettings.paperTitle}`);
      break;
    case 'python': {
      const s = activity.pythonSettings || {};
      if (s.testCases?.length) facts.push(`${s.testCases.length} 个测试用例`);
      if (s.maxAttempts) facts.push(`最多提交 ${s.maxAttempts} 次`);
      break;
    }
    case 'html':
      if (activity.htmlSettings?.timeLimit) facts.push(`限时 ${activity.htmlSettings.timeLimit} 分钟`);
      break;
    case 'flowchart':
      if (activity.flowchartSettings?.timeLimit) facts.push(`限时 ${activity.flowchartSettings.timeLimit} 分钟`);
      break;
    case 'fillblank': {
      const count = (activity.fillBlankSettings?.content?.match(/\{\{blank:[^}]*\}\}/g) || []).length;
      if (count) facts.push(`${count} 个空`);
      break;
    }
    default:
  }
  if (activity.resources?.length) facts.push(`${activity.resources.length} 个学习资源`);
  return facts;
};

const RESOURCE_TYPE = { document: '文档', image: '图片', video: '视频', audio: '音频', other: '文件' };

// 活动正文之后的附加内容：填空题、初始代码、测试用例、学习资源
const activityExtras = (activity) => {
  const parts = [];
  if (activity.type === 'fillblank' && hasText(activity.fillBlankSettings?.content)) {
    parts.push(`<div class="sub"><div class="sub-title">填空内容（下划线处为答案）</div><div class="md">${renderMarkdown(renderBlanksForPreview(activity.fillBlankSettings.content))}</div></div>`);
  }
  if (activity.type === 'python') {
    const s = activity.pythonSettings || {};
    if (hasText(s.starterCode) && s.starterCode.trim() !== DEFAULT_PYTHON_STARTER) {
      parts.push(`<div class="sub"><div class="sub-title">初始代码</div>${codeBlock(s.starterCode)}</div>`);
    }
    if (s.testCases?.length) {
      const rows = s.testCases.map((tc, i) => `<tr><td class="num">${i + 1}${tc.isHidden ? '<span class="hidden-tag">隐藏</span>' : ''}</td><td><pre>${escapeHtml(tc.input || '')}</pre></td><td><pre>${escapeHtml(tc.expectedOutput || '')}</pre></td></tr>`).join('');
      parts.push(`<div class="sub"><div class="sub-title">测试用例</div><table class="grid"><thead><tr><th class="num">#</th><th>输入</th><th>预期输出</th></tr></thead><tbody>${rows}</tbody></table></div>`);
    }
  }
  if (activity.type === 'html' && hasText(activity.htmlSettings?.starterCode)) {
    parts.push(`<div class="sub"><div class="sub-title">初始代码</div>${codeBlock(activity.htmlSettings.starterCode)}</div>`);
  }
  if (activity.resources?.length) {
    const items = activity.resources.map(r => `<li>${escapeHtml(r.title || r.filename || '未命名')}<span class="res-type">${RESOURCE_TYPE[r.type] || '文件'}</span></li>`).join('');
    parts.push(`<div class="sub"><div class="sub-title">学习资源</div><ul class="res">${items}</ul></div>`);
  }
  return parts.join('');
};

const pad = (n) => String(n).padStart(2, '0');

export const formatDate = (date) => `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;

/**
 * 生成教学设计文档的 HTML。
 * 课时说明、学习目标为空时不生成这两部分；新建未保存的活动不导出。
 */
export const buildLessonDesignHtml = ({
  lesson = {}, course, unit, activities = [], teacherName, date = new Date(), baseHref = '', lists
}) => {
  const list = activities.filter(a => !a._draft);
  const objectives = (lesson.objectives || []).filter(hasText);
  const title = lesson.title || '课时';
  const sections = [];
  let no = 0;
  const heading = (text) => `<h2 class="sec"><span class="sec-no">${CIRCLED[no++] || no}</span>${text}</h2>`;

  if (hasText(lesson.description)) {
    sections.push(`<section>${heading('课时说明')}<div class="desc">${escapeHtml(lesson.description.trim()).replace(/\n/g, '<br>')}</div></section>`);
  }
  if (objectives.length) {
    const items = objectives.map((o, i) => `<li><span class="obj-no">${i + 1}</span><span>${escapeHtml(o.trim())}</span></li>`).join('');
    sections.push(`<section>${heading('学习目标')}<ol class="objectives">${items}</ol></section>`);
  }
  if (list.length) {
    const rows = list.map((a, i) => {
      const facts = activityFacts(a, lists);
      return `<tr><td class="num">${pad(i + 1)}</td><td class="t">${escapeHtml(a.title || '未命名活动')}</td><td class="type"><span class="pill">${escapeHtml(getActivityTypeLabel(a.type))}</span></td><td class="facts">${facts.map(escapeHtml).join('；') || '—'}</td></tr>`;
    }).join('');
    sections.push(`<section>${heading('教学流程')}<table class="flow"><thead><tr><th class="num">环节</th><th>活动</th><th>类型</th><th>要点</th></tr></thead><tbody>${rows}</tbody></table></section>`);

    const details = list.map((a, i) => {
      const facts = activityFacts(a, lists);
      const body = renderMarkdown(getActivityInstructions(a));
      return `<article class="act">
  <div class="act-head"><span class="act-no">${pad(i + 1)}</span><span class="act-title">${escapeHtml(a.title || '未命名活动')}</span><span class="pill">${escapeHtml(getActivityTypeLabel(a.type))}</span></div>
  ${facts.length ? `<div class="chips">${facts.map(f => `<span class="chip">${escapeHtml(f)}</span>`).join('')}</div>` : ''}
  ${body ? `<div class="md">${body}</div>` : ''}
  ${activityExtras(a)}
</article>`;
    }).join('');
    sections.push(`<section class="acts">${heading('活动设计')}${details}</section>`);
  }

  const meta = [
    course?.title && ['课程', course.title],
    unit?.title && ['单元', unit.title],
    teacherName && ['教师', teacherName],
    ['日期', formatDate(date)]
  ].filter(Boolean).map(([k, v]) => `<div class="meta-item"><span class="meta-k">${k}</span><span class="meta-v">${escapeHtml(v)}</span></div>`).join('');

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
${baseHref ? `<base href="${escapeHtml(baseHref)}">` : ''}
<title>${escapeHtml(`教学设计-${title}`)}</title>
<style>${STYLE}</style></head>
<body>
<header class="doc-head">
  <div class="kicker">教学设计</div>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">${meta}</div>
</header>
${sections.join('\n') || '<p class="empty">这个课时还没有内容</p>'}
</body></html>`;
};

const STYLE = `
@page { size: A4; margin: 18mm 17mm 18mm; }
@page { @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; color: #8a948f; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #fff; }
body {
  font-family: "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif;
  font-size: 10.5pt; line-height: 1.75; color: #1f2a26;
}
.doc-head { padding-bottom: 14pt; margin-bottom: 18pt; border-bottom: 2pt solid #326b59; position: relative; }
.doc-head::after { content: ""; position: absolute; left: 0; right: 0; bottom: -5pt; border-bottom: 0.6pt solid #326b59; }
.kicker { font-size: 9pt; letter-spacing: 6pt; color: #326b59; font-weight: 600; }
h1 { font-size: 22pt; line-height: 1.35; margin: 4pt 0 10pt; font-weight: 700; color: #16231e; }
.meta { display: flex; flex-wrap: wrap; gap: 4pt 22pt; font-size: 9.5pt; }
.meta-k { color: #8a948f; margin-right: 6pt; }
.meta-v { color: #33403b; }
section { margin-bottom: 18pt; }
h2.sec { display: flex; align-items: center; font-size: 13pt; margin: 0 0 9pt; color: #16231e; font-weight: 700; break-after: avoid; page-break-after: avoid; }
.sec-no { color: #326b59; margin-right: 6pt; font-size: 14pt; }
.desc { padding: 9pt 12pt; background: #f4f8f6; border-left: 3pt solid #326b59; border-radius: 0 4pt 4pt 0; color: #33403b; }
.objectives { list-style: none; margin: 0; padding: 0; }
.objectives li { display: flex; align-items: flex-start; padding: 3pt 0; break-inside: avoid; }
.obj-no {
  flex: none; width: 15pt; height: 15pt; margin: 2.5pt 8pt 0 0; border-radius: 50%;
  background: #326b59; color: #fff; font-size: 8.5pt; line-height: 15pt; text-align: center; font-weight: 600;
}
table { width: 100%; border-collapse: collapse; }
table.flow { font-size: 9.5pt; }
table.flow th { text-align: left; font-weight: 600; color: #fff; background: #326b59; padding: 5pt 8pt; }
table.flow th:first-child { border-radius: 4pt 0 0 0; }
table.flow th:last-child { border-radius: 0 4pt 0 0; }
table.flow td { padding: 6pt 8pt; border-bottom: 0.6pt solid #dfe7e3; vertical-align: top; }
table.flow tr:nth-child(even) td { background: #f7faf8; }
table.flow tr { break-inside: avoid; }
td.num, th.num { width: 34pt; text-align: center !important; color: #326b59; font-weight: 600; }
td.t { font-weight: 600; width: 30%; }
td.type { width: 72pt; }
td.facts { color: #55625c; }
.pill {
  display: inline-block; padding: 0 7pt; border-radius: 9pt; font-size: 8.5pt; line-height: 15pt;
  color: #326b59; background: #e6f0ec; white-space: nowrap; font-weight: 500;
}
.act { padding: 12pt 0 4pt; border-top: 0.6pt solid #dfe7e3; }
.acts h2 + .act { border-top: none; padding-top: 2pt; }
.act-head { display: flex; align-items: center; gap: 8pt; break-after: avoid; page-break-after: avoid; }
.act-no { font-size: 15pt; font-weight: 700; color: #326b59; font-variant-numeric: tabular-nums; }
.act-title { font-size: 12pt; font-weight: 700; color: #16231e; }
.chips { margin: 5pt 0 2pt; display: flex; flex-wrap: wrap; gap: 4pt; break-after: avoid; }
.chip { font-size: 8.5pt; color: #55625c; background: #f2f4f3; border-radius: 3pt; padding: 1pt 6pt; }
.md { margin-top: 6pt; overflow-wrap: anywhere; }
.md > :first-child { margin-top: 0; }
.md > :last-child { margin-bottom: 0; }
.md p { margin: 0 0 6pt; }
.md h1, .md h2, .md h3, .md h4, .md h5, .md h6 { font-size: 11pt; margin: 10pt 0 4pt; color: #16231e; break-after: avoid; }
.md h1, .md h2 { font-size: 11.5pt; }
.md ul, .md ol { margin: 0 0 6pt; padding-left: 18pt; }
.md li { margin: 1pt 0; }
.md li.task { list-style: none; margin-left: -14pt; }
.task-box { display: inline-block; width: 9pt; height: 9pt; margin-right: 5pt; border: 0.8pt solid #7d8a84; border-radius: 2pt; vertical-align: -1pt; }
.task-box.done { background: #326b59; border-color: #326b59; box-shadow: inset 0 0 0 1.5pt #fff; }
.md img { max-width: 100%; max-height: 120mm; height: auto; display: block; margin: 6pt auto; border-radius: 3pt; break-inside: avoid; }
.md a { color: #326b59; text-decoration: none; }
.md blockquote { margin: 6pt 0; padding: 4pt 10pt; border-left: 3pt solid #c9d8d1; color: #55625c; background: #f7faf8; }
.md table { margin: 6pt 0; font-size: 9.5pt; }
.md th, .md td { border: 0.6pt solid #d5ded9; padding: 3pt 6pt; text-align: left; }
.md th { background: #f2f6f4; }
.md code { font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 9pt; background: #f2f4f3; padding: 0 3pt; border-radius: 2pt; }
.md pre, pre.code { background: #f6f8f7; border: 0.6pt solid #e1e7e4; border-radius: 4pt; padding: 7pt 9pt; margin: 6pt 0; white-space: pre-wrap; word-break: break-all; font-size: 8.5pt; line-height: 1.55; }
.md pre code, pre.code code { background: none; padding: 0; font-size: inherit; font-family: "SF Mono", Menlo, Consolas, monospace; }
.md hr { border: none; border-top: 0.6pt solid #dfe7e3; margin: 8pt 0; }
.media-tag { display: inline-block; font-size: 8.5pt; color: #8a948f; border: 0.6pt dashed #b9c4bf; border-radius: 3pt; padding: 0 6pt; margin: 2pt 0; }
.fill-blank-preview { display: inline-block; min-width: 2.5em; padding: 0 4pt; border-bottom: 1pt solid #326b59; color: #326b59; font-weight: 600; text-align: center; }
.sub { margin-top: 9pt; }
.sub-title { font-size: 9pt; font-weight: 600; color: #326b59; margin-bottom: 3pt; break-after: avoid; }
.code-more { font-size: 8.5pt; color: #8a948f; margin-top: -2pt; }
table.grid { font-size: 9pt; }
table.grid th { background: #f2f6f4; font-weight: 600; text-align: left; padding: 3pt 6pt; border: 0.6pt solid #d5ded9; }
table.grid td { padding: 3pt 6pt; border: 0.6pt solid #d5ded9; vertical-align: top; }
table.grid pre { margin: 0; white-space: pre-wrap; word-break: break-all; font-family: "SF Mono", Menlo, Consolas, monospace; font-size: 8.5pt; }
table.grid tr { break-inside: avoid; }
.hidden-tag { display: block; font-size: 7.5pt; color: #8a948f; font-weight: 400; }
ul.res { margin: 0; padding-left: 16pt; }
.res-type { margin-left: 6pt; font-size: 8.5pt; color: #8a948f; }
.empty { color: #8a948f; text-align: center; margin-top: 40pt; }
`;

// 等图片加载完（最多 8 秒），否则打印出来是空白框
const waitForImages = (doc, timeout = 8000) => {
  const pending = Array.from(doc.images).filter(img => !img.complete);
  if (!pending.length) return Promise.resolve();
  return Promise.race([
    Promise.all(pending.map(img => new Promise(resolve => { img.onload = resolve; img.onerror = resolve; }))),
    new Promise(resolve => setTimeout(resolve, timeout))
  ]);
};

/**
 * 在隐藏的 iframe 中排版并打开打印对话框，老师选“另存为 PDF”即可。
 * PDF 的默认文件名取网页标题，打印期间把本页标题临时改成“教学设计-课时名”。
 */
export const printLessonDesign = (html) => new Promise((resolve, reject) => {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  const doc = win.document;
  doc.open();
  doc.write(html);
  doc.close();

  const pageTitle = document.title;
  let finished = false;
  const cleanup = () => {
    if (finished) return;
    finished = true;
    document.title = pageTitle;
    setTimeout(() => frame.remove(), 500);
  };

  waitForImages(doc).then(() => {
    try {
      document.title = doc.title;
      win.addEventListener('afterprint', cleanup);
      win.focus();
      win.print();
      // print() 在多数浏览器中会等对话框关闭后才返回；没有 afterprint 的浏览器也能还原
      setTimeout(cleanup, 1000);
      resolve();
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
});
