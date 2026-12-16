import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { SKINS, DEFAULT_SKIN, findSkin } from './skins';
import { DEFAULT_PALETTE, antdTokens, resolvePalette } from './palette';

/**
 * 界面皮肤：每个人（教师、学生、管理员）在顶栏自己选择，保存在自己的账号上，不跟随班级。
 *
 * 皮肤 = 外观（theme/skins/ 下每个文件一个）+ 配色（theme/palette.js 的预设或自定义主色，对所有外观都生效）。
 * 当前外观写在 <html data-skin>，配色算出的 --c-* 变量和外观专用变量（如 --lg-wallpaper）写在 <html> 的 style 上。
 * 页面 CSS 按 data-skin 切换结构、颜色只用变量；组件里用 useSkinFeatures() 判断能力，不要直接比较皮肤名。
 * 学生换到没买过的配色要花积分（价格由后端返回，见 backend/src/config/uiSkins.js）。详见 docs/THEMING.md。
 */
export { SKINS, DEFAULT_SKIN };

const SKIN_KEY = 'uiSkin';
const PALETTE_KEY = 'uiSkinPalette';
const BOOT_KEY = 'uiSkinBoot'; // public/index.html 的启动画面用

const store = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* 存不了就下次再读 */ } },
};
const loggedIn = () => !!store.get('token');

const normalize = value => findSkin(value).value;
const readCache = () => ({
  skin: normalize(store.get(SKIN_KEY)), palette: store.get(PALETTE_KEY) || DEFAULT_PALETTE, owned: [], price: 0,
});

/** 某个外观、某个配色下的变量 */
const resolve = ({ skin, palette: saved }) => {
  const def = findSkin(skin);
  const { value: paletteValue, palette } = resolvePalette(def, saved);
  const vars = {
    ...(palette ? palette.brand : {}),
    ...(palette && def.tintNeutrals ? palette.neutral : {}),
    ...(palette && def.vars ? def.vars(palette) : {}),
  };
  return { skin: def.value, def, features: def.features || {}, paletteValue, palette, vars };
};

let state = readCache();
let current = null;
const listeners = new Set();
let appliedVars = [];
let previewTimer = null;

/** 页面上要用的全部信息：外观、配色、买过的配色（owned）、换配色的价格（price，教师为 0） */
const describe = () => ({ ...resolve(state), owned: state.owned, price: state.price });

const paint = (next) => {
  const root = document.documentElement;
  root.dataset.skin = next.skin;
  appliedVars.forEach(name => root.style.removeProperty(name));
  appliedVars = Object.keys(next.vars);
  appliedVars.forEach(name => root.style.setProperty(name, next.vars[name]));
};

const notify = () => listeners.forEach(fn => fn(current));

const apply = (next) => {
  clearTimeout(previewTimer);
  state = {
    skin: normalize(next.skin),
    palette: next.palette || DEFAULT_PALETTE,
    owned: Array.isArray(next.owned) ? next.owned : [],
    price: Number(next.price) || 0,
  };
  current = describe();
  paint(current);
  store.set(SKIN_KEY, state.skin);
  store.set(PALETTE_KEY, state.palette);
  store.set(BOOT_KEY, JSON.stringify({
    skin: current.skin,
    wallpaper: current.vars['--lg-wallpaper'] || '',
    primary: current.vars['--c-primary'] || '',
    primaryBg: current.vars['--c-primary-bg'] || '',
    ink: current.vars['--c-ink'] || '',
  }));
  notify();
};
current = describe();
paint(current);

/** 服务器返回的 { value, palette, owned, price } */
const applyServer = data => apply({ skin: data?.value, palette: data?.palette, owned: data?.owned, price: data?.price });

// 登录后读取自己的皮肤；未登录时沿用这台电脑上次的皮肤
let request = null;
const load = () => {
  if (!loggedIn()) return Promise.resolve();
  if (!request) {
    request = api.get('/settings/ui-skin')
      .then(({ data }) => applyServer(data))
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

/** 换外观（免费，配色不变）：先在页面上切换，保存失败时恢复原样并抛出错误 */
export const saveMySkin = async (skin) => {
  const before = state;
  apply({ ...state, skin });
  try {
    const { data } = await api.put('/settings/ui-skin', { value: skin });
    applyServer(data);
  } catch (e) {
    apply(before);
    throw e;
  }
};

/** 换这个配色要不要花积分：默认、当前配色、买过的配色和教师都免费 */
export const paletteIsFree = (s, value) => !s.price || value === DEFAULT_PALETTE || value === s.paletteValue || s.owned.includes(value);

/** 换配色（学生换到没买过的配色时后端扣积分；积分不够时抛出错误，页面恢复原来的配色） */
export const savePalette = async (palette) => {
  try {
    const { data } = await api.put('/settings/ui-skin', { palette });
    applyServer(data);
  } catch (e) {
    paint(current);
    throw e;
  }
};

/** 调色时实时预览（不保存）；value 为 null 时恢复已保存的配色 */
export const previewPalette = (value) => {
  const next = value == null ? null : resolve({ skin: state.skin, palette: value });
  paint(next || current);
  // antd 组件（按钮、开关等）稍后再跟上，拖动取色时不用每一帧都重新生成主题
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const { preview, ...rest } = current;
    current = next ? { ...rest, preview: next.palette } : rest;
    notify();
  }, 120);
};

/** 组件外订阅皮肤和配色的变化（如浏览器标签页图标），返回取消订阅的函数 */
export const onSkinChange = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** 当前皮肤的全部信息（组件外读取，如 antd 静态 message 的主题） */
export const getSkinState = () => current;
export const getSkin = () => current.skin;

/** 当前皮肤和配色：{ skin, def, features, paletteValue, palette, vars, owned, price } */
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

/** 叠加几层 antd 主题：后面的覆盖前面的，token 和每个组件的设置分别合并 */
const mergeThemes = layers => layers.reduce((out, layer) => {
  const components = { ...out.components };
  Object.entries(layer.components || {}).forEach(([name, value]) => {
    components[name] = { ...(components[name] || {}), ...value };
  });
  return { ...out, ...layer, token: { ...out.token, ...(layer.token || {}) }, components };
}, { token: {}, components: {} });

/**
 * antd 主题，三层叠加：base 是页面原来的主题（如教师端 teacherTheme）→ 配色（主色、信息色、链接、菜单选中）
 * → 外观自己的主题（外观的 antd(palette)，如圆角、控件高度，可以用配色的颜色，也可以覆盖配色的个别设置）。
 * 都没有时原样返回 base。
 */
export const antdThemeFor = (s, base) => {
  const palette = 'preview' in s ? s.preview : s.palette; // 正在预览的配色（previewPalette）优先
  const layers = [base, palette ? antdTokens(palette) : null, s.def.antd ? s.def.antd(palette) : null].filter(Boolean);
  if (layers.length <= 1) return base;
  return mergeThemes(layers);
};

/** 页面自己的 antd 主题跟着配色走：<ConfigProvider theme={useAntdTheme(teacherTheme)}> */
export const useAntdTheme = (base) => {
  const s = useSkinState();
  return useMemo(() => antdThemeFor(s, base), [s, base]);
};
