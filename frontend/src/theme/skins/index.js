import liquidGlass from './liquidGlass';
import minimal from './minimal';
import pixel from './pixel';
import material from './material';
import fluent from './fluent';
import ink from './ink';
import clay from './clay';
import './pixel.css';
import './material.css';
import './fluent.css';
import './ink.css';
import './clay.css';
import './custom.css'; // 自己设计的皮肤（theme/customSkin.js），不在下面的列表里

/**
 * 所有皮肤（外观）。加一个新外观：
 *   1. 在本目录新建 xxx.js（照 liquidGlass.js 写：value、label、features、defaultPalette、tintNeutrals、vars）。
 *      配色对所有外观都生效（theme/palette.js），外观只定义自带配色 defaultPalette（用户选“默认”时用）
 *   2. 加到下面的列表，后端 backend/src/config/uiSkins.js 的 SKINS 加上 value（fixedPalette 的还要加到 FIXED_PALETTE_SKINS）
 *   3. 样式写在本目录的 <value>.css（只在 [data-skin="<value>"] 下生效），在上面引入；颜色只用 --c-* 变量（见 docs/THEMING.md）
 *   4. 皮肤选择框的预览图：components/shared/SkinPicker.css 加 .skin-swatch-<value>
 */
export const SKINS = [liquidGlass, minimal, material, fluent, clay, pixel, ink];
export const DEFAULT_SKIN = 'liquid-glass';

export const findSkin = value => SKINS.find(s => s.value === value) || SKINS.find(s => s.value === DEFAULT_SKIN);
