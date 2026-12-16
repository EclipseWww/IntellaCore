import { mix, rgbText } from '../color';

/**
 * 黏土（Claymorphism）：柔和的粉彩背景，面板和按钮像捏出来的黏土——大圆角、外侧柔和投影、
 * 内侧上亮下暗的鼓起感；输入框是按进去的凹槽；导航选中是主色到辅助色的胶囊。
 * 自带配色是紫 + 珊瑚橙，可以用所有配色。样式在 theme/skins/clay.css，--clay-* 由下面的 vars 按配色生成。
 */
const clay = {
  value: 'clay',
  label: '黏土',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#6d4fe0', secondary: '#e8663f' },
  tintNeutrals: true,
  vars: ({ primary: p, secondary: s }) => ({
    '--clay-bg': [
      `radial-gradient(50vw 50vh at 0% 0%, ${mix(p, '#ffffff', 0.78)}, transparent 70%)`,
      `radial-gradient(45vw 50vh at 100% 100%, ${mix(s, '#ffffff', 0.8)}, transparent 70%)`,
      mix(p, '#ffffff', 0.9),
    ].join(', '),
    '--clay-surface': mix(p, '#ffffff', 0.955),
    '--clay-well': mix(p, '#ffffff', 0.93),
    '--clay-soft': mix(p, '#ffffff', 0.86),
    '--clay-secondary-soft': mix(s, '#ffffff', 0.85),
    '--clay-shade-rgb': rgbText(mix(p, '#1a1033', 0.75)),
  }),
  antd: palette => ({
    token: {
      borderRadius: 14,
      borderRadiusLG: 24,
      borderRadiusSM: 10,
      controlHeight: 38,
      lineWidth: 1,
      colorBorder: palette ? mix(palette.primary, '#ffffff', 0.78) : '#d9d0f7',
      colorBorderSecondary: palette ? mix(palette.primary, '#ffffff', 0.88) : '#ebe6fb',
      boxShadow: '0 10px 30px rgba(40, 20, 90, .14)',
      boxShadowSecondary: '0 14px 40px rgba(40, 20, 90, .18)',
    },
    components: {
      Button: { fontWeight: 600, borderRadius: 999, borderRadiusLG: 999, borderRadiusSM: 999, primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none', paddingInline: 20 },
      Menu: { itemBorderRadius: 999, subMenuItemBorderRadius: 999, itemHeight: 44, itemMarginInline: 10, itemBg: 'transparent', subMenuItemBg: 'transparent' },
      Card: { borderRadiusLG: 28 },
      Modal: { borderRadiusLG: 28 },
      Tag: { borderRadiusSM: 999 },
      Segmented: { borderRadius: 999, borderRadiusSM: 999 },
      Switch: { trackHeight: 24, handleSize: 20, trackMinWidth: 46 },
    },
  }),
};

export default clay;
