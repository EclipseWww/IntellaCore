import React, { useEffect, useRef, useState } from 'react';
import { Modal, Button, InputNumber, Space } from 'antd';
import { CaretRightOutlined, PauseOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { formatRemaining, playBeep } from './classTimer';
import './ClassTimerModal.css';

const PRESETS = [1, 3, 5, 10, 15];
const MIN_MINUTES = 1;
const MAX_MINUTES = 90;
const DEFAULT_MINUTES = 20;
const MINUTE = 60 * 1000;
const WARN_MS = MINUTE;

const styles = {
  stage: {
    minHeight: '50vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    textAlign: 'center'
  },
  row: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 16 },
  preset: { height: 72, minWidth: 140, fontSize: 28, borderRadius: 12 },
  digits: {
    fontWeight: 700,
    lineHeight: 1.1,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    color: '#1f1f1f'
  },
  warn: { color: '#d46b08' },
  over: { color: '#cf1322' }
};

// 投屏大字：至少 160px，随窗口放大；满 1 小时多出两位，字号小一档
const digitSize = (text) => `max(160px, min(${text.length > 5 ? 16 : 22}vw, 45vh))`;

/**
 * 课堂计时弹窗。timer 为 useClassTimer 的返回值，计时状态由父组件持有。
 * 提示音在本组件里响：只要组件挂着（open 为 false 也算），由运行变为结束时响一次。
 */
export default function ClassTimerModal({ open, onClose, timer }) {
  const { state, remaining, running, paused, finished, start, pause, resume, addMinute, reset } = timer;
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);

  // 只认同一次计时（endAt 相同）由运行到结束：刷新或换班后看到的已结束计时不响
  const endAt = state ? state.endAt : null;
  const runningEndRef = useRef(null);
  useEffect(() => {
    if (finished && endAt != null && runningEndRef.current === endAt) playBeep();
    runningEndRef.current = running ? endAt : null;
  }, [running, finished, endAt]);

  const startCustom = () => {
    const n = Math.floor(Number(minutes));
    if (n >= MIN_MINUTES) start(Math.min(MAX_MINUTES, n) * MINUTE);
  };

  const idle = !running && !paused && !finished;
  const text = finished ? '时间到' : formatRemaining(remaining);
  const tone = finished ? styles.over : (remaining <= WARN_MS ? styles.warn : null);

  return (
    <Modal
      title="课堂计时"
      open={open}
      onCancel={onClose}
      footer={null}
      width="90vw"
      style={{ top: 24 }}
    >
      {idle ? (
        <div style={styles.stage}>
          <div style={styles.row}>
            {PRESETS.map(n => (
              <Button key={n} style={styles.preset} onClick={() => start(n * MINUTE)}>
                {n} 分钟
              </Button>
            ))}
          </div>
          <Space size="middle" wrap>
            <span>自定义</span>
            <InputNumber
              size="large"
              min={MIN_MINUTES}
              max={MAX_MINUTES}
              precision={0}
              value={minutes}
              onChange={setMinutes}
              onPressEnter={startCustom}
              addonAfter="分钟"
              style={{ width: 160 }}
              aria-label="自定义分钟数"
            />
            <Button type="primary" size="large" icon={<CaretRightOutlined />} onClick={startCustom} disabled={!minutes}>
              开始
            </Button>
          </Space>
        </div>
      ) : (
        <div style={styles.stage}>
          <div
            style={{ ...styles.digits, ...tone, fontSize: digitSize(text) }}
            className={finished ? 'class-timer-blink' : undefined}
            data-testid="class-timer-display"
            role="timer"
          >
            {text}
          </div>
          <div style={styles.row}>
            {!finished && (
              <Button
                type="primary"
                size="large"
                icon={paused ? <CaretRightOutlined /> : <PauseOutlined />}
                onClick={paused ? resume : pause}
              >
                {paused ? '继续' : '暂停'}
              </Button>
            )}
            <Button size="large" icon={<PlusOutlined />} onClick={addMinute}>1 分钟</Button>
            <Button size="large" icon={<ReloadOutlined />} onClick={reset}>重置</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
