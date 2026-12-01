/**
 * 统一课时活动的数据结构（管理员脚本“统一课时活动”使用）：
 * 1. 旧的“视频”“讨论”类型改为 reading（它们一直只显示文字，与阅读相同）
 * 2. 各类型设置中的说明（flowchartSettings.instructions 等）移到统一的 content
 * 3. 旧的 description（AI 评分提示词）移到 aiPrompt
 * 前端读取时兼容旧字段，所以运行脚本前后学生看到的内容一致。
 */
const SETTINGS_KEYS = ['flowchartSettings', 'spreadsheetSettings', 'htmlSettings', 'fillBlankSettings', 'pythonSettings'];
const text = v => (typeof v === 'string' ? v.trim() : '');

/**
 * 计算一个活动需要的修改。返回 { set, unset, changes }；没有需要修改时 changes 为空。
 * set / unset 的键是活动内的相对路径（如 'content'、'flowchartSettings.instructions'）。
 */
function unifyActivity(activity) {
  const set = {};
  const unset = [];
  const changes = [];

  if (activity.type === 'video' || activity.type === 'discussion') {
    set.type = 'reading';
    changes.push(`${activity.type === 'video' ? '视频' : '讨论'} → 阅读`);
  }

  let content = text(activity.content);
  for (const key of SETTINGS_KEYS) {
    const settings = activity[key];
    if (!settings || settings.instructions === undefined) continue;
    const instructions = text(settings.instructions);
    if (instructions && instructions !== content && !content.includes(instructions)) {
      content = content ? `${content}\n\n${instructions}` : instructions;
      changes.push(`${key}.instructions 移到活动说明`);
    }
    unset.push(`${key}.instructions`);
  }
  if (content !== text(activity.content)) set.content = content;

  if (activity.description !== undefined) {
    const description = text(activity.description);
    if (description && !text(activity.aiPrompt)) {
      set.aiPrompt = description;
      changes.push('description 移到 AI 提示词');
    }
    unset.push('description');
  }

  if (!changes.length && unset.length) changes.push('清理旧字段');
  return { set, unset, changes };
}

module.exports = { unifyActivity };
