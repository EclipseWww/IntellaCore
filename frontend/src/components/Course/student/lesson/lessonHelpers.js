// 学生课时页用到的纯函数（不依赖 React，便于测试）
import { isTrackedActivity } from '../../../../utils/activityTypes';

/** 学生能看到的活动（后端已过滤未发布的；教师模拟学生时后端返回全部，这里再过滤一次，规则与后端一致） */
export const visibleActivities = (activities = []) => activities.filter(activity => activity && activity.isPublished);

/**
 * 活动在列表中的完成状态。
 * - state: none（阅读等不需要完成） / todo / doing / done
 * - text: 显示在标题下方的说明（来自课时完成情况接口，如“已提交”“8分”“62字/分”）
 */
export function activityStatus(activity, entry) {
  if (!isTrackedActivity(activity)) return { state: 'none', label: '', text: '' };
  if (entry?.done || entry?.state === 'graded') {
    return { state: 'done', label: entry?.state === 'graded' ? '已评分' : '已完成', text: entry?.text || '已完成' };
  }
  if (entry?.state === 'saved') return { state: 'doing', label: '进行中', text: entry?.text || '进行中' };
  return { state: 'todo', label: '待完成', text: '待完成' };
}

/** 已完成数 / 需要完成的活动数 */
export function lessonProgressSummary(activities = [], progress = {}) {
  const tracked = activities.filter(isTrackedActivity);
  const done = tracked.filter(activity => activityStatus(activity, progress[activity._id]).state === 'done').length;
  return { done, total: tracked.length };
}

/**
 * 进入课时时打开哪个活动：地址里指定的 > 上次打开的 > 第一个。
 * 都按活动 ID 查找，老师调整顺序、发布或取消发布活动后不会打开错的活动。
 */
export function pickActivityId(activities = [], { requestedId, storedId } = {}) {
  const ids = new Set(activities.map(activity => String(activity._id)));
  if (requestedId && ids.has(String(requestedId))) return String(requestedId);
  if (storedId && ids.has(String(storedId))) return String(storedId);
  return activities[0] ? String(activities[0]._id) : null;
}

/** 本地记住上次打开的活动（按 ID） */
export const selectedActivityStorageKey = lessonId => `lesson-${lessonId}-selected-activity`;

/** 已发布活动的 ID 和顺序，用来判断老师是否发布了新活动或调整了列表 */
export const activityListSignature = (activities = []) => activities.map(activity => `${activity._id}:${activity.title || ''}`).join('|');

/** 新出现的活动（用于提示“老师发布了新活动”） */
export function newlyAddedActivities(previous = [], next = []) {
  const before = new Set(previous.map(activity => String(activity._id)));
  return next.filter(activity => !before.has(String(activity._id)));
}

/** 测验、打字考核中不提供 AI 助手，避免直接把题目交给 AI */
/**
 * 能不能举手：需要提交的活动才能（阅读、视频不能）；只能提交一次的测验、打字考核也不能
 * （与后端 helpQueue.helpAllowed 一致）
 */
export const canRaiseHelp = (activity) => {
  if (!isTrackedActivity(activity)) return false;
  // 考试系统练习在考试系统里举手
  if (activity.type === 'examsys') return false;
  if (activity.type === 'quiz') {
    const settings = activity.quizSettings || {};
    return !!settings.allowMultipleAttempts && Number(settings.maxAttempts || 1) > 1;
  }
  return !(activity.type === 'typing' && activity.typingSettings?.allowOnce);
};

export const isAiBlockedActivity = (activity) =>
  !!activity && (activity.type === 'quiz' || (activity.type === 'typing' && !!activity.typingSettings?.allowOnce));

// ===== 学习资源 =====

const extensionOf = (name = '') => {
  const index = name.lastIndexOf('.');
  return index === -1 ? '' : name.slice(index + 1).toLowerCase();
};

export const resourceName = (resource = {}) => resource.title || resource.originalName || resource.filename || '';

const resourceExtension = (resource = {}) =>
  [resource.originalName, resource.filename, resource.path, resource.title].map(extensionOf).find(Boolean) || '';

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp']);
const VIDEO_EXT = new Set(['mp4', 'webm', 'ogg', 'mov', 'm4v']);

/**
 * 资源能怎样打开：image / video / html / pdf / docx 可以在页面里预览，其余（other）只能下载。
 */
export function resourceKind(resource = {}) {
  const ext = resourceExtension(resource);
  const mime = resource.mimeType || '';
  if (ext === 'html' || ext === 'htm' || mime === 'text/html') return 'html';
  if (IMAGE_EXT.has(ext) || mime.startsWith('image/')) return 'image';
  if (VIDEO_EXT.has(ext) || mime.startsWith('video/')) return 'video';
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === 'docx') return 'docx';
  return 'other';
}

export const resourceExtensionOf = resourceExtension;

/** 资源下载地址（不含域名、不含 token） */
export const resourceDownloadPath = (resource = {}) => `/download/resource/${String(resource.path || '').replace(/^\/?resources\//, '')}`;

export const formatFileSize = (bytes) => {
  if (!bytes) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${parseFloat((bytes / Math.pow(1024, index)).toFixed(index ? 1 : 0))} ${units[index]}`;
};

export const formatDateTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
};

/** 提交的文件是否为 Python 文件；没有文件（如 HTML 作业）时返回 false 而不是报错 */
export function isPythonFile(file) {
  if (!file) return false;
  if (['text/x-python', 'text/python', 'application/x-python'].includes(file.mimeType)) return true;
  return extensionOf(file.originalName || file.filename || '') === 'py';
}

/** 允许上传的格式说明，如 “DOCX、PPTX” */
export const formatList = (formats = []) => formats.map(item => String(item).toUpperCase()).join('、');

/** 文件扩展名是否在允许的格式中（大小写不敏感） */
export const isAllowedFile = (fileName = '', formats = []) =>
  formats.map(item => String(item).toLowerCase()).includes(extensionOf(fileName));
