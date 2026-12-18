import { getActivityShortLabel } from '../../utils/activityTypes';
import { colorOf } from './SubmissionStatusDrawer';

/**
 * 座位图用：一个学生在本课时各活动的完成情况和得分
 * @returns {{ submitted, total, items: [{ id, title, done, text, detail, tone }] }}
 *   text、tone 和“提交情况”抽屉一致：打字显示速度、测验显示正确率、作业显示分数，tone 是抽屉里标签的颜色名
 */
export function lessonSummary(activities = [], progress = {}) {
  const items = activities.map(activity => {
    const item = progress[activity._id];
    return {
      id: activity._id,
      title: activity.title || getActivityShortLabel(activity),
      done: !!item?.done,
      text: item ? `${item.text}${item.manual ? ' 补' : ''}` : '未完成',
      detail: item?.detail || '',
      tone: item ? colorOf(item) : 'default'
    };
  });
  return {
    submitted: items.filter(i => i.done).length,
    total: items.length,
    items
  };
}

/** 当前学期，格式与平日成绩接口一致：8 月到次年 1 月为第一学期，2 到 7 月为第二学期 */
export function currentSemester(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (month >= 8) return `${year}-${year + 1}-1`;
  if (month >= 2) return `${year - 1}-${year}-2`;
  return `${year - 1}-${year}-1`;
}
