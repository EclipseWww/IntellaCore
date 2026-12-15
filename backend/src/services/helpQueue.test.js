const test = require('node:test');
const assert = require('node:assert/strict');
const q = require('./helpQueue');

test('settings fall back to defaults and are clamped to safe ranges', () => {
  assert.deepEqual(q.normalizeSettings(), { ...q.DEFAULT_SETTINGS });
  assert.equal(q.DEFAULT_SETTINGS.points, 50);
  assert.equal(q.DEFAULT_SETTINGS.enabled, false, 'each class turns the feature on itself');
  assert.equal(q.normalizeSettings({ enabled: true }).enabled, true);
  const s = q.normalizeSettings({ enabled: false, points: 9999, radius: -3, offerSeconds: 2, maxMultiplier: 1.55, peerEnabled: 'yes' });
  assert.equal(s.enabled, false);
  assert.equal(s.peerEnabled, true);
  assert.equal(s.points, 500);
  assert.equal(s.radius, 0);
  assert.equal(s.offerSeconds, 5);
  assert.equal(s.maxMultiplier, 1.6);
  assert.equal(q.normalizeSettings({ points: 'abc' }).points, 50);
  assert.equal(q.DEFAULT_SETTINGS.maxRequests, 3);
});

test('seat distance is the straight-line distance; missing seats are infinitely far', () => {
  assert.equal(q.seatDistance('A1', 'A1'), 0);
  assert.equal(q.seatDistance('A1', 'B1'), 1);
  assert.equal(q.seatDistance('A1', 'B2'), Math.SQRT2);
  assert.equal(q.seatDistance('A1', 'C1'), 2);
  assert.ok(q.seatDistance('A1', 'C2') > 2, 'two back, one across: outside radius 2');
  assert.ok(q.seatDistance('A1', 'C3') > 2);
  assert.equal(q.seatDistance('b3', 'B5'), 2);
  assert.equal(q.seatDistance('', 'B5'), Infinity);
  assert.equal(q.seatDistance('A1', null), Infinity);
});

test('helpers who finished the activity nearby come first, nearest first', () => {
  const candidates = [
    { id: 'far-done', seat: 'E1', done: true, grade: 'A+' },
    { id: 'near-done', seat: 'B2', done: true },
    { id: 'next-done', seat: 'A2', done: true },
    { id: 'near-a', seat: 'A1', done: false, grade: 'A' }
  ];
  const ranked = q.rankHelpers({ seat: 'B1', candidates, radius: 2 });
  assert.deepEqual(ranked.map(c => c.id), ['near-done', 'next-done'], 'B2 is next to B1, A2 is diagonal');
  assert.ok(ranked.every(c => c.basis === 'done'));
});

test('radius 2 covers the diagonal neighbour but not the seat two rows back and one across', () => {
  const candidates = [
    { id: 'diag', seat: 'B2', done: true },
    { id: 'two-back', seat: 'C1', done: true },
    { id: 'two-back-diag', seat: 'C2', done: true },
    { id: 'far-diag', seat: 'C3', done: true }
  ];
  assert.deepEqual(q.rankHelpers({ seat: 'A1', candidates, radius: 2 }).map(c => c.id), ['diag', 'two-back']);
  assert.deepEqual(q.rankHelpers({ seat: 'A1', candidates, radius: 1 }).map(c => c.id), []);
});

