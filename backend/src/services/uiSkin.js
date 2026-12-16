const User = require('../models/User');
const { SKINS, DEFAULT_SKIN, PALETTE_PATTERN } = require('../config/uiSkins');

/**
 * 界面皮肤：每个用户（教师、学生、管理员）各自在顶栏选择，保存在自己的账号上（User.uiSkin），
 * 不跟随班级或老师；没有选过的用默认皮肤。每个皮肤的配色另存在 User.uiPalettes（键是皮肤名）。
 */
const normalize = value => (SKINS.includes(value) ? value : DEFAULT_SKIN);

/** 配色值统一为小写；格式不对返回 null */
const normalizePalette = (value) => {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return PALETTE_PATTERN.test(v) ? v : null;
};

/** 只保留已知皮肤、格式正确的配色 */
const cleanPalettes = (raw) => {
  const entries = raw instanceof Map ? [...raw.entries()] : Object.entries(raw || {});
  const out = {};
  entries.forEach(([skin, value]) => {
    const palette = normalizePalette(value);
    if (SKINS.includes(skin) && palette) out[skin] = palette;
  });
  return out;
};

async function skinForUser(userId) {
  const user = await User.findById(userId).select('uiSkin').lean();
  return normalize(user?.uiSkin);
}

/** 自己的皮肤和各皮肤的配色 */
async function prefsForUser(userId) {
  const user = await User.findById(userId).select('uiSkin uiPalettes').lean();
  return { value: normalize(user?.uiSkin), palettes: cleanPalettes(user?.uiPalettes) };
}

module.exports = { SKINS, DEFAULT_SKIN, normalize, normalizePalette, cleanPalettes, skinForUser, prefsForUser };
