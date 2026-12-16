const mongoose = require('mongoose');
const User = require('../models/User');
const Achievement = require('../models/Achievement');
const {
  SKINS, FIXED_PALETTE_SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PATTERN, PALETTE_PRICE, MAX_OWNED_PALETTES,
} = require('../config/uiSkins');
const { CUSTOM_SKIN_PRICE, normalizeCustomParams } = require('../config/customSkin');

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

const customUnlocked = (user, role) => role !== 'student' || user?.uiCustomUnlocked === true;

/**
 * 自己的外观、配色、买过的配色、换配色的价格，以及自定义皮肤：
 * custom 是保存的参数（没设计过为 null），customUnlocked 是否已解锁（教师、管理员总是已解锁），customPrice 解锁价格。
 * 选了自定义皮肤但没有参数（或已不能用）时按默认皮肤返回。
 */
async function prefsForUser(userId, role) {
  const user = await User.findById(userId).select('uiSkin uiPalette uiOwnedPalettes uiCustomUnlocked uiCustomSkin').lean();
  const custom = normalizeCustomParams(user?.uiCustomSkin);
  const unlocked = customUnlocked(user, role);
  let value = normalize(user?.uiSkin);
  if (value === 'custom' && (!custom || !unlocked)) value = DEFAULT_SKIN;
  return {
    value,
    palette: normalizePalette(user?.uiPalette) || DEFAULT_PALETTE,
    owned: (user?.uiOwnedPalettes || []).map(normalizePalette).filter(Boolean),
    price: priceFor(role),
    custom,
    customUnlocked: unlocked,
    customPrice: role === 'student' ? CUSTOM_SKIN_PRICE : 0,
  };
}

/** 扣积分并记一条流水；余额不够时不扣，返回 false */
async function debitPoints(studentId, amount, description, type = 'ui_palette') {
  const transaction = {
    _id: new mongoose.Types.ObjectId(), amount: -amount, type, description, timestamp: new Date(),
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
  await User.updateOne({ _id: userId }, { $inc: { uiSkinSpent: PALETTE_PRICE } });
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
    if (value === 'custom') {
      const current = await User.findById(userId).select('uiCustomUnlocked uiCustomSkin').lean();
      if (!customUnlocked(current, user.role)) throw httpError(400, '先解锁自定义皮肤');
      if (!normalizeCustomParams(current?.uiCustomSkin)) throw httpError(400, '还没有设计自己的皮肤');
    }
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

/**
 * 学生解锁自定义皮肤：先记为已解锁（同时点两次也只扣一次），再扣 CUSTOM_SKIN_PRICE 积分；积分不够时撤销并报错。
 * 已解锁的、教师和管理员直接返回。
 */
async function unlockCustomSkin(user) {
  const userId = user._id || user.id;
  if (user.role === 'student') {
    const claimed = await User.updateOne({ _id: userId, uiCustomUnlocked: { $ne: true } }, { $set: { uiCustomUnlocked: true } });
    if (claimed.modifiedCount === 1) {
      let paid = false;
      try {
        paid = await debitPoints(userId, CUSTOM_SKIN_PRICE, '解锁自定义皮肤', 'ui_custom_skin');
      } finally {
        if (!paid) await User.updateOne({ _id: userId }, { $unset: { uiCustomUnlocked: 1 } });
      }
      if (!paid) throw httpError(400, `积分不足，解锁自定义皮肤需要 ${CUSTOM_SKIN_PRICE} 积分`);
      await User.updateOne({ _id: userId }, { $inc: { uiSkinSpent: CUSTOM_SKIN_PRICE } });
    }
  }
  return prefsForUser(userId, user.role);
}

/** 保存自己设计的皮肤并换上它（要先解锁）；参数按规格整理，不合格的值用默认值 */
async function saveCustomSkin(user, params) {
  const userId = user._id || user.id;
  const clean = normalizeCustomParams(params);
  if (!clean) throw httpError(400, '皮肤参数不对');
  const current = await User.findById(userId).select('uiCustomUnlocked').lean();
  if (!customUnlocked(current, user.role)) throw httpError(400, '先解锁自定义皮肤');
  await User.updateOne({ _id: userId }, { $set: { uiCustomSkin: clean, uiSkin: 'custom' } });
  return prefsForUser(userId, user.role);
}

module.exports = {
  unlockCustomSkin, saveCustomSkin,
  SKINS, DEFAULT_SKIN, DEFAULT_PALETTE, PALETTE_PRICE, normalize, normalizePalette, skinForUser, prefsForUser, savePrefs, debitPoints,
};
