import React from 'react';
import { Button, Popover, Typography } from 'antd';
import { AimOutlined, CheckCircleOutlined } from '@ant-design/icons';

const { Text } = Typography;

/**
 * 课时标题：所有活动都只占一行，把高度留给活动内容。
 * 课时描述过长时省略，学习目标放在“学习目标”按钮的弹出框里。
 */
const LessonHeader = ({ lesson }) => {
  const objectives = (lesson.objectives || []).filter(Boolean);
  return (
    <div className="lesson-header-compact">
      <Text strong className="lesson-header-title" title={lesson.title}>{lesson.title}</Text>
      {lesson.description && (
        <Text type="secondary" className="lesson-header-desc" title={lesson.description}>{lesson.description}</Text>
      )}
      {objectives.length > 0 && (
        <Popover
          placement="bottomRight"
          title="学习目标"
          trigger="click"
          content={(
            <ul className="lesson-objectives-list">
              {objectives.map((objective, index) => (
                <li key={index}><CheckCircleOutlined />{objective}</li>
              ))}
            </ul>
          )}
        >
          <Button size="small" type="text" icon={<AimOutlined />} className="lesson-header-objectives">学习目标</Button>
        </Popover>
      )}
    </div>
  );
};

export default LessonHeader;
