import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, DatePicker, Drawer, Empty, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { DownloadOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { aiUsageAPI } from '../../services/api';
import { formatClassName } from '../../utils/className';
import './AiUsagePanel.css';

const { RangePicker } = DatePicker;
const { Text } = Typography;

export const FEATURE_LABEL = {
  assistant: 'AI 助手',
  assistant_suggest: '追问建议',
  tool: 'AI 工具',
  code_review: 'AI 评阅',
  question_parse: '解析题目',
  rag: 'AI 备课',
  help_tags: '整理标签'
};
const REASON_LABEL = {
  quota: '额度用完或欠费', rate_limit: '限流', auth: 'Key 无效', not_found: '模型或地址错误',
  network: '连接失败', bad_request: '请求被拒绝', server: '服务不可用'
};

export const formatTokens = n => Number(n || 0).toLocaleString('zh-CN');
const fmtDay = d => d.format('YYYY-MM-DD');
const PRESETS = [
  { label: '今天', value: [dayjs().startOf('day'), dayjs().startOf('day')] },
  { label: '近 7 天', value: [dayjs().subtract(6, 'day').startOf('day'), dayjs().startOf('day')] },
  { label: '近 30 天', value: [dayjs().subtract(29, 'day').startOf('day'), dayjs().startOf('day')] },
  { label: '本月', value: [dayjs().startOf('month'), dayjs().startOf('day')] }
];
const formatTime = t => {
  if (!t) return '';
  const d = dayjs(t);
  return d.isSame(dayjs(), 'day') ? d.format('HH:mm') : d.isSame(dayjs(), 'year') ? d.format('M月D日 HH:mm') : d.format('YYYY-MM-DD');
};

// 调用次数 · tokens
const Usage = ({ calls, tokens }) => (calls || tokens ? (
  <span className="aiu-num">{calls} 次<span className="aiu-muted"> · {formatTokens(tokens)}</span></span>
) : <span className="aiu-muted">-</span>);

function exportCsv(rows, range, showOther) {
  const header = ['姓名', '账号', '班级', 'AI助手次数', 'AI助手tokens', 'AI工具次数', 'AI工具tokens', ...(showOther ? ['其他次数', '其他tokens'] : []), '输入tokens', '输出tokens', '总tokens', '失败次数', '最近使用'];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = rows.map(r => [
    r.name, r.username, r.class ? formatClassName(r.class) : '', r.assistantCalls, r.assistantTokens, r.toolCalls, r.toolTokens,
    ...(showOther ? [r.otherCalls, r.otherTokens] : []), r.promptTokens, r.completionTokens, r.totalTokens, r.errors,
    r.lastAt ? dayjs(r.lastAt).format('YYYY-MM-DD HH:mm') : ''
  ].map(esc).join(','));
  const blob = new Blob(['﻿' + [header.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `AI用量_${fmtDay(range[0])}_${fmtDay(range[1])}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

/**
 * AI 用量：按学生（管理员为全校用户）统计 AI 助手、AI 工具等的调用次数和 token。
 * classes：可选的班级列表；admin 为 true 时“全部”表示全校并显示其他功能和角色。
 */
const AiUsagePanel = ({ classes = [], admin = false }) => {
  const [classId, setClassId] = useState(undefined);
  const [range, setRange] = useState(PRESETS[1].value);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null); // 选中的用户行
  const [records, setRecords] = useState({ list: [], total: 0, page: 1, loading: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiUsageAPI.summary({ classId, from: fmtDay(range[0]), to: fmtDay(range[1]) });
      setData(res.data);
    } catch (error) {
      message.error(error.response?.data?.message || '获取 AI 用量失败');
    } finally {
      setLoading(false);
    }
  }, [classId, range]);

  useEffect(() => { load(); }, [load]);

  const loadRecords = useCallback(async (row, page = 1) => {
    setRecords(r => ({ ...r, loading: true }));
    try {
      const res = await aiUsageAPI.records({ userId: row.userId, from: fmtDay(range[0]), to: fmtDay(range[1]), page, limit: 20 });
      setRecords({ list: res.data.records, total: res.data.total, page, loading: false });
    } catch (error) {
      message.error(error.response?.data?.message || '获取明细失败');
      setRecords(r => ({ ...r, loading: false }));
    }
  }, [range]);

  const openDetail = (row) => {
    setDetail(row);
    setRecords({ list: [], total: 0, page: 1, loading: true });
    loadRecords(row, 1);
  };

  const rows = useMemo(() => data?.users || [], [data]);
  const showOther = admin && rows.some(r => r.otherCalls > 0 || r.otherTokens > 0);
  const showClass = !classId;
  const totals = data?.totals || {};
  const feature = key => data?.byFeature?.find(f => f.feature === key) || { calls: 0, tokens: 0 };
  const assistantTokens = feature('assistant').tokens + feature('assistant_suggest').tokens;
  const otherTokens = ['code_review', 'question_parse', 'rag', 'help_tags'].reduce((n, k) => n + feature(k).tokens, 0);

  const columns = [
    {
      title: admin && !classId ? '用户' : '学生',
      key: 'name',
      fixed: 'left',
      width: 140,
      sorter: (a, b) => a.name.localeCompare(b.name, 'zh-CN'),
      render: (_, r) => (
        <div>
          <div>{r.name}{admin && r.role && r.role !== 'student' && <Tag style={{ marginLeft: 6 }}>{r.role === 'admin' ? '管理员' : '教师'}</Tag>}</div>
          <div className="aiu-muted">{r.username}</div>
        </div>
      )
    },
    ...(showClass ? [{ title: '班级', key: 'class', width: 110, render: (_, r) => (r.class ? formatClassName(r.class) : <span className="aiu-muted">-</span>) }] : []),
    { title: 'AI 助手', key: 'assistant', sorter: (a, b) => a.assistantTokens - b.assistantTokens, render: (_, r) => <Usage calls={r.assistantCalls} tokens={r.assistantTokens} /> },
    { title: 'AI 工具', key: 'tool', sorter: (a, b) => a.toolTokens - b.toolTokens, render: (_, r) => <Usage calls={r.toolCalls} tokens={r.toolTokens} /> },
    ...(showOther ? [{
      title: <Tooltip title="AI 评阅、解析题目、AI 备课">其他</Tooltip>,
      key: 'other',
      sorter: (a, b) => a.otherTokens - b.otherTokens,
      render: (_, r) => <Usage calls={r.otherCalls} tokens={r.otherTokens} />
    }] : []),
    {
      title: '总 tokens',
      dataIndex: 'totalTokens',
      align: 'right',
      defaultSortOrder: 'descend',
      sorter: (a, b) => a.totalTokens - b.totalTokens,
      render: (v, r) => (
        <Tooltip title={`输入 ${formatTokens(r.promptTokens)} · 输出 ${formatTokens(r.completionTokens)}${r.estimated ? ' · 部分为估算' : ''}`}>
          <span className="aiu-num">{r.estimated ? '~' : ''}{formatTokens(v)}</span>
        </Tooltip>
      )
    },
    { title: '失败', dataIndex: 'errors', width: 64, align: 'right', sorter: (a, b) => a.errors - b.errors, render: v => (v ? <Text type="warning">{v}</Text> : <span className="aiu-muted">0</span>) },
    { title: '最近使用', dataIndex: 'lastAt', width: 110, sorter: (a, b) => new Date(a.lastAt || 0) - new Date(b.lastAt || 0), render: v => (v ? formatTime(v) : <span className="aiu-muted">未使用</span>) }
  ];

  const recordColumns = [
    { title: '时间', dataIndex: 'createdAt', width: 110, render: formatTime },
    {
      title: '功能',
      dataIndex: 'feature',
      width: 140,
      render: (f, r) => <span>{FEATURE_LABEL[f] || f}{r.toolTitle ? <span className="aiu-muted"> · {r.toolTitle}</span> : null}</span>
    },
    { title: '输入', dataIndex: 'promptTokens', align: 'right', width: 80, render: v => <span className="aiu-num">{formatTokens(v)}</span> },
    { title: '输出', dataIndex: 'completionTokens', align: 'right', width: 80, render: v => <span className="aiu-num">{formatTokens(v)}</span> },
    {
      title: '合计',
      dataIndex: 'totalTokens',
      align: 'right',
      width: 90,
      render: (v, r) => (r.status === 'error'
        ? <Tooltip title={REASON_LABEL[r.reason] || r.reason}><Tag color="warning" style={{ marginRight: 0 }}>失败</Tag></Tooltip>
        : <Tooltip title={r.estimated ? '服务商没有返回用量，按字数估算' : r.model}><span className="aiu-num">{r.estimated ? '~' : ''}{formatTokens(v)}</span></Tooltip>)
    },
    { title: '问题', dataIndex: 'prompt', ellipsis: { showTitle: false }, render: v => <Tooltip title={v} placement="topLeft"><span>{v}</span></Tooltip> }
  ];

  const classOptions = classes.map(c => ({ value: c._id, label: formatClassName(c) }));

  return (
    <div>
      <div className="aiu-toolbar">
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ width: 180 }}
          placeholder={admin ? '全校' : '我的全部班级'}
          value={classId}
          onChange={setClassId}
          options={classOptions}
        />
        <RangePicker
          allowClear={false}
          value={range}
          presets={PRESETS}
          disabledDate={d => d.isAfter(dayjs(), 'day')}
          onChange={v => v && setRange(v)}
        />
        <span className="aiu-spacer" />
        <Tooltip title="刷新"><Button icon={<ReloadOutlined />} onClick={load} loading={loading} /></Tooltip>
        <Button icon={<DownloadOutlined />} disabled={!rows.length} onClick={() => exportCsv(rows, range, showOther)}>导出</Button>
      </div>

      <div className={`aiu-summary${loading ? ' is-loading' : ''}`}>
        <div className="aiu-metric">
          <div className="aiu-metric-label">总 tokens</div>
          <Tooltip title={totals.estimated ? '部分服务商没有返回用量，按字数估算' : undefined}>
            <div className="aiu-metric-value">{totals.estimated ? '~' : ''}{formatTokens(totals.totalTokens)}</div>
          </Tooltip>
          <div className="aiu-metric-sub">输入 {formatTokens(totals.promptTokens)} · 输出 {formatTokens(totals.completionTokens)}</div>
        </div>
        <div className="aiu-metric">
          <div className="aiu-metric-label">调用</div>
          <div className="aiu-metric-value">{formatTokens(totals.calls)}<span className="aiu-muted"> 次</span></div>
          <div className="aiu-metric-sub">平均每次 {totals.calls ? formatTokens(Math.round(totals.totalTokens / totals.calls)) : 0} tokens</div>
        </div>
        <div className="aiu-metric">
          <div className="aiu-metric-label">使用人数</div>
          <div className="aiu-metric-value">{totals.activeUsers || 0}{classId ? <span className="aiu-muted"> / {rows.length} 人</span> : <span className="aiu-muted"> 人</span>}</div>
        </div>
        <div className="aiu-metric">
          <div className="aiu-metric-label">失败</div>
          <div className="aiu-metric-value">{totals.errors || 0}<span className="aiu-muted"> 次</span></div>
        </div>
      </div>

      <div className="aiu-features">
        <span>AI 助手 <b>{formatTokens(assistantTokens)}</b></span>
        <span>AI 工具 <b>{formatTokens(feature('tool').tokens)}</b></span>
        {admin && otherTokens > 0 && (
          <Tooltip title={`AI 评阅 ${formatTokens(feature('code_review').tokens)} · 解析题目 ${formatTokens(feature('question_parse').tokens)} · AI 备课 ${formatTokens(feature('rag').tokens)} · 整理标签 ${formatTokens(feature('help_tags').tokens)}`}>
            <span>其他 <b>{formatTokens(otherTokens)}</b></span>
          </Tooltip>
        )}
      </div>

      <Table
        rowKey="userId"
        size="middle"
        loading={loading}
        columns={columns}
        dataSource={rows}
        scroll={{ x: 760 }}
        pagination={rows.length > 50 ? { pageSize: 50, showSizeChanger: false } : false}
        rowClassName={() => 'aiu-row'}
        onRow={row => ({ onClick: () => openDetail(row) })}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="这段时间没有使用 AI" /> }}
      />

      <Drawer
        title={detail ? <Space>{detail.name}<span className="aiu-muted">{detail.username}</span></Space> : ''}
        width={760}
        open={!!detail}
        onClose={() => setDetail(null)}
        destroyOnClose
      >
        {detail && (
          <>
            <div className="aiu-features">
              <span>总 tokens <b>{detail.estimated ? '~' : ''}{formatTokens(detail.totalTokens)}</b></span>
              <span>AI 助手 <b>{detail.assistantCalls}</b> 次</span>
              <span>AI 工具 <b>{detail.toolCalls}</b> 次</span>
              {detail.otherCalls > 0 && <span>其他 <b>{detail.otherCalls}</b> 次</span>}
              {detail.errors > 0 && <span>失败 <b>{detail.errors}</b> 次</span>}
            </div>
            <Table
              rowKey="_id"
              size="small"
              loading={records.loading}
              columns={recordColumns}
              dataSource={records.list}
              pagination={{ current: records.page, total: records.total, pageSize: 20, showSizeChanger: false, onChange: p => loadRecords(detail, p) }}
              locale={{ emptyText: '这段时间没有记录' }}
            />
          </>
        )}
      </Drawer>
    </div>
  );
};

export default AiUsagePanel;