test('with nobody nearby finished, nearby A+ and A students are matched (finished first, then nearest)', () => {
  const candidates = [
    { id: 'far-done', seat: 'F1', done: true, grade: 'B' },
    { id: 'a-near', seat: 'C1', done: false, grade: 'A' },
    { id: 'aplus-far-done', seat: 'F4', done: true, grade: 'A+' },
    { id: 'b-near', seat: 'A1', done: false, grade: 'B+' },
    { id: 'a-noseat', seat: '', done: false, grade: 'A+' },
    { id: 'aplus-next', seat: 'B1', done: false, grade: 'A+' }
  ];
  const ranked = q.rankHelpers({ seat: 'A1', candidates, radius: 2 });
  assert.deepEqual(ranked.map(c => c.id), ['aplus-next', 'a-near'], 'outside the radius or without a seat: not matched');
  const notDone = [{ id: 'a-far', seat: 'H8', grade: 'A' }, { id: 'a-noseat', seat: '', grade: 'A+' }];
  assert.deepEqual(q.rankHelpers({ seat: 'A1', candidates: notDone, radius: 0 }).map(c => c.id), ['a-far', 'a-noseat'], 'radius 0: any distance');
  assert.ok(ranked.every(c => c.basis === 'grade'));
  assert.deepEqual(q.rankHelpers({ seat: 'A1', candidates: [{ id: 'x', seat: 'B1', done: false, grade: 'C' }] }), []);
});

test('radius 0 means any distance counts as nearby', () => {
  const ranked = q.rankHelpers({ seat: 'A1', candidates: [{ id: 'far', seat: 'H8', done: true }], radius: 0 });
  assert.deepEqual(ranked.map(c => [c.id, c.basis]), [['far', 'done']]);
});

test('dynamic points grow with declines, waiting time and demand, capped and rounded to 5', () => {
  assert.equal(q.rewardPoints({ base: 50 }), 50);
  assert.equal(q.rewardPoints({ base: 50, attempts: 2 }), 60);
  assert.equal(q.rewardPoints({ base: 50, waitedMs: 3 * 60000 + 5000 }), 65);
  assert.equal(q.rewardPoints({ base: 50, waiting: 5, available: 2 }), 60);
  assert.equal(q.rewardPoints({ base: 50, attempts: 20, waitedMs: 600000, waiting: 9, available: 1, maxMultiplier: 2 }), 100);
  assert.equal(q.rewardPoints({ base: 0, attempts: 3 }), 0);
  assert.equal(q.rewardPoints({ base: 50, attempts: 20, maxMultiplier: 1 }), 50);
});

test('rewards need the requester to submit after raising the hand; untracked activities never pay', () => {
  assert.equal(q.settleReward({ tracked: false, submittedAfter: true, ended: false }).state, 'void');
  assert.equal(q.settleReward({ tracked: true, submittedAfter: true, ended: false }).state, 'awarded');
  assert.equal(q.settleReward({ tracked: true, submittedAfter: false, ended: false }).state, 'pending');
  const ended = q.settleReward({ tracked: true, submittedAfter: false, ended: true });
  assert.equal(ended.state, 'void');
  assert.ok(ended.reason);

  const raised = new Date('2026-12-11T09:00:00Z');
  assert.equal(q.submittedAfter({ done: true, at: '2026-12-11T09:05:00Z' }, raised), true);
  assert.equal(q.submittedAfter({ done: true, at: '2026-12-11T08:55:00Z' }, raised), false, 'finished before asking: no points');
  assert.equal(q.submittedAfter({ done: false, at: '2026-12-11T09:05:00Z' }, raised), false, 'only a draft');
  assert.equal(q.submittedAfter(undefined, raised), false);
});

