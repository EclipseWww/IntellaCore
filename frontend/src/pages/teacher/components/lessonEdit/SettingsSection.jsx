import React from 'react';
import { Collapse } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';

// 课时编辑：设置分节（标题 + 分隔线），代替一层层嵌套的卡片
export const SettingsSection = ({ title, extra, description, children }) => (
  <section className="le-section">
    <div className="le-section-head">
      <h3 className="le-section-title">{title}</h3>
      {extra && <div className="le-section-extra">{extra}</div>}
    </div>
    {description && <div className="le-section-desc">{description}</div>}
    {children}
  </section>
);

// 学生端怎么显示：默认收起，需要时展开看
export const HowItWorks = ({ title = '学生端怎么显示', items }) => (
  <Collapse
    ghost
    size="small"
    className="le-howto"
    items={[{
      key: 'howto',
      label: <span><InfoCircleOutlined style={{ marginRight: 6 }} />{title}</span>,
      children: (
        <ul className="le-howto-list">
          {items.map(item => <li key={item}>{item}</li>)}
        </ul>
      )
    }]}
  />
);

export default SettingsSection;
