/**
 * 像素：方块游戏风格的原创外观——直角、粗描边、不模糊的硬投影、像素格子背景，按钮像一块块可以按下去的方块。
 * 自带配色是草绿 + 泥土棕。样式在 theme/skins/pixel.css。
 * 不使用任何具体游戏的名字、贴图、字体或标志。
 */
const pixel = {
  value: 'pixel',
  label: '像素',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#4a8a2c', secondary: '#8a5a32' },
  // 草绿 + 泥土棕是这个外观的一部分，不能换配色（选择框里不显示配色）
  fixedPalette: true,
  tintNeutrals: true,
  antd: palette => ({
    token: {
      borderRadius: 0,
      borderRadiusLG: 0,
      borderRadiusSM: 0,
      borderRadiusXS: 0,
      borderRadiusOuter: 0,
      lineWidth: 2,
      controlHeight: 34,
      colorBorder: '#6b6f68',
      colorBorderSecondary: '#d9dcd6',
      boxShadow: '4px 4px 0 rgba(0, 0, 0, .18)',
      boxShadowSecondary: '4px 4px 0 rgba(0, 0, 0, .18)',
      motionDurationMid: '0.08s',
    },
    components: {
      Button: {
        fontWeight: 600,
        primaryShadow: `0 4px 0 ${palette?.brand['--c-primary-active'] || '#2f5a1c'}`,
        defaultShadow: '0 4px 0 #b9bdb5',
        dangerShadow: '0 4px 0 #a8071a',
      },
      Menu: { itemBorderRadius: 0, subMenuItemBorderRadius: 0 },
      Card: { headerFontSize: 15 },
      Switch: { handleSize: 14, trackHeight: 20, trackMinWidth: 40 },
      Progress: { remainingColor: '#e3e6e0' },
    },
  }),
};

export default pixel;
