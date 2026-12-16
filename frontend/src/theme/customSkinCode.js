import { CUSTOM_FIELDS, CUSTOM_GROUPS, normalizeCustomParams } from './customSkin';

/**
 * 自定义皮肤的“代码模式”：用 CSS 变量的写法写参数，例如
 *   :root {
 *     --primary: #5b6cf0;
 *     --panel-radius: 18px;
 *     --shadow: soft;
 *   }
 * 只认 customSkinSpec.json 里的变量名，值按类型检查；它只是参数的另一种写法，不是真正的 CSS，不会插进页面。
 * parseSkinCode 返回 { params, errors }，errors 里每条有行号和中文提示，方便学生自己改。
 */

const BY_CSS = new Map(CUSTOM_FIELDS.map(f => [f.css, f]));

const COLOR_NAMES = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', gray: '#808080', grey: '#808080',
};

const unitOf = field => field.unit || '';

/** 编辑距离，用来猜学生想写的变量名 */
const distance = (a, b) => {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
};

const suggestName = (name) => {
  let best = null;
  CUSTOM_FIELDS.forEach((f) => {
    const d = distance(name, f.css);
    if (!best || d < best.d) best = { d, css: f.css };
  });
  return best && best.d <= Math.max(2, Math.floor(name.length / 3)) ? best.css : null;
};

const suggestOption = (field, raw) => {
  const hit = field.options.find(o => o.label === raw);
  if (hit) return hit.value;
  let best = null;
  field.options.forEach((o) => {
    const d = distance(raw, o.value);
    if (!best || d < best.d) best = { d, value: o.value };
  });
  return best && best.d <= 2 ? best.value : null;
};

const optionList = field => field.options.map(o => `${o.value}（${o.label}）`).join('、');

