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

const BACKUP_MODELS = [
  { model: User, fileName: 'users.json' },
  { model: Course, fileName: 'courses.json' },
  { model: CourseUnit, fileName: 'courseUnits.json' },
  { model: Lesson, fileName: 'lessons.json' },
  { model: Quiz, fileName: 'quizzes.json' },
  { model: Class, fileName: 'classes.json' },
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
  { model: UserMessage, fileName: 'userMessages.json' }
];

module.exports = { BACKUP_MODELS };
