/**
 * 课堂小结：一节课（LessonSession）的出勤、本课时活动完成情况、这节课时间内的举手和积分
 *
 * 完成情况沿用 lessonProgress（截至现在的累计完成，不只是本节课内完成的）；
 * 举手、积分只算这节课的时间窗：实际开始（没有时为计划开始）到实际结束（没有时为计划结束）。
 */
const Lesson = require('../models/Lesson');
const HelpRequest = require('../models/HelpRequest');
const Achievement = require('../models/Achievement');
const roster = require('./classRoster');
const { lessonProgress, sourceOf } = require('./lessonProgress');
const { roundPoints } = require('../utils/pointPrecision');

const ATTENDANCE_STATES = ['present', 'late', 'absent', 'leave'];
// 学生自己花掉的积分不算“发放”
const SPENDING_TYPES = new Set(['shop_purchase', 'crowdfunding', 'ui_palette', 'ui_custom_skin']);
const TOP_SKILLS = 3;

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));

function windowOf(session) {
  return {
    start: new Date(session.startedAt || session.startAt),
    end: new Date(session.endedAt || session.endAt)
  };
}

const inWindow = (t, { start, end }) => {
  const time = new Date(t).getTime();
  return Number.isFinite(time) && time >= start.getTime() && time <= end.getTime();
};

function attendanceOf(session, students) {
  const map = new Map((session.attendance || []).map(a => [str(a.student), a.status]));
  const counts = Object.fromEntries(ATTENDANCE_STATES.map(s => [s, 0]));
  for (const s of students) {
    const status = map.get(str(s._id));
    counts[ATTENDANCE_STATES.includes(status) ? status : 'present'] += 1;
  }
  return { ...counts, taken: !!session.attendanceTaken };
}

function activitiesOf(lesson, students, progress) {
  if (!lesson) return [];
  return (lesson.activities || [])
    .filter(a => a.isPublished !== false && sourceOf(a))
    .map(a => {
      const id = str(a._id);
      const missing = students
        .filter(s => !progress[str(s._id)]?.[id]?.done)
        .map(s => ({ _id: s._id, name: s.name || s.username || '', seatNumber: s.seatNumber || '' }));
      return { id, title: a.title || '', type: a.type, completed: students.length - missing.length, total: students.length, missing };
    });
}

function helpOf(requests, win) {
  const list = requests.filter(r => inWindow(r.createdAt, win));
  const counts = new Map();
  for (const r of list) {
    const skills = (r.skills && r.skills.length) ? r.skills : (r.point ? [r.point] : []);
    for (const skill of new Set(skills)) counts.set(skill, (counts.get(skill) || 0) + 1);
  }
  const topSkills = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, TOP_SKILLS)
    .map(([skill, count]) => ({ skill, count }));
  return { requests: list.length, solved: list.filter(r => r.status === 'resolved').length, topSkills };
}

function pointsOf(achievements, studentIds, win) {
  const ids = new Set(studentIds.map(str));
  let total = 0;
  let students = 0;
  for (const a of achievements) {
    if (!ids.has(str(a.studentId))) continue;
    const net = (a.pointTransactions || [])
      .filter(t => !SPENDING_TYPES.has(t.type) && inWindow(t.timestamp, win))
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
    total += net;
    if (net > 0) students += 1;
  }
  return { total: roundPoints(total), students };
}

/** 由查出来的数据组装小结（纯函数，便于测试） */
function buildSummary({ session, lesson = null, students = [], progress = {}, helpRequests = [], achievements = [] }) {
  const win = windowOf(session);
  return {
    attendance: attendanceOf(session, students),
    lesson: lesson ? { id: str(lesson._id), title: lesson.title || '' } : null,
    activities: activitiesOf(lesson, students, progress),
    help: helpOf(helpRequests, win),
    points: pointsOf(achievements, students.map(s => s._id), win)
  };
}

/** 查询一节课的小结 */
async function sessionSummary(session) {
  const win = windowOf(session);
  const [students, lesson, helpRequests] = await Promise.all([
    roster.findRoster(session.class, { select: 'name username seatNumber', sort: { username: 1 } }),
    session.lesson ? Lesson.findById(session.lesson).select('title activities').lean() : null,
    HelpRequest.find({ class: session.class, createdAt: { $gte: win.start, $lte: win.end } })
      .select('createdAt status skills point').lean()
  ]);
  const studentIds = students.map(s => s._id);
  const [progress, achievements] = await Promise.all([
    lesson ? lessonProgress(lesson, studentIds) : {},
    studentIds.length
      ? Achievement.find({ studentId: { $in: studentIds }, 'pointTransactions.timestamp': { $gte: win.start, $lte: win.end } })
        .select('studentId pointTransactions').lean()
      : []
  ]);
  return buildSummary({ session, lesson, students, progress, helpRequests, achievements });
}

module.exports = { buildSummary, sessionSummary, windowOf };
