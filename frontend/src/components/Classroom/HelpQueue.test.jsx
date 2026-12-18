import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { message } from 'antd';
import { frequentRaisers, groupClosed, helpBySeat, HelpQueueDrawer, TagTidyModal } from './HelpQueue';
import { helpAPI } from '../../services/api';

jest.mock('../../services/api', () => ({
  __esModule: true,
  helpAPI: { tagGroups: jest.fn(), suggestTags: jest.fn(), applyTags: jest.fn(), examBind: jest.fn(), close: jest.fn() }
}));

test('座位图按求助状态着色、标出顺序和帮忙的同学', () => {
  const map = helpBySeat({
    active: [
      { _id: '1', seat: 'A1', status: 'open', offer: null, text: '拖不出' },
      { _id: '2', seat: 'B2', status: 'open', offer: { helperSeat: 'C2' }, text: '列宽' },
      { _id: '3', seat: 'C1', status: 'helping', helperSeat: 'D1', text: '公式' },
      { _id: '4', seat: 'D3', status: 'teacher', text: '报错' },
      { _id: '5', seat: '', status: 'open', text: '没有座位' }
    ]
  });
  expect(map.A1).toMatchObject({ kind: 'waiting', order: 1, helperSeat: '', label: '等老师' });
  expect(map.B2).toMatchObject({ kind: 'offer', order: 2, helperSeat: 'C2', label: '派给 C2' });
  expect(map.C1).toMatchObject({ kind: 'peer', order: 3, helperSeat: 'D1', label: 'D1 帮忙' });
  expect(map.D3).toMatchObject({ kind: 'teacher', order: 4, label: '老师辅导' });
  expect(map.A1.request._id).toBe('1');
  expect(Object.keys(map)).toHaveLength(4);
  expect(helpBySeat(null)).toEqual({});
});

test('今天的记录：同一人同样内容、同样结果、没人帮忙的合成一条，并列出举手最多的学生', () => {
  const rec = (id, extra = {}) => ({ _id: id, student: 'u1', seat: 'H4', studentName: '马英钢', activityId: 'a', text: '筛选', status: 'resolved', closedBy: 'student', createdAt: 100 - Number(id), reward: { state: 'none' }, ...extra });
  const closed = [
    rec('1'), rec('2'), rec('3', { helperName: '张诗茵', reward: { state: 'pending', points: 50 } }), rec('4'),
    rec('5', { status: 'cancelled' }), rec('6', { student: 'u2', seat: 'D4', studentName: '孙嘉轩' })
  ];
  const groups = groupClosed(closed);
  expect(groups.map(g => [g._id, g.count])).toEqual([['1', 3], ['3', 1], ['5', 1], ['6', 1]]);
  expect(groups[0].firstAt).toBe(96);
  expect(frequentRaisers(closed)).toEqual([{ name: 'H4 马英钢', count: 5 }]);
  expect(frequentRaisers(closed.slice(0, 4))).toEqual([]);
});

