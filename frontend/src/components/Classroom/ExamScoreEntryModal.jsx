import React, { useEffect, useState } from 'react';
import { Button, InputNumber, Modal, Popconfirm, Space, Spin, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DeleteOutlined, InfoCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { helpAPI } from '../../services/api';

const { Text } = Typography;

const KIND = {
  operation: { label: '操作题', color: 'green' },
  typing: { label: '打字题', color: 'cyan' },
  objective: { label: '选择判断题', color: 'geekblue' }
};
const round1 = v => Math.round(v * 10) / 10;
const ratioOf = row => (row.score != null && row.maxScore > 0 ? Math.min(1, Math.max(0, row.score / row.maxScore)) : null);
const itemId = row => (row.key ? `${row.kind}:${row.key}` : row.kind);

// 计分规则（标题旁的图标悬停显示）
const rules = (
  <div style={{ fontSize: 12, lineHeight: 1.8 }}>
    <div>每道操作题、每道打字题各算一项；选择判断题合起来算一项。</div>
    <div>每项按得分率折算：满分 10 平日成绩、100 积分。</div>
    <div>只填需要补的题，空着的不登。补登和交卷成绩每项取较高的一次。</div>
    <div>修改或撤销补登时，多发的积分会扣回。</div>
  </div>
);

/**
 * 补登考试系统练习成绩：联动失败（没关联上账号、没对应到活动）时，教师按考试系统里每题的得分手动登记
 */
const ExamScoreEntryModal = ({ open, onClose, onSaved, lessonId, activityId, studentId, classId }) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState(null);
  const [rows, setRows] = useState([]);

  const fill = (res, source) => {
    const scores = new Map((source || []).map(p => [itemId(p), p]));
    const list = res.items.map(it => {
      const p = scores.get(it.id);
      return { ...it, maxScore: p?.maxScore || it.maxScore, score: p ? p.score : null, fixed: true };
    });
    // 来源里有、计分项里没有的（例如没有分项的整卷成绩），也列出来
    for (const [id, p] of scores) {
      if (!list.some(r => r.id === id) && KIND[p.kind]) list.push({ id, kind: p.kind, key: p.key || '', label: p.label || KIND[p.kind].label, maxScore: p.maxScore, score: p.score, fixed: false });
    }
    setRows(list);
  };

  const apply = res => {
    setData(res);
    fill(res, res.manual?.parts);
  };

  useEffect(() => {
    if (!open || !lessonId || !activityId || !studentId) return undefined;
    let cancelled = false;
    setLoading(true);
    setData(null);
    setRows([]);
    helpAPI.examManual(lessonId, activityId, studentId, classId)
      .then(res => { if (!cancelled) apply(res); })
      .catch(err => { if (!cancelled) message.error(err.response?.data?.message || '获取成绩失败'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, lessonId, activityId, studentId, classId]);

  const update = (id, patch) => setRows(list => list.map(r => (r.id === id ? { ...r, ...patch } : r)));

  const addRow = kind => setRows(list => {
    const n = list.filter(r => r.kind === kind).length + 1;
    let i = n;
    while (list.some(r => r.id === `${kind}:m${i}`)) i += 1;
    const key = kind === 'objective' ? '' : `m${i}`;
    const label = kind === 'objective' ? KIND.objective.label : `${KIND[kind].label} 第${n}题`;
    return [...list, { id: key ? `${kind}:${key}` : kind, kind, key, label, maxScore: 10, score: null, fixed: false }];
  });

  const filled = rows.filter(r => r.score != null && r.maxScore > 0);
  const total = filled.reduce((sum, r) => {
    const ratio = ratioOf(r);
    return { daily: sum.daily + ratio * 10, points: sum.points + Math.round(ratio * 100) };
  }, { daily: 0, points: 0 });

  const save = async () => {
    if (!filled.length) {
      message.warning('请至少填写一项得分');
      return;
    }
    setSaving(true);
    try {
      const parts = filled.map(r => ({ kind: r.kind, key: r.key, label: r.label, score: Math.min(r.score, r.maxScore), maxScore: r.maxScore }));
      const res = await helpAPI.saveExamManual(lessonId, activityId, studentId, { classId, parts });
      apply(res);
      message.success('已补登');
      if (onSaved) onSaved();
      onClose();
    } catch (err) {
      message.error(err.response?.data?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const revoke = async () => {
    setSaving(true);
    try {
      const res = await helpAPI.deleteExamManual(lessonId, activityId, studentId, classId);
      apply(res);
      message.success('已撤销补登');
      if (onSaved) onSaved();
    } catch (err) {
      message.error(err.response?.data?.message || '撤销失败');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      title: '计分项',
      key: 'label',
      render: (_, r) => (
        <Space size={4}>
          <Tag color={KIND[r.kind].color} style={{ marginRight: 0 }}>{KIND[r.kind].label}</Tag>
          <span>{r.label.replace(KIND[r.kind].label, '').trim() || ''}</span>
        </Space>
      )
    },
    {
      title: '考试系统得分',
      key: 'score',
      width: 190,
      render: (_, r) => (
        <Space size={4}>
          <InputNumber size="small" min={0} max={r.maxScore || undefined} step={0.5} value={r.score} placeholder="不登"
            style={{ width: 72 }} onChange={v => update(r.id, { score: v })} />
          <span>/</span>
          {r.fixed
            ? <span>{round1(r.maxScore)}</span>
            : (
              <Tooltip title="这道题在考试系统里的满分">
                <InputNumber size="small" min={0.5} step={1} value={r.maxScore} style={{ width: 64 }}
                  onChange={v => update(r.id, { maxScore: v || 0 })} />
              </Tooltip>
            )}
        </Space>
      )
    },
    {
      title: '平日成绩',
      key: 'daily',
      width: 80,
      render: (_, r) => {
        const ratio = ratioOf(r);
        return ratio == null ? <Text type="secondary">-</Text> : `${round1(ratio * 10)} / 10`;
      }
    },
    {
      title: '积分',
      key: 'points',
      width: 80,
      render: (_, r) => {
        const ratio = ratioOf(r);
        return ratio == null ? <Text type="secondary">-</Text> : `${Math.round(ratio * 100)} / 100`;
      }
    },
    {
      title: <Tooltip title="已经计入的交卷成绩折合的平日成绩">交卷已得</Tooltip>,
      key: 'auto',
      width: 80,
      render: (_, r) => (r.auto == null ? <Text type="secondary">-</Text> : `${round1(r.auto / 10)} 分`)
    },
    {
      key: 'op',
      width: 36,
      render: (_, r) => (r.fixed ? null : (
        <Button type="text" size="small" icon={<DeleteOutlined />} onClick={() => setRows(list => list.filter(x => x.id !== r.id))} />
      ))
    }
  ];

  const s = data?.suggestion;

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={760}
      destroyOnClose
      title={(
        <Space size={6}>
          <span>补登成绩{data ? ` · ${data.student.seat ? `${data.student.seat} ` : ''}${data.student.name}` : ''}</span>
          <Tooltip title={rules} color="#fff" overlayInnerStyle={{ color: 'rgba(0, 0, 0, 0.85)' }} overlayStyle={{ maxWidth: 380 }}>
            <InfoCircleOutlined style={{ color: '#8c8c8c', fontSize: 14, cursor: 'help' }} />
          </Tooltip>
        </Space>
      )}
      footer={(
        <div style={{ display: 'flex', alignItems: 'center' }}>
          {data?.manual && (
            <Popconfirm title="撤销这次补登？" description="交卷成绩不受影响，多发的积分会扣回" onConfirm={revoke}>
              <Button danger disabled={saving}>撤销补登</Button>
            </Popconfirm>
          )}
          <div style={{ flex: 1 }} />
          <Button onClick={onClose}>取消</Button>
          <Button type="primary" loading={saving} disabled={loading || !data} onClick={save} style={{ marginLeft: 8 }}>保存</Button>
        </div>
      )}
    >
      {loading || !data ? <Spin style={{ display: 'block', margin: '40px auto' }} /> : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <Text type="secondary">{data.activity.paperTitle || data.activity.title || '考试系统练习'}</Text>
            <Text type="secondary">·</Text>
            <Text type="secondary">{data.autoCount ? `已交卷 ${data.autoCount} 次` : '没有交卷成绩'}，已发 {Math.round(data.points)} 积分</Text>
            {data.manual && <Tag color="orange" style={{ marginRight: 0 }}>{data.manual.enteredBy ? `${data.manual.enteredBy} 补登过` : '补登过'}</Tag>}
            {s && (
              <Tooltip title={`考试系统里这名学生交过卷，但没有计入（${new Date(s.at).toLocaleString('zh-CN', { hour12: false })}）`}>
                <Button size="small" onClick={() => fill(data, s.parts && s.parts.length ? s.parts : [{ kind: 'operation', key: '', score: s.score, maxScore: s.maxScore }])}>
                  带入考试系统成绩 {round1(s.score)}/{round1(s.maxScore)}
                </Button>
              </Tooltip>
            )}
          </div>
          <Table
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={rows}
            pagination={false}
            locale={{ emptyText: '这张试卷还没有人交过卷，请在下方添加题目' }}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={2}><Text strong>本次补登合计</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={2}><Text strong>{round1(total.daily)}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={3}><Text strong>{total.points}</Text></Table.Summary.Cell>
                <Table.Summary.Cell index={4} colSpan={2} />
              </Table.Summary.Row>
            )}
          />
          <Space size={8} style={{ marginTop: 10 }}>
            <Button size="small" icon={<PlusOutlined />} onClick={() => addRow('operation')}>操作题</Button>
            <Button size="small" icon={<PlusOutlined />} onClick={() => addRow('typing')}>打字题</Button>
            {!rows.some(r => r.kind === 'objective') && (
              <Button size="small" icon={<PlusOutlined />} onClick={() => addRow('objective')}>选择判断题</Button>
            )}
          </Space>
        </>
      )}
    </Modal>
  );
};

export default ExamScoreEntryModal;
