/**
 * “检查元素”：把学生代码里的每个开始标签和预览中的元素对应起来。
 *
 * mapElements(code) 扫描代码，找出每个元素在代码中的位置，并生成预览用的代码：
 * 在每个开始标签的标签名后面加上 data-ic="序号"（只用于预览，不改学生的代码）。
 * 预览里点到的元素按序号找回代码位置；代码里选中的位置按序号在预览里找到元素。
 *
 * 只是近似的 HTML 解析：注释、<script>/<style> 等的内容会跳过；没写结束标签的元素在父元素结束时结束；
 * <li>、<p>、<td> 等遇到同类开始标签时自动结束。脚本动态创建的元素没有序号，按最近的有序号的祖先处理。
 */

export const INSPECT_ATTR = 'data-ic';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr', 'param', 'keygen']);
// 内容按纯文本处理（里面的 < 不是标签）
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'noscript', 'iframe', 'noembed', 'noframes']);
// 遇到这些开始标签时，栈顶的同类元素自动结束
const AUTO_CLOSE = {
    li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], option: ['option'], tr: ['tr', 'td', 'th'],
    td: ['td', 'th'], th: ['td', 'th'], p: ['p']
};
// 块级元素开始时，没结束的 <p> 自动结束
const CLOSES_P = new Set(['address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'footer', 'form',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
// 预览中看不到的元素：在代码里选中它们时不在预览中标出
export const INVISIBLE = new Set(['html', 'head', 'meta', 'title', 'link', 'style', 'script', 'base', 'noscript', 'template']);

const isNameStart = ch => /[a-zA-Z]/.test(ch);
const isSpace = ch => ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f';

/** 从开始标签名之后扫描到标签结束的 >（属性值引号中的 > 不算），返回 > 之后的位置 */
function tagEnd(code, i) {
    let lastNonSpace = '';
    while (i < code.length) {
        const ch = code[i];
        if (ch === '>') return i + 1;
        if ((ch === '"' || ch === "'") && lastNonSpace === '=') {
            const close = code.indexOf(ch, i + 1);
            if (close === -1) return code.length;
            i = close + 1;
            lastNonSpace = ch;
            continue;
        }
        if (!isSpace(ch)) lastNonSpace = ch;
        i += 1;
    }
    return code.length;
}

/**
 * 返回 { elements, instrumented }。
 * elements[i] = { name, start, openEnd, end }：start 是 < 的位置，openEnd 是开始标签结束位置，
 * end 是元素结束位置（结束标签之后；没有结束标签时为父元素结束处），parent 为父元素序号（没有时 -1）。
 */
export function mapElements(code = '') {
    const elements = [];
    const stack = [];
    const inserts = []; // [位置, 序号]
    const closeTop = (pos) => { const top = stack.pop(); elements[top].end = pos; };
    let i = 0;
    while (i < code.length) {
        const lt = code.indexOf('<', i);
        if (lt === -1) break;
        const next = code[lt + 1];
        if (code.startsWith('<!--', lt)) {
            const close = code.indexOf('-->', lt + 4);
            i = close === -1 ? code.length : close + 3;
            continue;
        }
        if (next === '!' || next === '?') {
            const close = code.indexOf('>', lt);
            i = close === -1 ? code.length : close + 1;
            continue;
        }
        if (next === '/' && isNameStart(code[lt + 2] || '')) {
            const match = /^<\/([^\s/>]+)/.exec(code.slice(lt, lt + 64));
            const name = match[1].toLowerCase();
            const close = code.indexOf('>', lt);
            const after = close === -1 ? code.length : close + 1;
            const depth = stack.map(index => elements[index].name).lastIndexOf(name);
            if (depth !== -1) {
                while (stack.length > depth + 1) closeTop(lt);
                closeTop(after);
            }
            i = after;
            continue;
        }
        if (!isNameStart(next || '')) { i = lt + 1; continue; }

        const nameMatch = /^<([^\s/>]+)/.exec(code.slice(lt, lt + 64));
        const name = nameMatch[1].toLowerCase();
        const nameEnd = lt + nameMatch[0].length;
        const openEnd = tagEnd(code, nameEnd);

        const autoClose = AUTO_CLOSE[name];
        if (autoClose && stack.length && autoClose.includes(elements[stack[stack.length - 1]].name)) closeTop(lt);
        if (CLOSES_P.has(name) && stack.length && elements[stack[stack.length - 1]].name === 'p') closeTop(lt);

        const index = elements.length;
        const element = { name, start: lt, openEnd, end: openEnd, parent: stack.length ? stack[stack.length - 1] : -1 };
        elements.push(element);
        inserts.push([nameEnd, index]);

        // HTML 元素写 /> 不算自闭合（浏览器忽略），只有 <svg>、<math> 里的元素才算
        const foreign = name === 'svg' || name === 'math' || stack.some(index => elements[index].name === 'svg' || elements[index].name === 'math');
        const selfClosing = foreign && code[openEnd - 2] === '/' && code[openEnd - 1] === '>';
        if (VOID.has(name) || selfClosing) {
            i = openEnd;
            continue;
        }
        stack.push(index);
        if (RAW_TEXT.has(name)) {
            const closeRe = new RegExp(`</${name}[\\s/>]`, 'ig');
            closeRe.lastIndex = openEnd;
            const found = closeRe.exec(code);
            i = found ? found.index : code.length;
            continue;
        }
        i = openEnd;
    }
    while (stack.length) closeTop(code.length);

    let instrumented = '';
    let last = 0;
    for (const [pos, index] of inserts) {
        instrumented += code.slice(last, pos) + ` ${INSPECT_ATTR}="${index}"`;
        last = pos;
    }
    instrumented += code.slice(last);
    return { elements, instrumented };
}

/**
 * 代码中选中的范围对应的元素序号：包含整个选区（不算两端的空白）的最内层元素；
 * 只是光标（没有选中内容）时取光标所在的元素。看不见的元素（head、script 等）返回 -1。
 */
export function elementAt(elements, selStart, selEnd = selStart, code = '') {
    // 拖选时很容易多选到标签前后的空格、换行：去掉选区两端的空白再找，否则会找到外层元素
    if (code && selEnd > selStart) {
        while (selStart < selEnd && /\s/.test(code[selStart])) selStart += 1;
        while (selEnd > selStart && /\s/.test(code[selEnd - 1])) selEnd -= 1;
        if (selStart === selEnd) return -1;
    }
    let found = -1;
    elements.forEach((element, index) => {
        const contains = selStart === selEnd
            ? element.start <= selStart && selStart < element.end
            : element.start <= selStart && selEnd <= element.end;
        // 后出现的包含元素一定嵌套在先出现的里面，所以取最后一个
        if (contains) found = index;
    });
    if (found !== -1 && INVISIBLE.has(elements[found].name)) return -1;
    return found;
}

/** 注入预览的检查脚本：和编辑器用 postMessage 通信 */
export const INSPECTOR_SCRIPT = `<script>
(function () {
    var ATTR = '${INSPECT_ATTR}';
    var box = null, label = null, current = null, hoverEl = null, inspecting = false;
    function make() {
        if (box) return;
        box = document.createElement('div');
        box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #1677ff;background:rgba(22,119,255,0.15);box-sizing:border-box;display:none;';
        label = document.createElement('div');
        label.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#1677ff;color:#fff;font:12px/18px Consolas,monospace;padding:0 6px;border-radius:3px;white-space:nowrap;display:none;';
        (document.body || document.documentElement).appendChild(box);
        (document.body || document.documentElement).appendChild(label);
    }
    function hide() { if (box) { box.style.display = 'none'; label.style.display = 'none'; } }
    function show(el) {
        if (!el) { hide(); return; }
        make();
        var r = el.getBoundingClientRect();
        if (!r.width && !r.height) { hide(); return; }
        box.style.display = 'block';
        box.style.left = r.left + 'px'; box.style.top = r.top + 'px';
        box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
        label.textContent = '<' + el.tagName.toLowerCase() + '>  ' + Math.round(r.width) + ' × ' + Math.round(r.height);
        label.style.display = 'block';
        label.style.left = Math.max(0, r.left) + 'px';
        label.style.top = (r.top >= 20 ? r.top - 20 : r.bottom + 2) + 'px';
    }
    function find(id) { return id == null || id < 0 ? null : document.querySelector('[' + ATTR + '="' + id + '"]'); }
    function owner(node) {
        while (node && node.nodeType === 1) {
            if (node !== box && node !== label && node.hasAttribute(ATTR)) return node;
            node = node.parentNode;
        }
        return null;
    }
    function post(msg) { window.parent.postMessage(msg, '*'); }
    function refresh() { show(inspecting && hoverEl ? hoverEl : current); }
    window.addEventListener('message', function (e) {
        if (e.source !== window.parent || !e.data) return;
        var d = e.data;
        if (d.type === 'IC_HIGHLIGHT') {
            current = find(d.id);
            if (current && d.scroll && current.scrollIntoView) {
                var r = current.getBoundingClientRect();
                if (r.bottom < 0 || r.top > window.innerHeight) current.scrollIntoView({ block: 'center' });
            }
            refresh();
            var rect = current && current.getBoundingClientRect();
            post({ type: 'IC_INFO', id: d.id, found: !!current, visible: !!(rect && (rect.width || rect.height)) });
        } else if (d.type === 'IC_INSPECT') {
            inspecting = !!d.on;
            hoverEl = null;
            document.documentElement.style.cursor = inspecting ? 'crosshair' : '';
            refresh();
        }
    });
    document.addEventListener('mousemove', function (e) {
        if (!inspecting) return;
        hoverEl = owner(e.target);
        refresh();
    }, true);
    document.addEventListener('mouseleave', function () { if (inspecting) { hoverEl = null; refresh(); } });
    // 检查时点击只用来选元素：不触发网页自己的点击、链接跳转、表单提交
    function block(e) { if (inspecting) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); } }
    ['mousedown', 'mouseup', 'dblclick', 'submit'].forEach(function (type) { window.addEventListener(type, block, true); });
    window.addEventListener('click', function (e) {
        if (!inspecting) return;
        block(e);
        var el = owner(e.target);
        if (!el) return;
        current = el;
        post({ type: 'IC_PICK', id: Number(el.getAttribute(ATTR)) });
    }, true);
    window.addEventListener('keydown', function (e) {
        if (inspecting && (e.key === 'Escape' || e.keyCode === 27)) post({ type: 'IC_EXIT' });
    }, true);
    window.addEventListener('scroll', refresh, true);
    window.addEventListener('resize', refresh);
})();
</script>`;
