import { injectSdk, SDK_SOURCE } from './intellaSdk';

test('the SDK is valid script and never closes its own script tag', () => {
  expect(() => new Function(SDK_SOURCE)).not.toThrow(); // eslint-disable-line no-new-func
  expect(SDK_SOURCE).not.toMatch(/<\/script/i);
});

test('the SDK goes at the start of <head>, after <html>, or after the DOCTYPE (never before it)', () => {
  const withHead = injectSdk('<!DOCTYPE html><html><head><title>t</title></head><body><header>x</header></body></html>');
  expect(withHead.indexOf('<script>')).toBe(withHead.indexOf('<head>') + '<head>'.length);
  const noHead = injectSdk('<!doctype html>\n<html lang="zh"><body><header></header></body></html>');
  expect(noHead.indexOf('<script>')).toBe(noHead.indexOf('<html lang="zh">') + '<html lang="zh">'.length);
  expect(injectSdk('<!DOCTYPE html><div>x</div>').startsWith('<!DOCTYPE html><script>')).toBe(true);
  expect(injectSdk('<div>x</div>').startsWith('<script>')).toBe(true);
});
