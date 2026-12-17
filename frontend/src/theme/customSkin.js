import spec from './customSkinSpec.json';
import { ensureContrast, isHex, mix, rgbText } from './color';

/**
 * 学生自己设计的皮肤（外观值 custom）。参数规格在 customSkinSpec.json（和后端 backend/src/config/customSkinSpec.json 是同一份）：
 * 每个参数有 key（保存的名字）、css（代码模式里写的变量名，如 --primary）、类型和范围。
 * buildCustomSkin(params) 把参数变成和其它外观一样的外观定义；所有样式都由 --cs-* 变量驱动，
 * 结构写在 theme/skins/custom.css。参数只会变成变量的值（颜色、长度、预先写好的几种组合），不会执行学生写的 CSS。
 */
export const CUSTOM_SKIN = 'custom';
export const CUSTOM_SPEC = spec;
export const CUSTOM_FIELDS = spec.fields;
export const CUSTOM_GROUPS = spec.groups;

const WHITE = '#ffffff';

/** 按规格整理参数：不认识的值用默认值，数字限制在范围内（和后端 normalizeCustomParams 一致） */
export const normalizeCustomParams = (input) => {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  CUSTOM_FIELDS.forEach((field) => {
    const raw = src[field.key];
    let value = field.default;
    if (field.type === 'color' && isHex(raw)) value = raw.toLowerCase();
    if (field.type === 'number' && typeof raw === 'number' && Number.isFinite(raw)) {
      value = Math.min(field.max, Math.max(field.min, Math.round(raw)));
    }
    if (field.type === 'enum' && field.options.some(o => o.value === raw)) value = raw;
    out[field.key] = value;
  });
  return out;
};

export const DEFAULT_CUSTOM = normalizeCustomParams({});

/** 起点模板：编辑器里选一个，再慢慢改。都是浅色底 */
export const CUSTOM_TEMPLATES = [
  { value: 'fresh', label: '清爽', params: {} },
  {
    value: 'sakura', label: '樱花',
    params: {
      primary: '#d94f8a', secondary: '#9b6ce0', text: '#3a2430', bgStyle: 'glow', bgColor: '#fdf0f5', bgColor2: '#f1eafd',
      panelRadius: 26, radius: 12, shadow: 'puffy', shadowStrength: 45, buttonShape: 'pill', buttonStyle: 'gradient',
      navStyle: 'pill', font: 'round', headingFont: 'round', headingDecor: 'underline', quoteStyle: 'bubble', tableStyle: 'card',
    },
  },
  {
    value: 'notebook', label: '笔记本',
    params: {
      primary: '#2f5d9e', secondary: '#d0612f', text: '#25303d', bgStyle: 'grid', bgColor: '#fbfaf4', bgColor2: '#c9d8ec',
      patternSize: 22, patternStrength: 55, surface: '#fffefa', layout: 'framed', panelRadius: 6, borderWidth: 1,
      borderColor: 'strong', shadow: 'hard', shadowStrength: 25, radius: 4, buttonShape: 'rounded', buttonStyle: 'solid',
      buttonPress: 'sink', headerStyle: 'surface', navStyle: 'bar', font: 'system', headingFont: 'kai', headingWeight: 'bold',
      headingDecor: 'line', tableStyle: 'lines', quoteStyle: 'note',
    },
  },
  {
    value: 'tech', label: '科技蓝',
    params: {
      primary: '#1f6fe5', secondary: '#16b3c8', text: '#14233a', bgStyle: 'grid', bgColor: '#eef4fd', bgColor2: '#b9d3f5',
      patternSize: 32, patternStrength: 35, surface: '#ffffff', surfaceOpacity: 88, panelRadius: 12, borderWidth: 1,
      borderColor: 'primary', shadow: 'glow', shadowStrength: 55, radius: 6, buttonShape: 'rounded', buttonStyle: 'gradient',
      headerStyle: 'surface', navStyle: 'outline', font: 'hei', headingFont: 'hei', headingWeight: 'heavy', letterSpacing: 1,
      headingDecor: 'block', tableStyle: 'striped', quoteStyle: 'bar',
    },
  },
  {
    value: 'blocky', label: '方块',
    params: {
      primary: '#3f8f3a', secondary: '#c4782e', text: '#22301f', bgStyle: 'dots', bgColor: '#f1f5ec', bgColor2: '#bccdb0',
      patternSize: 16, patternStrength: 60, panelRadius: 0, borderWidth: 3, borderColor: 'strong', shadow: 'hard',
      shadowStrength: 70, radius: 0, buttonShape: 'square', buttonStyle: 'solid', buttonPress: 'sink', density: 'roomy',
      headerStyle: 'primary', navStyle: 'fill', font: 'hei', headingFont: 'hei', headingWeight: 'heavy', headingDecor: 'block',
      tableStyle: 'grid', quoteStyle: 'note',
    },
  },
  {
    value: 'forest', label: '森林',
    params: {
      primary: '#2e7d5b', secondary: '#b08a3e', text: '#1e2f27', bgStyle: 'gradient', bgColor: '#e9f3ec', bgColor2: '#f6f0e1',
      bgAngle: 160, panelRadius: 20, radius: 10, shadow: 'soft', shadowStrength: 40, buttonShape: 'pill', buttonStyle: 'soft',
      headerStyle: 'plain', navStyle: 'fill', font: 'song', headingFont: 'song', headingWeight: 'bold', letterSpacing: 2,
      headingDecor: 'line', tableStyle: 'lines', quoteStyle: 'bar',
    },
  },
];

