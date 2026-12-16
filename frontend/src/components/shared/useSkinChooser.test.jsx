import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import useSkinChooser from './useSkinChooser';
import { previewPalette, saveMySkin, savePalette } from '../../theme/skin';

const state = {
  skin: 'material', def: { value: 'material', defaultPalette: { primary: '#6750a4' } },
  paletteValue: 'default', palette: null, owned: ['sky'], price: 200,
};
jest.mock('../../theme/skin', () => ({
  useSkinState: () => state,
  paletteIsFree: (s, v) => !s.price || v === 'default' || v === s.paletteValue || s.owned.includes(v),
  previewPalette: jest.fn(),
  saveMySkin: jest.fn(() => Promise.resolve()),
  savePalette: jest.fn(() => Promise.resolve()),
}));

let chooser;
const Probe = () => { chooser = useSkinChooser(); return null; };
let container, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  container = document.createElement('div');
  root = createRoot(container);
});

test('unowned palettes are previewed until confirmed; owned and default are saved at once', async () => {
  await act(async () => root.render(<Probe />));
  await act(async () => chooser.choosePalette('sky'));
  expect(savePalette).toHaveBeenCalledWith('sky');
  await act(async () => chooser.choosePalette('rose'));
  expect(chooser.pending).toBe('rose');
  expect(previewPalette).toHaveBeenLastCalledWith('rose');
  expect(savePalette).toHaveBeenCalledTimes(1);
  await act(async () => chooser.confirm());
  expect(savePalette).toHaveBeenLastCalledWith('rose');
  expect(chooser.pending).toBe(null);
  await act(async () => root.unmount());
});

test('cancel, switching appearance or leaving the page undoes the preview', async () => {
  await act(async () => root.render(<Probe />));
  await act(async () => chooser.choosePalette('violet'));
  await act(async () => chooser.cancel());
  expect(previewPalette).toHaveBeenLastCalledWith(null);
  await act(async () => chooser.choosePalette('violet'));
  await act(async () => chooser.chooseSkin('clay'));
  expect(chooser.pending).toBe(null);
  expect(saveMySkin).toHaveBeenCalledWith('clay');
  await act(async () => chooser.choosePalette('orange'));
  previewPalette.mockClear();
  await act(async () => root.unmount());
  expect(previewPalette).toHaveBeenCalledWith(null);
});
