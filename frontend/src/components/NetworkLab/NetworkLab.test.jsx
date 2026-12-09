import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import NetworkLab from './NetworkLab';

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.ResizeObserver = window.ResizeObserver || class { observe() {} unobserve() {} disconnect() {} };
  localStorage.clear();
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const cards = () => [...container.querySelectorAll('.lab-card')];

test('home lists seven experiments and each one opens with tasks, knowledge and a quiz', async () => {
  await act(async () => root.render(<NetworkLab />));
  expect(cards()).toHaveLength(7);
  for (let i = 0; i < 7; i++) {
    await act(async () => Simulate.click(cards()[i]));
    expect(container.querySelector('.lab-page')).not.toBeNull();
    expect(container.querySelectorAll('.lab-tasks li').length).toBeGreaterThan(2);
    expect(container.textContent).toContain('知识点');
    expect(container.textContent).toContain('检验一下');
    await act(async () => Simulate.click(container.querySelector('.lab-page-head button')));
  }
});

test('answering every quiz question correctly completes the quiz task and is saved', async () => {
  localStorage.setItem('user', JSON.stringify({ _id: 's1' }));
  await act(async () => root.render(<NetworkLab />));
  const ipCard = cards().find(c => c.textContent.includes('IP 地址'));
  await act(async () => Simulate.click(ipCard));
  const answers = [2, 2, 1];
  const items = [...container.querySelectorAll('.lab-quiz-item')];
  for (let i = 0; i < items.length; i++) {
    await act(async () => Simulate.click(items[i].querySelectorAll('.lab-quiz-option')[answers[i]]));
  }
  expect(container.querySelector('.lab-page-progress').textContent).toContain('任务 1/4');
  expect(JSON.parse(localStorage.getItem('networkLab:v2')).s1.ip).toContain('quiz');
});

test('the routing lab marks a hand-picked shortest path as done', async () => {
  await act(async () => root.render(<NetworkLab />));
  await act(async () => Simulate.click(cards().find(c => c.textContent.includes('路由选择'))));
  // A-B-D-E-G = 2 + 4 + 2 + 3 = 11；A-C-D-E-G = 5 + 1 + 2 + 3 = 11，都是最短
  const node = id => [...container.querySelectorAll('.rt-node')].find(g => g.textContent === id);
  for (const id of ['C', 'D', 'E', 'G']) await act(async () => Simulate.click(node(id)));
  const check = [...container.querySelectorAll('button')].find(b => b.textContent.includes('检查'));
  await act(async () => Simulate.click(check));
  expect(container.querySelector('.lab-tasks li.is-done')).not.toBeNull();
});
