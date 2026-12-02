import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Upload, Button, List, Popconfirm, Progress, Empty, Spin, Tooltip, message } from 'antd';
import { InboxOutlined, DeleteOutlined, VideoCameraOutlined, SoundOutlined, CodeOutlined, CopyOutlined } from '@ant-design/icons';
import htmlProjectAPI from '../../services/htmlProjectAPI';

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
 * projectId 为空（课时活动里还没保存过）时，上传前先调用 ensureProjectId 保存一次。
 */
const AssetPanel = ({ projectId, ensureProjectId, readOnly = false, onInsert, onChanged }) => {
    const [assets, setAssets] = useState([]);
    const [usage, setUsage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(null); // { name, percent }
    const queue = useRef(Promise.resolve());

    const applyList = useCallback((data) => {
        setAssets(data?.assets || []);
        setUsage(data?.usage || null);
    }, []);

    useEffect(() => {
        if (!projectId) { applyList(null); return undefined; }
        let cancelled = false;
        setLoading(true);
        htmlProjectAPI.listAssets(projectId)
            .then(result => { if (!cancelled) applyList(result.data); })
            .catch(() => { if (!cancelled) message.error('获取素材失败'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [projectId, applyList]);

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
            const id = projectId || (ensureProjectId && await ensureProjectId());
            if (!id) throw new Error('网页还没有保存，请先点击保存');
            setUploading({ name: file.name, percent: 0 });
            const result = await htmlProjectAPI.uploadAsset(id, file, percent => setUploading({ name: file.name, percent }));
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
            const result = await htmlProjectAPI.deleteAsset(projectId, asset.name);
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
            return <img className="asset-thumb" src={htmlProjectAPI.assetBaseUrl(projectId) + encodeURIComponent(asset.name)} alt={asset.name} />;
        }
        return (
            <span className="asset-thumb asset-thumb-icon">
                {asset.kind === 'video' ? <VideoCameraOutlined /> : <SoundOutlined />}
            </span>
        );
    };

    return (
        <div className="asset-panel">
            <div className="asset-tip">
                上传后，在代码里写素材名就能使用，例如 <code>&lt;img src="cat.png"&gt;</code>。
                点“插入”会把标签放到光标处。
            </div>
            {!readOnly && (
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
                </div>
            )}
            <Spin spinning={loading}>
                {assets.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有素材" />
                ) : (
                    <List
                        className="asset-list"
                        dataSource={assets}
                        renderItem={asset => (
                            <List.Item
                                key={asset.name}
                                actions={[
                                    !readOnly && (
                                        <Tooltip title="插入到光标处" key="insert">
                                            <Button size="small" type="link" icon={<CodeOutlined />} onClick={() => onInsert && onInsert(assetSnippet(asset))}>插入</Button>
                                        </Tooltip>
                                    ),
                                    <Tooltip title="复制素材名" key="copy">
                                        <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copyName(asset.name)} />
                                    </Tooltip>,
                                    !readOnly && (
                                        <Popconfirm
                                            key="delete"
                                            title={`删除 ${asset.name}？`}
                                            description="网页里引用它的地方将不再显示"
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
                                    title={<span className="asset-name" title={asset.name}>{asset.name}</span>}
                                    description={formatSize(asset.size)}
                                />
                            </List.Item>
                        )}
                    />
                )}
            </Spin>
        </div>
    );
};

export default AssetPanel;
