import React from 'react';
import { Tabs } from 'antd';
import HelpStats from './HelpStats';
import HelpSettings from './HelpSettings';

/** 教师端“举手”：统计、设置两个标签页（tab 与地址栏 ?sub= 同步） */
const HelpPage = ({ tab = 'stats', onTabChange }) => (
  <Tabs
    activeKey={tab}
    onChange={onTabChange}
    destroyInactiveTabPane
    items={[
      { key: 'stats', label: '统计', children: <HelpStats /> },
      { key: 'settings', label: '设置', children: <HelpSettings /> }
    ]}
  />
);

export default HelpPage;
