import { ensureContrast, hexToHsl, hslToHex, isHex, mix, rgbText } from './color';

/**
 * 配色引擎：从一个主色（可再给一个辅助色）算出整套语义颜色变量（--c-*），所有皮肤共用。
 *
 *   brand   品牌色：主色、辅助色和它们的浅底、描边、悬停、按下、深色文字。所有皮肤都用。
 *   neutral 带一点主色色相的中性色：正文墨色、次要文字、浅灰底、描边、阴影。皮肤 tintNeutrals 为 true 时才用，
 *           否则保持页面原来的纯灰。
 *
 * 页面 CSS 只写 var(--c-primary, 原色) 这类语义变量：没有设置配色时按原色显示，设置后跟着配色走。
 * 变量的完整列表和用法见 docs/THEMING.md。
 */

const WHITE = '#ffffff';
const BLACK = '#000000';

/**
 * 预设配色，对所有外观都生效。value 存在用户账号上（学生买过的也按 value 记），上线后不要改；
 * 改 label 和颜色不影响已保存的选择；删掉的预设按“默认”显示。
 * default 表示用外观自带的配色（外观的 defaultPalette；极简没有，页面按各自写死的原色显示），免费。
 */
export const DEFAULT_PALETTE = 'default';
export const PALETTES = [
  { value: DEFAULT_PALETTE, label: '默认', primary: null },
  { value: 'green', label: '青竹', primary: '#2f7a62', secondary: '#3b8ea5' },
  { value: 'sky', label: '晴空', primary: '#3566c8', secondary: '#4f9bd1' },
  { value: 'violet', label: '星紫', primary: '#6a4fc4', secondary: '#3f86c6' },
  { value: 'rose', label: '樱粉', primary: '#b8467a', secondary: '#8a5bc4' },
  { value: 'orange', label: '暖橙', primary: '#bb5a22', secondary: '#c98a2e' },
  { value: 'slate', label: '石墨', primary: '#3d5a80', secondary: '#5f8a8b' },
];

export const findPalette = value => PALETTES.find(p => p.value === value);

/** 自定义主色时自动配辅助色：色相转 35°，饱和度和亮度相近 */
const autoSecondary = (primary) => {
  const [h, s, l] = hexToHsl(primary);
  return hslToHex(h + 35, s * 0.9, Math.min(l + 0.05, 0.5));
};

/**
 * 从种子色算出整套颜色。主色太浅会自动调暗（白字按钮要看得清）。
 * 返回 { primary, secondary, hue, brand: {变量}, neutral: {变量} }
 */
export const buildPalette = ({ primary, secondary }) => {
  const p = ensureContrast(primary, WHITE, 3.6);
  const s = ensureContrast(secondary || autoSecondary(p), WHITE, 3);
  const [hue, sat] = hexToHsl(p);
  // 中性色：主色色相、很低的饱和度（不超过主色本身，灰色主色就得到纯灰）
  const tone = (s0, l) => hslToHex(hue, Math.min(s0, sat), l);
  const active = mix(p, BLACK, 0.22);
  const ink = tone(0.22, 0.16);
  return {
    primary: p,
    secondary: s,
    hue,
    brand: {
      '--c-primary': p,
      '--c-primary-hover': mix(p, WHITE, 0.12),
      '--c-primary-active': active,
      '--c-primary-light': mix(p, WHITE, 0.3),
      '--c-primary-bg': mix(p, WHITE, 0.92),
      '--c-primary-bg-2': mix(p, WHITE, 0.95),
      '--c-primary-border': mix(p, WHITE, 0.77),
      '--c-primary-text': mix(p, BLACK, 0.35),
      '--c-primary-rgb': rgbText(p),
      '--c-primary-active-rgb': rgbText(active),
      '--c-secondary': s,
      '--c-secondary-light': mix(s, WHITE, 0.12),
      '--c-secondary-bg': mix(s, WHITE, 0.92),
      '--c-secondary-border': mix(s, WHITE, 0.78),
      '--c-secondary-rgb': rgbText(s),
    },
    neutral: {
      '--c-ink': ink,
      '--c-ink-rgb': rgbText(ink),
      '--c-ink-2': tone(0.13, 0.3),
      '--c-muted': tone(0.09, 0.4),
      '--c-muted-2': tone(0.07, 0.52),
      '--c-shade-rgb': rgbText(tone(0.36, 0.19)),
      '--c-fill': tone(0.2, 0.97),
      '--c-fill-2': tone(0.22, 0.96),
      '--c-fill-3': tone(0.2, 0.92),
      '--c-card-border': tone(0.18, 0.91),
      '--c-border': tone(0.17, 0.89),
    },
  };
};

/**
 * 把保存的配色值（预设名或 #rrggbb）在某个外观下解析成配色；不认识的值按“默认”。
 * 外观设置了 fixedPalette 时总是用它自带的配色（保存的配色不变，换回别的外观时照常使用）。
 * 返回 { value, palette }，palette 为 null 表示原色（外观没有自带配色）。
 */
export const resolvePalette = (skin, saved) => {
  if (skin.fixedPalette) return { value: DEFAULT_PALETTE, palette: buildPalette(skin.defaultPalette) };
  if (isHex(saved)) return { value: saved.toLowerCase(), palette: buildPalette({ primary: saved }) };
  const preset = findPalette(saved);
  if (preset?.primary) return { value: preset.value, palette: buildPalette(preset) };
  return { value: DEFAULT_PALETTE, palette: skin.defaultPalette ? buildPalette(skin.defaultPalette) : null };
};

/** 选择框里色块的颜色：左上主色、右下辅助色；“默认”显示当前外观自带的配色 */
export const swatchColors = (value, skin) => {
  if (isHex(value)) return { primary: value, secondary: value };
  const preset = findPalette(value);
  if (preset?.primary) return preset;
  return skin.defaultPalette || { primary: '#1677ff', secondary: '#1677ff' };
};

/** antd 主题里跟配色走的部分（主色、信息色、链接、菜单选中） */
export const antdTokens = palette => ({
  token: {
    colorPrimary: palette.primary,
    colorInfo: palette.primary,
    colorLink: palette.primary,
    colorInfoBg: palette.brand['--c-primary-bg'],
    colorInfoBorder: palette.brand['--c-primary-border'],
  },
  components: {
    Menu: { itemSelectedBg: palette.brand['--c-primary-bg'], itemSelectedColor: palette.brand['--c-primary-text'] },
  },
});
