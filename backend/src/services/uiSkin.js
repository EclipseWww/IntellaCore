const mongoose = require('mongoose');
const User = require('../models/User');
const Achievement = require('../models/Achievement');
const {
  SKINS, FIXED_PALETTE_SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PATTERN, PALETTE_PRICE, MAX_OWNED_PALETTES,
} = require('../config/uiSkins');

/**
 * 界面皮肤：每个用户（教师、学生、管理员）各自在顶栏选择，保存在自己的账号上，不跟随班级或老师。
 * 外观（User.uiSkin）和配色（User.uiPalette）分开保存，配色对所有外观都生效。学生换配色的扣分规则见 config/uiSkins.js。
 */
const normalize = value => (SKINS.includes(value) ? value : DEFAULT_SKIN);

/** 配色值统一为小写；格式不对返回 null */
const normalizePalette = (value) => {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  return PALETTE_PATTERN.test(v) ? v : null;
};

const priceFor = role => (role === 'student' ? PALETTE_PRICE : 0);

const httpError = (status, message) => Object.assign(new Error(message), { status });

async function skinForUser(userId) {
  const user = await User.findById(userId).select('uiSkin').lean();
  return normalize(user?.uiSkin);
}

/** 自己的外观、配色、买过的配色和换配色的价格 */
async function prefsForUser(userId, role) {
  const user = await User.findById(userId).select('uiSkin uiPalette uiOwnedPalettes').lean();
  return {
    value: normalize(user?.uiSkin),
    palette: normalizePalette(user?.uiPalette) || DEFAULT_PALETTE,
    owned: (user?.uiOwnedPalettes || []).map(normalizePalette).filter(Boolean),
    price: priceFor(role),
  };
}

/** 扣积分并记一条流水；余额不够时不扣，返回 false */
async function debitPoints(studentId, amount, description) {
  const transaction = {
    _id: new mongoose.Types.ObjectId(), amount: -amount, type: 'ui_palette', description, timestamp: new Date(),
  };
  const result = await Achievement.updateOne(
    { studentId, totalPoints: { $gte: amount } },
    [{ $set: {
      totalPoints: { $round: [{ $subtract: ['$totalPoints', amount] }, 2] },
      pointTransactions: { $slice: [{ $concatArrays: [{ $literal: [transaction] }, { $ifNull: ['$pointTransactions', []] }] }, 100] },
    } }],
  );
  return result.modifiedCount === 1;
}

/**
 * 学生换到一个没买过的配色：先把它记为已买（同时点两次也只有一次能记上，不会重复扣分），再扣积分；
 * 积分不够时撤销记录并报错。
 */
async function buyPalette(userId, palette) {
  const claimed = await User.updateOne(
    { _id: userId, uiOwnedPalettes: { $ne: palette } },
    { $push: { uiOwnedPalettes: { $each: [palette], $slice: -MAX_OWNED_PALETTES } } },
  );
  if (claimed.modifiedCount !== 1) return; // 已经买过
  let paid = false;
  try {
    paid = await debitPoints(userId, PALETTE_PRICE, '更换界面配色');
  } finally {
    if (!paid) await User.updateOne({ _id: userId }, { $pull: { uiOwnedPalettes: palette } });
  }
  if (!paid) throw httpError(400, `积分不足，换配色需要 ${PALETTE_PRICE} 积分`);
  await User.updateOne({ _id: userId }, { $inc: { uiPaletteSpent: PALETTE_PRICE } });
}

/**
 * 保存自己的外观和/或配色（body 里给了哪个就改哪个）。
 * 学生换到没买过的配色时扣积分；default、当前配色、买过的配色免费。
 */
async function savePrefs(user, { value, palette }) {
  const userId = user._id || user.id;
  const $set = {};
  if (value !== undefined) {
    if (!SKINS.includes(value)) throw httpError(400, '不支持的皮肤');
    $set.uiSkin = value;
  }
  if (palette !== undefined) {
    const clean = normalizePalette(palette);
    if (!clean) throw httpError(400, '不支持的配色');
    const current = await User.findById(userId).select('uiSkin uiPalette uiOwnedPalettes').lean();
    const skin = value !== undefined ? value : normalize(current?.uiSkin);
    if (FIXED_PALETTE_SKINS.includes(skin) && clean !== (current?.uiPalette || DEFAULT_PALETTE)) {
      throw httpError(400, '这个外观不能换配色');
    }
    if (priceFor(user.role) > 0 && clean !== DEFAULT_PALETTE) {
      const owned = current?.uiPalette === clean || (current?.uiOwnedPalettes || []).includes(clean);
      if (!owned) await buyPalette(userId, clean);
    }
    $set.uiPalette = clean;
  }
  if (!Object.keys($set).length) throw httpError(400, '没有要保存的内容');
  await User.updateOne({ _id: userId }, { $set });
  return prefsForUser(userId, user.role);
}

module.exports = {
  SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PRICE, normalize, normalizePalette, skinForUser, prefsForUser, savePrefs, debitPoints,
};
