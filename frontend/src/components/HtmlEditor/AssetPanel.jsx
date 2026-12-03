import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Upload, Button, List, Popconfirm, Progress, Empty, Spin, Tooltip, Tag, message } from 'antd';
import { InboxOutlined, DeleteOutlined, VideoCameraOutlined, SoundOutlined, CodeOutlined, CopyOutlined } from '@ant-design/icons';
import htmlProjectAPI from '../../services/htmlProjectAPI';
import './HtmlEditor.css';

const MB = 1024 * 1024;
// 与服务器的限制一致，先在本地拦下过大的文件，免得白白上传
const KIND_BY_EXT = {
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image',
    mp4: 'video', webm: 'video',
    mp3: 'audio', m4a: 'audio', wav: 'audio', ogg: 'audio'
};
const KIND_LIMIT = { image: 5 * MB, audio: 10 * MB, video: 30 * MB };
const KIND_LABEL = { image: '图片', audio: '音频', video: '视频' };
const ACCEPT = Object.keys(KIND_BY_EXT).map(ext => `.${ext}`).join(',');

// 学生每个网页的素材额度（与服务器一致，老师提供的素材也计入）
const STUDENT_LIMIT = { bytes: 100 * MB, files: 50 };

const formatSize = bytes => (bytes >= MB ? `${(bytes / MB).toFixed(1)}MB` : `${Math.max(1, Math.round(bytes / 1024))}KB`);
const baseName = name => name.replace(/\.[^.]+$/, '');

/** 插入到代码里的标签 */
export function assetSnippet(asset) {
    if (asset.kind === 'video') return `<video src="${asset.name}" controls width="480"></video>`;
    if (asset.kind === 'audio') return `<audio src="${asset.name}" controls></audio>`;
    return `<img src="${asset.name}" alt="${baseName(asset.name)}" width="300">`;
}

/**
 * 网页素材面板：上传图片、视频、音频，点“插入”把对应标签放到光标处。
 * 学生（默认）：管理自己网页的素材。projectId 为空（课时活动里还没保存过）时，上传前先调用 ensureProjectId 保存一次。
 *   传入 activity { lessonId, activityId } 时同时列出老师给该活动上传的公共素材（只能使用，计入学生的素材额度）。
 * 教师（manageActivity）：管理 activity 的公共素材。
 */
