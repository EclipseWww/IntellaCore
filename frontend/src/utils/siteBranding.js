import { useEffect, useState } from 'react';
import api from '../services/api';
import { getSkinState, onSkinChange } from '../theme/skin';
import { brandMarkUrl } from '../theme/brandMark';

/**
 * 网站名称、学校名称和网站图标（管理员在“系统设置 - 网站信息”里修改）。
 * 启动时读取一次并缓存在这台电脑上，下次打开先用缓存，避免标题和图标闪一下默认值。
 * 没有上传图标时，浏览器标签页图标按当前配色生成（theme/brandMark.js），换配色时跟着变。
 */
export const DEFAULT_SITE_NAME = '信息科技学习平台';
export const DEFAULT_SCHOOL_NAME = '山东省青岛第三十九中学';
const DEFAULTS = { siteName: DEFAULT_SITE_NAME, schoolName: DEFAULT_SCHOOL_NAME, iconUrl: null };
const CACHE_KEY = 'siteBranding';

const readCache = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    return cached && typeof cached.siteName === 'string' ? { ...DEFAULTS, ...cached } : DEFAULTS;
  } catch (e) {
    return DEFAULTS;
  }
};

let current = readCache();
let request = null;
const listeners = new Set();

const setFavicon = (href) => {
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.removeAttribute('type');
  link.href = href || brandMarkUrl(getSkinState().palette);
};

const apply = (data) => {
  const previousName = current.siteName;
  current = {
    siteName: data?.siteName || DEFAULT_SITE_NAME,
    schoolName: data?.schoolName || DEFAULT_SCHOOL_NAME,
    iconUrl: data?.iconUrl || null
  };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(current)); } catch (e) { /* 存不了就下次再读 */ }
  setFavicon(current.iconUrl);
  // 页面还在用默认标题时换成网站名称；页面自己设置的标题（如“姓名 - 课程”）不动
  if (!document.title || document.title === previousName || document.title === DEFAULT_SITE_NAME) {
    document.title = current.siteName;
  }
  listeners.forEach(fn => fn(current));
};

if (typeof document !== 'undefined') {
  setFavicon(current.iconUrl);
  onSkinChange(() => { if (!current.iconUrl) setFavicon(null); });
  if (document.title === DEFAULT_SITE_NAME) document.title = current.siteName;
}

const load = () => {
  if (!request) {
    request = api.get('/settings/site-branding')
      .then(({ data }) => apply(data))
      .catch(() => { request = null; });
  }
  return request;
};

/** 管理员保存后调用：重新读取并立即生效 */
export const refreshSiteBranding = () => {
  request = null;
  return load();
};

export const getSiteName = () => current.siteName;

export const useSiteBranding = () => {
  const [branding, setBranding] = useState(current);
  useEffect(() => {
    listeners.add(setBranding);
    load();
    setBranding(current);
    return () => { listeners.delete(setBranding); };
  }, []);
  return branding;
};
