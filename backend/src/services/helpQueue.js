/**
 * 课堂举手求助：派单、积分、标签的纯函数（不访问数据库，便于测试）
 */
const { sourceOf } = require('./lessonProgress');

const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,       // 本班开启举手（上课页工具栏的开关，默认关闭）
  peerEnabled: true,    // 派给同学
  points: 50,           // 基础积分
  radius: 2,            // 已完成的同学：座位直线距离上限（0 = 不限）
  offerSeconds: 15,     // 每次派单等待接受的秒数
  maxMultiplier: 2,     // 动态积分最高倍数
  maxRequests: 3,       // 每节课每人最多举手几次（0 = 不限）
  examPass: 80,         // 考试系统练习：得分率达到多少（%）算完成，可以帮别人
  types: ['practice', 'python', 'examsys'] // 哪些活动显示举手按钮
});

/** 可以选择显示举手按钮的活动类型（阅读、视频、讨论、打字没有对错或是考核，不列出） */
const HELP_TYPES = ['practice', 'python', 'spreadsheet', 'flowchart', 'html', 'fillblank', 'quiz', 'examsys'];

const LIMITS = {
  points: [0, 500],
  radius: [0, 20],
  offerSeconds: [5, 60],
  maxMultiplier: [1, 5],
  maxRequests: [0, 20],
  examPass: [1, 100]
};

const clamp = (v, [min, max]) => Math.min(max, Math.max(min, v));

/** 班级的求助设置（缺省值补齐，数值限制在合理范围） */
function normalizeSettings(raw = {}) {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.enabled === 'boolean') s.enabled = raw.enabled;
  if (typeof raw.peerEnabled === 'boolean') s.peerEnabled = raw.peerEnabled;
  if (Array.isArray(raw.types)) s.types = HELP_TYPES.filter(t => raw.types.includes(t));
  for (const key of Object.keys(LIMITS)) {
    const n = Number(raw[key]);
    if (raw[key] !== undefined && raw[key] !== null && Number.isFinite(n)) {
      s[key] = clamp(key === 'maxMultiplier' ? Math.round(n * 10) / 10 : Math.round(n), LIMITS[key]);
    }
  }
  return s;
}

// ===== 座位 =====
const SEAT_RE = /^([A-Z])([0-9]+)$/;
function parseSeat(label) {
  const m = SEAT_RE.exec(String(label || '').toUpperCase());
  return m ? { col: m[1].charCodeAt(0) - 65, row: Number(m[2]) - 1 } : null;
}

/** 两个座位之间的直线距离（相邻 1，斜对角约 1.4，半径 2 包含斜对角但不含斜后方隔一个）；没有座位时为 Infinity */
function seatDistance(a, b) {
  const p = parseSeat(a);
  const q = parseSeat(b);
  if (!p || !q) return Infinity;
  return Math.hypot(p.row - q.row, p.col - q.col);
}

const GOOD_GRADES = new Set(['A+', 'A']);

/**
 * 给求助者挑选帮忙的同学，按优先顺序返回（前一档有人就不看后一档；每一档都只找座位在 radius 以内的，0 为不限）
 * 1. 在这个活动里已经做到了的同学：已完成这个活动，
 *    或（考试系统练习）在这次练习里做对了求助选的评分点 / 知识点；做对了所选知识点的优先，其次近的优先
 * 2. 平日成绩 A+、A 的同学：已完成的、近的优先
 * 3. 最后的备选：在考试系统练习记录里掌握了求助选的知识点的同学（近的优先）。
 *    掌握的同学到后期会很多，但不一定认真做了当前的练习，所以放最后
 *
 * @param {object} p
 * @param {string} p.seat 求助者座位
 * @param {Array} p.candidates [{ id, name, seat, done, match, mastered, grade }] 在线、空闲的同学（不含求助者）；
 *   match=在本活动里做对了求助选的评分点 / 知识点；mastered=考试系统练习记录里掌握了求助选的知识点
 * @param {number} p.radius
 * @returns {Array} [{ ...candidate, basis, distance }]
 */
