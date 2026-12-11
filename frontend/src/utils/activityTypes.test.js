import {
  buildActivityFromForm, activityToFormValues, getActivityInstructions, getActivityAiPrompt,
  isTrackedActivity, usesAssignmentSubmission, requiresFileSubmission, getActivityShortLabel
} from './activityTypes';

describe('活动说明与 AI 提示词兼容旧字段', () => {
  test('说明优先取 content，旧数据取各类型设置中的 instructions', () => {
    expect(getActivityInstructions({ type: 'python', content: '新', pythonSettings: { instructions: '旧' } })).toBe('新');
    expect(getActivityInstructions({ type: 'python', pythonSettings: { instructions: '旧' } })).toBe('旧');
    expect(getActivityInstructions({ type: 'quiz' })).toBe('');
  });
  test('AI 提示词优先取 aiPrompt，旧数据取 description', () => {
    expect(getActivityAiPrompt({ description: '旧' })).toBe('旧');
    expect(getActivityAiPrompt({ aiPrompt: '新', description: '旧' })).toBe('新');
  });
});

describe('保存活动', () => {
  test('练习保存为需要提交文件的练习，保留 _id、资源和发布状态', () => {
    const previous = { _id: 'a1', type: 'practice', resources: [{ title: 'r' }], isPublished: false };
    const form = activityToFormValues({ ...previous, requireSubmission: true, description: '评分要点', allowedFormats: ['PY'] });
    expect(form.type).toBe('practice');
    expect(form.aiPrompt).toBe('评分要点');
    const saved = buildActivityFromForm({ ...form, title: 't', referenceAnswer: 'print(1)' }, previous);
    expect(saved).toMatchObject({ _id: 'a1', type: 'practice', requireSubmission: true, allowedFormats: ['PY'], aiPrompt: '评分要点', referenceAnswer: 'print(1)', isPublished: false });
    expect(saved.resources).toEqual([{ title: 'r' }]);
    expect(saved.description).toBeUndefined();
  });
  test('各类型只保存自己的设置，说明保存在 content，不再保存在设置中', () => {
    const saved = buildActivityFromForm({
      title: 'p', type: 'python', content: '写循环', requireSubmission: true, allowedFormats: ['PY'],
      pythonSettings: { instructions: '旧', starterCode: 'x = 1', testCases: [] }, htmlSettings: { starterCode: '<p>' }
    });
    expect(saved.content).toBe('写循环');
    expect(saved.pythonSettings).toEqual({ starterCode: 'x = 1', maxAttempts: 0, testCases: [] });
    expect(saved.htmlSettings).toBeUndefined();
    expect(saved.requireSubmission).toBe(false);
    expect(saved.allowedFormats).toEqual([]);
  });
  test('考试系统练习保存试卷编号和名称，算需要完成的活动', () => {
    const saved = buildActivityFromForm({ title: '图表', type: 'examsys', examsysSettings: { paperKey: 'e7', paperTitle: '图表练习', extra: 1 } });
    expect(saved.examsysSettings).toEqual({ paperKey: 'e7', paperTitle: '图表练习' });
    expect(saved.requireSubmission).toBe(false);
    expect(isTrackedActivity({ type: 'examsys' })).toBe(true);
  });
  test('测验设置：不允许多次提交时最多一次', () => {
    const saved = buildActivityFromForm({ title: 'q', type: 'quiz', quizSettings: { quiz: 'z', allowMultipleAttempts: false, maxAttempts: 5 } });
    expect(saved.quizSettings.maxAttempts).toBe(1);
  });
});

describe('完成情况统计范围', () => {
  test('阅读不统计；需要提交文件的阅读、HTML 记录在作业提交中', () => {
    expect(isTrackedActivity({ type: 'reading' })).toBe(false);
    expect(usesAssignmentSubmission({ type: 'reading', requireSubmission: true })).toBe(true);
    expect(usesAssignmentSubmission({ type: 'html' })).toBe(true);
    expect(usesAssignmentSubmission({ type: 'python', requireSubmission: true })).toBe(false);
    expect(isTrackedActivity({ type: 'typing' })).toBe(true);
  });
  test('练习和阅读分开：只有练习需要提交文件', () => {
    expect(requiresFileSubmission({ type: 'practice' })).toBe(true);
    expect(requiresFileSubmission({ type: 'reading' })).toBe(false);
    expect(getActivityShortLabel({ type: 'practice' })).toBe('练习');
    expect(getActivityShortLabel({ type: 'reading' })).toBe('阅读');
    expect(buildActivityFromForm({ title: 'r', type: 'reading', requireSubmission: true, allowedFormats: ['PDF'] }).requireSubmission).toBe(false);
  });
});
