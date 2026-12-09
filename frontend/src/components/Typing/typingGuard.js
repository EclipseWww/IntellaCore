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
 * nativeEvent：触发这次修改的浏览器事件；prevValue / nextValue：修改前后的内容。
 * antd 的 TextArea 在输入法上屏（compositionend）后会再触发一次 onChange，这个事件 isTrusted 可能为 false，
 * 所以只对真正的 input 事件检查来源；其他事件内容没变就放行，变了只按字数兜底。
 */
export function isBlockedInput(nativeEvent, prevValue, nextValue) {
  if (!nativeEvent || nextValue === prevValue) return false;
  const added = nextValue.length - prevValue.length;
  if (nativeEvent.type !== 'input') return added > MAX_INSERT_PER_INPUT;
  if (nativeEvent.isTrusted === false) return true; // 控制台脚本造出来的事件
  const type = nativeEvent.inputType;
  if (typeof type === 'string') return BLOCKED_INPUT_TYPES.has(type);
  return added > MAX_INSERT_PER_INPUT;
}