function rankHelpers({ seat, candidates = [], radius = DEFAULT_SETTINGS.radius }) {
  const withDistance = candidates.map(c => ({ ...c, distance: seatDistance(seat, c.seat) }));
  const near = c => radius === 0 || c.distance <= radius;
  const byDistance = (a, b) => a.distance - b.distance || String(a.seat || '').localeCompare(String(b.seat || ''));

  const done = withDistance
    .filter(c => (c.done || c.match) && near(c))
    .sort((a, b) => (Number(!!b.match) - Number(!!a.match)) || byDistance(a, b))
    .map(c => ({ ...c, basis: c.match ? 'point' : 'done' }));
  if (done.length) return done;
  const graded = withDistance
    .filter(c => GOOD_GRADES.has(c.grade) && near(c))
    .sort((a, b) => (Number(!!b.done) - Number(!!a.done)) || byDistance(a, b))
    .map(c => ({ ...c, basis: 'grade' }));
  if (graded.length) return graded;
  return withDistance
    .filter(c => c.mastered && near(c))
    .sort(byDistance)
    .map(c => ({ ...c, basis: 'skill' }));
}

/**
 * 动态积分（类似打车加价）：
 *   每被拒绝或超时一次 +10%，每多等 1 分钟 +10%，
 *   等待的人比空闲的同学多时 +20%；最高为基础积分的 maxMultiplier 倍，按 5 分取整
 */
function rewardPoints({ base = DEFAULT_SETTINGS.points, attempts = 0, waitedMs = 0, waiting = 1, available = 1, maxMultiplier = DEFAULT_SETTINGS.maxMultiplier }) {
  if (!(base > 0)) return 0;
  let m = 1 + 0.1 * Math.max(0, attempts) + 0.1 * Math.floor(Math.max(0, waitedMs) / 60000);
  if (waiting > available) m += 0.2;
  m = Math.min(m, Math.max(1, maxMultiplier));
  return Math.max(5, Math.round((base * m) / 5) * 5);
}

/**
 * 积分结算：返回 { state, reason }
 * 求助者必须在举手之后提交（或重新提交）这个活动，才发给帮忙的同学；
 * 先做完再举手、或一直不提交的都不发，防止好朋友之间刷分
 * @param {object} p
 * @param {boolean} p.tracked 活动需要学生提交（有完成记录）
 * @param {boolean} p.submittedAfter 求助者在举手之后提交了这个活动
 * @param {boolean} p.ended 已下课（或超过结算期限）
 */
function settleReward({ tracked, submittedAfter, ended, voidReason = '对方举手后没有提交' }) {
  if (!tracked) return { state: 'void', reason: '这个活动不计积分' };
  if (submittedAfter) return { state: 'awarded', reason: '' };
  if (ended) return { state: 'void', reason: voidReason };
  return { state: 'pending', reason: '' };
}

/** 完成记录是在举手之后提交的（lessonProgress 的一项：{ done, at }） */
function submittedAfter(entry, createdAt) {
  if (!entry || !entry.done || !entry.at || !createdAt) return false;
  return new Date(entry.at).getTime() > new Date(createdAt).getTime();
}

/**
 * 课时活动的积分结算：求助者举手之后提交了，而且分数比举手时高
 *   举手前没有得分（没交过或没评分）：举手后提交就算
 *   举手前有得分：举手后的得分要更高；新提交还没评分时等评分，到结算期限还没评分就算
 * @param {object} p
 * @param {boolean} p.tracked 活动需要学生提交（有完成记录）
 * @param {object} p.entry 求助者现在的完成记录（lessonProgress 的一项：{ done, at, score }）
 * @param {Date} p.createdAt 举手时间
 * @param {number|null} p.scoreAt 举手时的得分（没有时为 null）
 * @param {boolean} p.ended 已下课（或超过结算期限）
 */
