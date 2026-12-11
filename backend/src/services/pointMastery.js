/**
 * 评分点掌握情况：考试系统每次评分后更新，教师按试卷查看全班，学生只看自己已掌握的
 */
const PointMastery = require('../models/PointMastery');

const str = v => (v == null ? '' : String(v && v._id ? v._id : v));

/** 记录一次评分：得分的评分点记为已掌握（之后没得分也不取消），没得分的累计次数 */
async function recordAttempt({ classId, student, paper, passed = [], lost = [], at = new Date() }) {
  const title = String(paper || '').trim();
  if (!classId || !student || !title) return;
  const key = point => ({ class: classId, student, paper: title, point });
  const ops = [];
  for (const point of passed) {
    ops.push({ updateOne: { filter: { ...key(point), passed: false }, update: { $set: { passed: true, passedAt: at, lastAt: at } } } });
    ops.push({ updateOne: { filter: key(point), update: { $set: { lastAt: at }, $setOnInsert: { passed: true, passedAt: at } }, upsert: true } });
  }
  for (const point of lost) {
    if (passed.includes(point)) continue;
    ops.push({ updateOne: { filter: key(point), update: { $set: { lastAt: at }, $inc: { lostCount: 1 }, $setOnInsert: { passed: false } }, upsert: true } });
  }
  if (!ops.length) return;
  try {
    await PointMastery.bulkWrite(ops, { ordered: true });
  } catch (error) {
    // 两次评分同时写入同一评分点（唯一索引冲突）：再写一次就是更新
    if (error.code !== 11000) throw error;
    await PointMastery.bulkWrite(ops, { ordered: false }).catch(() => {});
  }
}

/**
 * 全班某张试卷的掌握情况
 * @param {Array} rows PointMastery
 * @param {Map} roster studentId -> { name, seat }
 * @param {Array} asked 求助记录 [{ student, tag }]
 */
function summarize(rows = [], roster = new Map(), asked = []) {
  const points = new Map();   // point -> { passed, tried, lost }
  const byStudent = new Map(); // id -> { passed: [], lost: [] }
  for (const r of rows) {
    const id = str(r.student);
    if (!points.has(r.point)) points.set(r.point, { point: r.point, passed: 0, tried: 0, lostCount: 0 });
    const p = points.get(r.point);
    p.tried += 1;
    p.lostCount += r.lostCount || 0;
    if (r.passed) p.passed += 1;
    if (!byStudent.has(id)) byStudent.set(id, { passed: [], lost: [] });
    byStudent.get(id)[r.passed ? 'passed' : 'lost'].push(r.point);
  }
  const askedBy = new Map();
  for (const r of asked) {
    if (!r.tag) continue;
    const id = str(r.student);
    if (!askedBy.has(id)) askedBy.set(id, new Map());
    const m = askedBy.get(id);
    m.set(r.tag, (m.get(r.tag) || 0) + 1);
  }
  const pointList = [...points.values()]
    .map(p => ({ ...p, rate: p.tried ? Math.round((p.passed / p.tried) * 100) : 0 }))
    .sort((a, b) => a.rate - b.rate || b.lostCount - a.lostCount || a.point.localeCompare(b.point));
  const students = [...roster.entries()].map(([id, s]) => {
    const m = byStudent.get(id) || { passed: [], lost: [] };
    const tags = [...(askedBy.get(id) || new Map()).entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([tag, count]) => ({ tag, count }));
    return { id, name: s.name || '', seat: s.seat || '', passed: m.passed, lost: m.lost, asked: tags };
  });
  return { points: pointList, students };
}

module.exports = { recordAttempt, summarize };
