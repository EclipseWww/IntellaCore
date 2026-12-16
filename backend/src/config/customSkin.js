const spec = require('./customSkinSpec.json');

/**
 * 学生自己设计的皮肤（外观值 custom）：参数规格在 customSkinSpec.json（前端 frontend/src/theme/customSkinSpec.json 是同一份，
 * 前端测试会检查两份一致）。后端只保存参数，不保存也不执行学生写的代码：每个参数按规格检查（颜色 #rrggbb、数字在范围内、
 * 关键字在选项里），没给的用默认值，多余的丢掉。
 */
const CUSTOM_SKIN_PRICE = 1000;
const COLOR = /^#[0-9a-f]{6}$/;

function normalizeCustomParams(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = {};
  for (const field of spec.fields) {
    const raw = input[field.key];
    let value = field.default;
    if (field.type === 'color' && typeof raw === 'string' && COLOR.test(raw.toLowerCase())) value = raw.toLowerCase();
    if (field.type === 'number' && typeof raw === 'number' && Number.isFinite(raw)) {
      value = Math.min(field.max, Math.max(field.min, Math.round(raw)));
    }
    if (field.type === 'enum' && field.options.some(o => o.value === raw)) value = raw;
    out[field.key] = value;
  }
  return out;
}

module.exports = { CUSTOM_SKIN_PRICE, normalizeCustomParams, customSkinSpec: spec };