function lessonReward({ tracked, entry, createdAt, scoreAt = null, ended }) {
  const after = submittedAfter(entry, createdAt);
  if (!after) return settleReward({ tracked, submittedAfter: false, ended });
  if (scoreAt == null) return settleReward({ tracked, submittedAfter: true, ended });
  const score = entry.score == null ? null : Number(entry.score);
  if (score == null) return settleReward({ tracked, submittedAfter: ended, ended });
  return settleReward({ tracked, submittedAfter: score > Number(scoreAt), ended, voidReason: '对方举手后分数没有提高' });
}

// ===== 撤销求助的冷却 =====
// 本节课第一次撤销不受限（可能是点错、写错）；之后再举手时提醒；第二次起撤销后要等一会儿才能举手，越撤越久：1、2、5、10 分钟
// 还没人来就自己点“已解决”也算撤销（否则举手后马上点“已解决”就能绕过冷却）
// 老师取消时可以禁用举手几分钟（乱发求助）；本节课被老师取消到第 3 次起自动禁用 10 分钟
const FREE_CANCELS = 1;
const COOLDOWN_MINUTES = [1, 2, 5, 10];
const MAX_BAN_MINUTES = 45;
const AUTO_BAN_AFTER = 3;
const AUTO_BAN_MINUTES = 10;
/** 本节课第 count 次撤销后要等几分钟（第一次不用等） */
const cooldownMinutes = count => (count > FREE_CANCELS ? COOLDOWN_MINUTES[Math.min(count - FREE_CANCELS, COOLDOWN_MINUTES.length) - 1] : 0);
const waitText = ms => (ms >= 60e3 ? `${Math.ceil(ms / 60e3)} 分钟` : `${Math.ceil(ms / 1000)} 秒`);
const raiseNotice = minutes => `老师和同学会按顺序来帮你，请耐心等待；再撤销的话，要等 ${minutes} 分钟才能再举手`;
const cooldownText = ms => `刚撤销过求助，先回顾一下题目、自己再试一试，${waitText(ms)}后可以再举手`;
const banText = ms => `老师暂停了你的举手，${Math.ceil(ms / 60e3)} 分钟后可以再举手`;
/** 不能举手时的提示：{ banned, cooldownMs } */
const blockedText = state => (state.banned ? banText(state.cooldownMs) : cooldownText(state.cooldownMs));

/** 老师禁用的分钟数：1-45 的整数，其他值为 0（不禁用） */
function banMinutes(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_BAN_MINUTES) : 0;
}

/** 老师取消时自动禁用几分钟：本节课被老师取消（含这一次）到第 3 次起禁用 10 分钟 */
const autoBanMinutes = teacherCancels => (teacherCancels >= AUTO_BAN_AFTER ? AUTO_BAN_MINUTES : 0);

/**
 * 学生本节课撤销求助的情况
 * @param {number} count 本节课自己撤销了几次
 * @param {Date} lastAt 最近一次撤销的时间
 * @param {Date} bannedUntil 老师禁用举手到什么时候
 * @returns {{ cancels, cooldownMs, notice, banned, nextMinutes }} cooldownMs>0 时不能举手；banned 为老师禁用；
 *   notice 为再举手时的提醒；nextMinutes 为再撤销一次要等几分钟（0 = 不用等）
 */
function cancelState({ count = 0, lastAt = null, bannedUntil = null, now = Date.now() } = {}) {
  const wait = cooldownMinutes(count);
  const cooldown = wait && lastAt ? Math.max(0, new Date(lastAt).getTime() + wait * 60e3 - now) : 0;
  const ban = bannedUntil ? Math.max(0, new Date(bannedUntil).getTime() - now) : 0;
  const banned = ban > 0 && ban >= cooldown;
  const nextMinutes = cooldownMinutes(count + 1);
  return { cancels: count, cooldownMs: Math.max(cooldown, ban), notice: count >= FREE_CANCELS ? raiseNotice(nextMinutes) : '', banned, nextMinutes };
}

