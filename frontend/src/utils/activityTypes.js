// 课时活动类型的统一配置：新增活动类型时只需在这里加一项
// - shortLabel：活动列表、活动详情标题中的标签文字
// - label：活动类型下拉框、学生端课时页中的完整名称
// - color：Ant Design Tag 颜色
// - summary / description：下拉框中的简介与悬停说明
// - common：在下拉框中排在前面的常用类型
export const ACTIVITY_TYPES = [
  {
    value: 'reading', shortLabel: '阅读', label: '阅读', color: 'blue', common: true,
    summary: '文本阅读材料',
    description: '学生阅读教师提供的文本内容，支持Markdown格式，可嵌入图片、视频等多媒体资源。适合理论知识学习和预习材料。'
  },
  {
    value: 'practice', shortLabel: '练习', label: '练习', color: 'purple', common: true,
    summary: '提交作业文件',
    description: '学生根据要求完成实践任务并提交作业文件（如Word、PPT、Excel等）。教师可设置允许的文件格式、AI提示词和自动评分，适合需要学生动手操作的作业。'
  },
  {
    value: 'typing', shortLabel: '打字', label: '打字练习', color: 'cyan', common: true,
    summary: '打字速度训练',
    description: '学生进行打字速度和准确率训练，可设置目标速度、准确率和时间限制。系统自动统计打字成绩，适合信息技术课程的打字基础训练。'
  },
  {
    value: 'python', shortLabel: 'Python', label: 'Python编程', color: 'gold', common: true,
    summary: 'Python代码编写',
    description: '学生在在线编程环境中编写Python代码，支持代码运行和测试用例验证。教师可设置初始代码模板和测试用例，系统自动评分。'
  },
  {
    value: 'quiz', shortLabel: '测验', label: '测验', color: 'green',
    summary: '选择题测验',
    description: '在线选择题测验，支持单选题和多选题。可设置时间限制、随机题目顺序、是否显示答案等。系统自动批改计分。'
  },
  {
    value: 'fillblank', shortLabel: '填空', label: '填空', color: 'geekblue',
    summary: '填空问答',
    description: '学生根据题目要求填写答案，支持多个填空位置和标准答案设置。系统可自动批改，也可教师手动评分。'
  },
  {
    value: 'flowchart', shortLabel: '流程图', label: '流程图', color: 'magenta',
    summary: '逻辑流程设计',
    description: '学生使用在线流程图工具绘制逻辑流程图，适合算法设计、程序流程分析等。教师可设置参考答案进行对比评分。'
  },
  {
    value: 'spreadsheet', shortLabel: '表格', label: '在线表格', color: 'lime',
    summary: 'Excel表格编辑',
    description: '学生使用在线表格编辑器完成Excel相关任务，支持公式、格式设置等功能。适合电子表格操作练习和数据处理。'
  },
  {
    value: 'examsys', shortLabel: '考试系统', label: '考试系统练习', color: 'orange',
    summary: '在考试系统中完成试卷',
    description: '学生在课时页点“打开考试系统”自动登录，完成考试系统里的一张试卷（需要老师在考试系统中开始这张试卷）。交卷成绩计入平日成绩和积分：每道操作题、每道打字题各算一项，选择判断题合计按一个测验算，每项最高 10 分、100 积分。'
  },
  {
    value: 'html', shortLabel: 'HTML', label: 'HTML网页', color: 'volcano',
    summary: '网页代码编写',
    description: '学生在课时页面中编写HTML/CSS/JavaScript代码，右侧实时预览并显示练习提示，提交后教师批阅。适合Web前端开发入门和网页设计学习。'
  }
];

// 旧课时中可能存在、但已不能新建的类型（学生端按阅读内容显示）
// - video：视频请在阅读内容中插入
// - discussion：一直没有发帖、回复功能，实际只显示文字，与阅读相同
export const LEGACY_ACTIVITY_TYPES = [
  { value: 'video', shortLabel: '视频', label: '视频（旧）', color: 'default' },
  { value: 'discussion', shortLabel: '讨论', label: '讨论（旧）', color: 'orange' }
];
const LEGACY_TYPES = Object.fromEntries(LEGACY_ACTIVITY_TYPES.map(type => [type.value, type]));

