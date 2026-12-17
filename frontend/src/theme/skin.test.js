import { antdThemeFor, paletteIsFree } from './skin';
import { buildPalette } from './palette';

test('students pay for palettes they have not bought; default, current and owned are free; teachers never pay', () => {
  const student = { price: 200, paletteValue: 'sky', owned: ['sky', '#c2410c'] };
  expect(paletteIsFree(student, 'default')).toBe(true);
  expect(paletteIsFree(student, 'sky')).toBe(true);
  expect(paletteIsFree(student, '#c2410c')).toBe(true);
  expect(paletteIsFree(student, 'rose')).toBe(false);
  expect(paletteIsFree(student, '#123456')).toBe(false);
  expect(paletteIsFree({ price: 0, paletteValue: 'default', owned: [] }, 'rose')).toBe(true);
});

test('antd theme follows the palette being previewed, falling back to the saved one', () => {
  const saved = buildPalette({ primary: '#0067c0' });
  const preview = buildPalette({ primary: '#b3248f' });
  const base = { token: { fontSize: 14 } };
  expect(antdThemeFor({ def: {}, palette: saved }, base).token.colorPrimary).toBe(saved.primary);
  expect(antdThemeFor({ def: {}, palette: saved, preview }, base).token.colorPrimary).toBe(preview.primary);
  // 预览“默认”且外观没有自带配色时，回到页面自己的主题
  expect(antdThemeFor({ def: {}, palette: saved, preview: null }, base)).toBe(base);
});

test('antd theme uses the custom skin being previewed', () => {
  const { buildCustomSkin } = require('./customSkin');
  const saved = buildPalette({ primary: '#2f7a62' });
  const previewDef = buildCustomSkin({ radius: 3 });
  expect(antdThemeFor({ def: {}, palette: saved, previewDef }, { token: {} }).token.borderRadius).toBe(3);
});

test('pages without their own antd theme still follow the palette (e.g. student pages under liquid glass)', () => {
  const palette = buildPalette({ primary: '#2f7a62' });
  expect(antdThemeFor({ def: {}, palette }, undefined).token.colorPrimary).toBe(palette.primary);
  expect(antdThemeFor({ def: {}, palette: null }, undefined)).toBeUndefined();
});
