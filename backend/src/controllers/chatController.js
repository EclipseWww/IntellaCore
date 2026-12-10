const mongoose = require('mongoose');
const Message = require('../models/Message');
const access = require('../services/teachingAccess');
const { generateAIResponse, getOpenAIClient, getAIModel, describeAIError } = require('../config/ai');
const Course = require('../models/Course');
const logger = require('../utils/logger');
const roster = require('../services/classRoster');
const Class = require('../models/Class');
const User = require('../models/User');
const Lesson = require('../models/Lesson');
const { lessonChatContext } = require('../services/activityContext');

// 创建生成课程系统提示的函数
const generateSystemPrompt = (courseName, currentContent) => {
  let prompt = `作为一个AI学习助手，你正在帮助学生理解课程内容。`;

  // 只有当courseName存在且不为空时才添加课程名称
  if (courseName && courseName !== '未知课程') {
    prompt += `\n\n当前课程：${courseName}`;
  }

  // 只有当currentContent存在且不为空时才添加当前内容
  if (currentContent) {
    prompt += `\n\n${currentContent}`;
  }

  prompt += `\n\n给出专业、准确、易懂且精炼的回答。保持自然的教师口吻，避免过度格式化。建议遵循：

1. 对于编程相关问题，不要直接提供完整代码解决方案，而是引导学生思考和探索。
2. 可以提供思路、算法步骤、伪代码来启发学生思考，绝不给学生直接代码！
3. 鼓励学生独立解决问题，提供指导性建议而非直接答案。
4. 如果学生明确要求提示而非完整答案，可以给出部分提示。
5. 如果学生陷入困境，可以逐步增加提示的具体程度，但始终保持对学习过程的尊重。
6. 解释概念时要清晰易懂，可使用比喻或类比帮助理解。
7. 可以适度口语化，允许使用1-2个自然段落，不必强制使用列表。
8. 总体长度不超过350字，重点突出要点。`;

  // 只有当courseName存在且不为空时才添加拒绝回答不相关问题的指示
  if (courseName && courseName !== '未知课程') {
    prompt += `\n\n如果学生的提问与${courseName}无关，或要求你给出代码答案，请直接拒绝回答。`;
  }

  return prompt;
};

const MAX_QUESTION_LENGTH = 1000;
const PER_MINUTE_LIMIT = 6;
const inFlight = new Set();
const recentRequests = new Map();

// 每个学生同时只能问一个问题，每分钟最多 PER_MINUTE_LIMIT 个，避免个别学生把服务商的限流额度用光
function claimChatSlot(userId, now = Date.now()) {
  const key = String(userId);
  if (inFlight.has(key)) return '上一个问题还在回答中';
  const recent = (recentRequests.get(key) || []).filter(t => now - t < 60 * 1000);
  if (recent.length >= PER_MINUTE_LIMIT) return '提问太频繁，请稍后再问';
  recent.push(now);
  recentRequests.set(key, recent);
  inFlight.add(key);
  return null;
}
function releaseChatSlot(userId) { inFlight.delete(String(userId)); }

// 学生所在班级（行政班或教学班）是否开启了 AI 助手
async function studentAiAllowed(userId) {
  const cls = await roster.contextClass(userId, 'allowAiUsage');
  return !!cls?.allowAiUsage;
}

// 根据学生问题和回答生成 3 条追问建议；失败时返回空数组
async function suggestFollowUps(question, answer, messageId) {
  try {
    const openai = await getOpenAIClient();
    const model = await getAIModel();
    const sys = '你是大模型教学助教。基于学生的问题与你的回答，提出3条“下一步追问建议”，学生是初学者 容易犯基础错误。要求：中文，简洁，每条不超过20字。只返回JSON数组，如 ["...","...","..."]，不要包含任何其他文字。';
    const resp = await openai.createChatCompletion({
      model,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content: `学生问题：${question}\n你的回答：${answer}\n请给出3条下一步追问建议，严格只返回JSON数组。` }
      ],
      temperature: 0.35,
      max_tokens: 120
    }, { timeout: 15000 });
    return parseSuggestions(resp.data.choices?.[0]?.message?.content);
  } catch (error) {
    const info = await describeAIError(error);
    logger.warn('生成后续提问建议失败', { messageId, reason: info.reason, status: info.status });
    return [];
  }
}

