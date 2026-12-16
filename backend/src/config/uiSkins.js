/**
 * 界面皮肤（外观）列表（前端对应 frontend/src/theme/skins/index.js）和配色规则。
 * 外观和配色分开保存：User.uiSkin 是外观，User.uiPalette 是配色，配色对所有外观都生效。
 *
 * 配色值是预设名（如 sky）或自定义主色（#rrggbb）；default 表示用外观自带的配色。
 * 后端只检查格式，预设名由前端解释（前端不认识的名字按 default 显示），所以前端加减预设不用改后端。
 *
 * 学生换配色要花积分（PALETTE_PRICE）：换到没买过的配色时扣一次，买过的配色（User.uiOwnedPalettes）和 default 免费；
 * 切换外观免费；教师、管理员都免费。
 */
// custom 是学生自己设计的皮肤（config/customSkin.js），要先解锁
const SKINS = ['liquid-glass', 'default', 'material', 'fluent', 'pixel', 'ink', 'clay', 'custom'];
// 固定配色的外观（前端 fixedPalette）：用这些外观时不能换配色，统计里按“默认”算
const FIXED_PALETTE_SKINS = ['pixel', 'ink', 'custom'];
const DEFAULT_SKIN = 'liquid-glass';
const DEFAULT_PALETTE = 'default';
const PALETTE_PATTERN = /^(#[0-9a-f]{6}|[a-z][a-z0-9-]{0,23})$/;
const PALETTE_PRICE = 200;
const MAX_OWNED_PALETTES = 40; // 买过的配色最多记这么多，超过时去掉最早的

module.exports = { SKINS, FIXED_PALETTE_SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PATTERN, PALETTE_PRICE, MAX_OWNED_PALETTES };
