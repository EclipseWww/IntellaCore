import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AiUsagePanel from './AiUsagePanel';

const mockSummary = {
  data: {
    totals: { totalTokens: 12345, promptTokens: 10000, completionTokens: 2345, calls: 3, errors: 1, activeUsers: 1, estimated: false },
    byFeature: [{ feature: 'assistant', calls: 1, tokens: 345 }, { feature: 'tool', calls: 2, tokens: 12000 }],
    byDay: [],
    users: [
      { userId: 'u1', name: '张三', username: 's1', role: 'student', class: { grade: 2024, name: 1 }, totalTokens: 12345, promptTokens: 10000, completionTokens: 2345, assistantCalls: 1, assistantTokens: 345, toolCalls: 2, toolTokens: 12000, otherCalls: 0, otherTokens: 0, errors: 1, estimated: false, lastAt: new Date().toISOString() },
      { userId: 'u2', name: '李四', username: 's2', role: 'student', class: { grade: 2024, name: 1 }, totalTokens: 0, promptTokens: 0, completionTokens: 0, assistantCalls: 0, assistantTokens: 0, toolCalls: 0, toolTokens: 0, otherCalls: 0, otherTokens: 0, errors: 0, estimated: false, lastAt: null }
    ]
  }
};
const mockCalls = [];
jest.mock('../../services/api', () => ({
  aiUsageAPI: {
    summary: (params) => { mockCalls.push(params); return Promise.resolve(mockSummary); },
    records: () => Promise.resolve({ data: { total: 0, page: 1, records: [] } })
  }
}));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom 的选择器引擎处理 antd 固定列样式时会抛错，测试里忽略样式计算
  const original = window.getComputedStyle;
  window.getComputedStyle = (el, pseudo) => { try { return original(el, pseudo); } catch { return { getPropertyValue: () => '' }; } };
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

test('shows totals, per-feature tokens and one row per student (including students who never used AI)', async () => {
  await act(async () => root.render(<AiUsagePanel classes={[]} />));
  const text = container.textContent;
  expect(mockCalls[0]).toEqual(expect.objectContaining({ from: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), to: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
  expect(text).toContain('12,345');
  expect(text).toContain('AI 工具 12,000');
  expect(text).toContain('张三');
  expect(text).toContain('李四');
  expect(text).toContain('未使用');
});