const AssetPanel = ({ projectId, ensureProjectId, activity, manageActivity = false, readOnly = false, onInsert, onChanged }) => {
    const [assets, setAssets] = useState([]);
    const [shared, setShared] = useState([]);
    const [usage, setUsage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(null); // { name, percent }
    const queue = useRef(Promise.resolve());
    const lessonId = activity?.lessonId;
    const activityId = activity?.activityId;

    const applyList = useCallback((data) => {
        setAssets(data?.assets || []);
        if (data && 'shared' in data) setShared(data.shared || []);
        setUsage(data?.usage || null);
    }, []);

    // 素材文件地址：自己的网页 > 活动公共素材
    const fileBase = projectId && !manageActivity
        ? htmlProjectAPI.assetBaseUrl(projectId)
        : (lessonId && activityId ? htmlProjectAPI.activityAssetBaseUrl(lessonId, activityId) : '');

    useEffect(() => {
        let request = null;
        if (manageActivity) {
            if (lessonId && activityId) request = htmlProjectAPI.listActivityAssets(lessonId, activityId).then(r => r.data);
        } else if (projectId) {
            request = htmlProjectAPI.listAssets(projectId).then(r => r.data);
        } else if (lessonId && activityId) {
            // 还没保存过网页：只有老师提供的素材
            request = htmlProjectAPI.listActivityAssets(lessonId, activityId).then(r => {
                const list = r.data?.assets || [];
                const bytes = list.reduce((total, a) => total + a.size, 0);
                return { assets: [], shared: list, usage: { bytes, limit: STUDENT_LIMIT.bytes, files: list.length, maxFiles: STUDENT_LIMIT.files } };
            });
        }
        if (!request) { applyList(null); setShared([]); return undefined; }
        let cancelled = false;
        setLoading(true);
        request
            .then(data => { if (!cancelled) applyList(data); })
            .catch(() => { if (!cancelled) message.error('获取素材失败'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [projectId, lessonId, activityId, manageActivity, applyList]);

    const uploadOne = async (file) => {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const kind = KIND_BY_EXT[ext];
        if (!kind) {
            message.error(`${file.name}：只能上传图片 png、jpg、gif、webp，视频 mp4、webm，音频 mp3、m4a、wav、ogg`);
            return;
        }
        if (file.size > KIND_LIMIT[kind]) {
            message.error(`${file.name}：${KIND_LABEL[kind]}不能超过 ${formatSize(KIND_LIMIT[kind])}，这个文件有 ${formatSize(file.size)}`);
            return;
        }
        try {
            const progress = percent => setUploading({ name: file.name, percent });
            let result;
            setUploading({ name: file.name, percent: 0 });
            if (manageActivity) {
                result = await htmlProjectAPI.uploadActivityAsset(lessonId, activityId, file, progress);
            } else {
                const id = projectId || (ensureProjectId && await ensureProjectId());
                if (!id) throw new Error('网页还没有保存，请先点击保存');
                result = await htmlProjectAPI.uploadAsset(id, file, progress);
            }
            applyList(result.data);
            const asset = result.data.asset;
            message.success(asset.name === file.name ? `已上传 ${asset.name}` : `已上传，素材名为 ${asset.name}`);
            onChanged && onChanged();
        } catch (error) {
            message.error(`${file.name}：${error.response?.data?.message || error.message || '上传失败'}`);
        } finally {
            setUploading(null);
        }
    };

    // 一次选多个文件时依次上传，避免同时抢同一个名字
    const customRequest = ({ file, onSuccess }) => {
        queue.current = queue.current.then(() => uploadOne(file)).then(() => onSuccess && onSuccess());
    };

    const handleDelete = async (asset) => {
        try {
            const result = manageActivity
                ? await htmlProjectAPI.deleteActivityAsset(lessonId, activityId, asset.name)
                : await htmlProjectAPI.deleteAsset(projectId, asset.name);
            applyList(result.data);
            onChanged && onChanged();
        } catch (error) {
            message.error(error.response?.data?.message || '删除失败');
        }
    };

    const copyName = (name) => {
        navigator.clipboard.writeText(name)
            .then(() => message.success(`已复制 ${name}`))
            .catch(() => message.error('复制失败'));
    };

    const thumb = (asset) => {
        if (asset.kind === 'image') {
            return <img className="asset-thumb" src={fileBase + encodeURIComponent(asset.name)} alt={asset.name} />;
        }
        return (
            <span className="asset-thumb asset-thumb-icon">
                {asset.kind === 'video' ? <VideoCameraOutlined /> : <SoundOutlined />}
            </span>
        );
    };

    const ownNames = new Set(assets.map(a => a.name));
    const items = [
        ...shared.map(asset => ({ ...asset, shared: true, shadowed: ownNames.has(asset.name) })),
        ...assets
    ];
    const canEdit = !readOnly;

    const renderItem = asset => (
        <List.Item
            key={`${asset.shared ? 'shared' : 'own'}-${asset.name}`}
            actions={[
                canEdit && !manageActivity && (
                    <Tooltip title="插入到光标处" key="insert">
                        <Button size="small" type="link" icon={<CodeOutlined />} onClick={() => onInsert && onInsert(assetSnippet(asset))}>插入</Button>
                    </Tooltip>
                ),
                <Tooltip title="复制素材名" key="copy">
                    <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copyName(asset.name)} />
                </Tooltip>,
                canEdit && !asset.shared && (
                    <Popconfirm
                        key="delete"
                        title={`删除 ${asset.name}？`}
                        description={manageActivity ? '学生网页里引用它的地方将不再显示（已提交的作业不受影响）' : '网页里引用它的地方将不再显示'}
                        okText="删除"
                        cancelText="取消"
                        onConfirm={() => handleDelete(asset)}
                    >
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                )
            ].filter(Boolean)}
        >
            <List.Item.Meta
                avatar={thumb(asset)}
                title={(
                    <span className="asset-title">
                        <span className="asset-name" title={asset.name}>{asset.name}</span>
                        {asset.shared && <Tag color="blue" className="asset-shared-tag">老师提供</Tag>}
                    </span>
                )}
                description={asset.shadowed ? `${formatSize(asset.size)}，与你的素材同名，网页中显示你的` : formatSize(asset.size)}
            />
        </List.Item>
    );

    const tip = manageActivity
        ? <>这里上传的素材会出现在每个学生的素材库中，学生在代码里写素材名就能使用，例如 <code>&lt;img src="cat.png"&gt;</code>。素材计入学生每个网页的素材额度（{formatSize(STUDENT_LIMIT.bytes)}、{STUDENT_LIMIT.files} 个）。</>
        : <>上传后，在代码里写素材名就能使用，例如 <code>&lt;img src="cat.png"&gt;</code>。点“插入”会把标签放到光标处。</>;

    return (
        <div className="asset-panel">
            <div className="asset-tip">{tip}</div>
            {canEdit && (
                <Upload.Dragger
                    multiple
                    accept={ACCEPT}
                    showUploadList={false}
                    customRequest={customRequest}
                    disabled={!!uploading}
                >
                    <p className="ant-upload-drag-icon"><InboxOutlined /></p>
                    <p className="ant-upload-text">点击或拖入文件上传</p>
                    <p className="ant-upload-hint">图片不超过 5MB，视频 mp4/webm 不超过 30MB，音频不超过 10MB</p>
                </Upload.Dragger>
            )}
            {uploading && (
                <div className="asset-uploading">
                    <div className="asset-uploading-name">正在上传 {uploading.name}</div>
                    <Progress percent={uploading.percent} size="small" />
                </div>
            )}
            {usage && (
                <div className="asset-usage">
                    已用 {formatSize(usage.bytes)} / {formatSize(usage.limit)}，{usage.files} / {usage.maxFiles} 个素材
                    {usage.sharedFiles > 0 && `（含老师提供的 ${usage.sharedFiles} 个）`}
                </div>
            )}
            <Spin spinning={loading}>
                {items.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有素材" />
                ) : (
                    <List className="asset-list" dataSource={items} renderItem={renderItem} />
                )}
            </Spin>
        </div>
    );
};

export default AssetPanel;
