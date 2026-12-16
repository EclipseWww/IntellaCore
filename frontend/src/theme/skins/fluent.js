import { hexToHsl, hslToHex, mix, rgbText } from '../color';

/**
 * Fluent：Windows 11 风格——按主色生成的柔和“Bloom”背景，侧栏和顶栏直接放在背景上，
 * 内容是左上角带圆角的半透明白色层（不用毛玻璃，旧电脑也流畅），卡片是白色带描边的实色层；
 * 小圆角、输入框底部描边、主色按钮带底边，导航选中是白色底加左侧主色竖条。
 * 自带配色是 Windows 蓝。样式在 theme/skins/fluent.css，--fl-bloom 等由下面的 vars 按配色生成。
 */
const fluent = {
  value: 'fluent',
  label: 'Fluent',
  features: { floatingLayout: false, glassHeader: false, pageFrame: false },
  defaultPalette: { primary: '#0067c0', secondary: '#4f6bed' },
  tintNeutrals: false,
  vars: ({ primary, secondary, hue }) => {
    const [h2] = hexToHsl(secondary);
    const glow = (h, s, l, a) => `rgba(${rgbText(hslToHex(h, s, l))}, ${a})`;
    return {
      '--fl-bloom': [
        `radial-gradient(75vw 60vh at 100% -10%, ${glow(h2, 0.8, 0.7, 0.6)}, transparent 70%)`,
        `radial-gradient(60vw 70vh at -5% 105%, ${glow(hue, 0.75, 0.68, 0.5)}, transparent 70%)`,
        `radial-gradient(50vw 50vh at 55% 60%, ${glow(hue + 30, 0.7, 0.8, 0.4)}, transparent 70%)`,
        `linear-gradient(135deg, ${hslToHex(hue, 0.3, 0.95)}, ${hslToHex(h2, 0.35, 0.93)})`,
      ].join(', '),
      '--fl-accent-edge': mix(primary, '#000000', 0.3),
      '--fl-subtle': `rgba(${rgbText(primary)}, .06)`,
    };
  },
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
      Button: { primaryShadow: 'inset 0 -1px 0 rgba(0, 0, 0, .28)', defaultShadow: 'inset 0 -1px 0 rgba(0, 0, 0, .14)', dangerShadow: 'inset 0 -1px 0 rgba(0, 0, 0, .2)', fontWeight: 400 },
      Menu: { itemBorderRadius: 4, subMenuItemBorderRadius: 4, itemSelectedBg: 'rgba(255, 255, 255, .78)', itemHoverBg: 'rgba(255, 255, 255, .5)', itemActiveBg: 'rgba(255, 255, 255, .65)', itemSelectedColor: '#1b1b1b', itemHeight: 36, itemBg: 'transparent', subMenuItemBg: 'transparent' },
      Card: { borderRadiusLG: 8 },
      Modal: { borderRadiusLG: 8 },
      Table: { headerBg: '#ffffff', headerSplitColor: 'transparent', rowHoverBg: '#f7f7f7' },
    },
  }),
};

export default fluent;