export const templateParams = value => normalizeCustomParams(CUSTOM_TEMPLATES.find(t => t.value === value)?.params || {});

export const FONT_STACKS = {
  system: "'Microsoft YaHei', 'PingFang SC', -apple-system, 'Segoe UI', sans-serif",
  hei: "'SimHei', 'Heiti SC', 'STHeiti', 'Microsoft YaHei', sans-serif",
  song: "'SimSun', 'Songti SC', 'STSong', serif",
  kai: "'KaiTi', 'STKaiti', 'Kaiti SC', serif",
  fangsong: "'FangSong', 'STFangsong', 'FangSong_GB2312', serif",
  round: "'YouYuan', 'Yuanti SC', 'Microsoft YaHei', 'PingFang SC', sans-serif",
};

const WEIGHTS = { normal: 400, bold: 700, heavy: 900 };
const DENSITY = {
  compact: { control: 28, gap: 12, pad: 16 },
  normal: { control: 34, gap: 18, pad: 24 },
  roomy: { control: 40, gap: 24, pad: 32 },
};
/** 按钮圆角：直角 0、胶囊 999、圆角跟控件圆角走（至少 6px，看得出是圆角） */
const buttonRadius = p => ({ square: 0, pill: 999 }[p.buttonShape] ?? Math.max(p.radius, 6));

const alpha = (hex, a) => `rgba(${rgbText(hex)}, ${Math.round(a * 1000) / 1000})`;

/** 页面背景（一个 background 简写值，图案的大小写在里面） */
const background = (p) => {
  const k = p.patternStrength / 100;
  const ink = p.bgColor2;
  const size = `${p.patternSize}px ${p.patternSize}px`;
  switch (p.bgStyle) {
    case 'solid': return p.bgColor;
    case 'gradient': return `linear-gradient(${p.bgAngle}deg, ${p.bgColor}, ${p.bgColor2})`;
    case 'dots': return `radial-gradient(${alpha(ink, 0.35 + k * 0.65)} ${Math.max(1, p.patternSize / 12)}px, transparent ${Math.max(1.6, p.patternSize / 10)}px) 0 0 / ${size}, ${p.bgColor}`;
    case 'grid': return [
      `linear-gradient(${alpha(ink, 0.2 + k * 0.8)} 1px, transparent 1px) 0 0 / ${size}`,
      `linear-gradient(90deg, ${alpha(ink, 0.2 + k * 0.8)} 1px, transparent 1px) 0 0 / ${size}`,
      p.bgColor,
    ].join(', ');
    case 'stripes': return `repeating-linear-gradient(${p.bgAngle}deg, ${alpha(ink, 0.15 + k * 0.6)} 0 ${p.patternSize / 2}px, transparent ${p.patternSize / 2}px ${p.patternSize}px), ${p.bgColor}`;
    default: return [ // glow 光斑
      `radial-gradient(55vw 55vh at 0% 0%, ${alpha(mix(p.primary, WHITE, 0.55), 0.15 + k * 0.7)}, transparent 70%)`,
      `radial-gradient(50vw 55vh at 100% 100%, ${alpha(mix(p.secondary, WHITE, 0.5), 0.15 + k * 0.7)}, transparent 70%)`,
      `radial-gradient(40vw 40vh at 80% 10%, ${alpha(p.bgColor2, 0.2 + k * 0.6)}, transparent 70%)`,
      p.bgColor,
    ].join(', ');
  }
};