test('only activities that need submitting and whose type the teacher picked allow raising a hand', () => {
  const all = q.HELP_TYPES;
  assert.equal(q.helpAllowed({ type: 'reading' }, all), false);
  assert.equal(q.helpAllowed({ type: 'video' }, all), false);
  assert.equal(q.helpAllowed({ type: 'reading', requireSubmission: true }, all), false, 'reading is never offered');
  assert.equal(q.helpAllowed({ type: 'practice', requireSubmission: true }, all), true);
  assert.equal(q.helpAllowed({ type: 'practice' }, all), false, 'practice without submission is not tracked');
  for (const type of ['python', 'spreadsheet', 'flowchart', 'fillblank', 'html']) assert.equal(q.helpAllowed({ type }, all), true, type);
  assert.equal(q.helpAllowed({ type: 'quiz', quizSettings: {} }, all), false);
  assert.equal(q.helpAllowed({ type: 'quiz', quizSettings: { allowMultipleAttempts: true, maxAttempts: 1 } }, all), false);
  assert.equal(q.helpAllowed({ type: 'quiz', quizSettings: { allowMultipleAttempts: true, maxAttempts: 3 } }, all), true);
  assert.equal(q.helpAllowed({ type: 'typing', typingSettings: { allowOnce: false } }, all), false, 'typing is never offered');
  assert.equal(q.helpAllowed(null, all), false);
  // 默认只有练习、Python 和考试系统练习
  assert.deepEqual(q.normalizeSettings().types, ['practice', 'python', 'examsys']);
  assert.equal(q.helpAllowed({ type: 'practice', requireSubmission: true }), true);
  assert.equal(q.helpAllowed({ type: 'python' }), true);
  assert.equal(q.helpAllowed({ type: 'spreadsheet' }), false);
  assert.deepEqual(q.normalizeSettings({ types: ['spreadsheet', 'typing', 'quiz'] }).types, ['spreadsheet', 'quiz'], 'unknown types dropped');
  assert.deepEqual(q.normalizeSettings({ types: [] }).types, []);
  assert.equal(q.peerAllowed({ type: 'quiz' }), false, 'quizzes go to the teacher only');
  assert.equal(q.peerAllowed({ type: 'python' }), true);
});

test('exam system settings: pass line and failed scoring point as tag', () => {
  assert.equal(q.normalizeSettings().examPass, 80);
  assert.equal(q.normalizeSettings({ examPass: 0 }).examPass, 1);
  assert.equal(q.normalizeSettings({ examPass: 150 }).examPass, 100);
  assert.equal(q.tagFor('不会弄', [], '条件格式：成绩低于60分标红'), '条件格式：成绩低于60分标红');
  assert.equal(q.tagFor('自动填充拖不出来', [], '条件格式'), '自动填充', 'keyword from the student text wins');
  assert.equal(q.settleReward({ tracked: true, submittedAfter: false, ended: true, voidReason: '分数没有提高' }).reason, '分数没有提高');
});

test('requests that never called anyone do not use up the per-lesson limit', () => {
  assert.equal(q.normalizeSettings().maxRequests, 3);
  assert.equal(q.normalizeSettings({ maxRequests: 0 }).maxRequests, 0);
  assert.equal(q.normalizeSettings({ maxRequests: 99 }).maxRequests, 20);
  assert.equal(q.countsTowardLimit({ status: 'open', offers: [] }), true);
  assert.equal(q.countsTowardLimit({ status: 'cancelled', closedBy: 'student', offers: [] }), false);
  assert.equal(q.countsTowardLimit({ status: 'resolved', closedBy: 'student', offers: [] }), false);
  assert.equal(q.countsTowardLimit({ status: 'cancelled', closedBy: 'student', offers: [{ result: 'declined' }] }), true, 'someone was called');
  assert.equal(q.countsTowardLimit({ status: 'resolved', closedBy: 'student', offers: [], takenAt: new Date() }), true, 'teacher came');
  assert.equal(q.countsTowardLimit({ status: 'cancelled', closedBy: 'teacher', offers: [] }), true, 'cancelled by the teacher');
  assert.equal(q.countsTowardLimit({ status: 'resolved', closedBy: 'student', offers: [{ result: 'accepted' }], helper: 'x' }), true);
});

