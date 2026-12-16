import React from 'react';
import { Button, Space, Tooltip } from 'antd';
import { AimOutlined, DesktopOutlined, TeamOutlined } from '@ant-design/icons';
import ClassTimerButton from './ClassTimerButton';
import useNarrowScreen from '../../hooks/useNarrowScreen';

const COMPACT_BELOW = 1366;

/**
 * 上课页的课堂工具按钮组。
 * 默认一排相连的按钮，窄屏只显示图标、名称放在提示里；layout="grid" 为 2×2 方格（上课页右侧一栏），总是显示名称。
 */
export default function ClassroomTools({ classId, hasOnlineStudents, onSimulate, onPick, onGroup, layout = 'bar' }) {
  const grid = layout === 'grid';
  const narrow = useNarrowScreen(COMPACT_BELOW);
  const compact = !grid && narrow;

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

  const items = (
    <>
      {tool({ name: '模拟学生', icon: <DesktopOutlined />, onClick: onSimulate })}
      {tool({ name: '抽问', icon: <AimOutlined />, onClick: onPick, needOnline: true })}
      {tool({ name: '分组', icon: <TeamOutlined />, onClick: onGroup, needOnline: true })}
      <ClassTimerButton classId={classId} compact={compact} />
    </>
  );
  return grid ? <div className="cc-tools-grid">{items}</div> : <Space.Compact>{items}</Space.Compact>;
}
