import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import LessonDetail from './LessonDetail';
import { courseManagementAPI, lessonAPI, classAPI, typingAPI, spreadsheetActivityAPI } from '../../../services/api';

jest.mock('../../../services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
  API_BASE_URL: '',
  courseManagementAPI: { getLesson: jest.fn(), getSubmissionHistory: jest.fn(), submitAssignment: jest.fn() },
  lessonAPI: { getMyProgress: jest.fn() },
  classAPI: { getUserClassSettings: jest.fn() },
  typingAPI: { getRecords: jest.fn() },
  spreadsheetActivityAPI: { getOrCreateSubmission: jest.fn(), updateSubmission: jest.fn() },
  flowchartAPI: { getSubmission: jest.fn() },
  quizAPI: { quizzes: { getById: jest.fn() } },
  helpAPI: { me: jest.fn(() => Promise.resolve({ success: true, enabled: false })), tags: jest.fn() }
}));

// 子组件只记录收到的参数
const typingProps = [];
jest.mock('../../Typing/TypingPractice', () => props => {
  typingProps.push(props);
  return <div className="mock-typing" data-activity={props.activityId} data-disabled={String(props.disabled)} />;
});
jest.mock('../../Quiz/student/Quiz', () => () => <div className="mock-quiz" />);
jest.mock('./FillBlankActivity', () => () => <div className="mock-fillblank" />);
jest.mock('./PythonActivity', () => () => <div className="mock-python" />);
jest.mock('./HtmlActivity', () => () => <div className="mock-html" />);
jest.mock('./CourseAIHelper', () => () => <div className="mock-ai" />);
jest.mock('../../mxgraph/MxGraphEditor', () => () => <div className="mock-flowchart" />);
jest.mock('../../Spreadsheet/LazySpreadsheetEditor', () => () => <div className="mock-sheet" />);
jest.mock('../../shared/MarkdownRenderer', () => ({ content }) => <div className="mock-md">{content}</div>);
jest.mock('./lesson/SubmissionHistoryModal', () => () => null);

const lesson = (activities) => ({
  success: true,
  data: { _id: 'L1', title: '第一课', description: '', objectives: [], course: { _id: 'C1' }, unit: { _id: 'U1' }, activities }
});

const practiceTyping = { _id: 't1', type: 'typing', title: '打字练习', isPublished: true, typingSettings: { text: 'x', allowOnce: false, timeLimit: 5 } };
const examTyping = { _id: 't2', type: 'typing', title: '打字考核', isPublished: true, typingSettings: { text: 'x', allowOnce: true, timeLimit: 5 } };
const sheet = { _id: 's1', type: 'spreadsheet', title: '表格', isPublished: true };
const reading = { _id: 'r1', type: 'reading', title: '阅读', content: '正文', isPublished: true };
const quiz = { _id: 'q1', type: 'quiz', title: '测验', isPublished: true, quizSettings: { quiz: 'Q' } };

let container;
let root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.scrollTo = jest.fn();
  localStorage.clear();
  localStorage.setItem('user', JSON.stringify({ id: 'U', role: 'student', name: '小明' }));
  typingProps.length = 0;
  lessonAPI.getMyProgress.mockResolvedValue({ success: true, data: { progress: {} } });
  classAPI.getUserClassSettings.mockResolvedValue({ allowAiUsage: true });
  courseManagementAPI.getSubmissionHistory.mockResolvedValue([]);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

const render = async (search = '') => {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[`/student/course/C1/unit/U1/lesson/L1${search}`]}>
        <LessonDetail lessonId="L1" courseId="C1" unitId="U1" />
      </MemoryRouter>
    );
  });
};
const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const menuItem = title => [...container.querySelectorAll('.lesson-menu .ant-menu-item')].find(item => item.textContent.includes(title));
const click = async element => { await act(async () => { element.click(); }); await flush(); };

test('两个打字活动各用自己的记录：做过练习后，考核不会被锁住', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([practiceTyping, examTyping]));
  typingAPI.getRecords.mockImplementation(async ({ activityId }) => (activityId === 't1' ? [{ _id: 'rec1', input: '练习的字' }] : []));
  await render();
  await flush();
  expect(container.querySelector('.mock-typing').dataset.activity).toBe('t1');

  await click(menuItem('打字考核'));
  const exam = container.querySelector('.mock-typing');
  expect(exam.dataset.activity).toBe('t2');
  expect(exam.dataset.disabled).toBe('false');
  expect(typingProps[typingProps.length - 1].existingRecord).toBeNull();
});

test('考核已经做过时锁定', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([examTyping]));
  typingAPI.getRecords.mockResolvedValue([{ _id: 'rec2' }]);
  await render();
  await flush();
  expect(container.querySelector('.mock-typing').dataset.disabled).toBe('true');
});

test('进入课时不会给表格活动建草稿，点开表格时才获取', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([reading, sheet]));
  spreadsheetActivityAPI.getOrCreateSubmission.mockResolvedValue({ success: true, data: { _id: 'S', status: 'draft', spreadsheetData: [] } });
  await render();
  await flush();
  expect(spreadsheetActivityAPI.getOrCreateSubmission).not.toHaveBeenCalled();
  await click(menuItem('表格'));
  expect(spreadsheetActivityAPI.getOrCreateSubmission).toHaveBeenCalledTimes(1);
});

test('按活动 ID 记住上次打开的活动；记住的活动不存在时打开第一个', async () => {
  localStorage.setItem('lesson-L1-selected-activity', 'q1');
  courseManagementAPI.getLesson.mockResolvedValue(lesson([reading, quiz]));
  await render();
  await flush();
  expect(container.querySelector('.mock-quiz')).not.toBeNull();

  await act(async () => root.unmount());
  root = createRoot(container);
  localStorage.setItem('lesson-L1-selected-activity', 'deleted');
  await render();
  await flush();
  expect(container.querySelector('.activity-content').textContent).toContain('正文');
});

test('地址中的 activityId 优先；活动有编号和“下一个”按钮', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([reading, quiz]));
  await render('?activityId=r1');
  await flush();
  expect(container.querySelector('.activity-header-title').textContent).toBe('1. 阅读');
  const next = container.querySelector('.lesson-next button');
  expect(next.textContent).toContain('2. 测验');
  await click(next);
  expect(container.querySelector('.mock-quiz')).not.toBeNull();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

test('测验中隐藏 AI 助手，阅读时显示', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([reading, quiz]));
  await render();
  await flush();
  const visible = () => {
    const helper = container.ownerDocument.querySelector('.floating-ai-helper');
    return !!helper && helper.style.display !== 'none';
  };
  expect(visible()).toBe(true);
  await click(menuItem('测验'));
  expect(visible()).toBe(false);
});

test('老师还没有发布活动时显示提示', async () => {
  courseManagementAPI.getLesson.mockResolvedValue(lesson([{ ...reading, isPublished: false }]));
  await render();
  await flush();
  expect(container.textContent).toContain('老师还没有发布活动');
});