/** 面板阴影：返回 [大面板, 小卡片] */
const shadows = (p) => {
  const k = p.shadowStrength / 100;
  const shade = rgbText(mix(p.primary, '#10131c', 0.8));
  const a = v => Math.round(v * k * 1000) / 1000;
  switch (p.shadow) {
    case 'none': return ['none', 'none'];
    case 'float': return [`0 18px 48px rgba(${shade}, ${a(0.32)}), 0 4px 12px rgba(${shade}, ${a(0.12)})`, `0 8px 22px rgba(${shade}, ${a(0.26)})`];
    case 'hard': {
      const d = Math.round(2 + k * 6);
      return [`${d}px ${d}px 0 rgba(${shade}, ${Math.min(0.9, 0.25 + k * 0.6).toFixed(2)})`, `${Math.max(2, d - 2)}px ${Math.max(2, d - 2)}px 0 rgba(${shade}, ${Math.min(0.9, 0.25 + k * 0.6).toFixed(2)})`];
    }
    case 'puffy': return [
      `0 14px 30px rgba(${shade}, ${a(0.26)}), inset 0 -5px 10px rgba(${shade}, ${a(0.12)}), inset 0 4px 8px rgba(255, 255, 255, .85)`,
      `0 6px 14px rgba(${shade}, ${a(0.24)}), inset 0 -3px 6px rgba(${shade}, ${a(0.14)}), inset 0 3px 5px rgba(255, 255, 255, .85)`,
    ];
    case 'glow': return [
      `0 0 0 1px rgba(${rgbText(p.primary)}, ${a(0.25)}), 0 0 ${Math.round(12 + k * 30)}px rgba(${rgbText(p.primary)}, ${a(0.45)})`,
      `0 0 ${Math.round(6 + k * 16)}px rgba(${rgbText(p.primary)}, ${a(0.35)})`,
    ];
    default: return [`0 8px 28px rgba(${shade}, ${a(0.2)}), 0 1px 3px rgba(${shade}, ${a(0.1)})`, `0 3px 12px rgba(${shade}, ${a(0.16)})`];
  }
};

