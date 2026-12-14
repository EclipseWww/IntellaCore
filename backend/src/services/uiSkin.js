const User = require('../models/User');
const { SKINS, DEFAULT_SKIN } = require('../config/uiSkins');

/**
 * 界面皮肤：每个用户（教师、学生、管理员）各自在顶栏选择，保存在自己的账号上（User.uiSkin），
 * 不跟随班级或老师；没有选过的用默认皮肤。
 */
const normalize = value => (SKINS.includes(value) ? value : DEFAULT_SKIN);

async function skinForUser(userId) {
  const user = await User.findById(userId).select('uiSkin').lean();
  return normalize(user?.uiSkin);
}

module.exports = { SKINS, DEFAULT_SKIN, normalize, skinForUser };
