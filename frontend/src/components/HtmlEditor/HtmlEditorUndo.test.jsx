import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import HtmlEditor from './HtmlEditor';
import { changedCaret } from './useUndoHistory';

jest.mock('../../services/htmlProjectAPI', () => ({
    __esModule: true,
    default: { getProjects: jest.fn(), getPublishedProjects: jest.fn(), assetBaseUrl: id => `/files/${id}/` },
    assetBaseUrl: id => `/files/${id}/`
}));

let container;
let root;
let now;
beforeEach(() => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
    now = 1000000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});
afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.restoreAllMocks();
});

const textarea = () => container.querySelector('textarea');
const undoButton = () => container.querySelector('button[aria-label="撤销"]');
const redoButton = () => container.querySelector('button[aria-label="重做"]');

async function render(props = {}) {
    await act(async () => { root.render(<HtmlEditor initialCode="<p>hi</p>" {...props} />); });
}
async function type(value, pauseMs = 50) {
    now += pauseMs;
    await act(async () => { Simulate.change(textarea(), { target: { value } }); });
}
async function key(init) {
    await act(async () => { Simulate.keyDown(textarea(), { nativeEvent: { isComposing: false }, ...init }); });
}

test('连续打字合并为一步，停顿超过 1 秒算新的一步', async () => {
    await render();
    expect(undoButton().disabled).toBe(true);
    await type('<p>hi!</p>');
    await type('<p>hi!!</p>');
    await type('<p>hi!!?</p>', 1500);
    expect(undoButton().disabled).toBe(false);

    await key({ key: 'z', ctrlKey: true });
    expect(textarea().value).toBe('<p>hi!!</p>');
    await key({ key: 'z', ctrlKey: true });
    expect(textarea().value).toBe('<p>hi</p>');
    expect(undoButton().disabled).toBe(true);

    await key({ key: 'y', ctrlKey: true });
    expect(textarea().value).toBe('<p>hi!!</p>');
    await key({ key: 'Z', ctrlKey: true, shiftKey: true });
    expect(textarea().value).toBe('<p>hi!!?</p>');
    expect(redoButton().disabled).toBe(true);
});

test('Tab 缩进和快捷标签可以撤销（以前会清空浏览器的撤销记录）', async () => {
    await render();
    textarea().selectionStart = textarea().selectionEnd = 0;
    await key({ key: 'Tab' });
    expect(textarea().value).toBe('    <p>hi</p>');

    const h1 = [...container.querySelectorAll('.quick-tag-btn')].find(b => b.textContent === '<h1>');
    textarea().selectionStart = textarea().selectionEnd = textarea().value.length;
    await act(async () => { h1.click(); });
    expect(textarea().value).toBe('    <p>hi</p><h1>标题</h1>');

    await act(async () => { undoButton().click(); });
    expect(textarea().value).toBe('    <p>hi</p>');
    await act(async () => { undoButton().click(); });
    expect(textarea().value).toBe('<p>hi</p>');
    await act(async () => { redoButton().click(); });
    expect(textarea().value).toBe('    <p>hi</p>');
});

test('右键菜单的撤销（historyUndo）也使用编辑器的记录', async () => {
    await render();
    await type('<p>hello</p>');
    const event = new Event('beforeinput', { bubbles: true, cancelable: true });
    event.inputType = 'historyUndo';
    await act(async () => { textarea().dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(textarea().value).toBe('<p>hi</p>');
});

test('撤销后又输入新内容，重做记录清空', async () => {
    await render();
    await type('<p>a</p>');
    await key({ key: 'z', ctrlKey: true });
    expect(redoButton().disabled).toBe(false);
    await type('<p>b</p>', 2000);
    expect(redoButton().disabled).toBe(true);
});

test('有未保存的修改时，外部传回的代码不会覆盖正在输入的内容', async () => {
    await render();
    await type('<p>正在输入</p>');
    await act(async () => { root.render(<HtmlEditor initialCode="<p>刚保存的旧版本</p>" />); });
    expect(textarea().value).toBe('<p>正在输入</p>');
});

test('只读时不能撤销', async () => {
    await render({ readOnly: true });
    expect(undoButton()).toBeNull();
});

test('光标放在改动结束处', () => {
    expect(changedCaret('<p>hi</p>', '<p>hello</p>')).toBe(8);
    expect(changedCaret('<p>hello</p>', '<p>hi</p>')).toBe(5);
    expect(changedCaret('abc', 'abc')).toBe(3);
});

async function clickReset() {
    // 重置按钮在互动教程抽屉里，点击后直接重置，不再弹确认框
    const tutorialBtn = [...container.querySelectorAll('button')].find(b => b.textContent.includes('互动教程'));
    await act(async () => { tutorialBtn.click(); });
    const resetBtn = [...document.querySelectorAll('button')].find(b => b.textContent.replace(/\s/g, '') === '重置代码');
    await act(async () => { resetBtn.click(); });
}

test('重置代码：有教师模板时恢复为教师模板，可以撤销', async () => {
    await render({ resetCode: '<p>老师的模板</p>' });
    await type('<p>学生改过</p>');
    await clickReset();
    expect(document.querySelector('.ant-modal-confirm')).toBeNull();
    expect(textarea().value).toBe('<p>老师的模板</p>');
    await act(async () => { undoButton().click(); });
    expect(textarea().value).toBe('<p>学生改过</p>');
});

test('重置代码：没有教师模板时恢复为空白网页模板', async () => {
    await render();
    await type('<p>学生改过</p>');
    await clickReset();
    expect(textarea().value).toContain('<h1>Hello World</h1>');
});

describe('检查元素', () => {
    const CODE = '<body>\n<h1>标题</h1>\n<p>段落</p>\n</body>';
    const iframe = () => container.querySelector('iframe');
    const fromPreview = async data => {
        await act(async () => {
            window.dispatchEvent(new MessageEvent('message', { data, source: iframe().contentWindow }));
        });
    };

    test('预览中只给元素加序号，学生的代码不变', async () => {
        await render({ initialCode: CODE });
        expect(iframe().getAttribute('srcdoc')).toContain('<h1 data-ic="1">');
        expect(textarea().value).toBe(CODE);
    });

    test('在预览中点了元素，代码中选中对应的代码', async () => {
        await render({ initialCode: CODE });
        await fromPreview({ type: 'IC_PICK', id: 2 });
        const { selectionStart, selectionEnd, value } = textarea();
        expect(value.slice(selectionStart, selectionEnd)).toBe('<p>段落</p>');
        expect(container.querySelector('.inspect-badge').textContent).toBe('<p>');
    });

    test('在代码中选中内容，通知预览标出对应元素；检查按钮可开关', async () => {
        await render({ initialCode: CODE });
        const posted = jest.spyOn(iframe().contentWindow, 'postMessage');
        const start = CODE.indexOf('标题');
        textarea().setSelectionRange(start, start + 2);
        await act(async () => { Simulate.select(textarea()); });
        expect(posted).toHaveBeenCalledWith({ type: 'IC_HIGHLIGHT', id: 1, scroll: true }, '*');

        const toggle = container.querySelector('button[aria-label="检查元素"]');
        await act(async () => { toggle.click(); });
        expect(posted).toHaveBeenCalledWith({ type: 'IC_INSPECT', on: true }, '*');
        await fromPreview({ type: 'IC_EXIT' });
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
    });
});

test('检查模式下按 Esc 退出', async () => {
    await render();
    const toggle = container.querySelector('button[aria-label="检查元素"]');
    await act(async () => { toggle.click(); });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
});
