import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, Input, Modal, Result, Spin, Tooltip, Typography, message } from 'antd';
import { classroomLayoutAPI } from '../../services/api';
import { previewSkin } from '../../theme/skin';

const { Title, Text } = Typography;

const seatLabel = (row, col) => `${String.fromCharCode(65 + col)}${row + 1}`;

const COLORS = {
  empty: { background: '#fff', border: '1px solid #d9d9d9', color: '#595959' },
  pending: { background: '#fff7e6', border: '1px solid #ffd591', color: '#ad6800' },
  confirmed: { background: '#f6ffed', border: '1px solid #b7eb8f', color: '#389e0d' },
  selected: { background: 'var(--lg-1677ff, #1677ff)', border: '1px solid var(--lg-1677ff, #1677ff)', color: '#fff' }
};

/**
 * 电脑登记页：在学生电脑上打开（不需要登录，凭老师开启登记时得到的登记码），
 * 显示这台电脑的 IP 和登记情况；待确认时显示记录的位置，老师可以重新选择座位后确认。
 * 座位图方向与学生选座页一致：讲台在上方，A1 在左上角。
 * 界面皮肤用开启登记的老师的皮肤；液态玻璃样式见 theme/liquidGlass.css 的 .room-register（内容层，不用玻璃）。
 */
