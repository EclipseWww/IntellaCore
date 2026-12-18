import { score10, lessonSummary, currentSemester } from './seatStats';

test('一项活动折算成 10 分制', () => {
  expect(score10(null)).toBeNull();
  expect(score10({ done: false, percent: 80 })).toBeNull();
  expect(score10({ done: true, percent: 85 })).toBe(8.5);
  expect(score10({ done: true, score: 45, targetSpeed: 30 })).toBe(10);
  expect(score10({ done: true, score: 15, targetSpeed: 30 })).toBe(5);
  expect(score10({ done: true, score: null, percent: null })).toBeNull();
});

test('本课时完成数、各项得分和已评分活动的平均分', () => {
  const activities = [{ _id: 'q', title: '测验' }, { _id: 't', title: '打字' }, { _id: 'h', title: '网页' }, { _id: 'p', title: 'Python' }];
  const progress = {
    q: { done: true, percent: 90, text: '90%', state: 'submitted' },
    t: { done: true, score: 24, targetSpeed: 30, text: '24字/分' },
    h: { done: true, score: null, percent: null, text: '已提交' },
    p: { done: false, text: '草稿' }
  };
  const s = lessonSummary(activities, progress);
  expect(s.submitted).toBe(3);
  expect(s.total).toBe(4);
  expect(s.avg).toBe(8.5);
  expect(s.items.map(i => i.text)).toEqual(['90%', '24字/分', '已提交', '草稿']);
  expect(s.items[2].score10).toBeNull();
  // 颜色和“提交情况”抽屉一致：测验按正确率，打字按是否达到目标速度，未评分按状态
  expect(s.items[0].tone).toBe('success');
  expect(s.items[1].tone).toBe('warning');
  expect(lessonSummary([{ _id: 'e' }], { e: { done: true, percent: 70, text: '70%', manual: true } }).items[0].text).toBe('70% 补');
  expect(lessonSummary([{ _id: 'x', title: 'x' }], {})).toMatchObject({ submitted: 0, total: 1, avg: null, items: [{ text: '未完成', done: false }] });
});

test('当前学期', () => {
  expect(currentSemester(new Date(2026, 11, 18))).toBe('2026-2027-1');
  expect(currentSemester(new Date(2027, 0, 10))).toBe('2026-2027-1');
  expect(currentSemester(new Date(2027, 2, 1))).toBe('2026-2027-2');
  expect(currentSemester(new Date(2027, 7, 1))).toBe('2027-2028-1');
});
