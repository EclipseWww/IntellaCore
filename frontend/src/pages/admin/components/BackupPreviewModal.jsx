import React, { useMemo, useState } from 'react';
import { Modal, Table, Checkbox, Switch, Tooltip, Descriptions, Typography } from 'antd';

// 常用数据的中文名，其余显示文件名
const COLLECTION_LABELS = {
  'users.json': '用户',
  'classes.json': '班级',
  'classMemberships.json': '班级成员',
  'courses.json': '课程',
  'courseUnits.json': '课程单元',
  'lessons.json': '课时',
  'quizzes.json': '测验',
  'questions.json': '题目',
  'assignmentsubmissions.json': '作业提交',
  'quizSubmissions.json': '测验提交',
  'scheduleSlots.json': '课表',
  'lessonSessions.json': '上课记录',
  'helpRequests.json': '举手记录',
  'achievements.json': '积分与成就',
  'settings.json': '系统设置',
  'typingRecords.json': '打字记录'
};

export const collectionLabel = (fileName) => COLLECTION_LABELS[fileName] || fileName;

const DANGER_COLOR = '#cf1322';

const rowDiff = (row) => {
  if (row.missing || row.error || row.backupCount == null || row.currentCount == null) return null;
  return row.backupCount - row.currentCount;
};

// 有差异：备份无法读取，或条数不同（备份中缺失的集合导入后保留当前数据，不算差异）
const hasChange = (row) => Boolean(row.error) || (rowDiff(row) !== null && rowDiff(row) !== 0);

// 会减少现有数据的行标红
export const isLossRow = (row) => {
  const diff = rowDiff(row);
  return Boolean(row.error && row.currentCount > 0) || (diff !== null && diff < 0 && row.currentCount > 0);
};

const formatTime = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
};

const BackupPreviewModal = ({ open, preview, includeAssignments, onIncludeAssignmentsChange, confirmLoading, onOk, onCancel }) => {
  const [showAll, setShowAll] = useState(false);
  const collections = useMemo(() => preview?.collections || [], [preview]);
  const changed = useMemo(() => collections.filter(hasChange), [collections]);
  const rows = showAll ? collections : changed;
  const info = preview?.info;

  const columns = [
    {
      title: '数据',
      dataIndex: 'fileName',
      key: 'fileName',
      render: (fileName) => <Tooltip title={fileName}>{collectionLabel(fileName)}</Tooltip>
    },
    {
      title: '备份中',
      dataIndex: 'backupCount',
      key: 'backupCount',
      align: 'right',
      render: (value, row) => {
        if (row.missing) return <Tooltip title="导入后保留当前数据"><span className="admin-muted">无</span></Tooltip>;
        if (row.error) return <Tooltip title={row.error}><span style={{ color: DANGER_COLOR }}>无法读取</span></Tooltip>;
        return value;
      }
    },
    {
      title: '当前',
      dataIndex: 'currentCount',
      key: 'currentCount',
      align: 'right',
      render: (value) => (value == null ? '-' : value)
    },
    {
      title: '差异',
      key: 'diff',
      align: 'right',
      render: (_, row) => {
        const diff = rowDiff(row);
        if (diff === null) return '-';
        if (diff === 0) return <span className="admin-muted">0</span>;
        return <span style={diff < 0 ? { color: DANGER_COLOR, fontWeight: 600 } : undefined}>{diff > 0 ? `+${diff}` : diff}</span>;
      }
    }
  ];

  return (
    <Modal
      title="导入备份"
      open={open}
      onOk={onOk}
      onCancel={onCancel}
      okText="导入并覆盖"
      okButtonProps={{ danger: true }}
      cancelText="取消"
      confirmLoading={confirmLoading}
      width={620}
      destroyOnClose
    >
      <Descriptions size="small" column={2} style={{ marginBottom: 12 }}>
        <Descriptions.Item label="备份时间">
          {info?.createdAt ? formatTime(info.createdAt) : '旧版备份，无时间信息'}
        </Descriptions.Item>
        <Descriptions.Item label="版本">{info?.appVersion ? `v${info.appVersion}` : '-'}</Descriptions.Item>
      </Descriptions>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <Typography.Text strong>
          {changed.length > 0 ? `${changed.length} 项有差异` : '条数与当前一致'}
        </Typography.Text>
        <span>
          显示全部 <Switch size="small" checked={showAll} onChange={setShowAll} aria-label="显示全部" />
        </span>
      </div>
      <Table
        dataSource={rows}
        columns={columns}
        rowKey="fileName"
        size="small"
        pagination={false}
        scroll={{ y: 320 }}
        rowClassName={(row) => (isLossRow(row) ? 'backup-preview-loss' : '')}
        onRow={(row) => (isLossRow(row) ? { style: { background: '#fff1f0' } } : {})}
        locale={{ emptyText: '没有差异' }}
      />
      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Checkbox checked={includeAssignments} onChange={(e) => onIncludeAssignmentsChange?.(e.target.checked)}>
          导入作业文件
        </Checkbox>
        <Typography.Text type="danger">当前数据将被覆盖，不可撤销</Typography.Text>
      </div>
    </Modal>
  );
};

export default BackupPreviewModal;
