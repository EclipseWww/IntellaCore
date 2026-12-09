/**
 * 网站名称、学校名称和网站图标（管理员在“系统设置”里修改）。未设置时用默认值。
 * 图标以 data URL 存在设置 site.icon 里，通过公开接口 /api/settings/site-icon 输出给浏览器标签页和登录页。
 */
const DEFAULT_SITE_NAME = '信息科技学习平台';
const DEFAULT_SCHOOL_NAME = '山东省青岛第三十九中学';
const KEYS = { name: 'site.name', school: 'site.schoolName', icon: 'site.icon' };
const LIMITS = { [KEYS.name]: 30, [KEYS.school]: 40 };
const ICON_TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/webp', 'image/gif'];
const MAX_ICON_BYTES = 256 * 1024;

function parseIcon(dataUrl) {
  const match = /^data:([\w.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl || '');
  if (!match) return null;
  return { type: match[1].toLowerCase(), buffer: Buffer.from(match[2], 'base64') };
}

/**
 * 校验管理员提交的值。返回 { value }（清理后的值；空值表示恢复默认）或 { error }。
 */
function normalize(key, value) {
  if (typeof value !== 'string') return { error: '格式不正确' };
  if (key === KEYS.icon) {
    if (!value) return { value: '' };
    const icon = parseIcon(value);
    if (!icon || !ICON_TYPES.includes(icon.type)) return { error: '图标须为 PNG、JPG、SVG、ICO、WebP 或 GIF 图片' };
    if (!icon.buffer.length) return { error: '图标文件为空' };
    if (icon.buffer.length > MAX_ICON_BYTES) return { error: '图标不能超过 256 KB' };
    return { value: `data:${icon.type};base64,${icon.buffer.toString('base64')}` };
  }
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length > LIMITS[key]) return { error: `不能超过 ${LIMITS[key]} 个字` };
  return { value: text };
}

async function getBranding(Setting) {
  const settings = await Setting.find({ key: { $in: Object.values(KEYS) } });
  const byKey = Object.fromEntries(settings.map(s => [s.key, s]));
  const icon = byKey[KEYS.icon];
  return {
    siteName: byKey[KEYS.name]?.value || DEFAULT_SITE_NAME,
    schoolName: byKey[KEYS.school]?.value || DEFAULT_SCHOOL_NAME,
    iconUrl: icon?.value ? `/api/settings/site-icon?v=${new Date(icon.updatedAt || 0).getTime()}` : null
  };
}

module.exports = { DEFAULT_SITE_NAME, DEFAULT_SCHOOL_NAME, KEYS, MAX_ICON_BYTES, parseIcon, normalize, getBranding };
