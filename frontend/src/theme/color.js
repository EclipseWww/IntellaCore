/**
 * 颜色计算（只处理 #rrggbb）：混色、HSL 转换、对比度。配色引擎 palette.js 用它从一两个种子色算出整套颜色。
 */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const isHex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const rgbToHex = rgb => `#${rgb.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;

/** CSS 变量里用的 “r, g, b”，配合 rgba(var(--x-rgb), .2) */
export const rgbText = hex => hexToRgb(hex).join(', ');

/** 按比例 t（0~1）把 a 混向 b */
export const mix = (a, b, t) => {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
};

/** [色相 0~360, 饱和度 0~1, 亮度 0~1] */
export const hexToHsl = (hex) => {
  const [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};

export const hslToHex = (h, s, l) => {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const lig = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x]
    : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return rgbToHex([r, g, b].map(v => (v + m) * 255));
};

const channel = (v) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
export const luminance = (hex) => {
  const [r, g, b] = hexToRgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 对比度（1~21） */
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** 颜色太浅时逐步调暗，直到和 bg 的对比度达到 min（白字按钮、白底上的链接都要看得清） */
export const ensureContrast = (hex, bg = '#ffffff', min = 3.6) => {
  let [h, s, l] = hexToHsl(hex);
  let out = hex;
  while (contrast(out, bg) < min && l > 0.05) {
    l -= 0.02;
    out = hslToHex(h, s, l);
  }
  return out;
};
