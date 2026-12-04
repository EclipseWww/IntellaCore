// 课时 AI 助手的上下文：按活动 ID 在服务器上取活动说明，学生端不必把（可能很长的）说明放进请求地址里。
// 只用学生本来就能看到的活动说明，不包含填空答案、参考答案、AI 评分提示词等教师内容。

const SETTINGS_KEY = {
  quiz: 'quizSettings',
  typing: 'typingSettings',
  flowchart: 'flowchartSettings',
  spreadsheet: 'spreadsheetSettings',
  html: 'htmlSettings',
  fillblank: 'fillBlankSettings',
  python: 'pythonSettings'
};

const MAX_INSTRUCTIONS_LENGTH = 6000;

/** 活动说明：统一保存在 content，旧数据在各类型设置的 instructions 中（与前端 getActivityInstructions 一致） */
function activityInstructions(activity) {
  if (!activity) return '';
  return activity.content || activity[SETTINGS_KEY[activity.type]]?.instructions || '';
}

function findActivity(lesson, activityId) {
  if (!lesson || !activityId) return null;
  return (lesson.activities || []).find(item => String(item._id) === String(activityId)) || null;
}

/**
 * 生成发给 AI 的课时内容。
 * - 有 activityId 且找到活动时：课时标题 + 当前活动标题 + 活动说明（学生看不到未发布的活动）
 * - 否则沿用前端传来的内容（旧版前端）
 */
function lessonChatContext({ lesson, activityId, clientContent = '', isStudent = true }) {
  const activity = findActivity(lesson, activityId);
  const visible = activity && !(isStudent && activity.isPublished === false);
  const parts = [];
  if (lesson?.title) parts.push(`【课时】${lesson.title}`);
  if (visible) {
    if (activity.title) parts.push(`【当前活动】${activity.title}`);
    let text = activityInstructions(activity).trim();
    if (text.length > MAX_INSTRUCTIONS_LENGTH) text = `${text.slice(0, MAX_INSTRUCTIONS_LENGTH)}\n……（后面的内容省略）`;
    if (text) parts.push(`【活动说明】\n${text}`);
  } else if (clientContent) {
    parts.push(`【学习内容】\n${clientContent}`);
  }
  return parts.join('\n\n');
}

module.exports = { activityInstructions, lessonChatContext, MAX_INSTRUCTIONS_LENGTH };
