import React, { useState, useEffect } from 'react';
import { Timeline, Tag, Spin, Empty, Button, Typography, Space } from 'antd';
import { quizAPI } from '../../../services/api';

const { Text } = Typography;

const ACTION = {
    create: { label: '创建', color: 'green' },
    update: { label: '修改', color: 'blue' },
    copy: { label: '另存为新题目', color: 'cyan' },
    delete: { label: '删除（移到回收站）', color: 'red' },
    restore: { label: '还原', color: 'orange' }
};

const MODE_LABEL = {
    SYNC_ALL: '同步更新到所有测验',
    PROTECT_SUBMITTED: '已提交的测验保留旧版本',
    CREATE_NEW: '另存为新题目，原题不变'
};

export const formatTime = value => (value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '');
const nameOf = user => user?.name || '未知用户';

const optionText = (option, index) => {
    const mark = option.isCorrect ? '（正确）' : '';
    const value = option.value != null ? `（${option.value} 分）` : '';
    return `${String.fromCharCode(65 + index)}. ${option.content}${mark}${value}`;
};

/** 把字段值变成显示用的文字 */
function valueText(field, value) {
    if (Array.isArray(value)) {
        if (!value.length) return '（空）';
        if (field === 'options') return value.map(optionText).join('\n');
        if (field === 'tags') return value.join('、');
        return value.join('\n');
    }
    if (value === '' || value == null) return '（空）';
    return String(value);
}

const boxStyle = (bg, border) => ({
    background: bg,
    border: `1px solid ${border}`,
    borderRadius: 4,
    padding: '6px 8px',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
    fontSize: 12,
    maxHeight: 200,
    overflowY: 'auto'
});

/** 一个字段的修改前、修改后 */
const FieldChange = ({ change }) => (
    <div style={{ marginTop: 8 }}>
        <Text strong style={{ fontSize: 13 }}>{change.label}</Text>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
            <div>
                <div style={{ fontSize: 12, color: '#999', marginBottom: 2 }}>修改前</div>
                <div style={boxStyle('#fff1f0', '#ffccc7')}>{valueText(change.field, change.before)}</div>
            </div>
            <div>
                <div style={{ fontSize: 12, color: '#999', marginBottom: 2 }}>修改后</div>
                <div style={boxStyle('#f6ffed', '#b7eb8f')}>{valueText(change.field, change.after)}</div>
            </div>
        </div>
    </div>
);

/** 一条记录：修改了哪些字段（默认收起，点“查看修改内容”展开） */
const ChangeEntry = ({ entry, onOpenQuestion }) => {
    const [expanded, setExpanded] = useState(false);
    const action = ACTION[entry.action] || { label: entry.action, color: 'default' };
    const fields = entry.changes || [];
    return (
        <div>
            <Space size={6} wrap>
                <Text strong>{nameOf(entry.by)}</Text>
                <Tag color={action.color} style={{ marginRight: 0 }}>{action.label}</Tag>
                {entry.version != null && <Tag style={{ marginRight: 0 }}>v{entry.version}</Tag>}
            </Space>
            <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>{formatTime(entry.createdAt)}</div>
            {entry.updateMode && MODE_LABEL[entry.updateMode] && (
                <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>更新方式：{MODE_LABEL[entry.updateMode]}</div>
            )}
            {entry.note && <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>{entry.note}</div>}
            {entry.relatedQuestion && (
                <div style={{ fontSize: 12, marginTop: 2 }}>
                    {entry.action === 'copy' ? '新题目：' : '由题目复制修改而来：'}
                    <Button type="link" size="small" style={{ padding: 0, height: 'auto' }} onClick={() => onOpenQuestion && onOpenQuestion(entry.relatedQuestion)}>
                        打开
                    </Button>
                </div>
            )}
            {fields.length > 0 && (
                <div style={{ marginTop: 4 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        修改了：{fields.map(f => f.label).join('、')}
                    </Text>
                    <Button type="link" size="small" onClick={() => setExpanded(v => !v)}>
                        {expanded ? '收起' : '查看修改内容'}
                    </Button>
                    {expanded && fields.map(change => <FieldChange key={change.field} change={change} />)}
                </div>
            )}
        </div>
    );
};

/**
 * 题目的修改记录：谁在什么时候创建、修改、删除、还原了这道题，以及修改前后的内容。
 * 加入修改记录之前创建的题目没有“创建”记录，用题目的创建人和创建时间补上。
 */
const QuestionChangeHistory = ({ questionId, refreshKey, onOpenQuestion }) => {
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!questionId) return undefined;
        let cancelled = false;
        setLoading(true);
        setError('');
        quizAPI.questions.getChanges(questionId)
            .then(result => { if (!cancelled) setData(result.data); })
            .catch(err => { if (!cancelled) setError(err.response?.data?.message || '获取修改记录失败'); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [questionId, refreshKey]);

    if (!questionId) return <Empty description="请先在左侧选择题目" />;
    if (loading && !data) return <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>;
    if (error) return <Empty description={error} />;
    if (!data) return null;

    const changes = data.changes || [];
    const hasCreate = changes.some(c => c.action === 'create');
    return (
        <Spin spinning={loading}>
            <Timeline style={{ marginTop: 8 }}>
                {changes.map(entry => (
                    <Timeline.Item key={entry._id} color={(ACTION[entry.action] || {}).color || 'gray'}>
                        <ChangeEntry entry={entry} onOpenQuestion={onOpenQuestion} />
                    </Timeline.Item>
                ))}
                {!hasCreate && (
                    <Timeline.Item color="green">
                        <Space size={6} wrap>
                            <Text strong>{nameOf(data.question.createdBy)}</Text>
                            <Tag color="green" style={{ marginRight: 0 }}>创建</Tag>
                        </Space>
                        <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>{formatTime(data.question.createdAt)}</div>
                        {changes.length === 0 && (
                            <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 4 }}>
                                之后还没有修改记录（修改记录从本次更新开始保存，之前的修改没有记录）。
                            </div>
                        )}
                    </Timeline.Item>
                )}
            </Timeline>
        </Spin>
    );
};

export default QuestionChangeHistory;
