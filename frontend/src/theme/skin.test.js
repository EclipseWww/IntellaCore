import { paletteIsFree } from './skin';

test('students pay for palettes they have not bought; default, current and owned are free; teachers never pay', () => {
  const student = { price: 200, paletteValue: 'sky', owned: ['sky', '#c2410c'] };
  expect(paletteIsFree(student, 'default')).toBe(true);
  expect(paletteIsFree(student, 'sky')).toBe(true);
  expect(paletteIsFree(student, '#c2410c')).toBe(true);
  expect(paletteIsFree(student, 'rose')).toBe(false);
  expect(paletteIsFree(student, '#123456')).toBe(false);
  expect(paletteIsFree({ price: 0, paletteValue: 'default', owned: [] }, 'rose')).toBe(true);
});
