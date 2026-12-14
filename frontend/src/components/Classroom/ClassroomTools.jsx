import React from 'react';
import { Button, Space, Tooltip } from 'antd';
import { AimOutlined, DesktopOutlined, TeamOutlined } from '@ant-design/icons';
import ClassTimerButton from './ClassTimerButton';
import useNarrowScreen from '../../hooks/useNarrowScreen';

const COMPACT_BELOW = 1366;

/** 上课页工具栏的课堂工具按钮组；窄屏只显示图标，名称放在提示里 */
export default function ClassroomTools({ classId, hasOnlineStudents, onSimulate, onPick, onGroup }) {
  const compact = useNarrowScreen(COMPACT_BELOW);

  const tool = ({ name, icon, onClick, needOnline }) => {
    const disabled = needOnline && !hasOnlineStudents;
    let tip = compact ? name : '';
    if (disabled) tip = compact ? `${name}（没有在线学生）` : '没有在线学生';
    return (
      <Tooltip title={tip}>
        <Button icon={icon} onClick={onClick} disabled={disabled} aria-label={compact ? name : undefined}>
          {compact ? null : name}
        </Button>
      </Tooltip>
    );
  };

  return (
    <Space.Compact>
      {tool({ name: '模拟学生', icon: <DesktopOutlined />, onClick: onSimulate })}
      {tool({ name: '抽问', icon: <AimOutlined />, onClick: onPick, needOnline: true })}
      {tool({ name: '分组', icon: <TeamOutlined />, onClick: onGroup, needOnline: true })}
      <ClassTimerButton classId={classId} compact={compact} />
    </Space.Compact>
  );
}
