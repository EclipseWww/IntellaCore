import React, { useEffect, useRef, useState } from 'react';
import { Button, Tooltip, message } from 'antd';
import { FieldTimeOutlined } from '@ant-design/icons';
import ClassTimerModal from './ClassTimerModal';
import { formatRemaining, useClassTimer } from './classTimer';

const WARN_MS = 60 * 1000;
const WARN_COLOR = '#d46b08';
const OVER_COLOR = '#cf1322';

/**
 * 上课页工具栏的“计时”按钮和计时弹窗。
 * compact 时空闲状态只显示图标；剩余时间和“时间到”照常显示文字。
 * 计时状态放在这里（不放进整个上课页），每次跳秒只重绘本组件。
 * 弹窗常挂着，关闭时计时照走、到时照响。
 */
export default function ClassTimerButton({ classId, compact = false }) {
  const timer = useClassTimer(classId);
  const { state, remaining, running, finished } = timer;
  const [open, setOpen] = useState(false);
  const [seenEndAt, setSeenEndAt] = useState(null); // 已点开看过的“时间到”

  const endAt = state ? state.endAt : null;

  // 同一次计时由运行到结束且弹窗关着：文字提醒一次（提示音由弹窗负责）
  const runningEndRef = useRef(null);
  useEffect(() => {
    if (finished && !open && endAt != null && runningEndRef.current === endAt) message.warning('时间到');
    runningEndRef.current = running ? endAt : null;
  }, [running, finished, endAt, open]);

  useEffect(() => {
    if (open && finished) setSeenEndAt(endAt);
  }, [open, finished, endAt]);

  const over = finished && !open && seenEndAt !== endAt;
  let label = compact ? null : '计时';
  let color;
  if (running) {
    label = formatRemaining(remaining);
    if (remaining <= WARN_MS) color = WARN_COLOR;
  } else if (over) {
    label = '时间到';
    color = OVER_COLOR;
  }

  let tip = compact ? '计时' : '';
  if (!classId) tip = compact ? '计时（请先选择班级）' : '请先选择班级';

  return (
    <>
      <Tooltip title={tip}>
        <Button
          aria-label={compact ? ['计时', label].filter(Boolean).join(' ') : undefined}
          icon={<FieldTimeOutlined />}
          onClick={() => setOpen(true)}
          disabled={!classId}
          style={{ fontVariantNumeric: 'tabular-nums', ...(color && { color, borderColor: color }) }}
          data-testid="class-timer-button"
        >
          {label}
        </Button>
      </Tooltip>
      <ClassTimerModal open={open} onClose={() => setOpen(false)} timer={timer} />
    </>
  );
}
