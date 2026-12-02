import React, { useState, useEffect } from 'react';
import { Modal, Radio, Space, Button, Typography } from 'antd';

const { Text } = Typography;

export const SCOPE_LABEL = { class: '本班可见', grade: '本年级可见', all: '所有人可见' };
export const SCOPE_COLOR = { class: 'blue', grade: 'purple', all: 'green' };
/** 旧作品没有发布范围，按所有人可见 */
export const scopeOf = project => project?.publishScope || 'all';

const SCOPE_OPTIONS = [
    { value: 'class', desc: '只有同班同学和老师能看到' },
    { value: 'grade', desc: '同一年级的同学和老师能看到' },
    { value: 'all', desc: '全校同学都能看到' }
];

/**
 * 选择作品的发布范围。
 * mode="publish"：第一次发布（显示积分说明）；mode="change"：已发布，修改范围或取消发布。
 */
const PublishScopeModal = ({ open, mode = 'publish', initialScope = 'class', pointCost, onConfirm, onUnpublish, onCancel }) => {
    const [scope, setScope] = useState(initialScope);
    const [busy, setBusy] = useState(null);

    useEffect(() => { if (open) setScope(initialScope); }, [open, initialScope]);

    const run = (key, action) => async () => {
        setBusy(key);
        try {
            await action();
        } finally {
            setBusy(null);
        }
    };

    const isChange = mode === 'change';
    return (
        <Modal
            title={isChange ? '作品发布设置' : '发布作品'}
            open={open}
            onCancel={onCancel}
            maskClosable={!busy}
            footer={[
                isChange && onUnpublish && (
                    <Button key="unpublish" danger loading={busy === 'unpublish'} disabled={!!busy && busy !== 'unpublish'} onClick={run('unpublish', onUnpublish)} style={{ float: 'left' }}>
                        取消发布
                    </Button>
                ),
                <Button key="cancel" onClick={onCancel} disabled={!!busy}>取消</Button>,
                <Button key="ok" type="primary" loading={busy === 'ok'} disabled={!!busy && busy !== 'ok'} onClick={run('ok', () => onConfirm(scope))}>
                    {isChange ? '保存' : '发布'}
                </Button>
            ].filter(Boolean)}
        >
            <div style={{ marginBottom: 12 }}>谁可以在作品展示中看到这个网页：</div>
            <Radio.Group value={scope} onChange={e => setScope(e.target.value)}>
                <Space direction="vertical">
                    {SCOPE_OPTIONS.map(option => (
                        <Radio key={option.value} value={option.value}>
                            <span style={{ fontWeight: 500 }}>{SCOPE_LABEL[option.value]}</span>
                            <Text type="secondary" style={{ marginLeft: 8, fontSize: 13 }}>{option.desc}</Text>
                        </Radio>
                    ))}
                </Space>
            </Radio.Group>
            {!isChange && pointCost != null && (
                <div style={{ marginTop: 16, padding: '8px 12px', background: '#fffbe6', borderRadius: 6, fontSize: 13 }}>
                    发布将消耗 <Text type="danger" strong>{pointCost}</Text> 积分，每人最多发布 2 个作品。发布后修改范围不再扣积分。
                </div>
            )}
        </Modal>
    );
};

export default PublishScopeModal;
