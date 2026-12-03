import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import AssetPanel from './AssetPanel';
import htmlProjectAPI from '../../services/htmlProjectAPI';

jest.mock('../../services/htmlProjectAPI', () => ({
    __esModule: true,
    default: {
        listAssets: jest.fn(),
        listActivityAssets: jest.fn(),
        assetBaseUrl: id => `/files/${id}/`,
        activityAssetBaseUrl: (l, a) => `/activity-files/${l}/${a}/`
    }
}));

let container;
let root;
beforeEach(() => {
    global.IS_REACT_ACT_ENVIRONMENT = true;
    window.matchMedia = jest.fn().mockImplementation(() => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
});
afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.clearAllMocks();
});

const activity = { lessonId: 'L1', activityId: 'A1' };
const cat = { name: 'cat.png', kind: 'image', mime: 'image/png', size: 2048 };
const rows = () => [...container.querySelectorAll('.asset-list .ant-list-item')];
const render = async props => { await act(async () => { root.render(<AssetPanel {...props} />); }); };

test('还没保存网页时显示老师提供的素材，计入额度，不能删除', async () => {
    htmlProjectAPI.listActivityAssets.mockResolvedValue({ data: { assets: [cat] } });
    await render({ activity, ensureProjectId: jest.fn() });
    expect(htmlProjectAPI.listActivityAssets).toHaveBeenCalledWith('L1', 'A1');
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('老师提供');
    expect(rows()[0].querySelector('.ant-btn-dangerous')).toBeNull();
    expect(rows()[0].querySelector('img').getAttribute('src')).toBe('/activity-files/L1/A1/cat.png');
    expect(container.querySelector('.asset-usage').textContent).toContain('1 / 50');
});

test('网页里同时显示老师素材和自己的素材，同名时提示用自己的', async () => {
    htmlProjectAPI.listAssets.mockResolvedValue({
        data: { assets: [cat, { ...cat, name: 'dog.png' }], shared: [cat], usage: { bytes: 6144, limit: 100 * 1024 * 1024, files: 3, maxFiles: 50, sharedFiles: 1 } }
    });
    await render({ projectId: 'P1', activity });
    expect(rows()).toHaveLength(3);
    expect(rows()[0].textContent).toContain('老师提供');
    expect(rows()[0].textContent).toContain('网页中显示你的');
    expect(rows()[1].querySelector('.ant-btn-dangerous')).not.toBeNull();
    expect(container.querySelector('.asset-usage').textContent).toContain('含老师提供的 1 个');
});

test('教师管理活动素材：可以删除，没有“插入”', async () => {
    htmlProjectAPI.listActivityAssets.mockResolvedValue({ data: { assets: [cat], usage: { bytes: 2048, limit: 50 * 1024 * 1024, files: 1, maxFiles: 25 } } });
    await render({ activity, manageActivity: true });
    expect(rows()[0].textContent).not.toContain('老师提供');
    expect(rows()[0].querySelector('.ant-btn-dangerous')).not.toBeNull();
    expect(rows()[0].textContent).not.toContain('插入');
    expect(container.querySelector('.asset-tip').textContent).toContain('每个学生的素材库');
});
