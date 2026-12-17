import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  closeCustomSkinEditor, openCustomSkinEditor, useCustomSkinEditorMount, useCustomSkinSession,
} from './customSkinSession';
import { previewCustomSkin } from '../../theme/skin';

jest.mock('../../theme/skin', () => ({ previewCustomSkin: jest.fn() }));

const Editor = () => { useCustomSkinEditorMount(); return null; };
let latest;
global.IS_REACT_ACT_ENVIRONMENT = true;
const render = (el) => {
  const root = createRoot(document.createElement('div'));
  act(() => root.render(el));
  return { unmount: () => act(() => root.unmount()) };
};
const Probe = () => { latest = useCustomSkinSession(); return null; };

beforeEach(() => { jest.useFakeTimers(); act(() => closeCustomSkinEditor(false)); previewCustomSkin.mockClear(); });
afterEach(() => jest.useRealTimers());

test('预览换了布局、编辑器重新挂载时，设计不中断', () => {
  render(<Probe />);
  act(() => openCustomSkinEditor({ radius: 3 }));
  const first = render(<Editor />);
  first.unmount();
  const second = render(<Editor />); // 同一次渲染里重新挂上
  act(() => { jest.runAllTimers(); });
  expect(latest.params.radius).toBe(3);
  expect(previewCustomSkin).not.toHaveBeenCalledWith(null);
  second.unmount();
  act(() => { jest.runAllTimers(); });
});

test('离开页面（编辑器没有再挂上）时结束设计并恢复原来的皮肤', () => {
  render(<Probe />);
  act(() => openCustomSkinEditor(null));
  const editor = render(<Editor />);
  editor.unmount();
  act(() => { jest.runAllTimers(); });
  expect(latest).toBeNull();
  expect(previewCustomSkin).toHaveBeenLastCalledWith(null);
});