/** 所有 --cs-* 变量。palette 是按主色、辅助色算好的配色（--c-*），这里再按参数覆盖文字颜色等 */
export const customVars = (input, palette) => {
  const p = normalizeCustomParams(input);
  const pr = palette?.primary || ensureContrast(p.primary, WHITE, 3.6);
  const se = palette?.secondary || p.secondary;
  const text = ensureContrast(p.text, mix(p.bgColor, p.surface, 0.5), 7);
  const gradient = `linear-gradient(135deg, ${mix(pr, WHITE, 0.1)}, ${pr} 50%, ${se} 130%)`;
  const surface = p.surfaceOpacity >= 100 ? p.surface : alpha(p.surface, p.surfaceOpacity / 100);
  const borderTone = { subtle: mix(text, p.surface, 0.86), strong: mix(text, p.surface, 0.35), primary: mix(pr, p.surface, 0.35) }[p.borderColor];
  const border = p.borderWidth ? `${p.borderWidth}px solid ${borderTone}` : '0 solid transparent';
  const [shadow, shadowSm] = shadows({ ...p, primary: pr });
  const d = DENSITY[p.density];
  const btnRadius = buttonRadius(p);
  const framed = p.layout === 'framed';

  const header = {
    // 透明顶栏用整页背景（custom.css 里固定不随滚动），吸顶时内容从下面经过不会透出来
    plain: { bg: background({ ...p, primary: pr, secondary: se }), ink: text, muted: mix(text, p.bgColor, 0.4), border: '0' },
    surface: { bg: surface, ink: text, muted: mix(text, p.surface, 0.4), border: border },
    primary: { bg: pr, ink: WHITE, muted: 'rgba(255, 255, 255, .8)', border: '0' },
    gradient: { bg: gradient, ink: WHITE, muted: 'rgba(255, 255, 255, .82)', border: '0' },
  }[p.headerStyle];

  const soft = mix(pr, WHITE, 0.88);
  const nav = {
    fill: { bg: soft, ink: mix(pr, '#000000', 0.3), shadow: 'none', radius: `${Math.min(p.radius + 2, 14)}px` },
    bar: { bg: mix(pr, WHITE, 0.93), ink: mix(pr, '#000000', 0.3), shadow: `inset 4px 0 0 ${pr}`, radius: '0 6px 6px 0' },
    pill: { bg: gradient, ink: WHITE, shadow: `0 6px 14px rgba(${rgbText(pr)}, .28)`, radius: '999px' },
    outline: { bg: alpha(p.surface, 0.9), ink: mix(pr, '#000000', 0.2), shadow: `inset 0 0 0 2px ${pr}`, radius: `${p.radius}px` },
  }[p.navStyle];

  const button = {
    solid: { bg: pr, ink: WHITE, shadow: `0 2px 0 rgba(${rgbText(mix(pr, '#000000', 0.4))}, .25)` },
    gradient: { bg: gradient, ink: WHITE, shadow: `0 6px 16px rgba(${rgbText(pr)}, .3)` },
    soft: { bg: soft, ink: mix(pr, '#000000', 0.35), shadow: 'none' },
  }[p.buttonStyle];
  const press = { none: 'none', sink: 'translateY(2px)', shrink: 'scale(.95)' }[p.buttonPress];

  const line = mix(text, p.surface, 0.85);
  const table = {
    grid: { border: `1px solid ${mix(text, p.surface, 0.75)}`, cell: `1px solid ${mix(text, p.surface, 0.75)}`, thBg: mix(pr, WHITE, 0.9), thInk: mix(pr, '#000000', 0.35), stripe: 'transparent', radius: '0', shadow: 'none', bg: p.surface, top: `1px solid ${mix(text, p.surface, 0.75)}`, bottom: `1px solid ${mix(text, p.surface, 0.75)}` },
    lines: { border: '0', cell: '0', thBg: 'transparent', thInk: text, stripe: 'transparent', radius: '0', shadow: 'none', bg: 'transparent', top: `2px solid ${text}`, bottom: `2px solid ${text}` },
    striped: { border: '0', cell: '0', thBg: pr, thInk: WHITE, stripe: mix(pr, WHITE, 0.94), radius: `${Math.min(p.panelRadius, 14)}px`, shadow: 'none', bg: p.surface, top: '0', bottom: '0' },
    card: { border: '0', cell: `1px solid ${line}`, thBg: mix(pr, WHITE, 0.9), thInk: mix(pr, '#000000', 0.35), stripe: 'transparent', radius: `${Math.max(8, Math.min(p.panelRadius, 22))}px`, shadow: shadowSm === 'none' ? `0 0 0 1px ${line}` : shadowSm, bg: p.surface, top: '0', bottom: '0' },
  }[p.tableStyle];

  const quote = {
    bar: { border: `4px solid ${pr}`, bg: mix(pr, WHITE, 0.94), radius: `0 ${p.radius}px ${p.radius}px 0`, shadow: 'none', ink: text },
    bubble: { border: '0 solid transparent', bg: mix(se, WHITE, 0.88), radius: `${Math.max(12, p.panelRadius)}px`, shadow: shadowSm, ink: text },
    note: { border: '0 solid transparent', bg: '#fff6c9', radius: '2px', shadow: `3px 4px 0 rgba(${rgbText(mix(text, '#000000', 0.3))}, .12)`, ink: '#3d3520' },
  }[p.quoteStyle];

  const decor = {
    none: { border: '0', afterW: '0', afterH: '0', bg: 'transparent', pad: '0', ink: text, bar: 'none' },
    line: { border: `1px solid ${mix(text, p.surface, 0.8)}`, afterW: '0', afterH: '0', bg: 'transparent', pad: '0 0 6px', ink: text, bar: 'none' },
    underline: { border: '0', afterW: '44px', afterH: '5px', bg: 'transparent', pad: '0', ink: text, bar: gradient },
    block: { border: '0', afterW: '0', afterH: '0', bg: mix(pr, WHITE, 0.9), pad: '6px 14px', ink: mix(pr, '#000000', 0.35), bar: 'none' },
  }[p.headingDecor];

  return {
    '--c-ink': text,
    '--c-ink-rgb': rgbText(text),
    '--c-ink-2': mix(text, p.surface, 0.2),
    '--c-muted': mix(text, p.surface, 0.4),
    '--c-muted-2': mix(text, p.surface, 0.55),
    // 浅色底、描边改成半透明：面板是彩色或半透明时，标签、提示框、分组底色这些叠在面板上跟着面板走，不会是一块块白底
    '--c-primary-bg': alpha(pr, 0.1),
    '--c-primary-bg-2': alpha(pr, 0.06),
    '--c-primary-border': alpha(pr, 0.32),
    '--c-secondary-bg': alpha(se, 0.1),
    '--c-secondary-border': alpha(se, 0.3),
    '--c-fill': alpha(text, 0.025),
    '--c-fill-2': alpha(text, 0.04),
    '--c-fill-3': alpha(text, 0.08),
    '--c-card-border': alpha(text, 0.1),
    '--c-border': alpha(text, 0.15),
    '--cs-inset': alpha(text, 0.045), // 面板里的分块（活动块、上传区、统计块）
    '--cs-line': alpha(text, 0.1),
    '--page-bg': background({ ...p, primary: pr, secondary: se }),
    '--cs-bg': background({ ...p, primary: pr, secondary: se }),
    '--cs-bg-color': p.bgColor,
    '--cs-surface': surface,
    '--cs-surface-solid': p.surface,
    '--cs-card': p.surfaceOpacity >= 100 ? p.surface : alpha(p.surface, Math.min(1, p.surfaceOpacity / 100 + 0.08)),
    '--cs-border': border,
    '--cs-border-color': borderTone,
    '--cs-shadow': shadow,
    '--cs-shadow-sm': shadowSm,
    '--cs-panel-radius': `${p.panelRadius}px`,
    '--cs-card-radius': `${Math.max(0, Math.round(p.panelRadius * 0.7))}px`,
    '--cs-radius': `${p.radius}px`,
    '--cs-frame-margin': framed ? `4px ${d.gap}px ${d.gap}px 4px` : '0',
    '--cs-frame-top': framed ? `${Math.round(d.gap * 0.75)}px` : '0',
    '--cs-frame-radius': framed ? `${p.panelRadius}px` : '0',
    '--cs-frame-shadow': framed ? shadow : 'none',
    '--cs-frame-border': framed ? border : '0 solid transparent',
    '--cs-frame-divider': framed ? '0' : border,
    '--cs-gap': `${d.gap}px`,
    '--cs-pad': `${d.pad}px`,
    '--cs-gradient': gradient,
    '--cs-header-bg': header.bg,
    '--cs-header-ink': header.ink,
    '--cs-header-muted': header.muted,
    '--cs-header-border': header.border,
    '--cs-nav-sel-bg': nav.bg,
    '--cs-nav-sel-ink': nav.ink,
    '--cs-nav-sel-shadow': nav.shadow,
    '--cs-nav-sel-radius': nav.radius,
    '--cs-nav-hover': alpha(pr, 0.08),
    '--cs-btn-bg': button.bg,
    '--cs-btn-ink': button.ink,
    '--cs-btn-shadow': button.shadow,
    '--cs-btn-radius': `${btnRadius}px`,
    '--cs-press': press,
    '--cs-font': FONT_STACKS[p.font],
    '--cs-heading-font': FONT_STACKS[p.headingFont],
    '--cs-font-size': `${p.fontSize}px`,
    '--cs-heading-weight': String(WEIGHTS[p.headingWeight]),
    '--cs-heading-spacing': `${p.letterSpacing}px`,
    '--cs-h-border': decor.border,
    '--cs-h-bar': decor.bar,
    '--cs-h-bar-w': decor.afterW,
    '--cs-h-bar-h': decor.afterH,
    '--cs-h-bg': decor.bg,
    '--cs-h-pad': decor.pad,
    '--cs-h-ink': decor.ink,
    '--cs-h-radius': `${Math.min(p.radius, 10)}px`,
    '--cs-table-border': table.border,
    '--cs-table-cell': table.cell,
    '--cs-table-th-bg': table.thBg,
    '--cs-table-th-ink': table.thInk,
    '--cs-table-stripe': table.stripe,
    '--cs-table-radius': table.radius,
    '--cs-table-shadow': table.shadow,
    '--cs-table-bg': table.bg,
    '--cs-table-top': table.top,
    '--cs-table-bottom': table.bottom,
    '--cs-table-line': p.tableStyle === 'lines' ? `1px solid ${text}` : table.cell,
    '--cs-quote-border': quote.border,
    '--cs-quote-bg': quote.bg,
    '--cs-quote-radius': quote.radius,
    '--cs-quote-shadow': quote.shadow,
    '--cs-quote-ink': quote.ink,
    '--cs-code-bg': mix(text, p.surface, 0.95),
  };
};

