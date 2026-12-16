/**
 * 水墨：宣纸底色、远山淡墨、黛色为主色、朱砂红点缀（像印章），标题用宋体、引用用楷体，表格是三线表。
 * 配色固定（黛 + 朱砂是这个外观的一部分），选择框里不显示配色。样式在 theme/skins/ink.css。
 */
const ink = {
  value: 'ink',
  label: '水墨',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#2b3a42', secondary: '#b33b2a' },
  fixedPalette: true,
  tintNeutrals: false,
  antd: () => ({
    token: {
      borderRadius: 2,
      borderRadiusLG: 4,
      borderRadiusSM: 2,
      colorText: '#2b2b2b',
      colorTextSecondary: '#6b655b',
      colorBorder: '#cdc4b2',
      colorBorderSecondary: '#e6dece',
      colorBgContainer: '#fffdf8',
      colorBgElevated: '#fffdf8',
      colorBgLayout: '#f4efe4',
      colorFillAlter: '#f7f2e8',
      boxShadow: '0 2px 8px rgba(60, 48, 30, .1)',
      boxShadowSecondary: '0 6px 20px rgba(60, 48, 30, .14)',
    },
    components: {
      Button: { primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none' },
      Menu: { itemBorderRadius: 2, subMenuItemBorderRadius: 2, itemSelectedBg: 'rgba(43, 58, 66, .07)', itemSelectedColor: '#1f2a30', itemHoverBg: 'rgba(43, 58, 66, .04)', itemBg: 'transparent', subMenuItemBg: 'transparent' },
      Tabs: { inkBarColor: '#b33b2a', itemSelectedColor: '#1f2a30' },
      Table: { headerBg: 'transparent', headerSplitColor: 'transparent', rowHoverBg: '#f7f2e8' },
      Card: { headerFontSize: 16 },
    },
  }),
};

export default ink;