// 有自己记录的活动类型；其余活动需要提交文件（requireSubmission）或是 HTML 网页时记录在作业提交中。
// 与后端 services/lessonProgress.js 的 sourceOf 保持一致。
const OWN_RECORD_TYPES = new Set(['quiz', 'typing', 'flowchart', 'spreadsheet', 'fillblank', 'python', 'examsys']);

/** 学生提交保存在作业提交（AssignmentSubmission）中的活动：需要提交文件的活动、HTML 网页 */
export const usesAssignmentSubmission = (activity) =>
  !!activity && !OWN_RECORD_TYPES.has(activity.type) && (!!activity.requireSubmission || activity.type === 'html');

/** 需要学生完成、会统计完成情况的活动（阅读、视频等不统计） */
export const isTrackedActivity = (activity) =>
  !!activity && (OWN_RECORD_TYPES.has(activity.type) || usesAssignmentSubmission(activity));

const TYPE_MAP = Object.fromEntries(ACTIVITY_TYPES.map(type => [type.value, type]));

const lookup = (type) => TYPE_MAP[type] || LEGACY_TYPES[type];

/** 标签颜色，未知类型返回 default */
export const getActivityTypeColor = (type) => lookup(type)?.color || 'default';

/** 简短名称（活动列表标签），未知类型返回 fallback */
export const getActivityTypeShortLabel = (type, fallback = '活动') => lookup(type)?.shortLabel || fallback;

/** 完整名称（下拉框、学生端），包括旧的“视频”“讨论”类型 */
export const getActivityTypeLabel = (type, fallback = '活动') => lookup(type)?.label || fallback;

// ===== 各活动类型的设置与说明 =====

/** 各类型的设置字段名（Lesson.activities[].xxxSettings） */
export const SETTINGS_KEY = {
  quiz: 'quizSettings',
  typing: 'typingSettings',
  flowchart: 'flowchartSettings',
  spreadsheet: 'spreadsheetSettings',
  html: 'htmlSettings',
  fillblank: 'fillBlankSettings',
  python: 'pythonSettings',
  examsys: 'examsysSettings'
};

/** 内容就是正文的类型（阅读、练习，以及旧的视频、讨论） */
export const isReadingLike = (type) => type === 'reading' || type === 'practice' || type === 'video' || type === 'discussion';

/** 需要学生提交文件的活动：练习 */
export const requiresFileSubmission = (activity) => !!activity && activity.type === 'practice';

/**
 * 活动说明（所有类型统一放在 activity.content，Markdown）。
 * 旧数据的说明在各类型设置的 instructions 中，管理员运行“统一活动说明”脚本前也能正常显示。
 */
export const getActivityInstructions = (activity) =>
  (activity && (activity.content || activity[SETTINGS_KEY[activity.type]]?.instructions)) || '';

/** AI 评分提示词（教师可见；旧数据在 description 中） */
export const getActivityAiPrompt = (activity) => (activity && (activity.aiPrompt || activity.description)) || '';

/** 整页编辑器的活动（HTML、Python）：学生端不显示活动标题栏，编辑器占满页面 */
export const WORKSPACE_TYPES = new Set(['html', 'python']);

/** 在编辑器内自己显示说明的类型（流程图、HTML、填空、Python）；其余类型的说明显示在活动上方 */
export const SELF_INSTRUCTION_TYPES = new Set(['flowchart', 'html', 'fillblank', 'python']);

/** 学生端显示的名称 */
export const getActivityDisplayLabel = (activity, fallback = '活动') => getActivityTypeLabel(activity?.type, fallback);

/** 活动列表中的简短标签 */
export const getActivityShortLabel = (activity) => getActivityTypeShortLabel(activity?.type);

