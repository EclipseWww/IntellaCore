import { isBlockedInput, markText, HIDDEN_MARK } from './typingGuard';

const input = (inputType, isTrusted = true) => ({ type: 'input', inputType, isTrusted });

test('normal typing and input method commits are allowed', () => {
  expect(isBlockedInput(input('insertText'), '春', '春眠')).toBe(false);
  expect(isBlockedInput(input('insertCompositionText'), '春', '春chunmian')).toBe(false);
  expect(isBlockedInput(input('insertCompositionText'), '春', '春' + '眠'.repeat(40))).toBe(false);
  expect(isBlockedInput(input('deleteContentBackward'), '春眠', '春')).toBe(false);
});

test('the extra change antd sends after an input method commit is allowed even if untrusted', () => {
  expect(isBlockedInput({ type: 'compositionend', isTrusted: false }, '春眠', '春眠')).toBe(false);
  expect(isBlockedInput({ type: 'compositionend', isTrusted: false }, '春', '春眠不觉晓')).toBe(false);
});

test('paste, drop and script-made input events are blocked', () => {
  expect(isBlockedInput(input('insertFromPaste'), '', '春眠')).toBe(true);
  expect(isBlockedInput(input('insertFromDrop'), '', '春眠')).toBe(true);
  expect(isBlockedInput(input('insertText', false), '', '春')).toBe(true);
});

test('a large jump without inputType, or from a non-input event, is treated as paste', () => {
  const big = '春'.repeat(31);
  expect(isBlockedInput({ type: 'input', isTrusted: true }, '', '春眠')).toBe(false);
  expect(isBlockedInput({ type: 'input', isTrusted: true }, '', big)).toBe(true);
  expect(isBlockedInput({ type: 'compositionend', isTrusted: false }, '', big)).toBe(true);
});

test('marks every character', () => {
  expect(markText('ab')).toBe(`a${HIDDEN_MARK}b${HIDDEN_MARK}`);
});
