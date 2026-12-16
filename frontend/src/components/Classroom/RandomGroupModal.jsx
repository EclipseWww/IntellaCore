import React, { useState } from 'react';
import { Modal, Button, InputNumber, Segmented, Space, message } from 'antd';
import { CopyOutlined, TeamOutlined } from '@ant-design/icons';
import { makeGroups, groupsToText } from './randomGroups';
import { onlineStudents, studentKey } from './randomPick';

const MIN = 2;
const MAX = 20;
const DEFAULT_NUM = 4;

const styles = {
  options: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginBottom: 16 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
    gap: 12,
    maxHeight: '65vh',
    overflowY: 'auto'
  },
  card: { border: '1px solid #e8e8e8', borderRadius: 8, padding: '12px 16px', background: '#fff' },
  cardHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 },
  groupName: { fontSize: 28, fontWeight: 700, color: 'var(--c-primary, #1677ff)', lineHeight: 1.2 },
  groupCount: { fontSize: 16, color: '#8c8c8c' },
  member: { fontSize: 20, lineHeight: 1.6, color: '#1f1f1f', wordBreak: 'break-all' },
  hint: { fontSize: 20, color: '#8c8c8c', textAlign: 'center', padding: '40px 0' }
};

// 复制到剪贴板：优先 navigator.clipboard，不可用时退回 textarea + execCommand
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 退回旧方法
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '-1000px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = !!(document.execCommand && document.execCommand('copy'));
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export default function RandomGroupModal({ open, onClose, students, groups = [], onGroups, onClear }) {
  const [by, setBy] = useState('count');
  const [num, setNum] = useState(DEFAULT_NUM);
  const [mode, setMode] = useState('random');

  const online = onlineStudents(students);
  const hasGroups = Array.isArray(groups) && groups.length > 0;

  const handleGroup = () => {
    const n = Math.min(MAX, Math.max(MIN, Math.floor(Number(num)) || DEFAULT_NUM));
    const next = makeGroups(students, by === 'count' ? { count: n, mode } : { size: n, mode });
    if (onGroups) onGroups(next);
  };

  const handleCopy = async () => {
    const ok = await copyText(groupsToText(groups));
    if (ok) message.success('已复制');
    else message.error('复制失败');
  };

  return (
    <Modal
      title="随机分组"
      open={open}
      onCancel={onClose}
      footer={null}
      width="90vw"
      style={{ top: 24 }}
    >
      <div style={styles.options}>
        <Segmented
          value={by}
          onChange={setBy}
          options={[{ label: '按组数', value: 'count' }, { label: '按每组人数', value: 'size' }]}
        />
        <InputNumber
          min={MIN}
          max={MAX}
          precision={0}
          value={num}
          onChange={(v) => setNum(v ?? DEFAULT_NUM)}
          addonAfter={by === 'count' ? '组' : '人'}
          style={{ width: 120 }}
          aria-label={by === 'count' ? '组数' : '每组人数'}
        />
        <Segmented
          value={mode}
          onChange={setMode}
          options={[{ label: '随机', value: 'random' }, { label: '按座位相邻', value: 'seat' }]}
        />
        <Space style={{ marginLeft: 'auto' }}>
          <Button type="primary" icon={<TeamOutlined />} onClick={handleGroup} disabled={online.length === 0}>
            {hasGroups ? '重新分组' : '分组'}
          </Button>
          <Button icon={<CopyOutlined />} onClick={handleCopy} disabled={!hasGroups}>
            复制
          </Button>
          {onClear && (
            <Button onClick={onClear} disabled={!hasGroups}>
              清除分组
            </Button>
          )}
        </Space>
      </div>
      {hasGroups ? (
        <div style={styles.grid} data-testid="random-group-grid">
          {groups.map((g, i) => (
            <div key={i} style={styles.card} data-testid="random-group-card">
              <div style={styles.cardHead}>
                <span style={styles.groupName}>第{i + 1}组</span>
                <span style={styles.groupCount}>{(g || []).length}人</span>
              </div>
              {(g || []).map(s => (
                <div key={studentKey(s)} style={styles.member}>{s.name}</div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div style={styles.hint}>{online.length === 0 ? '没有在线学生' : '点“分组”'}</div>
      )}
    </Modal>
  );
}