describe('整理标签', () => {
  let container;
  let root;
  const groups = [
    { key: 'a|拖不出', activityId: 'a', activityTitle: '填充序列', tag: '拖不出', count: 2, texts: ['拖不出'] },
    { key: 'a|填充柄在哪', activityId: 'a', activityTitle: '填充序列', tag: '填充柄在哪', count: 1, texts: ['填充柄在哪'] },
    { key: 'b|缩进', activityId: 'b', activityTitle: 'Python', tag: '缩进', count: 1, texts: ['红字'] }
  ];
  beforeEach(() => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
    helpAPI.tagGroups.mockResolvedValue({ success: true, groups });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    jest.clearAllMocks();
  });
  const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
  const button = text => [...document.querySelectorAll('.ant-modal button')].find(b => b.textContent.replace(/\s/g, '').startsWith(text));
  const inputs = () => [...document.querySelectorAll('.ant-modal input')];

  test('点“AI 生成”才调用 AI，应用时只提交改过的标签', async () => {
    const onSaved = jest.fn();
    const onClose = jest.fn();
    await act(async () => { root.render(<TagTidyModal open classId="C1" onSaved={onSaved} onClose={onClose} />); });
    await flush();
    expect(helpAPI.tagGroups).toHaveBeenCalledWith('C1');
    expect(helpAPI.suggestTags).not.toHaveBeenCalled();
    expect(inputs().map(i => i.value)).toEqual(['拖不出', '填充柄在哪', '缩进']);
    expect(button('应用').disabled).toBe(true);

    helpAPI.suggestTags.mockResolvedValue({ success: true, groups: groups.map((g, i) => ({ ...g, suggested: ['自动填充', '自动填充', ''][i] })) });
    await act(async () => { button('AI生成').click(); });
    await flush();
    expect(inputs().map(i => i.value)).toEqual(['自动填充', '自动填充', '缩进']);

    helpAPI.applyTags.mockResolvedValue({ success: true, count: 3 });
    await act(async () => { button('应用2项').click(); });
    await flush();
    expect(helpAPI.applyTags).toHaveBeenCalledWith('C1', [
      { activityId: 'a', from: '拖不出', to: '自动填充' },
      { activityId: 'a', from: '填充柄在哪', to: '自动填充' }
    ]);
    expect(onSaved).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  test('AI 不可用时提示原因，仍可手动修改', async () => {
    const error = jest.spyOn(message, 'error').mockImplementation(() => {});
    helpAPI.suggestTags.mockRejectedValue({ response: { data: { message: '无法连接 AI 服务' } } });
    await act(async () => { root.render(<TagTidyModal open classId="C1" onSaved={() => {}} onClose={() => {}} />); });
    await flush();
    await act(async () => { button('AI生成').click(); });
    await flush();
    expect(error).toHaveBeenCalledWith('无法连接 AI 服务');
    error.mockRestore();
    expect(inputs().map(i => i.value)).toEqual(['拖不出', '填充柄在哪', '缩进']);
  });
});

describe('考试系统账号关联标签页', () => {
  let container;
  let root;
  const originalStyle = window.getComputedStyle;
  beforeEach(() => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    window.getComputedStyle = (el, pseudo) => { try { return originalStyle(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
    window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    window.getComputedStyle = originalStyle;
    await act(async () => root.unmount());
    container.remove();
    document.body.innerHTML = '';
    jest.clearAllMocks();
  });

  test('没有考试系统同步数据时不显示“考试关联”页，有时显示并支持关联统计', async () => {
    await act(async () => {
      root.render(
        <HelpQueueDrawer
          open
          onClose={() => {}}
          classId="C1"
          data={{ inClass: true, settings: { enabled: true }, active: [], closed: [], clusters: [], examSession: null }}
          reload={() => {}}
          now={() => Date.now()}
        />
      );
    });
    expect(document.body.textContent).not.toContain('考试关联');

    await act(async () => {
      root.render(
        <HelpQueueDrawer
          open
          onClose={() => {}}
          classId="C1"
          initialTab="exam"
          data={{
            inClass: true,
            settings: { enabled: true },
            active: [],
            closed: [],
            clusters: [],
            examSession: {
              title: 'Excel 练习',
              active: true,
              lastSyncAt: new Date().toISOString(),
              links: [
                { clientId: 'c1', identityKey: 'num:E1', examName: '张三', examNumber: 'E1', ip: '10.0.0.1', student: 'u1', studentName: '张三', username: '202401', seat: 'A1', matchBy: 'name', score: 90, maxScore: 100 },
                { clientId: 'c2', identityKey: 'num:E2', examName: '匿名', examNumber: 'E2', ip: '10.0.0.2', student: null, studentName: '', username: '', seat: '', matchBy: null, score: null, maxScore: 100 }
              ]
            }
          }}
          students={[
            { _id: 'u1', name: '张三', username: '202401', seatNumber: 'A1' },
            { _id: 'u2', name: '李四', username: '202402', seatNumber: 'A2' }
          ]}
          reload={() => {}}
          now={() => Date.now()}
        />
      );
    });
    expect(document.body.textContent).toContain('考试关联 1/2');
    expect(document.body.textContent).toContain('Excel 练习');
    expect(document.body.textContent).toContain('实时同步中');
    expect(document.body.textContent).toContain('未关联');
  });

  test('取消求助时可以同时禁用这位学生举手几分钟', async () => {
    helpAPI.close.mockResolvedValue({ success: true, banMinutes: 5 });
    const reload = jest.fn();
    const request = { _id: 'R1', seat: 'A1', studentName: '张三', status: 'open', offer: null, text: '乱写', activityTitle: '填充序列', createdAt: Date.now() };
    await act(async () => {
      root.render(
        <HelpQueueDrawer
          open
          onClose={() => {}}
          classId="C1"
          data={{ inClass: true, settings: { enabled: true }, active: [request], closed: [{ ...request, _id: 'R0', status: 'cancelled', closedBy: 'teacher', banMinutes: 10, closedAt: Date.now() }], clusters: [] }}
          reload={reload}
          now={() => Date.now()}
        />
      );
    });
    const find = text => [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === text);
    await act(async () => { find('取消').click(); });
    await act(async () => { document.querySelector('[data-testid="help-ban"]').click(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(helpAPI.close).toHaveBeenCalledWith('R1', 5);
    expect(reload).toHaveBeenCalled();
  });
});