test('tags come from teacher-edited examples, then keywords, then the student\'s own words', () => {
  assert.equal(q.keywordTag('拖填充柄拖不出序列'), '自动填充');
  assert.equal(q.keywordTag('列宽怎么调'), '列宽行高');
  assert.equal(q.keywordTag('IndentationError 怎么办'), '缩进');
  assert.equal(q.keywordTag('出现 NameError'), '变量未定义');
  assert.equal(q.keywordTag('动画顺序不对'), '动画');
  assert.equal(q.keywordTag('我不会'), '');

  const examples = [{ text: '数据透视表做不出来', tag: '数据透视表' }];
  assert.equal(q.tagFor('数据透视表怎么做不出来啊', examples), '数据透视表');
  assert.equal(q.tagFor('数据透视表', examples), '数据透视表');
  assert.equal(q.tagFor('公式结果不对', examples), '公式函数');
  assert.equal(q.tagFor('我不会，老师！！这个怎么弄呀呀呀呀', []), '我不会老师这个怎么弄');
  for (const tag of q.PRESET_TAGS) assert.equal(q.keywordTag(tag), tag, `preset tag ${tag} should map to itself`);
});

test('similarity is 1 for the same words and low for unrelated ones', () => {
  assert.equal(q.similarity('自动填充', '自动填充'), 1);
  assert.ok(q.similarity('图表做不出来', '公式报错') < 0.2);
  assert.equal(q.similarity('', 'abc'), 0);
});

test('common problems group unresolved requests by activity and tag', () => {
  const r = (id, activityId, tag, status = 'open') => ({ _id: id, activityId, activityTitle: `活动${activityId}`, tag, status });
  const list = [
    r(1, 'a', '自动填充'), r(2, 'a', '自动填充', 'helping'), r(3, 'a', '自动填充', 'teacher'),
    r(4, 'b', '自动填充'), r(5, 'a', '图表'), r(6, 'a', '自动填充', 'resolved')
  ];
  const groups = q.clusters(list);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].ids, ['1', '2', '3']);
  assert.equal(groups[0].tag, '自动填充');
  assert.equal(q.clusters(list, 4).length, 0);
});

test('tag groups are per activity and tag, biggest first, with a few distinct sample texts', () => {
  const r = (activityId, tag, text) => ({ activityId, activityTitle: `活动${activityId}`, tag, text });
  const groups = q.tagGroups([
    r('a', '拖不出', '拖不出'), r('a', '自动填充', '填充柄在哪'), r('a', '自动填充', '填充柄在哪'),
    r('b', '缩进', '红字'), r('a', '自动填充', '序列拖不出来'), r('a', '', '?')
  ]);
  assert.deepEqual(groups.map(g => [g.activityId, g.tag, g.count]), [['a', '自动填充', 3], ['a', '拖不出', 1], ['a', '', 1], ['b', '缩进', 1]]);
  assert.deepEqual(groups[0].texts, ['填充柄在哪', '序列拖不出来']);
});

test('the AI prompt numbers every group and the reply is parsed leniently', () => {
  const groups = q.tagGroups([
    { activityId: 'a', activityTitle: '填充序列', tag: '拖不出', text: '拖不出' },
    { activityId: 'a', activityTitle: '填充序列', tag: '填充柄在哪', text: '填充柄在哪' },
    { activityId: 'b', activityTitle: 'Python', tag: '红字', text: '红字' }
  ]);
  const [system, user] = q.tidyMessages(groups);
  assert.equal(system.role, 'system');
  assert.match(user.content, /活动：填充序列\n1\. .*\n2\. /);
  assert.match(user.content, /活动：Python\n3\. /);

  assert.deepEqual(q.parseTidy('```json\n{"1":"自动填充","2":"自动填充！","3":"缩进错误"}\n```', groups), ['自动填充', '自动填充', '缩进错误']);
  assert.deepEqual(q.parseTidy('好的：{"tags":{"2":"自动填充"}}', groups), ['', '自动填充', '']);
  assert.deepEqual(q.parseTidy('无法处理', groups), ['', '', '']);
});