/** 活动标签颜色 */
export const getActivityDisplayColor = (activity) => getActivityTypeColor(activity?.type);

const n = (value, fallback = 0) => (value === undefined || value === null || value === '' ? fallback : value);

/** 保存活动时各类型的设置（只保存该类型用到的字段；说明统一保存在 content） */
const SETTINGS_BUILDERS = {
  typing: (v = {}) => ({
    text: v.text,
    targetSpeed: v.targetSpeed,
    targetAccuracy: v.targetAccuracy,
    timeLimit: v.timeLimit,
    allowOnce: v.allowOnce || false
  }),
  quiz: (v = {}) => ({
    quiz: v.quiz,
    timeLimit: v.timeLimit,
    randomizeQuestions: v.randomizeQuestions,
    randomizeOptions: v.randomizeOptions,
    showAnswerAfterSubmit: v.showAnswerAfterSubmit,
    showScoreAfterSubmit: v.showScoreAfterSubmit,
    allowMultipleAttempts: v.allowMultipleAttempts,
    maxAttempts: v.allowMultipleAttempts ? (v.maxAttempts || 1) : 1
  }),
  flowchart: (v = {}) => ({
    maxNodes: n(v.maxNodes, 50),
    timeLimit: n(v.timeLimit),
    allowedNodeTypes: v.allowedNodeTypes || [],
    template: v.template || '',
    referenceAnswer: v.referenceAnswer || ''
  }),
  spreadsheet: (v = {}) => ({
    spreadsheetId: v.spreadsheetId || null,
    timeLimit: n(v.timeLimit)
  }),
  html: (v = {}) => ({
    starterCode: v.starterCode || '',
    timeLimit: n(v.timeLimit)
  }),
  fillblank: (v = {}) => ({
    content: v.content || '',
    showCorrectAfterSubmit: v.showCorrectAfterSubmit ?? true
  }),
  examsys: (v = {}) => ({
    paperKey: v.paperKey || '',
    paperTitle: v.paperTitle || ''
  }),
  python: (v = {}) => ({
    starterCode: v.starterCode || '# 在这里编写你的Python代码\n',
    maxAttempts: n(v.maxAttempts),
    testCases: v.testCases || []
  })
};

/**
 * 由课时编辑表单的值生成要保存的活动。
 * previous 为原活动：保留 _id、资源和自动评分配置（不在文字表单中）。
 */
export function buildActivityFromForm(values, previous = {}) {
  const type = values.type;
  // 练习需要学生提交文件；其余类型的提交由各自的作答区域完成
  const fileSubmission = type === 'practice';
  const activity = {
    title: values.title,
    type,
    content: values.content || '',
    requireSubmission: fileSubmission,
    allowedFormats: fileSubmission ? (values.allowedFormats || []) : [],
    resources: previous.resources || [],
    pptGradingSettings: previous.pptGradingSettings,
    excelGradingSettings: previous.excelGradingSettings
  };
  if (fileSubmission) {
    activity.aiPrompt = values.aiPrompt || '';
    if (activity.allowedFormats.includes('PY')) activity.referenceAnswer = values.referenceAnswer || '';
  }
  const key = SETTINGS_KEY[type];
  if (key) activity[key] = SETTINGS_BUILDERS[type](values[key]);
  if (previous._id) activity._id = previous._id;
  if (previous.isPublished !== undefined) activity.isPublished = previous.isPublished;
  return activity;
}

/** 把活动转为课时编辑表单的值：说明和 AI 提示词兼容旧字段 */
export function activityToFormValues(activity) {
  const values = {
    ...activity,
    content: getActivityInstructions(activity),
    aiPrompt: getActivityAiPrompt(activity),
    requireSubmission: requiresFileSubmission(activity),
    allowedFormats: activity.allowedFormats || [],
    referenceAnswer: activity.referenceAnswer || ''
  };
  const quiz = values.quizSettings?.quiz;
  if (quiz && typeof quiz === 'object') values.quizSettings = { ...values.quizSettings, quiz: quiz._id };
  return values;
}
