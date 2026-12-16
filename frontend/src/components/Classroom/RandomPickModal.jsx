import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Button, Space, message } from 'antd';
import { ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { pickRandom, onlineStudents, studentKey } from './randomPick';
import { addStudentPoints } from '../../services/achievementService';

const ROLL_MS = 1000;
const TICK_MS = 70;

const prefersReducedMotion = () => {
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
};

const styles = {
  stage: {
    minHeight: 180,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '16px 0'
  },
  name: { fontSize: 64, fontWeight: 700, lineHeight: 1.2, color: '#1f1f1f', wordBreak: 'break-all' },
  rolling: { color: '#8c8c8c' },
  seat: { fontSize: 32, color: 'var(--c-primary, #1677ff)', marginTop: 8 },
  hint: { fontSize: 20, color: '#8c8c8c' },
  footer: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  count: { color: '#595959' },
  award: { marginTop: 16, minHeight: 40, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  awarded: { fontSize: 18, color: '#389e0d' }
};

const AWARD_POINTS = [1, 2];
const AWARD_REASON = '课堂抽问';

export default function RandomPickModal({ open, onClose, students, pickedIds = [], onPicked, onReset }) {
  const [rollingName, setRollingName] = useState(null);
  const [result, setResult] = useState(null);
  // 每次抽中只能加一次：{ saving: 积分数 } 或 { done: 积分数 }
  const [award, setAward] = useState(null);
  const timersRef = useRef({ interval: null, timeout: null });

  const online = useMemo(() => onlineStudents(students), [students]);
  const pickedSet = useMemo(() => new Set((pickedIds || []).map(String)), [pickedIds]);
  const pickedCount = online.filter(s => pickedSet.has(studentKey(s))).length;
  const remaining = online.length - pickedCount;
  const rolling = rollingName !== null;

  const clearTimers = useCallback(() => {
    clearInterval(timersRef.current.interval);
    clearTimeout(timersRef.current.timeout);
    timersRef.current = { interval: null, timeout: null };
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!open) {
      clearTimers();
      setRollingName(null);
      setResult(null);
      setAward(null);
    }
  }, [open, clearTimers]);

  const finish = useCallback((student) => {
    clearTimers();
    setRollingName(null);
    setResult(student);
    setAward(null);
    if (onPicked) onPicked(student);
  }, [clearTimers, onPicked]);

  const handlePick = () => {
    if (rolling) return;
    const student = pickRandom(students, pickedIds);
    if (!student) {
      setResult(null);
      return;
    }
    if (prefersReducedMotion() || online.length < 2) {
      finish(student);
      return;
    }
    setResult(null);
    let i = Math.floor(Math.random() * online.length);
    setRollingName(online[i].name || '');
    timersRef.current.interval = setInterval(() => {
      i = (i + 1 + Math.floor(Math.random() * (online.length - 1))) % online.length;
      setRollingName(online[i].name || '');
    }, TICK_MS);
    timersRef.current.timeout = setTimeout(() => finish(student), ROLL_MS);
  };

  const handleAward = async (points) => {
    if (!result || award) return;
    setAward({ saving: points });
    try {
      const res = await addStudentPoints(result._id, points, AWARD_REASON);
      if (res && res.success === false) throw new Error(res.message);
      setAward(prev => (prev && prev.saving === points ? { done: points } : prev));
    } catch (error) {
      setAward(null);
      message.error(error?.response?.data?.message || error?.message || '加积分失败');
    }
  };

  const handleReset = () => {
    clearTimers();
    setRollingName(null);
    setResult(null);
    setAward(null);
    if (onReset) onReset();
  };

  let stage;
  if (rolling) {
    stage = <div style={{ ...styles.name, ...styles.rolling }} data-testid="random-pick-rolling">{rollingName}</div>;
  } else if (result) {
    stage = (
      <>
        <div style={styles.name} data-testid="random-pick-name">{result.name}</div>
        {result.seatNumber && <div style={styles.seat}>{result.seatNumber}</div>}
        <div style={styles.award}>
          {award && award.done
            ? <span style={styles.awarded} data-testid="random-pick-awarded">已加 {award.done} 积分</span>
            : (
              <Space>
                {AWARD_POINTS.map(n => (
                  <Button key={n} size="large" onClick={() => handleAward(n)}
                    loading={!!award && award.saving === n} disabled={!!award && award.saving !== n}>
                    +{n}
                  </Button>
                ))}
              </Space>
            )}
        </div>
      </>
    );
  } else if (online.length === 0) {
    stage = <div style={styles.hint}>没有在线学生</div>;
  } else if (remaining === 0) {
    stage = <div style={styles.hint} data-testid="random-pick-done">都抽过了</div>;
  } else {
    stage = <div style={styles.hint}>点“抽一个”</div>;
  }

  return (
    <Modal
      title="随机抽问"
      open={open}
      onCancel={onClose}
      footer={null}
      width={520}
      maskClosable={!rolling}
    >
      <div style={styles.stage}>{stage}</div>
      <div style={{ textAlign: 'center' }}>
        <Button
          type="primary"
          size="large"
          icon={<ThunderboltOutlined />}
          onClick={handlePick}
          disabled={rolling || remaining <= 0}
        >
          抽一个
        </Button>
      </div>
      <div style={styles.footer}>
        <span style={styles.count}>已抽 {pickedCount}/{online.length}</span>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={handleReset} disabled={rolling || pickedCount === 0}>
            重新开始
          </Button>
        </Space>
      </div>
    </Modal>
  );
}
