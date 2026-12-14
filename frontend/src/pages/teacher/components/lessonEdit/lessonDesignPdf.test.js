import { buildLessonDesignHtml, activityFacts, renderMarkdown } from './lessonDesignPdf';

const activities = [
  { _id: 'a1', title: '认识表格', type: 'reading', content: '## 阅读\n\n![图](/uploads/a.png)\n\n<video src="/v.mp4"></video>' },
  { _id: 'a2', title: '制作表格', type: 'practice', allowedFormats: ['XLSX'], excelGradingSettings: { enabled: true, rules: [{}, {}] } },
  { _id: 'a3', title: '小测', type: 'quiz', quizSettings: { quiz: 'q1', timeLimit: 10 } },
  { _key: 'd', title: '草稿', type: 'reading', _draft: true }
];

describe('导出教学设计', () => {
  test('课时说明、学习目标为空时不生成这两部分', () => {
    const html = buildLessonDesignHtml({ lesson: { title: '课时一', description: '  ', objectives: [''] }, activities });
    expect(html).not.toContain('课时说明');
    expect(html).not.toContain('学习目标');
    expect(html).toContain('教学流程');
    expect(html).toContain('<title>教学设计-课时一</title>');
  });

  test('有说明和目标时生成，新建未保存的活动不导出，内容转义', () => {
    const html = buildLessonDesignHtml({
      lesson: { title: '<b>课</b>', description: '第一行\n第二行', objectives: ['会用表格'] },
      course: { title: '信息技术' }, teacherName: '王老师', activities,
      lists: { quizzes: [{ _id: 'q1', title: '表格测验' }] }
    });
    expect(html).toContain('第一行<br>第二行');
    expect(html).toContain('会用表格');
    expect(html).toContain('&lt;b&gt;课&lt;/b&gt;');
    expect(html).toContain('测验：表格测验');
    expect(html).toContain('王老师');
    expect(html).not.toContain('草稿');
  });

  test('活动要点', () => {
    expect(activityFacts(activities[1])).toEqual(['提交 XLSX', '自动评分 2 个得分点']);
    expect(activityFacts({ type: 'typing', typingSettings: { text: { content: '一二三' }, targetSpeed: 30 } }))
      .toEqual(['文本：一二三（3 字）', '目标 30 字/分钟']);
  });

  test('正文去掉脚本，视频换成标记', () => {
    const html = renderMarkdown('<script>alert(1)</script><video src="/v.mp4"></video>');
    expect(html).not.toContain('script');
    expect(html).toContain('media-tag');
  });

  test('任务清单显示成勾选框', () => {
    const html = renderMarkdown('- [ ] 未做\n- [x] 已做');
    expect(html).toContain('<li class="task"><span class="task-box"></span>未做');
    expect(html).toContain('<span class="task-box done"></span>已做');
  });
});
