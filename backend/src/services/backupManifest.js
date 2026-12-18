// 备份/恢复共用的模型清单（手动备份、恢复、自动备份都引用这里，顺序即恢复顺序）
const User = require('../models/User');
const Course = require('../models/Course');
const CourseUnit = require('../models/CourseUnit');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const Class = require('../models/Class');
const AssignmentSubmission = require('../models/AssignmentSubmission');
const Chat = require('../models/Chat');
const ClassroomLayout = require('../models/ClassroomLayout');
const Message = require('../models/Message');
const Question = require('../models/Question');
const QuizAnalytics = require('../models/QuizAnalytics');
const QuizSubmission = require('../models/QuizSubmission');
const Setting = require('../models/Setting');
const ScheduleSlot = require('../models/ScheduleSlot');
const ScheduleAdjustment = require('../models/ScheduleAdjustment');
const LessonSession = require('../models/LessonSession');
const TypingRecord = require('../models/TypingRecord');
const ExamResult = require('../models/ExamResult');
const PointMastery = require('../models/PointMastery');
const SkillMastery = require('../models/SkillMastery');
const TypingText = require('../models/TypingText');
const Achievement = require('../models/Achievement');
const Progress = require('../models/Progress');
const { PointShopItem, RedemptionRecord } = require('../models/PointShop');
const { Crowdfunding, CrowdfundingContribution } = require('../models/Crowdfunding');
const Contact = require('../models/Contact');
const Conversation = require('../models/Conversation');
const Email = require('../models/Email');
const EmailAccount = require('../models/EmailAccount');
const EmailTemplate = require('../models/EmailTemplate');
const ExamConfig = require('../models/ExamConfig');
const FillBlankSubmission = require('../models/FillBlankSubmission');
const FlowchartSubmission = require('../models/FlowchartSubmission');
const HtmlProject = require('../models/HtmlProject');
const PythonSubmission = require('../models/PythonSubmission');
const Spreadsheet = require('../models/Spreadsheet');
const SpreadsheetSubmission = require('../models/SpreadsheetSubmission');
const PracticeSession = require('../models/PracticeSession');
const UserMessage = require('../models/UserMessage');
const ClassMembership = require('../models/ClassMembership');
const HelpRequest = require('../models/HelpRequest');
const ClassNotice = require('../models/ClassNotice');
const ExamLink = require('../models/ExamLink');
const { ExamPractice, ExamBinding } = require('../models/ExamPractice');
const HtmlActivityAsset = require('../models/HtmlActivityAsset');
const AiTool = require('../models/AiTool');
const AiUsage = require('../models/AiUsage');
const QuestionChange = require('../models/QuestionChange');
const ShopOperation = require('../models/ShopOperation');
const CrowdfundingOperation = require('../models/CrowdfundingOperation');
const GameSave = require('../models/GameSave');
const GameStat = require('../models/GameStat');

