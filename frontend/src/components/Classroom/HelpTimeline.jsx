import React, { useEffect, useState } from 'react';
import { Button, Drawer, Empty, Modal, Spin, Tag, Timeline, Typography, message } from 'antd';
import { helpAPI } from '../../services/api';
import { seatName } from '../Help/HelpDesk';

const { Text } = Typography;

/** 每一步是谁做的 */
const ROLES = {
  student: { label: '求助者', color: 'blue' },
  helper: { label: '帮忙的同学', color: 'orange' },
  teacher: { label: '老师', color: 'green' },
  system: { label: '系统', color: 'default' }
};
/** 时间线圆点颜色 */
const DOT = { student: '#1677ff', helper: '#fa8c16', teacher: '#52c41a', system: '#bfbfbf' };

const BASIS = { point: '做对了所选知识点', done: '已完成本活动', grade: '平日成绩 A', skill: '掌握所选知识点' };

const paren = s => (s ? `（${s}）` : '');

/** 一步做了什么 */
export function eventText(e) {
  const helper = e.helperName || '帮忙的同学';
  switch (e.type) {
    case 'raised': return `举手求助${paren(e.reason)}`;
    case 'offered': return `派单给 ${seatName(e.seat, e.name)}${paren([BASIS[e.basis], e.points != null ? `${e.points} 积分` : ''].filter(Boolean).join('，'))}`;
    case 'accepted': return `接单${e.points != null ? `（${e.points} 积分）` : ''}`;
    case 'declined': return '暂不接单';
    case 'timeout': return '超时未接单';
    case 'abandoned': return '转交他人';
    case 'finished': return '点了“完成协助”，等对方确认';
    case 'unsolved': return `点了“未解决”，换一位同学（不再派给 ${helper}）`;
    case 'resolved':
      if (e.role === 'student') return e.helperName ? `确认已解决（${e.helperName} 帮忙）` : (e.reason || '已解决');
      if (e.role === 'teacher') return `${e.reason || '完成'}${e.helperName ? `，按 ${e.helperName} 帮忙解决结算` : ''}`;
      return e.reason || '已解决';
    case 'cancelled':
      if (e.role === 'teacher') return `取消求助${e.minutes ? `，禁用举手 ${e.minutes} 分钟` : ''}${paren(e.reason)}`;
      return '撤销求助';
    case 'taken': return `点了“我来”${e.helperName ? `，收回 ${e.helperName} 的单` : ''}`;
    case 'expired': return e.reason || '系统关闭';
    case 'reward_pending': return `${helper} 的 ${e.points ?? 0} 积分待发放${paren(e.reason)}`;
    case 'reward_awarded': return `发放 ${helper} ${e.points ?? 0} 积分${paren(e.reason)}`;
    case 'reward_void': return `${helper} 的积分作废${e.reason ? `：${e.reason}` : ''}`;
    case 'reward_revoked': return `撤销 ${helper} 的 ${e.points ?? 0} 积分${paren(e.reason)}`;
    default: return e.type;
  }
}

/** 谁做的 */
export function eventActor(e) {
  if (e.role === 'system') return '系统';
  if (e.role === 'teacher') return e.name || '老师';
  return seatName(e.seat, e.name) || ROLES[e.role]?.label || '';
}