/** 帮忙的同学点“帮好了”后，求助者这么久没确认就按解决处理 */
const AUTO_CONFIRM_MS = 2 * 60 * 1000;

// ===== 哪些活动可以举手 =====
const isQuizRepeatable = activity => {
  const s = (activity && activity.quizSettings) || {};
  return !!s.allowMultipleAttempts && Number(s.maxAttempts || 1) > 1;
};

/**
 * 活动能不能举手：阅读、视频等不需要提交的不能；只能提交一次的测验、打字考核也不能
 * （与前端 lessonHelpers.canRaiseHelp 一致）
 */
function helpAllowed(activity, types = DEFAULT_SETTINGS.types) {
  if (!activity || !sourceOf(activity)) return false;
  if (activity.type === 'examsys') return false; // 考试系统练习在考试系统里举手
  if (!types.includes(activity.type)) return false;
  if (activity.type === 'quiz') return isQuizRepeatable(activity);
  if (activity.type === 'typing' && activity.typingSettings && activity.typingSettings.allowOnce) return false;
  return true;
}

/** 测验不派给同学（只能找老师） */
const peerAllowed = activity => !!activity && activity.type !== 'quiz';

/**
 * 这次举手算不算进“每节课最多举手几次”：
 * 自己取消或自己解决、而且没派给过同学、老师也没接手的不算（点错了、马上自己会了）
 */
function countsTowardLimit(r) {
  if (!r) return false;
  if (['open', 'helping', 'teacher'].includes(r.status)) return true;
  const involved = (r.offers && r.offers.length > 0) || !!r.offer || !!r.helper || !!r.takenAt;
  return involved || r.closedBy !== 'student';
}

// ===== 排队顺序 =====
const LONG_WAIT_MS = 3 * 60 * 1000;

/**
 * 求助的处理顺序（派单和老师列表共用）：
 *   1. 等了 3 分钟以上的，先来先办
 *   2. 本节课被帮过次数少的在前（第一次举手的同学不用排在常举手的同学后面）
 *   3. 先来先办
 * @param {Array} requests 进行中的求助
 * @param {Map} helped studentId -> 本节课已经得到帮助的次数
 */
function queueOrder(requests = [], helped = new Map(), now = Date.now()) {
  const t = r => new Date(r.createdAt).getTime();
  const long = r => now - t(r) >= LONG_WAIT_MS;
  const count = r => helped.get(String(r.student && r.student._id ? r.student._id : r.student)) || 0;
  return [...requests].sort((a, b) =>
    (long(b) - long(a)) || (long(a) ? 0 : count(a) - count(b)) || (t(a) - t(b)));
}

/** 已经得到帮助：同学帮好或老师处理完的 */
const wasHelped = r => r.status === 'resolved' && (!!r.helper || !!r.takenAt || r.closedBy === 'teacher');

