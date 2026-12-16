import { mix, rgbText } from '../color';

/**
 * Material：Google Material Design 3 风格——按主色生成的分层色调表面（外层 surface-container、
 * 内容区 surface、卡片白色浮起）、胶囊形导航指示、色调按钮、大圆角。自带配色是 M3 的基准紫。
 * 样式在 theme/skins/material.css，用到的 --md-* 变量由下面的 vars 按配色生成。
 */
const tones = ({ primary: p, secondary: s }) => ({
  surface: mix(p, '#ffffff', 0.965),
  container: mix(p, '#ffffff', 0.915),
  containerHigh: mix(p, '#ffffff', 0.875),
  indicator: mix(p, '#ffffff', 0.8),
  onIndicator: mix(p, '#000000', 0.55),
  tonal: mix(p, '#ffffff', 0.86),
  tonalHover: mix(p, '#ffffff', 0.8),
  outline: mix(p, '#ffffff', 0.78),
  tertiary: mix(s, '#ffffff', 0.86),
  onTertiary: mix(s, '#000000', 0.5),
});

const material = {
  value: 'material',
  label: 'Material',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#6750a4', secondary: '#7d5260' },
  tintNeutrals: true,
  vars: (palette) => {
    const t = tones(palette);
    return {
      '--md-surface': t.surface,
      '--md-container': t.container,
      '--md-container-high': t.containerHigh,
      '--md-indicator': t.indicator,
      '--md-on-indicator': t.onIndicator,
      '--md-tonal': t.tonal,
      '--md-tonal-hover': t.tonalHover,
      '--md-outline': t.outline,
      '--md-tertiary': t.tertiary,
      '--md-on-tertiary': t.onTertiary,
      '--md-shadow-rgb': rgbText(mix(palette.primary, '#000000', 0.7)),
    };
  },
  antd: (palette) => {
    const t = palette ? tones(palette) : null;
    return {
      token: {
        borderRadius: 12,
        borderRadiusLG: 16,
        borderRadiusSM: 8,
        controlHeight: 40,
        fontSize: 14,
        boxShadow: '0 1px 3px rgba(0, 0, 0, .12), 0 4px 12px rgba(0, 0, 0, .08)',
        boxShadowSecondary: '0 2px 6px rgba(0, 0, 0, .12), 0 8px 24px rgba(0, 0, 0, .1)',
        colorBorder: palette?.neutral['--c-border'] || '#cac4d0',
        colorBorderSecondary: palette?.neutral['--c-card-border'] || '#e7e0ec',
      },
      components: {
        Button: { borderRadius: 20, borderRadiusLG: 24, borderRadiusSM: 16, fontWeight: 500, primaryShadow: 'none', defaultShadow: 'none', paddingInline: 24 },
        Menu: {
          itemBorderRadius: 28, subMenuItemBorderRadius: 28, itemHeight: 48, itemMarginInline: 12,
          ...(t ? { itemSelectedBg: t.indicator, itemSelectedColor: t.onIndicator, itemHoverBg: t.tonal, itemActiveBg: t.tonalHover } : {}),
        },
        Card: { borderRadiusLG: 20 },
        Modal: { borderRadiusLG: 28 },
        Tag: { borderRadiusSM: 8 },
        Segmented: { borderRadius: 20, borderRadiusSM: 16 },
        Tabs: { inkBarColor: palette?.primary },
        Table: t ? { headerBg: t.container, headerSplitColor: 'transparent', rowHoverBg: t.surface } : {},
      },
    };
  },
};

export default material;
