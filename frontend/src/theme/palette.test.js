import { contrast, hexToHsl, hslToHex, isHex, mix } from './color';
import { PALETTES, antdTokens, buildPalette, findPalette, resolvePalette, swatchColors } from './palette';
import { SKINS, findSkin } from './skins';

const BRAND = ['--c-primary', '--c-primary-hover', '--c-primary-active', '--c-primary-light', '--c-primary-bg', '--c-primary-bg-2',
  '--c-primary-border', '--c-primary-text', '--c-primary-rgb', '--c-primary-active-rgb', '--c-secondary', '--c-secondary-light',
  '--c-secondary-bg', '--c-secondary-border', '--c-secondary-rgb'];
const NEUTRAL = ['--c-ink', '--c-ink-rgb', '--c-ink-2', '--c-muted', '--c-muted-2', '--c-shade-rgb', '--c-fill', '--c-fill-2',
  '--c-fill-3', '--c-card-border', '--c-border'];

test('color helpers round-trip and mix', () => {
  expect(hslToHex(...hexToHsl('#2f7a62'))).toBe('#2f7a62');
  expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  expect(isHex('#ABCDEF')).toBe(true);
  expect(isHex('#abc')).toBe(false);
});

test('every preset and a range of custom colours produce the full variable set, readable on white', () => {
  const seeds = [...PALETTES.filter(p => p.primary), ...['#ffee00', '#ffffff', '#000000', '#808080', '#ff00ff', '#00ffcc']
    .map(primary => ({ primary }))];
  seeds.forEach((seed) => {
    const p = buildPalette(seed);
    expect(Object.keys(p.brand).sort()).toEqual([...BRAND].sort());
    expect(Object.keys(p.neutral).sort()).toEqual([...NEUTRAL].sort());
    expect(contrast(p.primary, '#ffffff')).toBeGreaterThanOrEqual(3.6);
    expect(contrast(p.secondary, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(contrast(p.neutral['--c-ink'], '#ffffff')).toBeGreaterThanOrEqual(7);
    expect(contrast(p.neutral['--c-muted'], '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(p.brand['--c-primary-rgb']).toMatch(/^\d+, \d+, \d+$/);
  });
});

test('green preset stays close to the original liquid glass colours', () => {
  const p = buildPalette(findPalette('green'));
  expect(p.primary).toBe('#2f7a62');
  expect(p.brand['--c-primary-bg']).toBe('#eef4f2');
  expect(p.neutral['--c-ink']).toBe('#20322c'); // 原来是 #20322b
});

test('every skin is well formed; its own palette is complete', () => {
  SKINS.forEach((skin) => {
    expect(typeof skin.features).toBe('object');
    if (skin.defaultPalette) expect(isHex(skin.defaultPalette.primary)).toBe(true);
    if (skin.vars) {
      const vars = skin.vars(buildPalette(findPalette('sky')));
      Object.keys(vars).forEach(k => expect(k.startsWith('--')).toBe(true));
    }
  });
  expect(findSkin('nope').value).toBe('liquid-glass');
});

test('one saved palette works for every skin; default and unknown values use the skin\'s own palette', () => {
  const glass = findSkin('liquid-glass');
  const minimal = findSkin('default');
  expect(resolvePalette(glass, undefined)).toMatchObject({ value: 'default' });
  expect(resolvePalette(glass, 'default').palette.primary).toBe('#2f7a62');
  expect(resolvePalette(glass, 'removed-preset').value).toBe('default');
  expect(resolvePalette(minimal, 'default')).toEqual({ value: 'default', palette: null });
  ['sky', '#3B6FD6'].forEach((saved) => {
    expect(resolvePalette(glass, saved).palette.primary).toBe(resolvePalette(minimal, saved).palette.primary);
  });
  expect(resolvePalette(glass, '#3B6FD6').value).toBe('#3b6fd6');
  expect(swatchColors('default', glass).primary).toBe('#2f7a62');
  expect(swatchColors('default', minimal).primary).toBe('#1677ff');
  expect(PALETTES[0].value).toBe('default');
  // 像素外观固定用自带配色，不管保存的是什么
  const pixel = findSkin('pixel');
  expect(resolvePalette(pixel, 'rose')).toMatchObject({ value: 'default' });
  expect(resolvePalette(pixel, '#123456').palette.primary).toBe(resolvePalette(pixel, 'default').palette.primary);
});

test('antd tokens follow the palette', () => {
  const t = antdTokens(buildPalette({ primary: '#3566c8' }));
  expect(t.token.colorPrimary).toBe('#3566c8');
  expect(t.token.colorLink).toBe('#3566c8');
});

test('brand mark follows the palette and keeps the original look without one', () => {
  // eslint-disable-next-line global-require
  const { brandColors, brandMarkUrl } = require('./brandMark');
  const sky = buildPalette(findPalette('sky'));
  expect(brandColors(sky).stops[0]).toBe(sky.primary);
  expect(brandColors(sky).stops[2]).toBe(sky.secondary);
  expect(brandColors(null, 'teacher').ink).toBe('#326b59');
  expect(brandColors(null).stops[0]).toBe('#4158D0');
  expect(brandMarkUrl(sky)).toMatch(/^data:image\/svg\+xml/);
});