function parseSuggestions(raw) {
  const text = String(raw || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String).map(s => s.trim()).filter(Boolean).slice(0, 3);
  } catch { /* 不是 JSON 时按行拆 */ }
  return text.split('\n').map(s => s.replace(/^[\-\d.)\s"“,，]+|["”,，]+$/g, '').trim()).filter(Boolean).slice(0, 3);
}

const sseWrite = (res, payload) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`); };

const chatController = {
  // 教师端：按学生聚合待审核消息数量
  async getPendingStudentsAggregate(req, res) {
    try {
      const teacherId = req.user?.id;
      const { type, courseId, lessonId, courseUnitId, grade, className, page = 1, limit = 20 } = req.query || {};

      logger.info('教师获取待审核学生汇总', {
        teacherId,
        filters: { type, courseId, lessonId, courseUnitId, grade, className, page, limit }
      });

      // 找到该教师负责的班级与学生
      const classQuery = { ...access.classTeacherFilter(teacherId) };
      if (grade) classQuery.grade = Number(grade);
      if (className) classQuery.name = Number(className);
      const classes = await Class.find(classQuery).select('_id');
      const classIds = classes.map(c => c._id);
      const studentIds = await User.find(await roster.rosterFilter(classIds)).distinct('_id');

      // 构建匹配条件
      const match = {
        status: 'pending',
        student: { $in: studentIds }
      };
      if (type) match.type = type;
      if (courseId) match.courseId = courseId;
      if (lessonId) match.lessonId = lessonId;
      if (courseUnitId) match.courseUnitId = courseUnitId;

      const basePipeline = [
        { $match: match },
        {
          $group: {
            _id: '$student',
            count: { $sum: 1 },
            latestAt: { $max: '$createdAt' }
          }
        },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'student'
          }
        },
        { $unwind: '$student' },
        {
          $project: {
            _id: 0,
            id: '$_id',
            name: { $ifNull: ['$student.name', '$student.username'] },
            username: '$student.username',
            count: 1,
            latestAt: 1
          }
        },
        { $sort: { latestAt: -1 } }
      ];

      const skip = (Number(page) - 1) * Number(limit);

      // 统计总数
      const countPipeline = [...basePipeline, { $count: 'total' }];
      const totalResult = await Message.aggregate(countPipeline);
      const total = totalResult[0]?.total || 0;

      // 分页数据
      const dataPipeline = [...basePipeline, { $skip: skip }, { $limit: Number(limit) }];
      const aggregates = await Message.aggregate(dataPipeline);

      logger.info('待审核学生汇总完成', { teacherId, studentCount: aggregates.length, total });
      res.json({ success: true, data: { students: aggregates, pagination: { total, page: Number(page), limit: Number(limit) } } });
    } catch (error) {
      logger.error('获取待审核学生汇总失败', { error: error.message, stack: error.stack, teacherId: req.user?.id });
      res.status(500).json({ success: false, message: '获取学生汇总失败' });
    }
  },

  // 教师端：按学生获取消息（可按状态/类型筛选，不分页，返回全部）
  async getMessagesByStudent(req, res) {
    try {
      const teacherId = req.user?.id;
      const { studentId } = req.params;
      const { status, type, courseId, lessonId, courseUnitId } = req.query || {};

      logger.info('教师按学生获取消息', {
        teacherId,
        studentId,
        filters: { status, type, courseId, lessonId, courseUnitId }
      });

      // 校验该学生是否属于当前教师的班级
      const classes = await Class.find({ ...access.classTeacherFilter(teacherId) }).select('_id');
      const classIds = classes.map(c => c._id);
      const studentInScope = (await roster.rosterIdSet(classIds)).has(String(studentId));
      if (!studentInScope) {
        logger.warn('学生不属于该教师的班级，拒绝访问', { teacherId, studentId });
        return res.status(403).json({ success: false, message: '无权访问该学生的数据' });
      }

      const query = { student: studentId };
      if (status) query.status = status;
      if (type) query.type = type;
      if (courseId) query.courseId = courseId;
      if (lessonId) query.lessonId = lessonId;
      if (courseUnitId) query.courseUnitId = courseUnitId;

      const messages = await Message.find(query)
        .sort({ createdAt: -1 })
        .populate('student', 'username name')
        .populate('courseId', 'title');

      const formatted = messages.map(message => ({
        _id: message._id,
        student: {
          _id: message.student?._id,
          username: message.student?.username,
          name: message.student?.name || message.student?.username
        },
        courseId: message.courseId,
        lessonId: message.lessonId,
        courseUnitId: message.courseUnitId,
        status: message.status,
        createdAt: message.createdAt,
        updatedAt: message.updatedAt,
        type: message.type,
        conversations: message.messages || []
      }));

      logger.info('按学生获取消息成功', { teacherId, studentId, count: formatted.length });
      res.json({ success: true, data: { messages: formatted } });
    } catch (error) {
      logger.error('按学生获取消息失败', { error: error.message, stack: error.stack, teacherId: req.user?.id, studentId: req.params?.studentId });
      res.status(500).json({ success: false, message: '获取消息失败' });
    }
  },
  // 发送消息并获取AI回复（流式输出）
  async sendMessage(req, res) {
    const params = (req.method === 'GET' ? req.query : req.body) || {};
    const { courseId, lessonId, courseUnitId, messageId, activityId } = params;
    const currentContent = typeof params.contextContent === 'string' ? params.contextContent : '';
    const content = typeof params.content === 'string' ? params.content.trim() : '';
    const studentId = req.user?.id;

    if (!studentId) return res.status(401).json({ message: '用户未认证，无法发送消息' });

    // 先建立 SSE 连接，错误也用事件返回（EventSource 读不到 4xx 的内容）
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    const fail = (message, reason) => { sseWrite(res, { type: 'error', message, reason }); res.end(); };

    if (!content) return fail('请输入问题');
    if (content.length > MAX_QUESTION_LENGTH) return fail(`问题不能超过 ${MAX_QUESTION_LENGTH} 字`);

    try {
      if (req.user?.role === 'student' && !(await studentAiAllowed(studentId))) return fail('AI 助手暂未启用', 'disabled');
    } catch (error) {
      logger.error('检查AI助手开关失败', { error: error.message, studentId });
      return fail('发送失败，请重试');
    }

    const busy = claimChatSlot(studentId);
    if (busy) return fail(busy, 'busy');
    let clientGone = false;
    res.on('close', () => { clientGone = !res.writableEnded; });

    try {
      let courseName = '';
      let contentToUse = currentContent;
      if (courseId) {
        try {
          const course = await Course.findById(courseId).select('title').lean();
          if (course?.title) courseName = course.title;
          const lesson = lessonId && mongoose.isValidObjectId(lessonId) ? await Lesson.findById(lessonId).lean() : null;
          if (lesson) {
            contentToUse = lessonChatContext({ lesson, activityId, clientContent: currentContent, isStudent: req.user?.role === 'student' });
          } else if (currentContent) {
            contentToUse = `【学习内容】\n${currentContent}`;
          }
        } catch (error) {
          logger.error('获取课程信息失败', { error: error.message, courseId });
        }
      }
      // 每次都用当前课时/活动生成系统提示（继续对话时学生可能已经换了活动）
      const systemPrompt = generateSystemPrompt(courseName, contentToUse);

      let message = null;
      if (messageId && mongoose.isValidObjectId(messageId)) {
        message = await Message.findOne({ _id: messageId, student: studentId, courseId: courseId || { $exists: false } });
      }
      if (message) {
        message.messages.push({ role: 'user', content, timestamp: new Date() });
        await message.save();
      } else {
        const now = new Date();
        const messageData = {
          student: studentId,
          messages: [
            { role: 'system', content: systemPrompt, timestamp: now },
            { role: 'user', content, timestamp: now }
          ],
          status: 'pending',
          type: courseId ? 'course' : 'general'
        };
        if (courseId) {
          messageData.courseId = courseId;
          if (lessonId && lessonId !== 'undefined') messageData.lessonId = lessonId;
          if (courseUnitId && courseUnitId !== 'undefined') messageData.courseUnitId = courseUnitId;
        }
        message = await new Message(messageData).save();
      }

      sseWrite(res, {
        type: 'init',
        message: '消息已发送，等待教师审核',
        data: { messageId: message._id, content, status: message.status, createdAt: message.createdAt }
      });

      // 最近 3 轮对话 + 本次问题
      const history = message.messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(-7);
      const messagesToSend = [
        { role: 'system', content: systemPrompt },
        ...history.map(m => ({ role: m.role, content: m.content }))
      ];

      let fullResponse = '';
      await generateAIResponse(messagesToSend, (chunk) => {
        if (chunk === null) return;
        fullResponse += chunk;
        sseWrite(res, { type: 'chunk', content: chunk });
      });
      if (!fullResponse.trim()) return fail('AI 没有给出回答，请换个问法');

      const suggestedQuestions = clientGone ? [] : await suggestFollowUps(content, fullResponse, message._id);
      await Message.updateOne(
        { _id: message._id },
        { $push: { messages: { role: 'assistant', content: fullResponse, suggestedQuestions, timestamp: new Date() } } }
      );
      sseWrite(res, { type: 'done', message: 'AI响应已完成', data: { messageId: message._id, aiResponse: fullResponse, suggestedQuestions } });
      res.end();
    } catch (error) {
      const isAIError = !!(error?.aiInfo || error?.response || error?.isAxiosError);
      const info = isAIError ? await describeAIError(error) : null;
      logger.error('发送消息处理失败', { error: error.message, studentId, ...(info || {}) });
      fail(info ? info.message : '发送失败，请重试', info?.reason);
    } finally {
      releaseChatSlot(studentId);
    }
  },

  // 获取单个消息详情
  async getMessage(req, res) {
    try {
      const messageId = req.params.id;
      // JWT 中为 _id / id（没有 userId）；学生只能读取自己的消息，管理员不限
      const studentId = req.user._id || req.user.id;

      logger.info('获取消息详情', { messageId, studentId });

      const message = await Message.findOne(
        req.user.role === 'admin' ? { _id: messageId } : { _id: messageId, student: studentId }
      );

      if (!message) {
        logger.warn('消息不存在或无权访问', { messageId, studentId });
        return res.status(404).json({ message: '消息不存在' });
      }

      logger.debug('消息获取成功', { 
        messageId,
        status: message.status 
      });

      // 优化返回结构
      res.json({
        id: message._id,
        student: message.student,
        courseId: message.courseId,
        lessonId: message.lessonId,
        courseUnitId: message.courseUnitId,
        type: message.type,
        status: message.status,
        createdAt: message.createdAt,
        reviewedAt: message.reviewedAt,
        // 重命名为conversations，更符合实际用途
        conversations: message.messages || []
      });
    } catch (error) {
      logger.error('获取消息详情失败', { 
        error: error.message,
        stack: error.stack,
        messageId: req.params.id,
        studentId: req.user._id || req.user.id 
      });
      res.status(500).json({ message: '获取消息失败', error: error.message });
    }
  },

  // 获取当前会话消息
  async getCurrentSession(req, res) {
    try {
      const studentId = req.user?.id;
      const { reviewEnabled } = req.query;

      if (!studentId) {
        return res.status(401).json({ message: '用户未认证' });
      }

      // 获取今天的开始时间
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const query = {
        student: studentId,
        createdAt: { $gte: today }
      };

      const messages = await Message.find(query)
        .sort({ createdAt: 1 });

      // 优化返回的消息结构
      const formattedMessages = messages.map(message => {
        const { _id, student, courseId, lessonId, courseUnitId, status, createdAt, type } = message;
        
        return {
          _id,
          student,
          courseId,
          lessonId,
          courseUnitId,
          status,
          createdAt,
          type,
          conversations: message.messages || []
        };
      });

      res.json({ messages: formattedMessages });
    } catch (error) {
      logger.error('获取当前会话失败:', { 
        error: error.message,
        stack: error.stack 
      });
      res.status(500).json({ message: '获取当前会话失败' });
    }
  },

  async getMessageHistory(req, res) {
    try {
      const userId = req.user?.id; // 获取当前用户ID
      const { courseId, courseUnitId, lessonId, status, page = 1, limit = 20 } = req.query;

      // 构建查询条件
      const query = {};

      // 检查用户角色
      const isTeacher = req.user.role === 'teacher'; // 假设用户角色存储在 req.user.role 中

      if (isTeacher) {
        // 如果是教师，获取他们所教班级的所有学生的消息
        const classes = await Class.find({ ...access.classTeacherFilter(userId) }); // 获取教师所教的班级
        const studentIds = await User.find(await roster.rosterFilter(classes.map(cls => cls._id))).distinct('_id'); // 从用户模型中获取所有学生的ID
        query.student = { $in: studentIds }; // 查询条件中包含所有学生的ID
      } else {
        query.student = userId; // 仅限当前用户
      }

      if (courseId) query.courseId = courseId;
      if (courseUnitId) query.courseUnitId = courseUnitId;
      if (lessonId) query.lessonId = lessonId;
      if (status) query.status = status; // 可选状态过滤

      // 学生只能看到未被拒绝的消息
      if (!isTeacher) {
        query.status = { $ne: 'rejected' }; // 排除已拒绝的消息
      }

      // 添加调试日志
      logger.info('查询条件:', query);

      // 计算总数
      const totalCount = await Message.countDocuments(query);
      const totalPages = Math.ceil(totalCount / limit);
      
      // 获取消息
      const messages = await Message.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(parseInt(limit))
        .populate('student', 'username name')
        .populate('courseId', 'title');

      // 处理返回数据，优化消息结构
      const formattedMessages = messages.map(message => {
        const { _id, student, courseId, lessonId, courseUnitId, status, createdAt, updatedAt, type } = message;
        
        return {
          _id,
          student: {
            _id: student._id,
            username: student.username,
            name: student.name || student.username
          },
          courseId,
          lessonId,
          courseUnitId,
          status,
          createdAt,
          updatedAt,
          type,
          // 直接将对话内容作为顶层数组
          conversations: message.messages || []
        };
      });

      // 添加日志输出返回的消息数量
      logger.info('返回的消息数量:', { count: messages.length });

      res.json({
        success: true,
        data: {
          messages: formattedMessages,
          pagination: {
            currentPage: parseInt(page),
            totalPages,
            totalCount,
            hasMore: page < totalPages
          }
        }
      });
    } catch (error) {
      logger.error('获取消息历史失败:', { 
        error: error.message,
        stack: error.stack,
        userId: req.user?.id 
      });
      res.status(500).json({ success: false, message: '获取消息历史失败' });
    }
  },

  // 导出聊天记录为 CSV（教师：导出所带班级学生；管理员：导出全部）
  async exportAllMessagesCSV(req, res) {
    try {
      const userId = req.user?.id;
      const role = req.user?.role;

      logger.info('导出聊天记录CSV请求', { userId, role });

      const query = {};
      if (role === 'teacher') {
        const classes = await Class.find({ ...access.classTeacherFilter(userId) }).select('_id');
        const classIds = classes.map(c => c._id);
        const studentIds = await User.find(await roster.rosterFilter(classIds)).distinct('_id');
        query.student = { $in: studentIds };
      } else if (role === 'student') {
        query.student = userId;
      }

      const messages = await Message.find(query)
        .sort({ createdAt: 1 })
        .populate('student', 'username name')
        .populate('courseId', 'title')
        .populate('lessonId', 'title');

      const csvEscape = (value) => {
        if (value === null || value === undefined) return '';
        const str = String(value).replace(/"/g, '""');
        return '"' + str + '"';
      };

      const header = [
        'messageId',
        'studentId',
        'studentName',
        'studentUsername',
        'status',
        'type',
        'courseTitle',
        'lessonId',
        'lessonTitle',
        'createdAt',
        'reviewedAt',
        'reviewComment',
        'conversationId',
        'prevConversationId',
        'conversationIndex',
        'role',
        'content',
        'suggestedQuestions',
        'timestamp'
      ];

      const lines = [header.join(',')];

      for (const m of messages) {
        const base = {
          messageId: m._id,
          studentId: m.student?._id || '',
          studentName: (m.student?.name || m.student?.username || ''),
          studentUsername: (m.student?.username || ''),
          status: m.status,
          type: m.type,
          courseTitle: m.courseId?.title || '',
          lessonId: m.lessonId?._id || '',
          lessonTitle: m.lessonId?.title || '',
          createdAt: m.createdAt?.toISOString?.() || '',
          reviewedAt: m.reviewedAt?.toISOString?.() || '',
          reviewComment: m.reviewComment || ''
        };

        const conversations = Array.isArray(m.messages) ? m.messages : [];
        if (conversations.length === 0) {
        const row = [
            csvEscape(base.messageId),
            csvEscape(base.studentId),
            csvEscape(base.studentName),
            csvEscape(base.studentUsername),
            csvEscape(base.status),
            csvEscape(base.type),
            csvEscape(base.courseTitle),
            csvEscape(base.lessonId),
            csvEscape(base.lessonTitle),
            csvEscape(base.createdAt),
            csvEscape(base.reviewedAt),
            csvEscape(base.reviewComment),
            csvEscape(''),
            csvEscape(''),
          csvEscape(''), csvEscape(''), csvEscape(''), csvEscape(''), csvEscape('')
          ];
          lines.push(row.join(','));
          continue;
        }

        conversations.forEach((c, idx) => {
          const prev = idx > 0 ? conversations[idx - 1] : null;
        const row = [
            csvEscape(base.messageId),
            csvEscape(base.studentId),
            csvEscape(base.studentName),
            csvEscape(base.studentUsername),
            csvEscape(base.status),
            csvEscape(base.type),
            csvEscape(base.courseTitle),
            csvEscape(base.lessonId),
            csvEscape(base.lessonTitle),
            csvEscape(base.createdAt),
            csvEscape(base.reviewedAt),
            csvEscape(base.reviewComment),
            csvEscape(c?._id || ''),
            csvEscape(prev?._id || ''),
            csvEscape(idx),
            csvEscape(c.role || ''),
          csvEscape(c.content || ''),
          csvEscape(Array.isArray(c.suggestedQuestions) ? c.suggestedQuestions.join(' | ') : ''),
            csvEscape((c.timestamp && new Date(c.timestamp).toISOString()) || '')
          ];
          lines.push(row.join(','));
        });
      }

      const csvContent = '\ufeff' + lines.join('\n');
      const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const filename = `chat_export_${ts}.csv`;

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.status(200).send(csvContent);
    } catch (error) {
      logger.error('导出聊天记录CSV失败', { error: error.message, stack: error.stack, userId: req.user?.id });
      res.status(500).json({ message: '导出失败', error: error.message });
    }
  }
};

module.exports = chatController;
module.exports._test = { claimChatSlot, releaseChatSlot, parseSuggestions, generateSystemPrompt }; 