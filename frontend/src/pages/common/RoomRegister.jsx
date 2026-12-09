import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Input, Modal, Result, Spin, Typography, message } from 'antd';
import { classroomLayoutAPI } from '../../services/api';
import { previewSkin } from '../../theme/skin';

const { Title, Text, Paragraph } = Typography;

const seatLabel = (row, col) => `${String.fromCharCode(65 + col)}${row + 1}`;
const SOURCE_TEXT = { student: '学生选座时记录', teacher: '老师调整座位时记录', legacy: '由原有座位生成', manual: '老师填写', import: '导入 IP 表', register: '登记页确认' };

const COLORS = {
  empty: { background: '#fff', border: '1px solid #d9d9d9', color: '#595959' },
  pending: { background: '#fff7e6', border: '1px solid #ffd591', color: '#ad6800' },
  confirmed: { background: '#f6ffed', border: '1px solid #b7eb8f', color: '#389e0d' },
  selected: { background: '#1677ff', border: '1px solid #1677ff', color: '#fff' }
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
          title: '确认替换',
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
      <Card className="room-register-card" style={{ maxWidth: 420, margin: '80px auto' }}>
        <Title level={4}>电脑登记</Title>
        <Paragraph type="secondary">请输入老师在“机房管理 → 登记电脑”里看到的 6 位登记码。</Paragraph>
        <Input.Search
          placeholder="6 位登记码"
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
        extra={<Button onClick={() => setParams({})}>重新输入登记码</Button>}
      />
    );
  }

  if (!data) return null;

  if (done) {
    return page(
      <Result
        status="success"
        title={`已确认：这台电脑在 ${done}`}
        subTitle={`${data.roomName} · 本机 IP ${data.ip}`}
        extra={<Button onClick={() => { setDone(null); load(); }}>重新选择</Button>}
      />
    );
  }

  const { rows, cols, current } = data;
  const cellOf = new Map(data.seats.map(s => [`${s.row},${s.col}`, s]));

  let statusAlert;
  if (!current) {
    statusAlert = (
      <Alert
        type="info"
        showIcon
        message={data.otherRoom ? `这台电脑登记在机房“${data.otherRoom}”，不在这个机房` : '这台电脑还没有登记座位'}
        description={data.suggestedSeat
          ? `绑定这台电脑的学生大多坐在 ${data.suggestedSeat}，已预先选中。核对无误后点“确认”，不对请点正确的座位。`
          : '请在下面点这台电脑所在的座位，再点“确认”。'}
      />
    );
  } else if (current.status === 'pending') {
    statusAlert = (
      <Alert
        type="warning"
        showIcon
        message={`系统记录这台电脑在 ${current.seat}（待确认）`}
        description={`${[SOURCE_TEXT[current.source], current.note].filter(Boolean).join('：')}。`
          + (data.suggestedSeat && data.suggestedSeat !== current.seat
            ? `绑定这台电脑的学生大多坐在 ${data.suggestedSeat}，已预先选中 ${data.suggestedSeat}。`
            : '')
          + '核对下面的座位，对的话直接点“确认”；不对请点正确的座位，再点“确认”。'}
      />
    );
  } else {
    statusAlert = (
      <Alert
        type="success"
        showIcon
        message={`这台电脑已确认在 ${current.seat}`}
        description="如需更改，点正确的座位，再点“确认”。"
      />
    );
  }

  const students = data.students || [];
  const seatCounts = students.reduce((m, st) => (st.seat ? m.set(st.seat, (m.get(st.seat) || 0) + 1) : m), new Map());
  const studentPanel = (
    <Card size="small" className="room-register-students" style={{ marginBottom: 12 }} title={`绑定这台电脑的学生（${students.length} 人）`}>
      {students.length === 0 ? (
        <Text type="secondary">各班都没有学生绑定这台电脑。</Text>
      ) : (
        <>
          <div style={{ marginBottom: 6 }}>
            {[...seatCounts.entries()].sort((a, b) => b[1] - a[1]).map(([seat, n]) => (
              <Text key={seat} style={{ marginRight: 16 }}>
                <Text strong>{seat}</Text>：{n} 人{seat === data.suggestedSeat ? '（最多）' : ''}
              </Text>
            ))}
            {seatCounts.size > 1 && <Text type="warning">座位不一致，请核对</Text>}
          </div>
          <div style={{ fontSize: 13, color: '#595959', maxHeight: 120, overflowY: 'auto' }}>
            {students.map((st, i) => (
              <span key={i} style={{ display: 'inline-block', marginRight: 16 }}>
                {st.className} {st.name}（{st.seat || '没有座位'}）
              </span>
            ))}
          </div>
        </>
      )}
    </Card>
  );

  const grid = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const label = seatLabel(r, c);
      const cell = cellOf.get(`${r},${c}`);
      const isSelected = selected === label;
      const state = isSelected ? 'selected' : (cell ? cell.status : 'empty');
      const hint = cell && !cell.mine ? (cell.status === 'confirmed' ? '已登记' : '待确认') : (cell?.mine ? '本机记录' : '');
      grid.push(
        <div
          key={label}
          className={`rr-cell is-${state}${cell?.mine ? ' is-mine' : ''}`}
          onClick={() => setSelected(label)}
          style={{
            ...COLORS[state],
            ...(cell?.mine && !isSelected ? { boxShadow: '0 0 0 2px #1677ff inset' } : {}),
            borderRadius: 8,
            height: 64,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            userSelect: 'none'
          }}
        >
          <div style={{ fontSize: 18, fontWeight: 600 }}>{label}</div>
          <div style={{ fontSize: 12, opacity: 0.85 }}>{isSelected ? '已选择' : hint}</div>
        </div>
      );
    }
  }

  return page(
    <Card className="room-register-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <Title level={3} style={{ margin: 0 }}>电脑登记：{data.roomName}</Title>
        <Text>本机 IP：<Text strong code>{data.ip}</Text></Text>
      </div>
      <div className="room-register-seat" style={{ marginTop: 12, fontSize: 15 }}>
        {current && current.status === 'confirmed'
          ? <>这台电脑：<Text strong type="success" style={{ fontSize: 30 }}>{current.seat}</Text>（已确认）</>
          : <>推断座位：<Text strong style={{ fontSize: 30 }}>{data.suggestedSeat || (current ? current.seat : '—')}</Text>（待确认，老师可在这里或教师机“登记电脑”窗口确认）</>}
      </div>
      <div style={{ margin: '16px 0 12px' }}>{statusAlert}</div>
      {studentPanel}
      <div className="seat-desk" style={{ textAlign: 'center', padding: 8, marginBottom: 12, background: '#fafafa', border: '1px dashed #d9d9d9', borderRadius: 6 }}>
        讲台
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(56px, 1fr))`, gap: 8 }}>
        {grid}
      </div>
      <div style={{ display: 'flex', gap: 16, margin: '12px 0', fontSize: 12, color: '#8c8c8c', flexWrap: 'wrap' }}>
        <span>加粗边框：系统里这台电脑的记录</span>
        <span>绿色：已登记的其他电脑</span>
        <span>橙色：待确认的其他电脑</span>
      </div>
      <div style={{ textAlign: 'center', marginTop: 16 }}>
        <Button type="primary" size="large" disabled={!selected} loading={saving} onClick={() => submit(false)}>
          {selected ? `确认：这台电脑在 ${selected}` : '请先点选座位'}
        </Button>
      </div>
    </Card>
  );
};

export default RoomRegister;