test('queueOrder: long waits first, then students helped fewer times, then first come', () => {
  const now = new Date('2026-12-11T10:10:00').getTime();
  const at = min => new Date(now - min * 60e3);
  const list = [
    { _id: 'a', student: 'sa', createdAt: at(2) },   // 被帮过 2 次
    { _id: 'b', student: 'sb', createdAt: at(1) },   // 首次
    { _id: 'c', student: 'sc', createdAt: at(4) },   // 等了 4 分钟，被帮过 3 次
    { _id: 'd', student: 'sd', createdAt: at(0.5) }  // 首次，最晚
  ];
  const helped = new Map([['sa', 2], ['sc', 3]]);
  assert.deepEqual(q.queueOrder(list, helped, now).map(r => r._id), ['c', 'b', 'd', 'a']);
  assert.deepEqual(q.queueOrder(list, new Map(), now).map(r => r._id), ['c', 'a', 'b', 'd']);
});

test('wasHelped counts resolved requests handled by a classmate or the teacher', () => {
  assert.equal(q.wasHelped({ status: 'resolved', helper: 'x' }), true);
  assert.equal(q.wasHelped({ status: 'resolved', takenAt: new Date() }), true);
  assert.equal(q.wasHelped({ status: 'resolved', closedBy: 'teacher' }), true);
  assert.equal(q.wasHelped({ status: 'resolved', closedBy: 'student' }), false, 'solved it alone');
  assert.equal(q.wasHelped({ status: 'cancelled', closedBy: 'teacher', takenAt: new Date() }), false);
  assert.equal(q.wasHelped({ status: 'helping', helper: 'x' }), false);
});

test('rankHelpers prefers a nearby classmate who passed the same scoring point', () => {
  const candidates = [
    { id: '1', seat: 'A2', done: true },
    { id: '2', seat: 'A4', done: false, match: true },
    { id: '3', seat: 'H8', done: true, match: true }
  ];
  const ranked = q.rankHelpers({ seat: 'A1', candidates, radius: 3 });
  assert.deepEqual(ranked.map(c => [c.id, c.basis]), [['2', 'point'], ['1', 'done']]);
});

test('rankHelpers tiers: done in this activity (nearby) > A+/A grade > mastered the skill elsewhere (last resort)', () => {
  const mastered = { id: 'm', seat: 'A2', mastered: true };
  const graded = { id: 'g', seat: 'C1', grade: 'A' };
  const doneNear = { id: 'd', seat: 'A3', done: true };
  const pick = cands => q.rankHelpers({ seat: 'A1', candidates: cands, radius: 2 }).map(c => [c.id, c.basis]);
  assert.deepEqual(pick([mastered, graded, doneNear]), [['d', 'done']]);
  assert.deepEqual(pick([mastered, graded]), [['g', 'grade']], 'A/A+ before students who only mastered it elsewhere');
  assert.deepEqual(pick([{ id: 'm2', seat: 'B2', mastered: true }, mastered, { id: 'far', seat: 'H8', mastered: true, grade: 'A+' }, { id: 'x', seat: 'A2' }]), [['m', 'skill'], ['m2', 'skill']], 'last resort: within the radius, nearest first');
  assert.deepEqual(pick([{ id: 'x', seat: 'A2' }]), []);
});

test('lessonReward: submit after raising; when there was a score before, the new score must be higher', () => {
  const q = require('./helpQueue');
  const createdAt = new Date('2026-12-11T09:00:00Z');
  const after = score => ({ done: true, at: '2026-12-11T09:05:00Z', score });
  const run = (entry, scoreAt, ended = false) => q.lessonReward({ tracked: true, entry, createdAt, scoreAt, ended });
  assert.equal(run(after(6), null).state, 'awarded', 'no score before: submitting is enough');
  assert.equal(run(after(null), null).state, 'awarded', 'no score before, waiting for grading: submitting is enough');
  assert.equal(run(after(8), 6).state, 'awarded');
  assert.equal(run(after(6), 6).state, 'pending', 'same score: can still resubmit');
  const same = run(after(6), 6, true);
  assert.deepEqual([same.state, same.reason], ['void', '对方举手后分数没有提高']);
  assert.equal(run(after(null), 6).state, 'pending', 'new submission not graded yet: wait');
  assert.equal(run(after(null), 6, true).state, 'awarded', 'still not graded at the deadline: count the submission');
  const none = run({ done: true, at: '2026-12-11T08:50:00Z', score: 9 }, 6, true);
  assert.deepEqual([none.state, none.reason], ['void', '对方举手后没有提交']);
  assert.equal(q.lessonReward({ tracked: false, entry: after(9), createdAt, scoreAt: null, ended: false }).state, 'void');
});