const RoomRegister = () => {
  const [params, setParams] = useSearchParams();
  const code = (params.get('code') || '').trim();
  const [codeInput, setCodeInput] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(null);

  // 本机记录变化（如老师在教师机上确认了这台电脑）时才重设选中的座位，刷新不打断正在核对的老师
  const currentKey = useRef(null);

  const load = useCallback(async (silent = false) => {
    if (!code) return;
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await classroomLayoutAPI.getRegistration(code);
      setData(res);
      if (!silent && res.skin) previewSkin(res.skin);
      const key = res.current ? `${res.current.seat}:${res.current.status}` : '';
      if (!silent || key !== currentKey.current) {
        // 默认选中：已确认的座位；否则绑定这台电脑的学生中人数最多的座位；再否则待确认记录的座位
        const confirmed = res.current && res.current.status === 'confirmed' ? res.current.seat : null;
        setSelected(confirmed || res.suggestedSeat || (res.current ? res.current.seat : null));
      }
      currentKey.current = key;
    } catch (e) {
      if (!silent) {
        setData(null);
        setError(e?.response?.data?.message || '无法打开登记页，请检查网络');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, [code]);

  useEffect(() => { load(); }, [load]);
  // 每 15 秒刷新：老师在教师机的“登记电脑”窗口能看到这台电脑，确认后这里随之显示
  useEffect(() => {
    if (!code || error || done) return undefined;
    const timer = setInterval(() => load(true), 15000);
    return () => clearInterval(timer);
  }, [code, error, done, load]);

  const submit = async (replace = false) => {
    if (!selected) return;
    setSaving(true);
    try {
      await classroomLayoutAPI.registerSeat(code, selected, replace);
      setDone(selected);
    } catch (e) {
      const res = e?.response;
      if (res?.status === 409) {
        Modal.confirm({
          title: '替换？',
          className: 'room-modal',
          rootClassName: 'room-modal-root',
          content: res.data?.message,
          okText: '替换',
          cancelText: '取消',
          onOk: () => submit(true)
        });
      } else {
        message.error(res?.data?.message || '确认失败');
      }
    } finally {
      setSaving(false);
    }
  };

  const page = children => (
    <div className="room-register" style={{ minHeight: '100vh', background: '#f5f5f5', padding: '24px 16px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>{children}</div>
    </div>
  );

  if (!code) {
    return page(
      <Card className="room-register-card" style={{ maxWidth: 360, margin: '80px auto' }}>
        <Tooltip title="登记码在教师端“机房管理 → 登记电脑”中获取" mouseEnterDelay={0.3}>
          <Title level={4} style={{ cursor: 'help', display: 'inline-block' }}>电脑登记</Title>
        </Tooltip>
        <Input.Search
          placeholder="登记码"
          enterButton="打开"
          maxLength={6}
          value={codeInput}
          onChange={e => setCodeInput(e.target.value.replace(/\D/g, ''))}
          onSearch={v => v && setParams({ code: v })}
        />
      </Card>
    );
  }

  if (loading && !data) return page(<div style={{ textAlign: 'center', marginTop: 120 }}><Spin size="large" /></div>);

  if (error) {
    return page(
      <Result
        status="warning"
        title={error}
        extra={<Button onClick={() => setParams({})}>重新输入</Button>}
      />
    );
  }

  if (!data) return null;

  if (done) {
    return page(
      <Result
        status="success"
        title={`已确认 ${done}`}
        subTitle={data.ip}
        extra={<Button onClick={() => { setDone(null); load(); }}>重新选择</Button>}
      />
    );
  }

  const { rows, cols, current } = data;
  const cellOf = new Map(data.seats.map(s => [`${s.row},${s.col}`, s]));
  const isConfirmed = current && current.status === 'confirmed';
  const shownSeat = isConfirmed ? current.seat : (data.suggestedSeat || (current ? current.seat : null));

  const students = data.students || [];
  const seatCounts = [...students.reduce((m, st) => (st.seat ? m.set(st.seat, (m.get(st.seat) || 0) + 1) : m), new Map()).entries()]
    .sort((a, b) => b[1] - a[1]);
  const studentLine = students.length > 0 && (
    <Tooltip title={students.map((st, i) => <div key={i}>{st.className} {st.name}：{st.seat || '无座位'}</div>)}>
      <Text type="secondary" className="room-register-students" style={{ cursor: 'default' }}>
        {students.length} 名学生绑定{seatCounts.length > 0 && ' · '}{seatCounts.map(([seat, n]) => `${seat} ${n}`).join(' · ')}
      </Text>
    </Tooltip>
  );

  const grid = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const label = seatLabel(r, c);
      const cell = cellOf.get(`${r},${c}`);
      const isSelected = selected === label;
      const state = isSelected ? 'selected' : (cell ? cell.status : 'empty');
      grid.push(
        <div
          key={label}
          className={`rr-cell is-${state}${cell?.mine ? ' is-mine' : ''}`}
          onClick={() => setSelected(label)}
          style={{
            ...COLORS[state],
            ...(cell?.mine && !isSelected ? { boxShadow: '0 0 0 2px var(--lg-1677ff, #1677ff) inset' } : {}),
            borderRadius: 8,
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            fontWeight: 600,
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          {label}
        </div>
      );
    }
  }

  return page(
    <Card className="room-register-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <Title level={4} style={{ margin: 0 }}>{data.roomName}</Title>
        <Tooltip title="本机 IP" mouseEnterDelay={0.3}><Text type="secondary" style={{ cursor: 'help' }}>{data.ip}</Text></Tooltip>
      </div>
      <div className="room-register-seat" style={{ margin: '16px 0 4px', display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <Text strong type={isConfirmed ? 'success' : undefined} style={{ fontSize: 34, lineHeight: 1 }}>{shownSeat || '—'}</Text>
        <Tooltip title={isConfirmed ? '如需更改，点选正确的座位后确认' : '按绑定本机的学生座位推断。核对后确认，不对请点选正确的座位'} mouseEnterDelay={0.3}>
          <Text type={isConfirmed ? 'success' : 'warning'} style={{ cursor: 'help' }}>{isConfirmed ? '已确认' : '待确认'}</Text>
        </Tooltip>
        {data.otherRoom && <Text type="secondary">已登记在“{data.otherRoom}”</Text>}
      </div>
      <div style={{ minHeight: 22, marginBottom: 16 }}>{studentLine}</div>
      <div className="seat-desk" style={{ textAlign: 'center', padding: 6, marginBottom: 12, background: '#fafafa', border: '1px dashed #d9d9d9', borderRadius: 6, color: '#8c8c8c' }}>
        讲台
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(52px, 1fr))`, gap: 8 }}>
        {grid}
      </div>
      <div style={{ textAlign: 'center', marginTop: 24 }}>
        <Button type="primary" size="large" disabled={!selected} loading={saving} onClick={() => submit(false)}>
          {selected ? `确认 ${selected}` : '选择座位'}
        </Button>
      </div>
    </Card>
  );
};

export default RoomRegister;
