// 课堂随机抽问：从今天在线的学生里随机抽一人。

export const studentKey = (student) => String(student?._id ?? student?.id ?? '');

// 今天在线、可被抽到的学生
export const onlineStudents = (students) =>
  (Array.isArray(students) ? students : []).filter(s => s && s.isOnlineToday && studentKey(s));

// 从在线且未被抽过的学生里随机抽一人；全部抽过（或无人在线）时返回 null
export function pickRandom(students, pickedIds = [], rng = Math.random) {
  const picked = new Set((pickedIds || []).map(String));
  const pool = onlineStudents(students).filter(s => !picked.has(studentKey(s)));
  if (pool.length === 0) return null;
  const r = Number(rng());
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)));
  return pool[idx];
}
