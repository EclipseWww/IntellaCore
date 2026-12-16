import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { SKINS, DEFAULT_SKIN, findSkin } from './skins';
import { antdTokens, resolvePalette } from './palette';

/**
 * 界面皮肤：每个人（教师、学生、管理员）在顶栏自己选择，保存在自己的账号上，不跟随班级。
 *
 * 皮肤 = 外观（theme/skins/ 下每个文件一个）+ 配色（theme/palette.js 的预设或自定义主色，每个皮肤各存一份）。
 * 当前外观写在 <html data-skin>，配色算出的 --c-* 变量和皮肤专用变量（如 --lg-wallpaper）写在 <html> 的 style 上。
 * 页面 CSS 按 data-skin 切换结构、颜色只用变量；组件里用 useSkinFeatures() 判断能力，不要直接比较皮肤名。
 * 详见 docs/THEMING.md。
 */
export { SKINS, DEFAULT_SKIN };

const SKIN_KEY = 'uiSkin';
const PALETTE_KEY = 'uiSkinPalettes';
const BOOT_KEY = 'uiSkinBoot'; // public/index.html 的启动画面用

const store = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* 存不了就下次再读 */ } },
};
const loggedIn = () => !!store.get('token');

const normalize = value => findSkin(value).value;
const readCache = () => {
  let palettes = {};
  try { palettes = JSON.parse(store.get(PALETTE_KEY) || '{}') || {}; } catch (e) { palettes = {}; }
  return { skin: normalize(store.get(SKIN_KEY)), palettes };
};

/** 把 { skin, palettes } 解析成页面要用的全部信息 */
const resolve = ({ skin, palettes }) => {
  const def = findSkin(skin);
  const { value: paletteValue, palette } = resolvePalette(def, palettes?.[def.value]);
  const vars = {
    ...(palette ? palette.brand : {}),
    ...(palette && def.tintNeutrals ? palette.neutral : {}),
    ...(palette && def.vars ? def.vars(palette) : {}),
  };
  return { skin: def.value, def, features: def.features || {}, paletteValue, palette, vars };
};

let state = readCache();
let current = resolve(state);
const listeners = new Set();
let appliedVars = [];

const paint = (next) => {
  const root = document.documentElement;
  root.dataset.skin = next.skin;
  appliedVars.forEach(name => root.style.removeProperty(name));
  appliedVars = Object.keys(next.vars);
  appliedVars.forEach(name => root.style.setProperty(name, next.vars[name]));
};

const notify = () => listeners.forEach(fn => fn(current));

const apply = (next) => {
  state = { skin: normalize(next.skin), palettes: { ...(next.palettes || {}) } };
  current = resolve(state);
  paint(current);
  store.set(SKIN_KEY, state.skin);
  store.set(PALETTE_KEY, JSON.stringify(state.palettes));
  store.set(BOOT_KEY, JSON.stringify({
    skin: current.skin,
    wallpaper: current.vars['--lg-wallpaper'] || '',
    primary: current.vars['--c-primary'] || '',
    primaryBg: current.vars['--c-primary-bg'] || '',
    ink: current.vars['--c-ink'] || '',
  }));
  notify();
};
paint(current);

// 登录后读取自己的皮肤；未登录时沿用这台电脑上次的皮肤
let request = null;
const load = () => {
  if (!loggedIn()) return Promise.resolve();
  if (!request) {
    request = api.get('/settings/ui-skin')
      .then(({ data }) => apply({ skin: data?.value, palettes: data?.palettes }))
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

/**
 * 保存自己的皮肤；palette 不传时只换皮肤（沿用这个皮肤上次的配色）。
 * 先在页面上切换，保存失败时恢复原样并抛出错误。
 */
export const saveMySkin = async (skin, palette) => {
  const before = state;
  const palettes = palette === undefined ? state.palettes : { ...state.palettes, [normalize(skin)]: palette };
  apply({ skin, palettes });
  try {
    const { data } = await api.put('/settings/ui-skin', palette === undefined ? { value: skin } : { value: skin, palette });
    apply({ skin: data?.value, palettes: data?.palettes });
    return data?.value;
  } catch (e) {
    apply(before);
    throw e;
  }
};

/** 调色时实时预览（不保存）；value 为 null 时恢复已保存的配色 */
export const previewPalette = (value) => {
  if (value == null) { paint(current); return; }
  paint(resolve({ skin: state.skin, palettes: { ...state.palettes, [state.skin]: value } }));
};

/** 组件外订阅皮肤和配色的变化（如浏览器标签页图标），返回取消订阅的函数 */
export const onSkinChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** 当前皮肤的全部信息（组件外读取，如 antd 静态 message 的主题） */
export const getSkinState = () => current;
export const getSkin = () => current.skin;

/** 当前皮肤和配色：{ skin, def, features, paletteValue, palette, vars } */
export const useSkinState = () => {
  const [value, setValue] = useState(current);
  useEffect(() => {
    listeners.add(setValue);
    setValue(current);
    load();
    return () => listeners.delete(setValue);
  }, []);
  return value;
};

/** 当前皮肤名（只在需要皮肤名本身时用，如皮肤选择框） */
export const useSkin = () => useSkinState().skin;

/** 当前外观的能力（floatingLayout、glassHeader、pageFrame），页面按能力决定布局 */
export const useSkinFeatures = () => useSkinState().features;

/** JS 里要用颜色时（图表、canvas）读配色变量；没有设置配色时用 fallback */
export const skinColor = (s, name, fallback) => s.vars[name] || fallback;

/**
 * antd 主题：base 是页面原来的主题（如教师端 teacherTheme），有配色时主色、信息色、链接、菜单选中改为配色。
 * 原色（没有配色）时原样返回 base。
 */
export const antdThemeFor = (s, base) => {
  if (!s.palette) return base;
  const extra = antdTokens(s.palette);
  return {
    ...(base || {}),
    token: { ...(base?.token || {}), ...extra.token },
    components: {
      ...(base?.components || {}),
      Menu: { ...(base?.components?.Menu || {}), ...extra.components.Menu },
    },
  };
};

/** 页面自己的 antd 主题跟着配色走：<ConfigProvider theme={useAntdTheme(teacherTheme)}> */
export const useAntdTheme = (base) => {
  const s = useSkinState();
  return useMemo(() => antdThemeFor(s, base), [s, base]);
};
