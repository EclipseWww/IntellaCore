import { useEffect, useState } from 'react';
import api from '../services/api';

/**
 * 界面皮肤：教师在顶栏“界面皮肤”里自己选择，同时用于自己负责的班级的学生
 * （社团课等教学班按负责教师的设置，共同执教的教师不影响）。
 * 当前皮肤写在 <html data-skin> 上，各页面的 CSS 按它切换（theme/liquidGlass.css）。
 */
export const SKINS = [
  { value: 'default', label: '默认', description: '原来的白色外观，适合所有浏览器和电脑' },
  { value: 'liquid-glass', label: '液态玻璃', description: '彩色背景上的半透明玻璃，部分按钮有折射效果；需要 Chrome 或 Edge，旧电脑可能变慢' },
];

// 这台电脑上次使用的皮肤：登录页在选好班级之前先用它
const CACHE_KEY = 'uiSkin';
const isKnown = value => SKINS.some(s => s.value === value);
const readCache = () => {
  try {
    const value = localStorage.getItem(CACHE_KEY);
    return isKnown(value) ? value : 'default';
  } catch (e) {
    return 'default';
  }
};
const loggedIn = () => {
  try { return !!localStorage.getItem('token'); } catch (e) { return false; }
};

let current = readCache();
let request = null;
const listeners = new Set();

const apply = (value) => {
  const next = isKnown(value) ? value : 'default';
  current = next;
  document.documentElement.dataset.skin = next;
  try { localStorage.setItem(CACHE_KEY, next); } catch (e) { /* 存不了就下次再读 */ }
  listeners.forEach(fn => fn(next));
};
document.documentElement.dataset.skin = current;

// 登录后读取自己的皮肤（学生为所在班级负责教师的皮肤）；未登录时沿用这台电脑上次的皮肤
const load = () => {
  if (!loggedIn()) return Promise.resolve();
  if (!request) {
    request = api.get('/settings/ui-skin')
      .then(({ data }) => apply(data?.value))
      .catch(() => { request = null; });
  }
  return request;
};

/** 登录成功后调用：按新账号重新读取皮肤 */
export const refreshSkin = () => {
  request = null;
  return load();
};

/** 登录页选好班级后：先换成该班负责教师的皮肤 */
export const previewClassSkin = (classId) => {
  if (!classId) return Promise.resolve();
  return api.get(`/settings/ui-skin/class/${encodeURIComponent(classId)}`)
    .then(({ data }) => apply(data?.value))
    .catch(() => {});
};

/** 没有登录的页面按给定的皮肤显示（如电脑登记页用开启登记的老师的皮肤） */
export const previewSkin = (value) => apply(value);

/** 教师保存自己的皮肤，当前页面立即切换 */
export const saveMySkin = async (value) => {
  const { data } = await api.put('/settings/ui-skin', { value });
  apply(data?.value);
  return data?.value;
};

export const useSkin = () => {
  const [skin, setLocal] = useState(current);
  useEffect(() => {
    listeners.add(setLocal);
    setLocal(current);
    load();
    return () => listeners.delete(setLocal);
  }, []);
  return skin;
};
