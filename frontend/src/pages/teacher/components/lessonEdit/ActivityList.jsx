import React from 'react';
import { Button, Dropdown, Empty, Tag, Tooltip } from 'antd';
import {
  PlusOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  HolderOutlined,
  ExclamationCircleFilled
} from '@ant-design/icons';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ACTIVITY_TYPES, getActivityDisplayColor, getActivityShortLabel } from '../../../../utils/activityTypes';
import { activityKey, activityWarnings } from './lessonEditHelpers';

// 添加活动时先选类型：常用类型在前
export const addActivityMenu = (onAdd) => ({
  items: [...ACTIVITY_TYPES.filter(t => t.common), ...ACTIVITY_TYPES.filter(t => !t.common)].map(type => ({
    key: type.value,
    label: (
      <div className="le-add-item">
        <Tag color={type.color}>{type.label}</Tag>
        <span className="le-add-summary">{type.summary}</span>
      </div>
    )
  })),
  onClick: ({ key }) => onAdd(key)
});

const ActivityItem = ({ activity, index, count, selected, unsaved, warnings, onSelect, onMove, reorderDisabled }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: activityKey(activity),
    disabled: reorderDisabled
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const select = () => onSelect(index);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`le-activity-item${selected ? ' is-selected' : ''}${isDragging ? ' is-dragging' : ''}`}
      role="button"
      tabIndex={0}
      aria-current={selected ? 'true' : undefined}
      onClick={select}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(); } }}
    >
      <span
        className={`le-drag-handle${reorderDisabled ? ' is-disabled' : ''}`}
        {...attributes}
        {...listeners}
        aria-label="拖动调整顺序"
        onClick={e => e.stopPropagation()}
      >
        <HolderOutlined />
      </span>
      <span className="le-activity-index">{index + 1}</span>
      <Tag color={getActivityDisplayColor(activity)} className="le-activity-tag">{getActivityShortLabel(activity)}</Tag>
      <Tooltip title={activity.title} placement="right" mouseEnterDelay={0.5}>
        <span className="le-activity-title">{activity.title || '未命名活动'}</span>
      </Tooltip>
      {unsaved && (
        <Tooltip title="有未保存的修改">
          <span className="le-unsaved-dot" aria-label="有未保存的修改" />
        </Tooltip>
      )}
      {warnings.length > 0 && (
        <Tooltip title={warnings.join('；')}>
          <ExclamationCircleFilled className="le-activity-warning" aria-label={warnings.join('；')} />
        </Tooltip>
      )}
      <span className="le-move-buttons">
        <Button
          type="text"
          size="small"
          icon={<ArrowUpOutlined />}
          aria-label="上移"
          disabled={reorderDisabled || index === 0}
          onClick={e => { e.stopPropagation(); onMove(index, index - 1); }}
        />
        <Button
          type="text"
          size="small"
          icon={<ArrowDownOutlined />}
          aria-label="下移"
          disabled={reorderDisabled || index === count - 1}
          onClick={e => { e.stopPropagation(); onMove(index, index + 1); }}
        />
      </span>
    </div>
  );
};

// 课时编辑：左侧活动列表（固定在屏幕上，可拖动排序）
const ActivityList = ({ activities, selectedIndex, dirty, quizzes, onSelect, onAdd, onMove }) => {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  // 有新建未保存的活动时不能排序（排序会立即保存整个列表）
  const reorderDisabled = activities.some(a => a._draft);
  const keys = activities.map(activityKey);

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    onMove(keys.indexOf(active.id), keys.indexOf(over.id));
  };

  return (
    <div className="le-sidebar">
      <div className="le-sidebar-head">
        <span className="le-sidebar-title">活动<span className="le-sidebar-count">{activities.length}</span></span>
        <Dropdown menu={addActivityMenu(onAdd)} trigger={['click']} placement="bottomRight">
          <Button size="small" icon={<PlusOutlined />}>添加活动</Button>
        </Dropdown>
      </div>
      <div className="le-activity-list">
        {activities.length > 0 ? (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={keys} strategy={verticalListSortingStrategy}>
              {activities.map((activity, index) => (
                <ActivityItem
                  key={keys[index]}
                  activity={activity}
                  index={index}
                  count={activities.length}
                  selected={index === selectedIndex}
                  unsaved={index === selectedIndex && (dirty || !!activity._draft)}
                  warnings={activityWarnings(activity, quizzes)}
                  onSelect={onSelect}
                  onMove={onMove}
                  reorderDisabled={reorderDisabled}
                />
              ))}
            </SortableContext>
          </DndContext>
        ) : (
          <Empty description="还没有活动" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
      </div>
      {activities.length > 1 && (
        <div className="le-sidebar-tip">{reorderDisabled ? '保存新活动后才能调整顺序' : '拖动左侧把手可调整顺序'}</div>
      )}
    </div>
  );
};

export default ActivityList;
