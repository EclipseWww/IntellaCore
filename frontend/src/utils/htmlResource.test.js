import { TextDecoder as NodeTextDecoder, TextEncoder as NodeTextEncoder } from 'util';
import { HTML_PREVIEW_SANDBOX, decodeHtmlBytes, isHtmlResource, showHtmlInWindow } from './htmlResource';
import { isAllowedResourceFile } from '../pages/teacher/components/lessonEdit/lessonEditHelpers';

if (typeof global.TextDecoder === 'undefined') global.TextDecoder = NodeTextDecoder;
if (typeof global.TextEncoder === 'undefined') global.TextEncoder = NodeTextEncoder;

const utf8 = text => new TextEncoder().encode(text).buffer;
// “你好” 的 GBK 编码
const GBK_NIHAO = [0xc4, 0xe3, 0xba, 0xc3];
const bytes = (...parts) => new Uint8Array(parts.flatMap(p => (typeof p === 'string' ? [...Buffer.from(p, 'latin1')] : p))).buffer;

describe('isHtmlResource', () => {
  it('按文件名或类型识别网页', () => {
    expect(isHtmlResource({ filename: '互动练习.html' })).toBe(true);
    expect(isHtmlResource({ title: 'INDEX.HTM' })).toBe(true);
    expect(isHtmlResource({ path: 'resources/a/b/c/123.html' })).toBe(true);
    expect(isHtmlResource({ mimeType: 'text/html' })).toBe(true);
    expect(isHtmlResource({ filename: 'html教程.docx' })).toBe(false);
    expect(isHtmlResource({})).toBe(false);
  });
});

describe('decodeHtmlBytes', () => {
  it('UTF-8 网页（含 BOM）', () => {
    expect(decodeHtmlBytes(utf8('<p>你好</p>'))).toBe('<p>你好</p>');
    expect(decodeHtmlBytes(bytes([0xef, 0xbb, 0xbf], '<p>', [0xe4, 0xbd, 0xa0], '</p>'))).toBe('<p>你</p>');
  });

  it('按 meta charset 解 GBK 网页', () => {
    const html = decodeHtmlBytes(bytes('<meta charset="gb2312"><p>', GBK_NIHAO, '</p>'));
    expect(html).toContain('<p>你好</p>');
  });

  it('没有声明编码且不是 UTF-8 时按 GBK 解', () => {
    expect(decodeHtmlBytes(bytes('<p>', GBK_NIHAO, '</p>'))).toBe('<p>你好</p>');
  });

  it('不认识的编码名不报错', () => {
    expect(decodeHtmlBytes(utf8('<meta charset="no-such-charset"><p>你好</p>'))).toContain('你好');
  });
});

describe('showHtmlInWindow', () => {
  it('网页放在不带 allow-same-origin 的沙箱里', () => {
    const doc = document.implementation.createHTMLDocument('');
    const win = { document: doc };
    expect(showHtmlInWindow(win, '<script>alert(1)</script>', '范例网页')).toBe(true);
    const frame = doc.querySelector('iframe');
    expect(frame.getAttribute('sandbox')).toBe(HTML_PREVIEW_SANDBOX);
    expect(HTML_PREVIEW_SANDBOX).not.toContain('allow-same-origin');
    expect(frame.getAttribute('srcdoc')).toBe('<script>alert(1)</script>');
    expect(doc.title).toBe('范例网页');
  });

  it('窗口被拦截时返回 false', () => {
    expect(showHtmlInWindow(null, '<p></p>')).toBe(false);
  });
});

describe('isAllowedResourceFile', () => {
  it('按管理员设置的类型判断', () => {
    const allowed = ['.pptx', '.html', '.htm'];
    expect(isAllowedResourceFile('范例.html', allowed)).toBe(true);
    expect(isAllowedResourceFile('INDEX.HTM', allowed)).toBe(true);
    expect(isAllowedResourceFile('课件.pptx', allowed)).toBe(true);
    expect(isAllowedResourceFile('说明.pdf', allowed)).toBe(false);
    expect(isAllowedResourceFile('tool.exe', allowed)).toBe(false);
    expect(isAllowedResourceFile('html', allowed)).toBe(false);
  });
});
