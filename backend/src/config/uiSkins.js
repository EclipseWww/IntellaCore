/**
 * 界面皮肤列表（前端对应 frontend/src/theme/skin.js 的 SKINS）。
 * 新增皮肤：在这里和前端各加一项。每个用户（教师、学生、管理员）各自选择，存在 User.uiSkin；
 * 没有选过的用 DEFAULT_SKIN。
 */
const SKINS = ['liquid-glass', 'default'];
const DEFAULT_SKIN = 'liquid-glass';

module.exports = { SKINS, DEFAULT_SKIN };
