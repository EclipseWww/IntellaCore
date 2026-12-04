// 在线表格活动的学生提交：每个学生每个活动只用一条记录。
// 旧版学生页面在表格是第一个活动时会同时请求两次“获取或创建”，可能留下两条记录；
// 读取时优先用学生真正保存过的那条（已批改 > 已提交 > 草稿，同级取最近修改）。

const STATUS_RANK = { graded: 3, submitted: 2, draft: 1 };

const EMPTY_SHEET = () => [{
  name: 'Sheet1',
  celldata: [],
  config: {},
  index: 0,
  status: 1,
  order: 0,
  row: 50,
  column: 26
}];

const time = value => (value ? new Date(value).getTime() : 0);

/** 从同一学生同一活动的多条记录中选出应显示的一条 */
function pickSubmission(records = []) {
  return records.reduce((best, item) => {
    if (!best) return item;
    const diff = (STATUS_RANK[item.status] || 0) - (STATUS_RANK[best.status] || 0);
    if (diff !== 0) return diff > 0 ? item : best;
    return time(item.updatedAt) > time(best.updatedAt) ? item : best;
  }, null);
}

/** 同一组记录中除选中那条以外、可以安全删除的重复草稿（学生从未保存过） */
function duplicateDrafts(records = []) {
  const keep = pickSubmission(records);
  return records.filter(item => item !== keep && item.status === 'draft');
}

/**
 * 取学生的表格提交，没有就新建草稿。
 * 新建用 upsert，同时到达的请求只会得到同一条记录。
 */
async function getOrCreateStudentSubmission({ userId, lessonId, activityId, Model }) {
  const filter = { userId, lessonId, activityId };
  const existing = pickSubmission(await Model.find(filter));
  if (existing) return existing;
  try {
    return await Model.findOneAndUpdate(
      filter,
      { $setOnInsert: { spreadsheetData: EMPTY_SHEET(), status: 'draft' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    // 唯一索引下如果两个请求同时触发 upsert，落败的一方重新读取已创建的那条即可
    if (error?.code === 11000) {
      const created = pickSubmission(await Model.find(filter));
      if (created) return created;
    }
    throw error;
  }
}

module.exports = { pickSubmission, duplicateDrafts, getOrCreateStudentSubmission, EMPTY_SHEET };
