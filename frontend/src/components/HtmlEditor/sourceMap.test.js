import { mapElements, elementAt } from './sourceMap';

const names = map => map.elements.map(e => e.name);
const text = (code, e) => code.slice(e.start, e.end);

test('每个开始标签加上序号，记录元素在代码中的范围', () => {
    const code = '<body>\n<h1 class="t">标题</h1>\n<p>段落<br>换行</p>\n</body>';
    const map = mapElements(code);
    expect(names(map)).toEqual(['body', 'h1', 'p', 'br']);
    expect(text(code, map.elements[1])).toBe('<h1 class="t">标题</h1>');
    expect(text(code, map.elements[2])).toBe('<p>段落<br>换行</p>');
    expect(text(code, map.elements[3])).toBe('<br>');
    expect(map.instrumented).toBe('<body data-ic="0">\n<h1 data-ic="1" class="t">标题</h1>\n<p data-ic="2">段落<br data-ic="3">换行</p>\n</body>');
});

test('跳过注释、doctype、script 和 style 的内容，属性值里的 > 不算标签结束', () => {
    const code = '<!DOCTYPE html><!-- <div> --><style>a>b{}</style><script>if (a<b) document.write("<p>")</script><a title="x>y" href=/a/>链接</a>';
    const map = mapElements(code);
    expect(names(map)).toEqual(['style', 'script', 'a']);
    expect(text(code, map.elements[2])).toBe('<a title="x>y" href=/a/>链接</a>');
    expect(map.instrumented).toContain('<a data-ic="2" title="x>y" href=/a/>');
});

test('没写结束标签的 li、p 自动结束，多余的结束标签忽略', () => {
    const code = '<ul><li>一<li>二</ul><p>甲<div>乙</div></span>';
    const map = mapElements(code);
    expect(names(map)).toEqual(['ul', 'li', 'li', 'p', 'div']);
    expect(text(code, map.elements[1])).toBe('<li>一');
    expect(text(code, map.elements[2])).toBe('<li>二');
    expect(text(code, map.elements[0])).toBe('<ul><li>一<li>二</ul>');
    expect(text(code, map.elements[3])).toBe('<p>甲');
});

test('<svg> 里的 /> 是自闭合，普通元素的 /> 不是', () => {
    const code = '<svg><circle r="5"/><rect/></svg><div/>文字</div>';
    const map = mapElements(code);
    expect(text(code, map.elements[1])).toBe('<circle r="5"/>');
    expect(text(code, map.elements[0])).toBe('<svg><circle r="5"/><rect/></svg>');
    expect(text(code, map.elements[3])).toBe('<div/>文字</div>');
});

test('选区对应包含它的最内层元素；看不见的元素不标出', () => {
    const code = '<html><head><title>t</title></head><body><div><p>你好</p></div></body></html>';
    const { elements } = mapElements(code);
    const at = s => code.indexOf(s);
    expect(elements[elementAt(elements, at('你好'))].name).toBe('p');
    expect(elements[elementAt(elements, at('<p>'), at('</div>') + 1)].name).toBe('div');
    expect(elementAt(elements, at('t</title>'))).toBe(-1);
    expect(elementAt(elements, 0)).toBe(-1);
});

test('选区两端多选了空格、换行时，仍然对应选中的元素而不是外层元素', () => {
    const code = '<div class="content">\n    <p>文字</p>\n    <button class="btn">点击我</button>\n    <button class="btn">我是按钮</button>\n</div>';
    const { elements } = mapElements(code);
    const s = code.indexOf('<button');
    const e = code.indexOf('</button>') + '</button>'.length;
    expect(elements[elementAt(elements, s - 4, e + 1, code)].name).toBe('button');
    expect(elementAt(elements, s - 4, e + 1, code)).toBe(elementAt(elements, s, e, code));
    // 选中两个按钮时对应外层的 div
    expect(elements[elementAt(elements, s, code.lastIndexOf('</button>') + 9, code)].name).toBe('div');
    // 只选中空白时不标出
    expect(elementAt(elements, s - 4, s, code)).toBe(-1);
});
