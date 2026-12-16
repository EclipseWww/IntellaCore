import liquidGlass from './liquidGlass';
import minimal from './minimal';

/**
 * 所有皮肤（外观）。加一个新外观：
 *   1. 在本目录新建 xxx.js（照 liquidGlass.js 写：value、label、features、defaultPalette、tintNeutrals、vars）。
 *      配色对所有外观都生效（theme/palette.js），外观只定义自带配色 defaultPalette（用户选“默认”时用）
 *   2. 加到下面的列表，后端 backend/src/config/uiSkins.js 的 SKINS 加上 value
 *   3. 样式写在 [data-skin="<value>"] 下，颜色只用 --c-* 变量（见 docs/THEMING.md）
 *   4. 皮肤选择框的预览图：components/shared/SkinPicker.css 加 .skin-swatch-<value>
 */
export const SKINS = [liquidGlass, minimal];
export const DEFAULT_SKIN = 'liquid-glass';

export const findSkin = value => SKINS.find(s => s.value === value) || SKINS.find(s => s.value === DEFAULT_SKIN);
