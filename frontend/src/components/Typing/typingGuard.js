// 打字练习防粘贴

// 原文每个字后面插入的零宽字符（ZWNJ）：看不见、不影响换行；从开发者工具复制出来会带上，粘贴后和原文对不上
export const HIDDEN_MARK = '‌';

export const markText = text => {
  let out = '';
  for (let i = 0; i < text.length; i++) out += text[i] + HIDDEN_MARK;
  return out;
};

// 粘贴、拖放类的输入（输入法上屏是 insertText / insertCompositionText，不受影响）
const BLOCKED_INPUT_TYPES = new Set(['insertFromPaste', 'insertFromPasteAsQuotation', 'insertFromDrop', 'insertFromYank']);

// 浏览器不提供 inputType 时的兜底：一次多出很多字视为粘贴（输入法整句上屏不会超过这个数）
export const MAX_INSERT_PER_INPUT = 30;

/**
 * 这次输入是否应当拒绝。
 * nativeEvent：浏览器原生的 input 事件；addedLength：这次比上次多出的字数。
 */
export function isBlockedInput(nativeEvent, addedLength) {
  if (!nativeEvent) return false;
  if (nativeEvent.isTrusted === false) return true; // 控制台脚本造出来的事件
  const type = nativeEvent.inputType;
  if (typeof type === 'string') return BLOCKED_INPUT_TYPES.has(type);
  return addedLength > MAX_INSERT_PER_INPUT;
}