// ===== 标签 =====
// 按顺序匹配，具体的在前、笼统的在后；关键词一律小写比较
const TAG_RULES = [
  ['自动填充', ['填充柄', '填充', '拖不出', '拖拽', '序列', '下拉']],
  ['列宽行高', ['列宽', '行高', '调宽', '太窄', '####', '显示不全']],
  ['绝对引用', ['$', '绝对引用', '相对引用', '锁定']],
  ['图表', ['图表', '柱形图', '折线图', '饼图', '坐标轴']],
  ['排序筛选', ['排序', '筛选']],
  ['公式函数', ['公式', '函数', 'sum', 'average', 'vlookup', 'countif', '求和', '平均', '=']],
  ['动画', ['动画', '动画窗格', '切换效果', '切换']],
  ['母版', ['母版', '版式']],
  ['超链接', ['超链接', '链接', '跳转', '动作按钮']],
  ['插入对象', ['插入', '图片', '艺术字', 'smartart', '文本框']],
  ['缩进', ['缩进', 'indentation', 'indent']],
  ['语法错误', ['syntaxerror', '语法', '冒号', '括号', '引号', '中文标点', '中文符号']],
  ['变量未定义', ['nameerror', '未定义', 'not defined']],
  ['类型错误', ['typeerror', 'valueerror', 'int(', '类型', '转换']],
  ['格式设置', ['边框', '合并', '居中', '字体', '字号', '颜色', '底纹', '对齐', '格式']],
  ['保存提交', ['保存', '提交', '上传', '下载', '文件']],
  ['报错', ['报错', '错误', 'error', '红字', '出错']],
  ['运行结果', ['运行', '没反应', '输出', 'print', '结果不对', '结果']],
  ['找不到功能', ['找不到', '在哪', '哪里', '没有这个']]
];

const PRESET_TAGS = new Set(TAG_RULES.map(([tag]) => tag));

const cleanText = text => String(text || '').replace(/\s+/g, ' ').trim();

/** 学生描述里的关键词对应的标签；没有匹配时返回 '' */
function keywordTag(text) {
  const lower = cleanText(text).toLowerCase();
  if (!lower) return '';
  for (const [tag, words] of TAG_RULES) {
    if (words.some(w => lower.includes(w))) return tag;
  }
  return '';
}

const bigrams = text => {
  const s = cleanText(text).toLowerCase().replace(/[\s\p{P}]/gu, '');
  const set = new Set();
  if (s.length === 1) set.add(s);
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
};

/** 两句话的字面相似度（相邻两字的 Jaccard，0~1） */
function similarity(a, b) {
  const x = bigrams(a);
  const y = bigrams(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const g of x) if (y.has(g)) inter++;
  return inter / (x.size + y.size - inter);
}

/** 没有可用标签时，用学生的原话（去掉标点，最多 10 个字）作标签 */
const fallbackTag = text => cleanText(text).replace(/[\p{P}\s]+/gu, '').slice(0, 10);

/**
 * 给学生的描述打标签：
 * 1. 和老师在这个活动里改过标签的描述相似（≥ 0.5）→ 用老师的标签
 * 2. 关键词 → 预设标签
 * 3. 原话
 * @param {string} text
 * @param {Array} examples [{ text, tag }] 老师改过标签的描述
 */
function tagFor(text, examples = [], hint = '') {
  let best = null;
  for (const ex of examples) {
    if (!ex || !ex.tag) continue;
    if (cleanText(ex.text) === cleanText(text) || cleanText(ex.tag) === cleanText(text)) return ex.tag;
    const score = similarity(text, ex.text);
    if (score >= 0.5 && (!best || score > best.score)) best = { tag: ex.tag, score };
  }
  if (best) return best.tag;
  // hint：考试系统评分时没得分的评分点（如“条件格式”），比学生的描述准
  return keywordTag(text) || (hint ? cleanText(hint).slice(0, 20) : '') || fallbackTag(text);
}

/**
 * 共性问题：同一活动、同一标签、还没解决的求助达到 min 人
 * @param {Array} requests [{ _id, activityId, activityTitle, tag, status }]
 */
function clusters(requests = [], min = 3) {
  const groups = new Map();
  for (const r of requests) {
    if (!r.tag || !['open', 'helping', 'teacher'].includes(r.status)) continue;
    const key = `${r.activityId}\u0000${r.tag}`;
    if (!groups.has(key)) groups.set(key, { activityId: r.activityId, activityTitle: r.activityTitle, tag: r.tag, ids: [] });
    groups.get(key).ids.push(String(r._id));
  }
  return [...groups.values()].filter(g => g.ids.length >= min).sort((a, b) => b.ids.length - a.ids.length);
}

// ===== 整理标签（老师手动点“AI 生成”时才调用大模型） =====
const MAX_TIDY_GROUPS = 60;

