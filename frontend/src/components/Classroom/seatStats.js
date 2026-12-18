import { getActivityShortLabel } from '../../utils/activityTypes';
import { colorOf } from './SubmissionStatusDrawer';

const round1 = n => Math.round(n * 10) / 10;

/**
 * 一项活动折算成 10 分制，和平日成绩的算法一致：
 * 打字 = 速度 ÷ 目标速度 × 10（最高 10）；其余有得分率的按得分率 ÷ 10；没完成或还没评分为 null
 */
export const score10 = (item) => {
  if (!item?.done) return null;
  if (item.targetSpeed != null && item.score != null) return Math.min(10, (item.score / item.targetSpeed) * 10);
  if (item.percent != null) return item.percent / 10;
  return null;
};

/**
 * 座位图用：一个学生在本课时各活动的完成情况和得分
 * @returns {{ submitted, total, avg, items: [{ id, title, done, text, detail, tone, score10 }] }}
 *   text、tone 和“提交情况”抽屉一致：打字显示速度、测验显示正确率、作业显示分数，tone 是抽屉里标签的颜色名
 *   avg 是已评分活动的平均分（10 分制，一位小数），没有已评分的活动时为 null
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
      tone: item ? colorOf(item) : 'default',
      score10: score10(item)
    };
  });
  const scored = items.map(i => i.score10).filter(v => v != null);
  return {
    submitted: items.filter(i => i.done).length,
    total: items.length,
    avg: scored.length ? round1(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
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