const BACKUP_MODELS = [
  { model: User, fileName: 'users.json' },
  { model: Course, fileName: 'courses.json' },
  { model: CourseUnit, fileName: 'courseUnits.json' },
  { model: Lesson, fileName: 'lessons.json' },
  { model: Quiz, fileName: 'quizzes.json' },
  { model: Class, fileName: 'classes.json' },
  { model: ClassMembership, fileName: 'classMemberships.json' },
  { model: AssignmentSubmission, fileName: 'assignmentsubmissions.json' },
  { model: Chat, fileName: 'chats.json' },
  { model: ClassroomLayout, fileName: 'classroomLayouts.json' },
  { model: Message, fileName: 'messages.json' },
  { model: Question, fileName: 'questions.json' },
  { model: QuizAnalytics, fileName: 'quizAnalytics.json' },
  { model: QuizSubmission, fileName: 'quizSubmissions.json' },
  { model: Setting, fileName: 'settings.json' },
  { model: ScheduleSlot, fileName: 'scheduleSlots.json' },
  { model: ScheduleAdjustment, fileName: 'scheduleAdjustments.json' },
  { model: LessonSession, fileName: 'lessonSessions.json' },
  { model: TypingRecord, fileName: 'typingRecords.json' },
  { model: TypingText, fileName: 'typingTexts.json' },
  { model: Achievement, fileName: 'achievements.json' },
  { model: Progress, fileName: 'progress.json' },
  { model: PointShopItem, fileName: 'pointShopItems.json' },
  { model: RedemptionRecord, fileName: 'redemptionRecords.json' },
  { model: Crowdfunding, fileName: 'crowdfunding.json' },
  { model: CrowdfundingContribution, fileName: 'crowdfundingContributions.json' },
  // 新增模型备份
  { model: Contact, fileName: 'contacts.json' },
  { model: Conversation, fileName: 'conversations.json' },
  { model: Email, fileName: 'emails.json' },
  { model: EmailAccount, fileName: 'emailAccounts.json' },
  { model: EmailTemplate, fileName: 'emailTemplates.json' },
  { model: ExamConfig, fileName: 'examConfigs.json' },
  { model: FillBlankSubmission, fileName: 'fillBlankSubmissions.json' },
  { model: FlowchartSubmission, fileName: 'flowchartSubmissions.json' },
  { model: HtmlProject, fileName: 'htmlProjects.json' },
  { model: PythonSubmission, fileName: 'pythonSubmissions.json' },
  { model: Spreadsheet, fileName: 'spreadsheets.json' },
  { model: SpreadsheetSubmission, fileName: 'spreadsheetSubmissions.json' },
  { model: ExamResult, fileName: 'examResults.json' },
  { model: PointMastery, fileName: 'pointMastery.json' },
  { model: SkillMastery, fileName: 'skillMastery.json' },
  { model: PracticeSession, fileName: 'practiceSessions.json' },
  { model: UserMessage, fileName: 'userMessages.json' },
  { model: HelpRequest, fileName: 'helpRequests.json' },
  { model: ClassNotice, fileName: 'classNotices.json' },
  { model: ExamLink, fileName: 'examLinks.json' },
  { model: ExamPractice, fileName: 'examPractices.json' },
  { model: ExamBinding, fileName: 'examBindings.json' },
  { model: HtmlActivityAsset, fileName: 'htmlActivityAssets.json' },
  { model: AiTool, fileName: 'aiTools.json' },
  { model: AiUsage, fileName: 'aiUsages.json' },
  { model: QuestionChange, fileName: 'questionChanges.json' },
  { model: ShopOperation, fileName: 'shopOperations.json' },
  { model: CrowdfundingOperation, fileName: 'crowdfundingOperations.json' },
  { model: GameSave, fileName: 'gameSaves.json' },
  { model: GameStat, fileName: 'gameStats.json' }
];

// 不备份的模型（模型名 → 原因）。新增模型必须加到 BACKUP_MODELS 或这里，否则 backupManifest.test.js 会失败。
// 恢复时清单外的集合不受影响；备份包里缺某个文件时该集合跳过、不清空（兼容旧备份包）。
const EXCLUDED_MODELS = {
  ExamTicket: '一键打开考试系统的临时凭证，2 分钟有效，1 天后自动删除',
  ExamAttempt: '考试系统评分记录，只用于当堂互助判断，30 天后自动删除',
  LoginRequest: '学生登录申请，5 分钟后过期自动删除',
  BootstrapState: '本机“已初始化管理员”标记；有管理员账号时会自动重建，恢复时不应被备份包清掉（_id 为字符串）'
};

// 当前系统版本（写入备份包元信息；发版时与使用手册里的“当前版本”同步）
const APP_VERSION = '1.28.0';
const BACKUP_INFO_FILE = 'backup-info.json';

// 备份包元信息（backup-info.json）。恢复只读取 BACKUP_MODELS 里的文件和 uploads/，会忽略此文件。
function buildBackupInfo({ counts = {}, createdAt = new Date() } = {}) {
  return {
    format: 1,
    createdAt: new Date(createdAt).toISOString(),
    appVersion: APP_VERSION,
    counts: { ...counts }
  };
}

module.exports = { BACKUP_MODELS, EXCLUDED_MODELS, APP_VERSION, BACKUP_INFO_FILE, buildBackupInfo };
