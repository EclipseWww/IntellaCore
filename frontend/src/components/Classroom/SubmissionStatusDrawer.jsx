import React from 'react';
import { Drawer, Table, Tag, Tooltip, Space, Button, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { isTrackedActivity, getActivityShortLabel } from '../../utils/activityTypes';

const { Text } = Typography;

// 没有得分时按完成状态上色：已批阅、已提交、进行中
const STATE_COLORS = { graded: 'success', submitted: 'purple', saved: 'default' };
// 有得分时按得分率上色（10 分制换算成百分比，测验为正确率）
const SCORE_LEVELS = [
  { min: 80, color: 'success', label: '80% 以上' },
  { min: 60, color: 'processing', label: '60%–79%' },
  { min: 40, color: 'warning', label: '40%–59%' },
  { min: 0, color: 'error', label: '40% 以下' }
];
// 打字按平均速度是否达到活动的目标速度（没设置时 30 字/分）：达标绿色，达到目标的 2/3 橙色，更低红色
const typingColor = (speed, target) => (speed >= target ? 'success' : speed >= target * 2 / 3 ? 'warning' : 'error');
const colorOf = entry => {
  if (entry.targetSpeed != null && entry.score != null) return typingColor(entry.score, entry.targetSpeed);
  if (entry.percent != null) return SCORE_LEVELS.find(level => entry.percent >= level.min).color;
  return STATE_COLORS[entry.state] || 'default';
};
// 排序：已批阅/已提交按分数，其次已保存，未完成在最后
const sortValue = entry => (!entry ? -3 : entry.done ? (entry.score ?? -1) : -2);

// 上课页“作业提交情况”抽屉：按学生 × 活动显示完成情况
// 数据来自课时完成情况接口（所有活动类型统一），每格显示状态与得分，悬停显示详情
const SubmissionStatusDrawer = ({
  open,
  onClose,
  loading,
  refreshing,
  onRefresh,
  updatedAt,
  currentLesson,
  students,
  activities,
  lessonProgress = {}
}) => {
  const trackedActivities = activities.filter(activity => activity.isPublished !== false && isTrackedActivity(activity));

  const dataSource = students.map(student => ({
    key: student._id || student.name,
    studentName: student.name || '未知学生',
    progress: lessonProgress[student._id] || {}
  }));

  const columns = [
    {
      title: '学生姓名',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 100,
      fixed: 'left',
      sorter: (a, b) => a.studentName.localeCompare(b.studentName),
      sortDirections: ['ascend', 'descend']
    },
    ...trackedActivities.map(activity => ({
      title: (
        <Tooltip title={getActivityShortLabel(activity)}>
          <span>{activity.title || getActivityShortLabel(activity)}</span>
        </Tooltip>
      ),
      key: `activity_${activity._id}`,
      width: 120,
      sorter: (a, b) => sortValue(a.progress[activity._id]) - sortValue(b.progress[activity._id]),
      render: (_, row) => {
        const entry = row.progress[activity._id];
        if (!entry) return <Tag color="default">未完成</Tag>;
        return (
          <Tooltip title={entry.detail}>
            <Tag color={colorOf(entry)}>{entry.text}</Tag>
          </Tooltip>
        );
      }
    }))
  ];

  // Drawer 宽度随列数变化：最小 600，最大窗口宽度的 80%
  const drawerWidth = Math.min(Math.max(columns.reduce((sum, col) => sum + (col.width || 100), 0) + 48, 600), window.innerWidth * 0.8);

  return (
  <Drawer
    title="作业提交情况"
    placement="right"
    onClose={onClose}
    open={open}
    extra={currentLesson && (
      <Space>
        {updatedAt && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            每 20 秒自动刷新 · 更新于 {updatedAt.toLocaleTimeString('zh-CN', { hour12: false })}
          </Text>
        )}
        <Button size="small" icon={<ReloadOutlined />} loading={refreshing} onClick={onRefresh}>
          刷新
        </Button>
      </Space>
    )}
    width={drawerWidth}
    bodyStyle={{ padding: '12px' }}
  >
    {loading ? (
      <div style={{ textAlign: 'center', padding: '20px' }}>加载中...</div>
    ) : currentLesson ? (
      <>
      <Space size={4} wrap style={{ marginBottom: 4, fontSize: 12, display: 'flex' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>得分率：</Text>
        {SCORE_LEVELS.map(level => <Tag key={level.min} color={level.color} style={{ marginRight: 0 }}>{level.label}</Tag>)}
        <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>未评分：</Text>
        <Tag color="purple" style={{ marginRight: 0 }}>已提交</Tag>
        <Tag color="default" style={{ marginRight: 0 }}>进行中 / 未完成</Tag>
      </Space>
      <Space size={4} wrap style={{ marginBottom: 8, fontSize: 12, display: 'flex' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>打字速度：</Text>
        <Tag color="success" style={{ marginRight: 0 }}>达到目标速度</Tag>
        <Tag color="warning" style={{ marginRight: 0 }}>达到目标的 2/3</Tag>
        <Tag color="error" style={{ marginRight: 0 }}>更低</Tag>
        <Text type="secondary" style={{ fontSize: 12 }}>（目标为活动设置的速度，未设置时 30 字/分）</Text>
      </Space>
      <Table
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        size="small"
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: '当前课时没有需要提交的作业' }}
        style={{ flex: 1 }}
      />
      </>
    ) : (
      <div style={{ textAlign: 'center', padding: '20px' }}>
        请先选择课时
      </div>
    )}
  </Drawer>
  );
};

export default SubmissionStatusDrawer;