test('cancelState: first cancel is free, then a reminder; from the second cancel on the wait grows 1, 2, 5, 10 minutes', () => {
  const now = new Date('2026-12-11T09:10:00Z').getTime();
  const ago = s => new Date(now - s * 1000);
  assert.deepEqual(q.cancelState({ count: 0, now }), { cancels: 0, cooldownMs: 0, notice: '', banned: false, nextMinutes: 0 });
  const once = q.cancelState({ count: 1, lastAt: ago(5), now });
  assert.equal(once.cooldownMs, 0, 'first cancel: may raise again right away');
  assert.equal(once.nextMinutes, 1);
  assert.ok(once.notice.includes('要等 1 分钟'), 'but is reminded');
  assert.equal(q.cancelState({ count: 2, lastAt: ago(20), now }).cooldownMs, 40000);
  const third = q.cancelState({ count: 3, lastAt: ago(61), now });
  assert.deepEqual([third.cooldownMs, third.nextMinutes], [59000, 5], 'third cancel waits 2 minutes');
  assert.ok(third.notice.includes('要等 5 分钟'));
  assert.equal(q.cancelState({ count: 4, lastAt: ago(60), now }).cooldownMs, 240000);
  assert.equal(q.cancelState({ count: 9, lastAt: ago(60), now }).cooldownMs, 540000, 'stays at 10 minutes');
  assert.equal(q.cancelState({ count: 9, lastAt: ago(601), now }).cooldownMs, 0, 'cooldown over');
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(q.cooldownMinutes), [0, 1, 2, 5, 10, 10]);
  assert.equal(q.cooldownText(40000), '刚撤销过求助，先回顾一下题目、自己再试一试，40 秒后可以再举手');
  assert.equal(q.cooldownText(1), '刚撤销过求助，先回顾一下题目、自己再试一试，1 秒后可以再举手');
  assert.equal(q.cooldownText(240000), '刚撤销过求助，先回顾一下题目、自己再试一试，4 分钟后可以再举手');
});

test('cancelState: teacher ban blocks raising until it ends, and says so', () => {
  const now = new Date('2026-12-11T09:10:00Z').getTime();
  const later = s => new Date(now + s * 1000);
  const banned = q.cancelState({ count: 0, bannedUntil: later(150), now });
  assert.deepEqual([banned.cooldownMs, banned.banned], [150000, true]);
  assert.equal(q.blockedText(banned), '老师暂停了你的举手，3 分钟后可以再举手');
  assert.equal(q.cancelState({ count: 0, bannedUntil: later(-1), now }).banned, false, 'ban over');
  const both = q.cancelState({ count: 2, lastAt: new Date(now - 10000), bannedUntil: later(20), now });
  assert.deepEqual([both.cooldownMs, both.banned], [50000, false], 'longer cancel cooldown wins');
  assert.equal(q.blockedText(both), q.cooldownText(50000));
});

test('banMinutes: whole minutes from 1 to 45, anything else means no ban', () => {
  assert.equal(q.banMinutes(5), 5);
  assert.equal(q.banMinutes('10'), 10);
  assert.equal(q.banMinutes(2.6), 3);
  assert.equal(q.banMinutes(999), 45);
  for (const v of [undefined, null, 0, -3, 'abc']) assert.equal(q.banMinutes(v), 0);
});

test('autoBanMinutes: from the third teacher cancel in a lesson, ban for 10 minutes', () => {
  assert.deepEqual([1, 2, 3, 4].map(q.autoBanMinutes), [0, 0, 10, 10]);
});