const clockSec = t => (t ? new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '');
const dateText = t => (t ? new Date(t).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) : '');
/** 两步之间隔了多久 */
export function gapText(ms) {
  if (ms == null || ms < 1000) return '';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} 秒`;
  if (s < 3600) return `${Math.floor(s / 60)} 分${s % 60 ? ` ${s % 60} 秒` : ''}`;
  return `${Math.floor(s / 3600)} 小时 ${Math.floor((s % 3600) / 60)} 分`;
}

/** 一条求助的结果 */
export function outcomeText(r) {
  if (['open', 'helping', 'teacher'].includes(r.status)) return '进行中';
  if (r.status === 'cancelled') return r.closedBy === 'teacher' ? '老师取消' : '自己撤销';
  if (r.status === 'expired') return '系统关闭';
  if (r.helperName) return `${seatName(r.helperSeat, r.helperName)} 帮忙解决`;
  return r.closedBy === 'teacher' ? '老师解决' : '自己解决';
}

const REWARD = { pending: '待发放', awarded: '已发放', void: '未发放', revoked: '已撤销' };

/** 流转记录：从举手到积分发放的每一步 */
export function HelpTimelineModal({ requestId, onClose }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!requestId) return undefined;
    let cancelled = false;
    setData(null);
    helpAPI.timeline(requestId)
      .then(result => { if (!cancelled) setData(result); })
      .catch(error => {
        if (cancelled) return;
        message.error(error.response?.data?.message || '获取流转记录失败');
        onClose();
      });
    return () => { cancelled = true; };
  }, [requestId, onClose]);

  const r = data?.request;
  const list = data?.timeline || [];
  const first = list[0]?.at;
  return (
    <Modal open={!!requestId} onCancel={onClose} footer={null} title="流转记录" width={560} destroyOnClose>
      {!data ? <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div> : (
        <>
          <div style={{ marginBottom: 16 }}>
            <div>
              <Text strong>{seatName(r.seat, r.studentName)}</Text>
              <Text type="secondary" style={{ marginLeft: 8 }}>{dateText(r.createdAt)} {clockSec(r.createdAt)}</Text>
              <Tag style={{ marginLeft: 8 }}>{outcomeText(r)}</Tag>
              {r.reward && r.reward.state !== 'none' && <Tag color={r.reward.state === 'awarded' ? 'green' : r.reward.state === 'pending' ? 'gold' : 'default'}>积分{REWARD[r.reward.state]} {r.reward.points}</Tag>}
            </div>
            <div style={{ fontSize: 12, color: '#8c8c8c', wordBreak: 'break-all' }}>
              {r.activityTitle} · {r.skills?.length ? r.skills.join('、') : r.text}{r.skills?.length > 0 && r.note ? ` · 备注：${r.note}` : ''}
            </div>
          </div>
          {list.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} /> : (
            <Timeline
              items={list.map((e, i) => ({
                key: `${e.at}-${i}`,
                color: DOT[e.role] || DOT.system,
                children: (
                  <div data-testid="help-step">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Text type="secondary" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{clockSec(e.at)}</Text>
                      <Tag color={ROLES[e.role]?.color} style={{ marginInlineEnd: 0 }}>{ROLES[e.role]?.label}</Tag>
                      <Text strong>{eventActor(e)}</Text>
                      {i > 0 && gapText(e.at - list[i - 1].at) && (
                        <Text type="secondary" style={{ fontSize: 12, marginLeft: 'auto' }} title={`距举手 ${gapText(e.at - first) || '不到 1 秒'}`}>+{gapText(e.at - list[i - 1].at)}</Text>
                      )}
                    </div>
                    <div>{eventText(e)}</div>
                  </div>
                )
              }))}
            />
          )}
        </>
      )}
    </Modal>
  );
}

/** 一段时间的求助记录（可按学生：他举手的和他帮忙的），点开看流转记录 */
export function HelpRecordsDrawer({ classId, days, student, open, onClose }) {
  const [records, setRecords] = useState(null);
  const [current, setCurrent] = useState(null);
  const studentId = student?.id;
  useEffect(() => {
    if (!open || !classId) return undefined;
    let cancelled = false;
    setRecords(null);
    helpAPI.records(classId, days, studentId)
      .then(result => { if (!cancelled) setRecords(result.records || []); })
      .catch(error => {
        if (cancelled) return;
        message.error(error.response?.data?.message || '获取求助记录失败');
        setRecords([]);
      });
    return () => { cancelled = true; };
  }, [open, classId, days, studentId]);
  const closeTimeline = React.useCallback(() => setCurrent(null), []);

  const role = r => {
    if (!studentId) return null;
    if (String(r.student) === String(studentId)) return <Tag color="blue" style={{ marginInlineEnd: 0 }}>举手</Tag>;
    return <Tag color="orange" style={{ marginInlineEnd: 0 }}>派给他</Tag>;
  };

  return (
    <Drawer open={open} onClose={onClose} width={520} title={student ? `${seatName(student.seat, student.name)} 的求助记录` : '求助记录'}>
      {!records ? <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div> : records.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有记录" /> : records.map(r => (
        <div key={r._id} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }} data-testid="help-record">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {role(r)}
            <Text>{seatName(r.seat, r.studentName)}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>{dateText(r.createdAt)} {clockSec(r.createdAt).slice(0, 5)}</Text>
            <span style={{ flex: 1 }} />
            <Text type="secondary" style={{ fontSize: 12 }}>{outcomeText(r)}</Text>
            {r.reward && r.reward.state !== 'none' && <Tag style={{ marginInlineEnd: 0 }}>{REWARD[r.reward.state]} {r.reward.points}</Tag>}
            <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setCurrent(r._id)}>流转</Button>
          </div>
          <div style={{ fontSize: 12, color: '#8c8c8c', wordBreak: 'break-all' }}>{r.activityTitle} · {r.skills?.length ? r.skills.join('、') : r.text}</div>
        </div>
      ))}
      <HelpTimelineModal requestId={current} onClose={closeTimeline} />
    </Drawer>
  );
}
