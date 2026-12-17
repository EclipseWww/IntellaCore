import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { SKINS, DEFAULT_SKIN, findSkin } from './skins';
import { DEFAULT_PALETTE, antdTokens, resolvePalette } from './palette';
import { CUSTOM_SKIN, buildCustomSkin, normalizeCustomParams } from './customSkin';

/**
 * 界面皮肤：每个人（教师、学生、管理员）在顶栏自己选择，保存在自己的账号上，不跟随班级。
 *
 * 皮肤 = 外观（theme/skins/ 下每个文件一个）+ 配色（theme/palette.js 的预设或自定义主色，对所有外观都生效）。
 * 当前外观写在 <html data-skin>，配色算出的 --c-* 变量和外观专用变量（如 --lg-wallpaper）写在 <html> 的 style 上。
 * 页面 CSS 按 data-skin 切换结构、颜色只用变量；组件里用 useSkinFeatures() 判断能力，不要直接比较皮肤名。
 * 学生换到没买过的配色要花积分（价格由后端返回，见 backend/src/config/uiSkins.js）。
 * 外观 custom 是自己设计的皮肤：参数存在账号上（theme/customSkin.js 把参数变成外观定义），学生要先花积分解锁。详见 docs/THEMING.md。
 */
export { SKINS, DEFAULT_SKIN };

const SKIN_KEY = 'uiSkin';
const PALETTE_KEY = 'uiSkinPalette';
const BOOT_KEY = 'uiSkinBoot'; // public/index.html 的启动画面用
const CUSTOM_KEY = 'uiSkinCustom';

const store = {
  get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* 存不了就下次再读 */ } },
};
const loggedIn = () => !!store.get('token');

const readJson = (key) => { try { return JSON.parse(store.get(key) || 'null'); } catch (e) { return null; } };
/** 外观名：custom 要有保存的参数才算数，其它不认识的按默认外观 */
const normalize = (value, custom) => (value === CUSTOM_SKIN && custom ? CUSTOM_SKIN : findSkin(value).value);
const readCache = () => {
  const custom = readJson(CUSTOM_KEY);
  return {
    skin: normalize(store.get(SKIN_KEY), custom), palette: store.get(PALETTE_KEY) || DEFAULT_PALETTE, owned: [], price: 0,
    custom, customUnlocked: false, customPrice: 0,
  };
};

const defFor = (skin, custom) => (skin === CUSTOM_SKIN && custom ? buildCustomSkin(custom) : findSkin(skin));

/** 某个外观、某个配色下的变量 */
const resolve = ({ skin, palette: saved, custom }) => {
  const def = defFor(skin, custom);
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

/**
 * 页面上要用的全部信息：外观、配色、买过的配色（owned）、换配色的价格（price，教师为 0）、
 * 自己设计的皮肤参数（custom，没有为 null）、是否已解锁（customUnlocked）和解锁价格（customPrice）
 */
const describe = () => ({
  ...resolve(state), owned: state.owned, price: state.price,
  custom: state.custom, customUnlocked: state.customUnlocked, customPrice: state.customPrice,
});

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
  const custom = next.custom ? normalizeCustomParams(next.custom) : null;
  state = {
    skin: normalize(next.skin, custom),
    palette: next.palette || DEFAULT_PALETTE,
    owned: Array.isArray(next.owned) ? next.owned : [],
    price: Number(next.price) || 0,
    custom,
    customUnlocked: !!next.customUnlocked,
    customPrice: Number(next.customPrice) || 0,
  };
  current = describe();
  paint(current);
  store.set(SKIN_KEY, state.skin);
  store.set(PALETTE_KEY, state.palette);
  store.set(CUSTOM_KEY, JSON.stringify(state.custom));
  store.set(BOOT_KEY, JSON.stringify({
    skin: current.skin,
    wallpaper: current.vars['--lg-wallpaper'] || current.vars['--cs-bg'] || '',
    primary: current.vars['--c-primary'] || '',
    primaryBg: current.vars['--c-primary-bg'] || '',
    ink: current.vars['--c-ink'] || '',
  }));
  notify();
};
current = describe();
paint(current);

/** 服务器返回的 { value, palette, owned, price, custom, customUnlocked, customPrice } */
const applyServer = data => apply({
  skin: data?.value, palette: data?.palette, owned: data?.owned, price: data?.price,
  custom: data?.custom, customUnlocked: data?.customUnlocked, customPrice: data?.customPrice,
});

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

/** 预览（不保存）：先改页面变量，antd 组件（按钮、开关等）稍后再跟上，拖动时不用每一帧都重新生成主题 */
const showPreview = (next) => {
  paint(next || current);
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const { preview, previewDef, ...rest } = current;
    current = next ? { ...rest, preview: next.palette, previewDef: next.def } : rest;
    notify();
  }, 120);
};

/** 调色时实时预览（不保存）；value 为 null 时恢复已保存的配色 */
export const previewPalette = (value) => {
  showPreview(value == null ? null : resolve({ skin: state.skin, palette: value, custom: state.custom }));
};

/** 设计自己的皮肤时实时预览（不保存）；params 为 null 时恢复已保存的皮肤 */
export const previewCustomSkin = (params) => {
  showPreview(params == null ? null : resolve({ skin: CUSTOM_SKIN, palette: state.palette, custom: normalizeCustomParams(params) }));
};

/** 保存自己设计的皮肤并换上（学生要先解锁）；失败时恢复原来的皮肤并抛出错误 */
export const saveCustomSkin = async (params) => {
  try {
    const { data } = await api.put('/settings/ui-skin/custom', { params: normalizeCustomParams(params) });
    applyServer(data);
  } catch (e) {
    paint(current);
    throw e;
  }
};

/** 花积分解锁自定义皮肤（一次解锁，以后随便改）；积分不够时抛出错误 */
export const unlockCustomSkin = async () => {
  const { data } = await api.post('/settings/ui-skin/custom/unlock');
  applyServer(data);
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
  const palette = 'preview' in s ? s.preview : s.palette; // 正在预览的配色、自定义皮肤优先
  const def = s.previewDef || s.def;
  const skinLayers = [palette ? antdTokens(palette) : null, def.antd ? def.antd(palette) : null].filter(Boolean);
  if (!skinLayers.length) return base;
  return mergeThemes([base, ...skinLayers].filter(Boolean));
};

/** 页面自己的 antd 主题跟着配色走：<ConfigProvider theme={useAntdTheme(teacherTheme)}> */
export const useAntdTheme = (base) => {
  const s = useSkinState();
  return useMemo(() => antdThemeFor(s, base), [s, base]);
};
