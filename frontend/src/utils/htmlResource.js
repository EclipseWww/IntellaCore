// 学习资源中的 HTML 网页：识别、解码、在沙箱中打开
// 网页里的脚本可以运行，但运行在独立的空白来源下，拿不到本站的登录信息（localStorage 里的 token）。
// 所以 sandbox 里不能加 allow-same-origin，也不能直接把网页的 blob 地址在新窗口打开。

export const HTML_PREVIEW_SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox';

const HTML_EXT = /\.html?$/i;

export const isHtmlResource = (resource = {}) =>
  resource.mimeType === 'text/html' ||
  [resource.originalName, resource.filename, resource.title, resource.path].some(name => HTML_EXT.test(name || ''));

const decode = (bytes, label, fatal = false) => new TextDecoder(label, { fatal }).decode(bytes);

/**
 * 把下载到的网页字节转成文字。网页的编码按 BOM、<meta charset> 判断，
 * 都没有时先按 UTF-8 解，解不通再按 GBK（老的网页制作工具常存成 GBK）。
 */
export const decodeHtmlBytes = (buffer) => {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return decode(bytes.subarray(3), 'utf-8');
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return decode(bytes.subarray(2), 'utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return decode(bytes.subarray(2), 'utf-16be');

  // 编码声明在网页开头，用单字节方式读前 2KB 足够找到
  const head = decode(bytes.subarray(0, 2048), 'latin1');
  const declared = head.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i)?.[1];
  if (declared) {
    try { return decode(bytes, declared); } catch (e) { /* 不认识的编码名，按下面的方式猜 */ }
  }
  try { return decode(bytes, 'utf-8', true); } catch (e) { return decode(bytes, 'gbk'); }
};

/** 在新窗口用沙箱打开网页。win 要在点击时同步打开（window.open('', '_blank')），否则会被浏览器拦截 */
export const showHtmlInWindow = (win, html, title) => {
  if (!win) return false;
  const doc = win.document;
  doc.open();
  doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title></title>'
    + '<style>html,body{margin:0;height:100%;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style>'
    + '</head><body></body></html>');
  doc.close();
  doc.title = title || '网页预览';
  const frame = doc.createElement('iframe');
  frame.setAttribute('sandbox', HTML_PREVIEW_SANDBOX);
  frame.setAttribute('title', doc.title);
  frame.srcdoc = html;
  doc.body.appendChild(frame);
  return true;
};
