import { hexToHsl, hslToHex, rgbText } from '../color';

const glow = (h, s, l, a) => `${rgbText(hslToHex(h, s, l))}, ${a}`;

/**
 * 液态玻璃：彩色背景 + 玻璃导航，内容是白色面板。样式在 theme/liquidGlass.css 和 pages/teacher/LiquidGlassSkin.css，
 * 设计规范见 docs/LIQUID_GLASS_GUIDELINES.md。
 */
const liquidGlass = {
  value: 'liquid-glass',
  label: 'Liquid Glass',
  // 页面按这些能力决定布局，不要直接判断皮肤名（见 docs/THEMING.md）
  features: {
    floatingLayout: true, // 教师工作台、管理员控制台：侧栏和内容浮在背景上（.lg-skin）
    glassHeader: true, // 教师顶栏、登录页用折射药丸
    pageFrame: true, // SkinFrame：没有专门样式的页面铺背景、内容放进大卡片
  },
  palettes: ['green', 'sky', 'violet', 'rose', 'orange', 'slate'],
  defaultPalette: 'green',
  customPalette: true,
  tintNeutrals: true,
  // 皮肤专用的变量：背景随主色、辅助色变化，暖色光斑固定
  vars: ({ hue, secondary }) => {
    const [h2] = hexToHsl(secondary);
    return {
      '--lg-wallpaper': [
        `radial-gradient(42vw 42vw at 8% 12%, rgba(${glow(hue - 8, 0.4, 0.62, 0.34)}), transparent 70%)`,
        `radial-gradient(38vw 38vw at 92% 8%, rgba(${glow(h2, 0.52, 0.66, 0.28)}), transparent 70%)`,
        'radial-gradient(46vw 46vw at 78% 88%, rgba(240, 203, 134, .26), transparent 70%)',
        `radial-gradient(40vw 40vw at 20% 92%, rgba(${glow(hue - 55, 0.45, 0.71, 0.24)}), transparent 70%)`,
        `linear-gradient(135deg, ${hslToHex(hue - 14, 0.28, 0.94)}, ${hslToHex(h2, 0.17, 0.95)} 50%, #f6f3ec)`,
      ].join(', '),
      '--lg-login-wallpaper': [
        `radial-gradient(70vw 55vh at 50% -8%, rgba(${glow(hue - 5, 0.32, 0.57, 0.3)}), transparent 70%)`,
        'radial-gradient(45vw 45vh at 92% 105%, rgba(236, 204, 150, .22), transparent 70%)',
        `linear-gradient(180deg, ${hslToHex(hue, 0.2, 0.94)} 0%, ${hslToHex(hue, 0.12, 0.96)} 55%, #f6f6f3 100%)`,
      ].join(', '),
      // 教师顶栏下沿渐隐模糊带的底色
      '--lg-tint-rgb': rgbText(hslToHex(hue - 6, 0.3, 0.94)),
    };
  },
};

export default liquidGlass;
