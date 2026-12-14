import { useEffect, useState } from 'react';
import api from '../services/api';

/**
 * 界面皮肤：每个人（教师、学生、管理员）在顶栏自己选择，保存在自己的账号上，不跟随班级。
 *
 * 每个皮肤属于一种“外观”（family）：
 *   - liquid-glass：彩色背景 + 玻璃导航（theme/liquidGlass.css、pages/teacher/LiquidGlassSkin.css）
 *   - default：原来的白色外观
 * 当前外观写在 <html data-skin>，当前皮肤写在 <html data-skin-id>；页面 CSS 只按 data-skin 切换，
 * 组件里用 isGlassSkin(skin) 判断，不要直接比较皮肤名。
 *
 * 以后加皮肤：在 SKINS 里加一项（同一外观换颜色时设置 family 和 vars，vars 会写到 <html> 的 CSS 变量上，
 * 如 { '--lg-accent': '#3b6fd6' }），后端 backend/src/config/uiSkins.js 同步加上名字。
 * 让学生自己调色时，也是生成一组 vars 应用到 <html> 上。
 */
export const SKINS = [
  { value: 'liquid-glass', family: 'liquid-glass', label: 'Liquid Glass 液态玻璃' },
  { value: 'default', family: 'default', label: '极简' },
];
export const DEFAULT_SKIN = 'liquid-glass';

const find = value => SKINS.find(s => s.value === value);
const normalize = value => (find(value) ? value : DEFAULT_SKIN);
/** 皮肤属于液态玻璃外观 */
export const isGlassSkin = value => find(normalize(value)).family === 'liquid-glass';

// 这台电脑上次使用的皮肤：登录前的页面（登录页、电脑登记页）先用它，没有就用默认皮肤
const CACHE_KEY = 'uiSkin';
const readCache = () => {
  try { return normalize(localStorage.getItem(CACHE_KEY)); } catch (e) { return DEFAULT_SKIN; }
};
const loggedIn = () => {
  try { return !!localStorage.getItem('token'); } catch (e) { return false; }
};

let current = readCache();
let request = null;
const listeners = new Set();
let appliedVars = [];

const paint = (value) => {
  const skin = find(value);
  const root = document.documentElement;
  root.dataset.skin = skin.family;
  root.dataset.skinId = skin.value;
  appliedVars.forEach(name => root.style.removeProperty(name));
  appliedVars = Object.keys(skin.vars || {});
  appliedVars.forEach(name => root.style.setProperty(name, skin.vars[name]));
};

const apply = (value) => {
  const next = normalize(value);
  current = next;
  paint(next);
  try { localStorage.setItem(CACHE_KEY, next); } catch (e) { /* 存不了就下次再读 */ }
  listeners.forEach(fn => fn(next));
};
paint(current);

// 登录后读取自己的皮肤；未登录时沿用这台电脑上次的皮肤
const load = () => {
  if (!loggedIn()) return Promise.resolve();
  if (!request) {
    request = api.get('/settings/ui-skin')
      .then(({ data }) => apply(data?.value))
      .catch(() => { request = null; });
  }
  return request;
};

/** 登录页打开时：没有登录就用这台电脑的皮肤（退出登录会清空，回到默认皮肤） */
export const showDeviceSkin = () => {
  if (!loggedIn()) apply(readCache());
};

/** 登录成功后调用：按新账号重新读取皮肤 */
export const refreshSkin = () => {
  request = null;
  return load();
};

/** 保存自己的皮肤，当前页面立即切换 */
export const saveMySkin = async (value) => {
  const { data } = await api.put('/settings/ui-skin', { value });
  apply(data?.value);
  return data?.value;
};

/** 当前皮肤（组件外读取，如 antd 静态 message 的主题） */
export const getSkin = () => current;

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
