import {
  activityStatus,
  lessonProgressSummary,
  pickActivityId,
  visibleActivities,
  newlyAddedActivities,
  activityListSignature,
  isAiBlockedActivity,
  canRaiseHelp,
  resourceKind,
  isPythonFile,
  isAllowedFile,
  formatList,
  formatFileSize
} from './lessonHelpers';

const reading = { _id: 'r', type: 'reading', title: '阅读', isPublished: true };
const quiz = { _id: 'q', type: 'quiz', title: '测验', isPublished: true };
const typing = { _id: 't', type: 'typing', title: '打字', isPublished: true };
const practice = { _id: 'p', type: 'practice', title: '练习', requireSubmission: true, isPublished: true };

test('活动完成状态：阅读不统计，完成、进行中、待完成分开显示，并带上接口返回的文字', () => {
  expect(activityStatus(reading, undefined).state).toBe('none');
  expect(activityStatus(quiz, { done: true, state: 'submitted', text: '85%' })).toMatchObject({ state: 'done', text: '85%' });
  expect(activityStatus(practice, { done: true, state: 'graded', text: '已批阅: 8' })).toMatchObject({ state: 'done', label: '已评分' });
  expect(activityStatus(typing, { done: false, state: 'saved', text: '草稿' })).toMatchObject({ state: 'doing', text: '草稿' });
  expect(activityStatus(typing, undefined)).toMatchObject({ state: 'todo', text: '待完成' });
});

test('总进度只统计需要完成的活动', () => {
  expect(lessonProgressSummary([reading, quiz, typing], { q: { done: true } })).toEqual({ done: 1, total: 2 });
});

test('按活动 ID 选择要打开的活动：地址指定 > 上次打开 > 第一个；找不到时回到第一个', () => {
  const list = [reading, quiz, typing];
  expect(pickActivityId(list, { requestedId: 't', storedId: 'q' })).toBe('t');
  expect(pickActivityId(list, { requestedId: 'gone', storedId: 'q' })).toBe('q');
  expect(pickActivityId(list, { storedId: 'deleted' })).toBe('r');
  expect(pickActivityId([], { storedId: 'q' })).toBeNull();
});

test('只显示已发布的活动；能找出新发布的活动', () => {
  expect(visibleActivities([reading, { ...quiz, isPublished: false }, { _id: 'x' }])).toEqual([reading]);
  expect(newlyAddedActivities([reading], [reading, quiz]).map(item => item._id)).toEqual(['q']);
  expect(activityListSignature([reading, quiz])).not.toBe(activityListSignature([quiz, reading]));
});

test('测验和打字考核中不提供 AI', () => {
  expect(isAiBlockedActivity(quiz)).toBe(true);
  expect(isAiBlockedActivity({ ...typing, typingSettings: { allowOnce: true } })).toBe(true);
  expect(isAiBlockedActivity(typing)).toBe(false);
  expect(isAiBlockedActivity(reading)).toBe(false);
});

test('举手：阅读、视频和只能提交一次的测验、打字考核不能举手', () => {
  expect(canRaiseHelp(reading)).toBe(false);
  expect(canRaiseHelp({ type: 'video', title: '视频' })).toBe(false);
  expect(canRaiseHelp({ type: 'examsys', title: '考试系统练习' })).toBe(false);
  expect(canRaiseHelp(practice)).toBe(true);
  expect(canRaiseHelp({ type: 'python' })).toBe(true);
  expect(canRaiseHelp(quiz)).toBe(false);
  expect(canRaiseHelp({ ...quiz, quizSettings: { allowMultipleAttempts: true, maxAttempts: 1 } })).toBe(false);
  expect(canRaiseHelp({ ...quiz, quizSettings: { allowMultipleAttempts: true, maxAttempts: 3 } })).toBe(true);
  expect(canRaiseHelp({ ...typing, typingSettings: { allowOnce: true } })).toBe(false);
  expect(canRaiseHelp(typing)).toBe(true);
  expect(canRaiseHelp(null)).toBe(false);
});

test('资源类型：图片、视频、网页、PDF、Word 可以预览，其余下载', () => {
  expect(resourceKind({ originalName: 'a.PNG' })).toBe('image');
  expect(resourceKind({ filename: 'b.mp4' })).toBe('video');
  expect(resourceKind({ title: '课件', path: 'resources/x/c.htm' })).toBe('html');
  expect(resourceKind({ originalName: 'd.pdf' })).toBe('pdf');
  expect(resourceKind({ originalName: 'e.docx' })).toBe('docx');
  expect(resourceKind({ originalName: 'f.pptx' })).toBe('other');
  expect(resourceKind({ originalName: 'g.avi' })).toBe('other');
});

test('没有文件名的提交（HTML 作业）不会让判断 Python 文件时报错', () => {
  expect(isPythonFile(undefined)).toBe(false);
  expect(isPythonFile({ pdfPreviewPath: null, fileDeleted: false })).toBe(false);
  expect(isPythonFile({ originalName: 'main.py' })).toBe(true);
  expect(isPythonFile({ mimeType: 'text/x-python' })).toBe(true);
});

test('允许的文件格式不区分大小写，并能显示给学生', () => {
  expect(isAllowedFile('作业.DOCX', ['DOCX', 'PPTX'])).toBe(true);
  expect(isAllowedFile('作业.doc', ['DOCX'])).toBe(false);
  expect(formatList(['docx', 'PPTX'])).toBe('DOCX、PPTX');
  expect(formatFileSize(1536)).toBe('1.5 KB');
  expect(formatFileSize(0)).toBe('');
});
