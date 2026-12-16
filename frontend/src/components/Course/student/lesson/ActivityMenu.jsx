import React from 'react';
import { Layout, Menu, Progress, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  ReadOutlined,
  FileDoneOutlined,
  FontSizeOutlined,
  CodeOutlined,
  CheckSquareOutlined,
  EditOutlined,
  ApartmentOutlined,
  TableOutlined,
  Html5Outlined,
  BookOutlined,
  CheckCircleFilled
} from '@ant-design/icons';
import { getActivityShortLabel } from '../../../../utils/activityTypes';
import { activityStatus, lessonProgressSummary } from './lessonHelpers';

const { Sider } = Layout;
const { Text } = Typography;

// 每种活动一个不同的图标：列表收起时只剩图标，也能分清类型
const ICONS = {
  reading: <ReadOutlined style={{ color: '#52c41a' }} />,
  video: <ReadOutlined style={{ color: '#52c41a' }} />,
  discussion: <ReadOutlined style={{ color: '#52c41a' }} />,
  practice: <FileDoneOutlined style={{ color: '#fa8c16' }} />,
  typing: <FontSizeOutlined style={{ color: '#eb2f96' }} />,
  python: <CodeOutlined style={{ color: '#3776ab' }} />,
  quiz: <CheckSquareOutlined style={{ color: 'var(--c-secondary, #722ed1)' }} />,
  fillblank: <EditOutlined style={{ color: '#fa541c' }} />,
  flowchart: <ApartmentOutlined style={{ color: '#c41d7f' }} />,
  spreadsheet: <TableOutlined style={{ color: '#389e0d' }} />,
  html: <Html5Outlined style={{ color: '#e44d26' }} />
};

export const activityIcon = (activity) => ICONS[activity?.type] || <BookOutlined style={{ color: 'var(--c-primary, #1677ff)' }} />;

/** 完成状态标记：已完成为绿色对勾，进行中为半圆，待完成为空圈（不用 emoji） */
const StatusMark = ({ status }) => {
  if (status.state === 'none') return null;
  if (status.state === 'done') return <CheckCircleFilled className="lesson-menu-status done" title={status.label} />;
  return <span className={`lesson-menu-status ${status.state}`} title={status.label} />;
};

/**
 * 左侧活动列表：编号、标题、类型和完成情况；顶部显示总进度。
 * 固定在页面左侧，内容很长时也不会滚走。
 */
const ActivityMenu = ({ activities, progress, selectedId, onSelect, collapsed, onCollapse, onBack }) => {
  const summary = lessonProgressSummary(activities, progress);

  const items = activities.map((activity, index) => {
    const status = activityStatus(activity, progress[activity._id]);
    const sub = [getActivityShortLabel(activity), status.text].filter(Boolean).join(' · ');
    return {
      key: String(activity._id),
      icon: (
        <span className="lesson-menu-icon">
          {activityIcon(activity)}
          {collapsed && status.state !== 'none' && <i className={`lesson-menu-dot ${status.state}`} />}
        </span>
      ),
      title: `${index + 1}. ${activity.title}${status.label ? `（${status.label}）` : ''}`,
      label: (
        <div className="lesson-menu-item">
          <div className="lesson-menu-item-top">
            <span className="lesson-menu-index">{index + 1}.</span>
            <span className="lesson-menu-title" title={activity.title}>{activity.title}</span>
            <StatusMark status={status} />
          </div>
          <div className={`lesson-menu-item-sub ${status.state}`}>{sub}</div>
        </div>
      )
    };
  });

  return (
    <Sider
      className="lesson-sider"
      width={260}
      collapsedWidth={72}
      collapsible
      collapsed={collapsed}
      onCollapse={value => onCollapse(value)}
      breakpoint="xl"
      theme="light"
    >
      <div className={`lesson-sider-head${collapsed ? ' collapsed' : ''}`}>
        <button type="button" className="lesson-back" onClick={onBack} title="返回首页">
          <ArrowLeftOutlined />
          {!collapsed && <span>返回首页</span>}
        </button>
        {!collapsed && summary.total > 0 && (
          <div className="lesson-progress-summary">
            <Text type="secondary">已完成 {summary.done}/{summary.total}</Text>
            <Progress percent={Math.round((summary.done / summary.total) * 100)} size="small" showInfo={false} strokeColor="#52c41a" />
          </div>
        )}
      </div>
      <Menu
        className="lesson-menu"
        mode="inline"
        selectedKeys={selectedId ? [String(selectedId)] : []}
        items={items}
        onClick={({ key }) => onSelect(key)}
        inlineCollapsed={collapsed}
      />
    </Sider>
  );
};

export default ActivityMenu;
