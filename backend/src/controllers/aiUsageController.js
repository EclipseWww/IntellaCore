const mongoose = require('mongoose');
const AiUsage = require('../models/AiUsage');
const User = require('../models/User');
const Class = require('../models/Class');
const access = require('../services/teachingAccess');
const roster = require('../services/classRoster');
const logger = require('../utils/logger');

/**
 * AI 用量统计。
 * - 教师：只看自己任教（未归档）班级的学生；可按班级筛选，班级视图里没用过 AI 的学生也列出。
 * - 管理员：全校所有用户（含教师的 AI 评阅、解析题目、AI 备课），也可按班级筛选。
 */

const TZ = process.env.TZ || 'Asia/Shanghai';
const MAX_RANGE_DAYS = 400;
const OTHER_FEATURES = ['code_review', 'question_parse', 'rag', 'help_tags'];
const toObjectId = id => new mongoose.Types.ObjectId(String(id));
const fail = (res, status, message) => res.status(status).json({ success: false, message });

// YYYY-MM-DD（按服务器时区）；默认最近 7 天（含今天）
function parseRange(query) {
  const day = value => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const d = new Date(`${value}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const to = day(query.to) || today;
  const from = day(query.from) || new Date(to.getTime() - 6 * 24 * 3600 * 1000);
  if (from > to) return { error: '开始日期不能晚于结束日期' };
  const end = new Date(to);
  end.setDate(end.getDate() + 1);
  if ((end - from) / (24 * 3600 * 1000) > MAX_RANGE_DAYS) return { error: '时间范围不能超过 400 天' };
  return { from, end };
}

/**
 * 统计范围内的用户：返回 { userIds: ObjectId[] | null（不限）, rosterIds: string[]（班级视图要列出的学生） }
 */
async function resolveScope(user, classId) {
  if (classId) {
    if (!mongoose.isValidObjectId(classId)) return { error: '班级不存在', status: 404 };
    const cls = await Class.findById(classId).lean();
    if (!cls) return { error: '班级不存在', status: 404 };
    if (!access.canTeachClass(user, cls)) return { error: '无权查看该班级', status: 403 };
    const ids = (await roster.rosterStudentIds([cls._id])).map(String);
    return { userIds: ids.map(toObjectId), rosterIds: ids };
  }
  if (user.role === 'admin') return { userIds: null, rosterIds: [] };
  const ids = ((await access.reviewableStudentIds(user)) || []).map(String);
  return { userIds: ids.map(toObjectId), rosterIds: [] };
}

const sumIf = (cond, field) => ({ $sum: { $cond: [cond, field, 0] } });
const isFeature = list => ({ $in: ['$feature', list] });
const okAnd = cond => ({ $and: [{ $eq: ['$status', 'ok'] }, cond] });

const aiUsageController = {
  // 按用户汇总，外加总计、按功能、按天
  async summary(req, res) {
    try {
      const range = parseRange(req.query || {});
      if (range.error) return fail(res, 400, range.error);
      const scope = await resolveScope(req.user, req.query.classId);
      if (scope.error) return fail(res, scope.status, scope.error);

      const match = { createdAt: { $gte: range.from, $lt: range.end } };
      if (scope.userIds) match.user = { $in: scope.userIds };

      const [perUser, byFeature, byDay] = await Promise.all([
        AiUsage.aggregate([
          { $match: match },
          { $group: {
            _id: '$user',
            totalTokens: { $sum: '$totalTokens' },
            promptTokens: { $sum: '$promptTokens' },
            completionTokens: { $sum: '$completionTokens' },
            assistantCalls: sumIf(okAnd({ $eq: ['$feature', 'assistant'] }), 1),
            assistantTokens: sumIf(isFeature(['assistant', 'assistant_suggest']), '$totalTokens'),
            toolCalls: sumIf(okAnd({ $eq: ['$feature', 'tool'] }), 1),
            toolTokens: sumIf({ $eq: ['$feature', 'tool'] }, '$totalTokens'),
            otherCalls: sumIf(okAnd(isFeature(OTHER_FEATURES)), 1),
            otherTokens: sumIf(isFeature(OTHER_FEATURES), '$totalTokens'),
            errors: sumIf({ $eq: ['$status', 'error'] }, 1),
            estimated: { $max: '$estimated' },
            lastAt: { $max: '$createdAt' }
          } }
        ]),
        AiUsage.aggregate([
          { $match: match },
          { $group: {
            _id: '$feature',
            calls: sumIf({ $eq: ['$status', 'ok'] }, 1),
            errors: sumIf({ $eq: ['$status', 'error'] }, 1),
            tokens: { $sum: '$totalTokens' }
          } }
        ]),
        AiUsage.aggregate([
          { $match: match },
          { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } },
            tokens: { $sum: '$totalTokens' },
            calls: sumIf(okAnd({ $ne: ['$feature', 'assistant_suggest'] }), 1)
          } },
          { $sort: { _id: 1 } }
        ])
      ]);

      // 班级视图：没用过 AI 的学生也列出
      const ids = new Set(perUser.filter(u => u._id).map(u => String(u._id)));
      scope.rosterIds.forEach(id => ids.add(id));
      const users = await User.find({ _id: { $in: [...ids].map(toObjectId) } }).select('name username role classId').lean();
      const userById = new Map(users.map(u => [String(u._id), u]));
      const classIds = [...new Set(users.map(u => u.classId).filter(Boolean).map(String))];
      const classes = await Class.find({ _id: { $in: classIds } }).select('grade name title type').lean();
      const classById = new Map(classes.map(c => [String(c._id), c]));

      const empty = { totalTokens: 0, promptTokens: 0, completionTokens: 0, assistantCalls: 0, assistantTokens: 0, toolCalls: 0, toolTokens: 0, otherCalls: 0, otherTokens: 0, errors: 0, estimated: false, lastAt: null };
      const usageById = new Map(perUser.map(u => [String(u._id), u]));
      const rows = [...ids].map(id => {
        const u = userById.get(id);
        const { _id, ...usage } = usageById.get(id) || empty;
        return {
          userId: id,
          name: u?.name || u?.username || '已删除的用户',
          username: u?.username || '',
          role: u?.role || '',
          class: u?.classId ? classById.get(String(u.classId)) || null : null,
          ...empty,
          ...usage
        };
      }).sort((a, b) => b.totalTokens - a.totalTokens || String(a.username).localeCompare(String(b.username)));

      const totals = rows.reduce((t, r) => ({
        totalTokens: t.totalTokens + r.totalTokens,
        promptTokens: t.promptTokens + r.promptTokens,
        completionTokens: t.completionTokens + r.completionTokens,
        calls: t.calls + r.assistantCalls + r.toolCalls + r.otherCalls,
        errors: t.errors + r.errors,
        activeUsers: t.activeUsers + (r.assistantCalls + r.toolCalls + r.otherCalls > 0 ? 1 : 0),
        estimated: t.estimated || !!r.estimated
      }), { totalTokens: 0, promptTokens: 0, completionTokens: 0, calls: 0, errors: 0, activeUsers: 0, estimated: false });

      res.json({
        success: true,
        data: {
          range: { from: range.from, to: new Date(range.end.getTime() - 1) },
          totals,
          byFeature: byFeature.map(f => ({ feature: f._id, calls: f.calls, errors: f.errors, tokens: f.tokens })),
          byDay: byDay.map(d => ({ date: d._id, tokens: d.tokens, calls: d.calls })),
          users: rows
        }
      });
    } catch (error) {
      logger.error('获取AI用量失败', { error: error.message, stack: error.stack });
      fail(res, 500, '获取AI用量失败');
    }
  },

  // 某个用户的调用明细
  async records(req, res) {
    try {
      const { userId } = req.query || {};
      if (!mongoose.isValidObjectId(userId)) return fail(res, 400, '缺少用户');
      if (req.user.role !== 'admin') {
        const allowed = ((await access.reviewableStudentIds(req.user)) || []).map(String);
        if (!allowed.includes(String(userId))) return fail(res, 403, '无权查看该学生');
      }
      const range = parseRange(req.query);
      if (range.error) return fail(res, 400, range.error);
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const match = { user: toObjectId(userId), createdAt: { $gte: range.from, $lt: range.end } };
      const [total, records] = await Promise.all([
        AiUsage.countDocuments(match),
        AiUsage.find(match).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('tool', 'title').lean()
      ]);
      res.json({
        success: true,
        data: {
          total,
          page,
          records: records.map(r => ({
            _id: r._id,
            createdAt: r.createdAt,
            feature: r.feature,
            toolTitle: r.tool?.title || (r.feature === 'tool' ? '已删除的工具' : ''),
            model: r.model,
            promptTokens: r.promptTokens,
            completionTokens: r.completionTokens,
            totalTokens: r.totalTokens,
            estimated: r.estimated,
            status: r.status,
            reason: r.reason,
            prompt: r.prompt
          }))
        }
      });
    } catch (error) {
      logger.error('获取AI调用明细失败', { error: error.message });
      fail(res, 500, '获取明细失败');
    }
  }
};

module.exports = aiUsageController;
module.exports._test = { parseRange };
