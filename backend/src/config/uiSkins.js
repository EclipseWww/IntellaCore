/**
 * 界面皮肤列表（前端对应 frontend/src/theme/skins/index.js）。
 * 新增皮肤（外观）：在这里和前端各加一项。每个用户（教师、学生、管理员）各自选择，存在 User.uiSkin；
 * 没有选过的用 DEFAULT_SKIN。
 *
 * 配色：每个皮肤各存一份（User.uiPalettes，键是皮肤名），值是预设配色名（如 sky）或自定义主色（#rrggbb）。
 * 后端只检查格式，预设名由前端解释，前端不认识的名字按该皮肤的默认配色显示，所以前端加减预设不用改后端。
 */
const SKINS = ['liquid-glass', 'default'];
const DEFAULT_SKIN = 'liquid-glass';
const PALETTE_PATTERN = /^(#[0-9a-f]{6}|[a-z][a-z0-9-]{0,23})$/;

module.exports = { SKINS, DEFAULT_SKIN, PALETTE_PATTERN };