/** 检查一个值，返回 { value } 或 { error } */
export const parseValue = (field, raw) => {
  if (field.type === 'color') {
    let text = raw.toLowerCase();
    if (COLOR_NAMES[text]) return { value: COLOR_NAMES[text] };
    if (/^#[0-9a-f]{3}$/.test(text)) text = `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`;
    if (/^#[0-9a-f]{6}$/.test(text)) return { value: text };
    if (!text.startsWith('#')) return { error: `${field.css} 要写颜色，例如 #5b6cf0（# 开头，后面 6 位 0-9 或 a-f）` };
    return { error: `“${raw}”不是正确的颜色：# 后面要 6 位，只能用 0-9 和 a-f` };
  }
  if (field.type === 'number') {
    const unit = unitOf(field);
    const m = /^(-?\d+(?:\.\d+)?)([a-z%]*)$/i.exec(raw);
    if (!m) return { error: `${field.css} 要写数字${unit ? `加单位 ${unit}` : ''}，例如 ${field.default}${unit}` };
    const n = Number(m[1]);
    const u = m[2].toLowerCase();
    if (u && u !== unit) return { error: `${field.css} 的单位是 ${unit || '（不用写单位）'}，不是 ${u}` };
    if (!u && unit && n !== 0) return { error: `数字后面要写单位：${n}${unit}` };
    if (n < field.min || n > field.max) return { error: `${field.css} 要在 ${field.min}${unit} 到 ${field.max}${unit} 之间` };
    return { value: Math.round(n) };
  }
  const value = raw.replace(/^["']|["']$/g, '');
  if (field.options.some(o => o.value === value)) return { value };
  const guess = suggestOption(field, value);
  return { error: guess ? `${field.css} 没有“${value}”，你是不是想写 ${guess}？` : `${field.css} 只能写：${optionList(field)}` };
};

/** 去掉 /* 注释 *\/（保留换行，行号不变） */
const stripComments = (text, errors) => {
  let out = '';
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      const chunk = end === -1 ? text.slice(i) : text.slice(i, end + 2);
      if (end === -1) errors.push({ line: text.slice(0, i).split('\n').length, message: '注释没有结束：/* 后面要有 */' });
      out += chunk.replace(/[^\n]/g, ' ');
      i += chunk.length;
    } else {
      out += text[i];
      i += 1;
    }
  }
  return out;
};

/**
 * 解析代码。没写到的参数用默认值（base 给了就用 base 里的值）。
 * 返回 { params, errors: [{ line, message }] }；有错误的那一行不生效，其它行照常生效。
 */
export const parseSkinCode = (text, base) => {
  const errors = [];
  const params = normalizeCustomParams(base || {});
  const seen = new Map();
  const lines = stripComments(String(text || ''), errors).split('\n');
  let opened = 0;
  lines.forEach((rawLine, index) => {
    const lineNo = index + 1;
    let line = rawLine.trim();
    if (!line) return;
    // 外面可以包一层 :root { }，也可以不包
    if (/^(:root|html|body)?\s*\{$/.test(line)) { opened += 1; return; }
    if (line === '}') { opened -= 1; if (opened < 0) { errors.push({ line: lineNo, message: '多了一个 }' }); opened = 0; } return; }
    const tail = /^(.*?)\s*\}$/.exec(line);
    if (tail && line.includes(':')) { line = tail[1]; opened -= 1; }
    const head = /^(?::root|html|body)?\s*\{\s*(.+)$/.exec(line);
    if (head) { line = head[1]; opened += 1; }

    line.split(';').forEach((part, i, all) => {
      const decl = part.trim();
      if (!decl) return;
      const last = i === all.length - 1;
      const colon = decl.indexOf(':');
      if (colon === -1) {
        errors.push({ line: lineNo, message: `看不懂“${decl}”：要写成 --名字: 值;` });
        return;
      }
      const name = decl.slice(0, colon).trim().toLowerCase();
      const value = decl.slice(colon + 1).trim();
      if (!name.startsWith('--')) {
        const guess = suggestName(`--${name}`);
        errors.push({ line: lineNo, message: `变量名要用 -- 开头${guess ? `，你是不是想写 ${guess}？` : ''}` });
        return;
      }
      const field = BY_CSS.get(name);
      if (!field) {
        const guess = suggestName(name);
        errors.push({ line: lineNo, message: guess ? `没有 ${name} 这个变量，你是不是想写 ${guess}？` : `没有 ${name} 这个变量，看看“教程”里的变量表` });
        return;
      }
      if (!value) {
        errors.push({ line: lineNo, message: `${name} 冒号后面要写值` });
        return;
      }
      if (last && !rawLine.trim().endsWith(';') && !/\}\s*$/.test(rawLine)) {
        errors.push({ line: lineNo, message: '这一行最后少了分号 ;' });
      }
      const parsed = parseValue(field, value.replace(/\s*!important$/i, ''));
      if (parsed.error) {
        errors.push({ line: lineNo, message: parsed.error });
        return;
      }
      if (seen.has(field.key)) errors.push({ line: lineNo, message: `${name} 在第 ${seen.get(field.key)} 行已经写过了，后面这次生效`, warning: true });
      seen.set(field.key, lineNo);
      params[field.key] = parsed.value;
    });
  });
  if (opened > 0) errors.push({ line: lines.length, message: '少了一个 }' });
  return { params, errors };
};

const formatValue = (field, value) => (field.type === 'number' ? `${value}${unitOf(field)}` : value);

/** 参数 → 代码（按分组写注释），代码模式打开时显示 */
export const serializeSkinCode = (input) => {
  const params = normalizeCustomParams(input);
  const out = [':root {'];
  CUSTOM_GROUPS.forEach((group, gi) => {
    const fields = CUSTOM_FIELDS.filter(f => f.group === group.key);
    if (gi > 0) out.push('');
    out.push(`  /* ${group.label} */`);
    fields.forEach((f) => out.push(`  ${f.css}: ${formatValue(f, params[f.key])};`));
  });
  out.push('}');
  return out.join('\n');
};

/** 教程里的变量表：变量名、说明、能写什么、默认值 */
export const codeReference = () => CUSTOM_FIELDS.map((f) => {
  let accepts;
  if (f.type === 'color') accepts = '颜色，如 #5b6cf0';
  else if (f.type === 'number') accepts = `${f.min}${unitOf(f)} ~ ${f.max}${unitOf(f)}`;
  else accepts = optionList(f);
  return { css: f.css, label: f.label, help: f.help || '', accepts, example: formatValue(f, f.default), group: f.group };
});
