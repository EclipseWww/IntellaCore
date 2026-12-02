/**
 * 题库题目的修改记录：比较修改前后的题目，记下改了哪些字段、谁改的。
 * 记录失败只写日志，不影响题目本身的保存。
 */
const QuestionChange = require('../models/QuestionChange');
const logger = require('../utils/logger');

const FIELDS = [
  ['type', '题型'],
  ['title', '标题'],
  ['content', '题目内容'],
  ['options', '选项'],
  ['explanation', '解析'],
  ['difficulty', '难度'],
  ['tags', '标签'],
  ['scaleLevel', '量表级数'],
  ['scaleLabels', '量表标签'],
  ['matrixRows', '矩阵行']
];
const ARRAY_FIELDS = new Set(['options', 'tags', 'scaleLabels', 'matrixRows']);
const MAX_TEXT = 5000;

const plain = doc => (doc && typeof doc.toObject === 'function' ? doc.toObject() : (doc || {}));
const clip = text => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}……（内容过长，已截断）` : text);

/** 统一成便于比较、存储的形式（去掉选项 _id 等内部字段） */
function normalizeField(field, value) {
  if (ARRAY_FIELDS.has(field)) {
    let list = value == null ? [] : value;
    if (!Array.isArray(list)) list = String(list).split('\n');
    if (field === 'options') {
      return list.map(o => ({
        content: clip(String((o && o.content) || '')),
        isCorrect: !!(o && o.isCorrect),
        value: o && o.value != null ? o.value : null
      }));
    }
    if (field === 'matrixRows') return list.map(r => clip(String((r && r.content) || '')));
    return list.map(item => String(item == null ? '' : item).trim()).filter(Boolean);
  }
  if (value == null) return field === 'difficulty' || field === 'scaleLevel' ? null : '';
  return typeof value === 'number' ? value : clip(String(value));
}

/** 比较修改前后的题目，返回改动的字段 [{ field, label, before, after }] */
function diffQuestion(before, after) {
  const a = plain(before);
  const b = plain(after);
  const changes = [];
  for (const [field, label] of FIELDS) {
    const oldValue = normalizeField(field, a[field]);
    const newValue = normalizeField(field, b[field]);
    if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
      changes.push({ field, label, before: oldValue, after: newValue });
    }
  }
  return changes;
}

const userIdOf = user => (user ? user._id || user.id || null : null);

/** 写一条修改记录；失败时只记日志 */
async function record(questionId, action, user, extra = {}) {
  try {
    await QuestionChange.create({ question: questionId, action, by: userIdOf(user), ...extra });
  } catch (error) {
    logger.error('记录题目修改失败', { questionId: String(questionId), action, error: error.message });
  }
}

/** 题目被彻底删除时，一并删除它的修改记录 */
async function removeFor(questionId) {
  try {
    await QuestionChange.deleteMany({ question: questionId });
  } catch (error) {
    logger.error('删除题目修改记录失败', { questionId: String(questionId), error: error.message });
  }
}

/** 某道题的修改记录，最新的在前 */
function listFor(questionId, limit = 200) {
  return QuestionChange.find({ question: questionId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .populate('by', 'name');
}

module.exports = { FIELDS, normalizeField, diffQuestion, record, removeFor, listFor };
