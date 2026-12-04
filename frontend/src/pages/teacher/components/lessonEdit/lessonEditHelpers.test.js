import {
  activityKey, renderBlanksForPreview, wrapAsBlank, fileTypeLabel, formatTime,
  typeChangeWarning, newActivityDraft, duplicateActivity, activityWarnings
} from './lessonEditHelpers';
import editorHeight from '../../../../components/shared/MarkdownEditor/editorHeight';
import { buildActivityFromForm, activityToFormValues } from '../../../../utils/activityTypes';

describe('课时编辑辅助函数', () => {
  test('活动标识：已保存用 _id，新建用临时 _key', () => {
    expect(activityKey({ _id: 'a1', _key: 'k' })).toBe('a1');
    expect(activityKey({ _key: 'k' })).toBe('k');
    expect(activityKey(undefined)).toBe('');
  });

  test('编辑器高度随内容变化，不超出上下限', () => {
    expect(editorHeight('', 200, 600)).toBe(200);
    expect(editorHeight('一行\n两行\n三行', 200, 600)).toBe(200);
    expect(editorHeight(Array(40).fill('内容').join('\n'), 200, 600)).toBe(600);
    expect(editorHeight(Array(10).fill('内容').join('\n'), 100, 600)).toBe(10 * 24 + 96);
    // 长行按 48 个字折行计算
    expect(editorHeight('字'.repeat(48 * 5), 0, 1000)).toBe(5 * 24 + 96);
  });

  test('填空预览把空显示成答案，并转义 HTML', () => {
    expect(renderBlanksForPreview('端口是{{blank:80}}。')).toBe('端口是<span class="fill-blank-preview" title="答案：80">80</span>。');
    expect(renderBlanksForPreview('{{blank:<b>}}')).toContain('&lt;b&gt;');
    expect(renderBlanksForPreview('{{blank:}}')).toContain('&nbsp;');
    expect(renderBlanksForPreview(undefined)).toBe('');
  });

  test('选中文字变成填空，没选中时插入待填写的空', () => {
    expect(wrapAsBlank(' Ctrl+M ')).toBe('{{blank:Ctrl+M}}');
    expect(wrapAsBlank('')).toBe('{{blank:答案}}');
  });

  test('资源类型显示扩展名，时间用固定格式', () => {
    expect(fileTypeLabel({ originalName: '说明.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBe('DOCX');
    expect(fileTypeLabel({ filename: 'noext' })).toBe('文件');
    expect(formatTime('2026-11-20T08:12:00')).toBe('2026-11-20 08:12');
    expect(formatTime(null)).toBe('—');
  });

  test('改类型时，原类型有已保存的设置才提醒', () => {
    const quiz = { _id: 'a', type: 'quiz', quizSettings: { quiz: 'q1' } };
    expect(typeChangeWarning(quiz, 'quiz', 'reading')).toContain('“测验”的设置');
    expect(typeChangeWarning(quiz, 'quiz', 'quiz')).toBeNull();
    // 已经改过一次类型，再改不重复提醒
    expect(typeChangeWarning(quiz, 'reading', 'typing')).toBeNull();
    // 新建未保存的活动不提醒
    expect(typeChangeWarning({ type: 'quiz', quizSettings: { quiz: 'q1' } }, 'quiz', 'reading')).toBeNull();
    expect(typeChangeWarning({ _id: 'a', type: 'reading' }, 'reading', 'quiz')).toBeNull();
    expect(typeChangeWarning({ _id: 'a', type: 'practice', allowedFormats: ['PPTX'] }, 'practice', 'reading')).toContain('允许的文件格式');
    expect(typeChangeWarning({ _id: 'a', type: 'practice', allowedFormats: [] }, 'practice', 'reading')).toBeNull();
  });

  test('新建活动按类型带默认设置，保存时得到对应类型的活动', () => {
    const typing = newActivityDraft('typing', 'k1');
    expect(typing).toMatchObject({ _key: 'k1', _draft: true, type: 'typing', title: '新的打字练习' });
    expect(typing.typingSettings.targetSpeed).toBe(60);
    const practice = newActivityDraft('practice', 'k2');
    const saved = buildActivityFromForm({ ...activityToFormValues(practice), allowedFormats: ['PPTX'] }, practice);
    expect(saved).toMatchObject({ type: 'practice', requireSubmission: true, allowedFormats: ['PPTX'] });
    expect(saved._draft).toBeUndefined();
    expect(saved._key).toBeUndefined();
    expect(saved._id).toBeUndefined();
  });

  test('复制活动去掉 _id 和自动批阅设置，不影响原活动', () => {
    const original = { _id: 'a1', title: '练习', type: 'practice', resources: [{ path: 'p' }], pptGradingSettings: { rules: [] } };
    const copy = duplicateActivity(original, 'k');
    expect(copy).toMatchObject({ _key: 'k', title: '练习（副本）', type: 'practice', resources: [{ path: 'p' }] });
    expect(copy._id).toBeUndefined();
    expect(copy.pptGradingSettings).toBeUndefined();
    copy.resources.push({ path: 'q' });
    expect(original.resources).toHaveLength(1);
  });

  test('列表提示：测验未选择或未发布、旧类型', () => {
    expect(activityWarnings({ type: 'quiz', quizSettings: {} })).toEqual(['还没有选择测验']);
    expect(activityWarnings({ type: 'quiz', quizSettings: { quiz: { _id: 'q', status: 'DRAFT' } } })[0]).toContain('还没有发布');
    expect(activityWarnings({ type: 'quiz', quizSettings: { quiz: 'q' } }, [{ _id: 'q', status: 'PUBLISHED' }])).toEqual([]);
    expect(activityWarnings({ type: 'discussion' })[0]).toContain('旧类型');
    expect(activityWarnings({ type: 'reading' })).toEqual([]);
  });
});