/** 参数 → 外观定义（和 theme/skins/ 下的外观一样用） */
export const buildCustomSkin = (input) => {
  const p = normalizeCustomParams(input);
  const d = DENSITY[p.density];
  const btnRadius = buttonRadius(p);
  const text = ensureContrast(p.text, mix(p.bgColor, p.surface, 0.5), 7);
  return {
    value: CUSTOM_SKIN,
    label: '我的皮肤',
    features: { floatingLayout: false, glassHeader: false, pageFrame: false },
    defaultPalette: { primary: p.primary, secondary: p.secondary },
    fixedPalette: true,
    tintNeutrals: true,
    params: p,
    vars: palette => customVars(p, palette),
    antd: () => ({
      token: {
        borderRadius: p.radius,
        borderRadiusSM: Math.max(0, Math.round(p.radius * 0.7)),
        borderRadiusLG: Math.max(p.radius, Math.round(p.panelRadius * 0.8)),
        controlHeight: d.control,
        controlHeightSM: Math.max(22, d.control - 8),
        controlHeightLG: d.control + 8,
        fontSize: p.fontSize,
        fontFamily: FONT_STACKS[p.font],
        colorText: text,
        colorTextHeading: text,
        // 卡片、表格、输入框跟面板一样透明度（浮在上面的下拉框、弹窗用 colorBgElevated，保持不透明）
        colorBgContainer: p.surfaceOpacity >= 100 ? p.surface : alpha(p.surface, Math.min(1, p.surfaceOpacity / 100 + 0.08)),
        colorBgElevated: p.surface,
      },
      components: {
        Button: { borderRadius: btnRadius, borderRadiusLG: btnRadius, borderRadiusSM: btnRadius, primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none' },
        Card: { borderRadiusLG: Math.max(0, Math.round(p.panelRadius * 0.7)) },
        Modal: { borderRadiusLG: p.panelRadius },
        Menu: { itemBorderRadius: p.navStyle === 'pill' ? 999 : Math.min(p.radius + 2, 14), itemBg: 'transparent', subMenuItemBg: 'transparent' },
        Segmented: { borderRadius: p.buttonShape === 'pill' ? 999 : p.radius },
      },
    }),
  };
};
