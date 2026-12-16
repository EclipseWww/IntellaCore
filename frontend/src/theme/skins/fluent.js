/**
 * Fluent：Windows 11 风格——浅灰的云母底，侧栏和顶栏直接放在底上，内容是左上角带圆角的白色层；
 * 小圆角、细描边，导航选中是浅灰底加左侧主色竖条。为了旧电脑流畅，不用毛玻璃。
 * 自带配色是 Windows 蓝。样式在 theme/skins/fluent.css。
 */
const fluent = {
  value: 'fluent',
  label: 'Fluent',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#0067c0', secondary: '#4f6bed' },
  tintNeutrals: false,
  antd: () => ({
    token: {
      borderRadius: 4,
      borderRadiusLG: 8,
      borderRadiusSM: 4,
      controlHeight: 32,
      fontFamily: "'Segoe UI Variable Text', 'Segoe UI', 'Microsoft YaHei', -apple-system, sans-serif",
      colorText: '#1b1b1b',
      colorTextSecondary: '#5f5f5f',
      colorBorder: '#d1d1d1',
      colorBorderSecondary: '#e5e5e5',
      boxShadow: '0 2px 4px rgba(0, 0, 0, .04), 0 8px 16px rgba(0, 0, 0, .08)',
      boxShadowSecondary: '0 8px 16px rgba(0, 0, 0, .14), 0 0 2px rgba(0, 0, 0, .12)',
    },
    components: {
      Button: { primaryShadow: 'none', defaultShadow: '0 1px 0 rgba(0, 0, 0, .1)', fontWeight: 400 },
      Menu: { itemBorderRadius: 4, subMenuItemBorderRadius: 4, itemSelectedBg: 'rgba(0, 0, 0, .055)', itemHoverBg: 'rgba(0, 0, 0, .035)', itemSelectedColor: '#1b1b1b', itemHeight: 36 },
      Card: { borderRadiusLG: 8 },
      Modal: { borderRadiusLG: 8 },
      Table: { headerBg: '#fafafa' },
    },
  }),
};

export default fluent;
