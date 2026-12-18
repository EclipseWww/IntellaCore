import React, { useState } from 'react';
import { Drawer, Table, Tag, Tooltip, Space, Button } from 'antd';
import { ReloadOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { isTrackedActivity, getActivityShortLabel } from '../../utils/activityTypes';
import ExamScoreEntryModal from './ExamScoreEntryModal';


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
export const colorOf = entry => {
  if (entry.targetSpeed != null && entry.score != null) return typingColor(entry.score, entry.targetSpeed);
  if (entry.percent != null) return SCORE_LEVELS.find(level => entry.percent >= level.min).color;
  return STATE_COLORS[entry.state] || 'default';
};
// 排序：已批阅/已提交按分数，其次已保存，未完成在最后
const sortValue = entry => (!entry ? -3 : entry.done ? (entry.score ?? -1) : -2);

// 上课页“作业提交情况”抽屉：按学生 × 活动显示完成情况
// 数据来自课时完成情况接口（所有活动类型统一），每格显示状态与得分，悬停显示详情
const legendTag = (color, text) => <Tag color={color} style={{ marginRight: 0 }}>{text}</Tag>;
const legendRow = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginBottom: 6 };
// 颜色说明：鼠标悬停在标题旁的图标上显示
const legend = (
  <div style={{ fontSize: 12 }}>
    <div style={legendRow}>
      <span>得分率：</span>
      {SCORE_LEVELS.map(level => <React.Fragment key={level.min}>{legendTag(level.color, level.label)}</React.Fragment>)}
    </div>
    <div style={legendRow}>
      <span>打字速度：</span>
      {legendTag('success', '达到目标速度')}
      {legendTag('warning', '达到目标的 2/3')}
      {legendTag('error', '更低')}
    </div>
    <div style={{ color: '#8c8c8c', marginBottom: 6 }}>打字目标为活动设置的速度，未设置时 30 字/分</div>
    <div style={{ ...legendRow, marginBottom: 6 }}>
      <span>未评分：</span>
      {legendTag('purple', '已提交')}
      {legendTag('default', '进行中 / 未完成')}
    </div>
    <div style={{ color: '#8c8c8c' }}>考试系统练习：点格子补登成绩，“补”表示含教师补登</div>
  </div>
);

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
  lessonProgress = {},
  lessonId,
  classId,
  lessonPicker = null, // 切换课时的下拉框（只改变抽屉里查看的课时）
  viewingOther = false, // 正在看的不是班级当前课时
  onBackToCurrent = null
}) => {
  // 考试系统练习：点格子补登成绩
  const [entry, setEntry] = useState(null); // { activityId, studentId }
  const canEnter = activity => activity.type === 'examsys' && !!lessonId && !!classId;
  const trackedActivities = activities.filter(activity => activity.isPublished !== false && isTrackedActivity(activity));

  const dataSource = students.map(student => ({
    key: student._id || student.name,
    studentId: student._id,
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
        const item = row.progress[activity._id];
        if (canEnter(activity) && row.studentId) {
          const open = () => setEntry({ activityId: activity._id, studentId: row.studentId });
          return (
            <Tooltip title={item ? <>{item.detail}<br />点击补登或修改</> : '点击补登'}>
              <Tag color={item ? colorOf(item) : 'default'} style={{ cursor: 'pointer' }} onClick={open}>
                {item ? `${item.text}${item.manual ? ' 补' : ''}` : '未完成'}
              </Tag>
            </Tooltip>
          );
        }
        if (!item) return <Tag color="default">未完成</Tag>;
        return (
          <Tooltip title={item.detail}>
            <Tag color={colorOf(item)}>{item.text}</Tag>
          </Tooltip>
        );
      }
    }))
  ];

  // Drawer 宽度随列数变化：最小 600（有课时下拉框时 720），最大窗口宽度的 80%
  const drawerWidth = Math.min(Math.max(columns.reduce((sum, col) => sum + (col.width || 100), 0) + 48, lessonPicker ? 720 : 600), window.innerWidth * 0.8);

  return (
  <Drawer
    title={(
      <Space size={6}>
        <span>作业提交情况</span>
        <Tooltip title={legend} color="#fff" overlayInnerStyle={{ color: 'rgba(0, 0, 0, 0.85)' }} overlayStyle={{ maxWidth: 420 }}>
          <InfoCircleOutlined style={{ color: '#8c8c8c', fontSize: 14, cursor: 'help' }} />
        </Tooltip>
        {lessonPicker}
        {viewingOther && onBackToCurrent && (
          <Button size="small" type="link" onClick={onBackToCurrent} style={{ paddingInline: 4 }}>回到本节课</Button>
        )}
      </Space>
    )}
    placement="right"
    onClose={onClose}
    open={open}
    extra={currentLesson && (
      <Tooltip title={updatedAt ? `每 20 秒自动刷新 · 更新于 ${updatedAt.toLocaleTimeString('zh-CN', { hour12: false })}` : '每 20 秒自动刷新'}>
        <Button size="small" icon={<ReloadOutlined />} loading={refreshing} onClick={onRefresh}>
          刷新
        </Button>
      </Tooltip>
    )}
    width={drawerWidth}
    bodyStyle={{ padding: '12px' }}
  >
    {loading ? (
      <div style={{ textAlign: 'center', padding: '20px' }}>加载中...</div>
    ) : currentLesson ? (
      <Table
        columns={columns}
        dataSource={dataSource}
        pagination={false}
        size="small"
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: '这个课时没有需要提交的作业' }}
        style={{ flex: 1 }}
      />
    ) : (
      <div style={{ textAlign: 'center', padding: '20px' }}>
        请先选择课时
      </div>
    )}
    <ExamScoreEntryModal
      open={!!entry}
      onClose={() => setEntry(null)}
      onSaved={onRefresh}
      lessonId={lessonId}
      activityId={entry?.activityId}
      studentId={entry?.studentId}
      classId={classId}
    />
  </Drawer>
  );
};

export default SubmissionStatusDrawer;
