import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import StudentHeader from './StudentHeader';
import { useHelp } from '../components/Help/HelpDesk';

jest.mock('../components/shared/PointsDisplay', () => () => <span>POINTS</span>);
jest.mock('../utils/siteBranding', () => ({ useSiteBranding: () => ({ siteName: '教学平台' }) }));
jest.mock('../components/Help/HelpDesk', () => ({ useHelp: jest.fn() }));

let container;
let root;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  localStorage.setItem('user', JSON.stringify({ name: '张三' }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  jest.clearAllMocks();
});

const renderHeader = async () => {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <StudentHeader />
      </MemoryRouter>
    );
  });
};

test('未联动考试系统时不显示考试关联标签', async () => {
  useHelp.mockReturnValue(null);
  await renderHeader();
  expect(container.textContent).not.toContain('考试已关联');
  expect(container.textContent).not.toContain('考试未关联');
});

test('联动考试系统时分别展示已关联与未关联状态', async () => {
  useHelp.mockReturnValue({
    state: {
      examLink: { title: 'Excel 练习', active: true, linked: true, examName: '张三', ip: '10.0.0.1', score: 90, maxScore: 100 }
    }
  });
  await renderHeader();
  expect(container.textContent).toContain('考试已关联 · 90分');

  useHelp.mockReturnValue({
    state: {
      examLink: { title: 'Excel 练习', active: true, linked: false }
    }
  });
  await renderHeader();
  expect(container.textContent).toContain('考试未关联');
});
