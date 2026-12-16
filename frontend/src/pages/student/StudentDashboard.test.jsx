import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import StudentDashboard from './StudentDashboard';
import { getShopItems } from '../../services/pointShopService';

jest.mock('../../hooks/usePageTitle', () => () => {});
jest.mock('../../layouts/StudentHeader', () => () => null);
jest.mock('./StudentHome', () => () => <div>HOME</div>);
jest.mock('../../components/Course/student/CourseAIHelper', () => () => null);
jest.mock('../../components/Course/student/CourseList', () => () => null);
jest.mock('../../components/Typing/TypingPractice', () => () => <div>TYPING</div>);
jest.mock('../teacher/StudentDailyScore', () => () => null);
jest.mock('./PointShop', () => () => null);
jest.mock('../../components/games/GameCenter', () => () => null);
jest.mock('../../components/NetworkLab/NetworkLab', () => () => null);
jest.mock('../../components/Quiz/student/QuizPracticeModule', () => () => null);
jest.mock('../../services/pointShopService', () => ({ getShopItems: jest.fn() }));
jest.mock('./AiTools', () => () => <div>AI TOOLS</div>);
jest.mock('./AppearanceSettings', () => () => <div>APPEARANCE</div>);
jest.mock('../../services/api', () => ({ aiToolAPI: { list: () => Promise.resolve({ data: { tools: [] } }) } }));

let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  getShopItems.mockResolvedValue({ success: true, hasGameItems: false });
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); });

const render = async (url) => {
  await act(async () => root.render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/student/dashboard" element={<StudentDashboard />} />
        <Route path="/student/email" element={<div>EMAIL PAGE</div>} />
      </Routes>
    </MemoryRouter>
  ));
};

test('home tab renders StudentHome inside grouped menu; page tabs navigate', async () => {
  await render('/student/dashboard');
  expect(container.textContent).toContain('HOME');
  const groups = [...container.querySelectorAll('.ant-menu-item-group-title')].map(g => g.textContent);
  expect(groups).toEqual(['学习', '工具', '其他']);
  const email = [...container.querySelectorAll('.ant-menu-item')].find(i => i.textContent === '邮件');
  await act(async () => email.click());
  expect(container.textContent).toContain('EMAIL PAGE');
});

test('?tab=email opens the email page', async () => {
  await render('/student/dashboard?tab=email');
  expect(container.textContent).toContain('EMAIL PAGE');
});

test('?tab=appearance opens the appearance page from the menu', async () => {
  await render('/student/dashboard?tab=appearance');
  expect(container.textContent).toContain('APPEARANCE');
  const item = [...container.querySelectorAll('.ant-menu-item')].find(i => i.textContent === '界面外观');
  expect(item.className).toContain('ant-menu-item-selected');
});