/**
 * 按活动、标签分组：[{ key, activityId, activityTitle, tag, count, texts }]，同一活动内人数多的在前
 * @param {Array} requests [{ activityId, activityTitle, tag, text }]
 */
function tagGroups(requests = []) {
  const groups = new Map();
  for (const r of requests) {
    const tag = r.tag || '';
    const key = `${r.activityId}\u0000${tag}`;
    if (!groups.has(key)) groups.set(key, { key, activityId: String(r.activityId), activityTitle: r.activityTitle || '', tag, count: 0, texts: [] });
    const g = groups.get(key);
    g.count++;
    const text = cleanText(r.text);
    if (text && g.texts.length < 5 && !g.texts.includes(text)) g.texts.push(text);
  }
  const order = [];
  for (const g of groups.values()) if (!order.includes(g.activityId)) order.push(g.activityId);
  return [...groups.values()].sort((a, b) => order.indexOf(a.activityId) - order.indexOf(b.activityId) || b.count - a.count);
}

/** 让大模型给每组起一个简短的标签，意思相同的组用同一个标签 */
function tidyMessages(groups) {
  const list = groups.slice(0, MAX_TIDY_GROUPS);
  const byActivity = new Map();
  list.forEach((g, i) => {
    if (!byActivity.has(g.activityId)) byActivity.set(g.activityId, { title: g.activityTitle, lines: [] });
    byActivity.get(g.activityId).lines.push(`${i + 1}. 现在的标签：${g.tag || '无'}；${g.count} 人；学生的描述：${g.texts.join(' / ')}`);
  });
  const body = [...byActivity.values()].map(a => `活动：${a.title || '未命名'}\n${a.lines.join('\n')}`).join('\n\n');
  return [
    {
      role: 'system',
      content: '你在帮初中信息科技老师整理课堂举手求助的标签。每组是学生描述自己卡在哪里。'
        + '为每组给出一个问题标签：2 到 8 个汉字，说出卡在什么操作或知识点（如“自动填充”“调整列宽”“缩进错误”“动画顺序”），不要标点、不要人名、不要评价。'
        + '同一活动中意思相同的组用完全相同的标签；现在的标签已经合适就保留。'
        + '只返回 JSON，例如 {"1":"自动填充","2":"调整列宽"}，不要其他文字。'
    },
    { role: 'user', content: body }
  ];
}

/** 解析大模型的回答：返回与 groups 等长的建议标签（无效的为 ''） */
function parseTidy(raw, groups) {
  const text = String(raw || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (e) {
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      try { data = JSON.parse(m[0]); } catch (err) { data = null; }
    }
  }
  if (data && typeof data === 'object' && data.tags && typeof data.tags === 'object') data = data.tags;
  return groups.map((g, i) => {
    const value = data && typeof data === 'object' ? data[String(i + 1)] : '';
    const tag = cleanText(value).replace(/[\p{P}\s]+/gu, '').slice(0, 10);
    return i < MAX_TIDY_GROUPS ? tag : '';
  });
}

module.exports = {
  DEFAULT_SETTINGS,
  HELP_TYPES,
  tagGroups,
  tidyMessages,
  parseTidy,
  normalizeSettings,
  parseSeat,
  seatDistance,
  rankHelpers,
  rewardPoints,
  settleReward,
  cancelState,
  cooldownText,
  blockedText,
  banMinutes,
  autoBanMinutes,
  cooldownMinutes,
  MAX_BAN_MINUTES,
  lessonReward,
  submittedAfter,
  AUTO_CONFIRM_MS,
  isQuizRepeatable,
  helpAllowed,
  peerAllowed,
  countsTowardLimit,
  LONG_WAIT_MS,
  queueOrder,
  wasHelped,
  keywordTag,
  PRESET_TAGS,
  similarity,
  tagFor,
  clusters
};
