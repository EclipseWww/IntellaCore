import { isBlockedInput, markText, HIDDEN_MARK } from './typingGuard';

test('normal typing and input method commits are allowed', () => {
  expect(isBlockedInput({ isTrusted: true, inputType: 'insertText' }, 1)).toBe(false);
  expect(isBlockedInput({ isTrusted: true, inputType: 'insertCompositionText' }, 40)).toBe(false);
  expect(isBlockedInput({ isTrusted: true, inputType: 'deleteContentBackward' }, -1)).toBe(false);
});

test('paste, drop and script-made events are blocked', () => {
  expect(isBlockedInput({ isTrusted: true, inputType: 'insertFromPaste' }, 2)).toBe(true);
  expect(isBlockedInput({ isTrusted: true, inputType: 'insertFromDrop' }, 2)).toBe(true);
  expect(isBlockedInput({ isTrusted: false, inputType: 'insertText' }, 1)).toBe(true);
});

test('without inputType, a large jump is treated as paste', () => {
  expect(isBlockedInput({ isTrusted: true }, 5)).toBe(false);
  expect(isBlockedInput({ isTrusted: true }, 31)).toBe(true);
});

test('marks every character', () => {
  expect(markText('ab')).toBe(`a${HIDDEN_MARK}b${HIDDEN_MARK}`);
});
