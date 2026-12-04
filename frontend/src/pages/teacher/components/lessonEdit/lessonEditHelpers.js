import dayjs from 'dayjs';
import { ACTIVITY_TYPES, SETTINGS_KEY, getActivityTypeLabel } from '../../../../utils/activityTypes';

// 课时编辑页用到的纯函数（有单元测试，见 lessonEditHelpers.test.js）

/** 活动在列表中的唯一标识：已保存的用 _id，新建未保存的用临时 _key */
export const activityKey = (activity) => activity?._id || activity?._key || '';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, ch => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

/** 填空内容预览：把 {{blank:答案}} 显示成带答案的空格（与学生端 FillBlankActivity 的写法一致） */
export const renderBlanksForPreview = (text) => String(text || '').replace(
  /\{\{blank:([^}]*)\}\}/g,
  (_, answer) => `<span class="fill-blank-preview" title="答案：${escapeHtml(answer)}">${escapeHtml(answer) || '&nbsp;'}</span>`
);

/** 把选中的文字变成填空；没选中时插入一个待填写的空 */
export const wrapAsBlank = (selected) => `{{blank:${String(selected || '').trim() || '答案'}}}`;

/** 资源文件的类型：显示扩展名，不显示 MIME */
export const fileTypeLabel = (resource = {}) => {
  const name = resource.originalName || resource.filename || resource.path || '';
  const ext = name.includes('.') ? name.split('.').pop().toUpperCase() : '';
  return ext && ext.length <= 5 ? ext : '文件';
};

/** 文件扩展名是否在允许的列表中（列表由管理员在系统管理中设置） */
export const isAllowedResourceFile = (name = '', extensions = []) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 && extensions.includes(name.slice(dot).toLowerCase());
};

/** 上传时间固定格式，不随浏览器语言变化 */
export const formatTime = (time) => (time ? dayjs(time).format('YYYY-MM-DD HH:mm') : '—');

const hasValues = (settings) => !!settings && Object.values(settings).some(value =>
  Array.isArray(value) ? value.length > 0 : value !== undefined && value !== null && value !== '' && value !== false);

/**
 * 改活动类型前的提醒：保存时只保留新类型的设置（见 buildActivityFromForm），原类型已保存的设置会被清除。
 * saved 为已保存的活动，fromType 为表单中当前的类型；不需要提醒时返回 null。
 */
export const typeChangeWarning = (saved, fromType, toType) => {
  if (!saved?._id || fromType !== saved.type || toType === saved.type) return null;
  let what = null;
  if (saved.type === 'practice') {
    if ((saved.allowedFormats || []).length || saved.aiPrompt || saved.referenceAnswer) what = '允许的文件格式、AI提示词等提交设置';
  } else if (SETTINGS_KEY[saved.type] && hasValues(saved[SETTINGS_KEY[saved.type]])) {
    what = `“${getActivityTypeLabel(saved.type)}”的设置`;
  }
  return what ? `改为“${getActivityTypeLabel(toType)}”并保存后，原来${what}会被清除。` : null;
};

/** 新建活动（还没保存）的初始内容：按类型带上默认设置 */
export const newActivityDraft = (type, key) => {
  const info = ACTIVITY_TYPES.find(t => t.value === type) || ACTIVITY_TYPES[0];
  const draft = {
    _key: key,
    _draft: true,
    title: `新的${info.label}`,
    type: info.value,
    content: '',
    requireSubmission: info.value === 'practice',
    allowedFormats: [],
    resources: []
  };
  if (type === 'typing') draft.typingSettings = { targetSpeed: 60, targetAccuracy: 95, timeLimit: 5, allowOnce: false };
  if (type === 'quiz') draft.quizSettings = { timeLimit: 0, showScoreAfterSubmit: true, maxAttempts: 1 };
  if (type === 'fillblank') draft.fillBlankSettings = { content: '', showCorrectAfterSubmit: true };
  return draft;
};

/** 复制活动：去掉 _id；自动批阅的文件按原活动保存，不复制 */
export const duplicateActivity = (activity, key) => {
  const { _id, pptGradingSettings, excelGradingSettings, ...rest } = activity;
  return { ...JSON.parse(JSON.stringify(rest)), _key: key, title: `${activity.title || '活动'}（副本）` };
};

/** 活动在列表中的提示：测验还没发布、旧类型 */
export const activityWarnings = (activity, quizzes = []) => {
  const warnings = [];
  if (activity?.type === 'quiz') {
    const quiz = activity.quizSettings?.quiz;
    const status = typeof quiz === 'object' && quiz ? quiz.status : quizzes.find(q => q._id === quiz)?.status;
    if (!quiz) warnings.push('还没有选择测验');
    else if (status === 'DRAFT') warnings.push('测验还没有发布，学生看不到');
  }
  if (activity?.type === 'video' || activity?.type === 'discussion') warnings.push('旧类型，建议改为“阅读”');
  return warnings;
};
