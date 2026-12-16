/**
 * Material：Google Material Design 3 风格——带主色色调的浅色表面、柔和阴影、大圆角卡片、
 * 胶囊按钮和胶囊形导航选中指示。自带配色是 M3 的基准紫。样式在 theme/skins/material.css。
 */
const material = {
  value: 'material',
  label: 'Material',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#6750a4', secondary: '#7d5260' },
  tintNeutrals: true,
  antd: palette => ({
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
      Menu: { itemBorderRadius: 28, subMenuItemBorderRadius: 28, itemHeight: 48, itemMarginInline: 12 },
      Card: { borderRadiusLG: 16 },
      Modal: { borderRadiusLG: 28 },
      Tag: { borderRadiusSM: 8 },
      Segmented: { borderRadius: 20, borderRadiusSM: 16 },
    },
  }),
};

export default material;
