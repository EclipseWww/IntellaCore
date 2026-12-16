import { mix } from './color';

/**
 * 网站图标（圆形底 + 屏幕 + 代码符号），按配色生成 SVG：教师顶栏、登录页和浏览器标签页共用。
 * 有配色时圆形底是主色到辅助色的渐变；原色（极简皮肤默认）时保持原来的样子：
 * 教师端 teacher 为单色绿，其它为蓝紫橙渐变（public/favicon.svg）。
 * 管理员上传了自定义图标时不用它（见 utils/siteBranding.js）。
 */
const ORIGINAL = {
  teacher: { stops: ['#326b59', '#326b59', '#326b59'], ink: '#326b59', line: '#648b76' },
  site: { stops: ['#4158D0', '#C850C0', '#FFCC70'], ink: '#4158D0', line: '#C850C0' },
};

export const brandColors = (palette, variant = 'site') => (palette
  ? {
    stops: [palette.primary, mix(palette.primary, palette.secondary, 0.5), palette.secondary],
    ink: palette.primary,
    line: palette.secondary,
  }
  : ORIGINAL[variant] || ORIGINAL.site);

export const brandSvg = ({ stops, ink, line }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
<stop offset="0%" stop-color="${stops[0]}"/><stop offset="50%" stop-color="${stops[1]}"/><stop offset="100%" stop-color="${stops[2]}"/>
</linearGradient></defs>
<circle cx="100" cy="100" r="90" fill="url(#g)"/>
<rect x="60" y="70" width="80" height="60" rx="5" fill="#fff"/>
<path d="M80 90 L70 100 L80 110" stroke="${ink}" stroke-width="3" fill="none"/>
<path d="M120 90 L130 100 L120 110" stroke="${ink}" stroke-width="3" fill="none"/>
<line x1="85" y1="100" x2="115" y2="100" stroke="${line}" stroke-width="3"/>
<rect x="70" y="140" width="60" height="10" rx="2" fill="#fff"/>
<circle cx="80" cy="145" r="2" fill="${ink}"/><circle cx="100" cy="145" r="2" fill="${ink}"/><circle cx="120" cy="145" r="2" fill="${ink}"/>
</svg>`;

/** 可直接放进 <img src> 或 <link rel="icon"> 的地址 */
export const brandMarkUrl = (palette, variant) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(brandSvg(brandColors(palette, variant)))}`;
