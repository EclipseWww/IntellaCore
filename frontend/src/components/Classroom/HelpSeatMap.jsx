import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Checkbox, Col, Empty, Row, Select, Slider, Space, Statistic, Tooltip, Typography, message } from 'antd';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { helpAPI } from '../../services/api';
import { BASIS_OPTIONS, OUTCOMES, byDistance, mergePairs, parseSeat, radiusCheck } from '../../utils/helpPaths';
import { ClassRangePicker, useHelpClasses } from './HelpStats';

const { Text } = Typography;

// 座位图尺寸（SVG 坐标）
const W = 96;
const H = 56;
const GX = 44;
const GY = 40;
const PAD = 20;
const TOP = 56;

const COLOR = Object.fromEntries(OUTCOMES.map(o => [o.key, o.color]));
const CURVE = { helped: 0.14, unsolved: 0.24, refused: 0.34 }; // 同一对座位的三种结果错开弯曲，不重叠
const DRAW_ORDER = ['refused', 'unsolved', 'helped'];

const cellX = col => PAD + col * (W + GX);
const cellY = row => TOP + row * (H + GY);
const centerOf = seat => {
  const p = parseSeat(seat);
  return p ? { x: cellX(p.col) + W / 2, y: cellY(p.row) + H / 2 } : null;
};

/** 从座位中心沿方向 (dx, dy) 走到桌子边缘的距离 */
const edgeDistance = (dx, dy) => {
  const len = Math.hypot(dx, dy) || 1;
  const ux = Math.abs(dx / len);
  const uy = Math.abs(dy / len);
  return Math.min(ux ? W / 2 / ux : Infinity, uy ? H / 2 / uy : Infinity) + 3;
};

const strokeWidth = n => Math.min(7, 1.4 + 1.3 * Math.sqrt(n));
const headSize = w => 8 + w * 1.5;

/**
 * 两个座位之间的弧线：起点、终点停在桌子边缘，往右手方向弯（来回两条分在两边）
 * 返回 { d, head }：d 为线（终点让出箭头的长度），head 为箭头三角形
 */
export function arcPath(from, to, bend, width = 2) {
  const p = centerOf(from);
  const q = centerOf(to);
  if (!p || !q) return null;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const len = Math.hypot(dx, dy);
  if (!len) return null;
  const c = { x: (p.x + q.x) / 2 - (dy / len) * len * bend, y: (p.y + q.y) / 2 + (dx / len) * len * bend };
  const unit = (a, b) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const u0 = unit(p, c);
  const u1 = unit(q, c); // 终点处指向控制点（箭头反方向）
  const d0 = edgeDistance(u0.x, u0.y);
  const d1 = edgeDistance(u1.x, u1.y);
  const s = { x: p.x + u0.x * d0, y: p.y + u0.y * d0 };
  const tip = { x: q.x + u1.x * d1, y: q.y + u1.y * d1 };
  const hs = headSize(width);
  const base = { x: tip.x + u1.x * hs, y: tip.y + u1.y * hs };
  const e = { x: tip.x + u1.x * hs * 0.6, y: tip.y + u1.y * hs * 0.6 }; // 线伸进箭头一点，接缝不露白
  const half = hs * 0.55;
  const f = n => Math.round(n * 10) / 10;
  const pt = v => `${f(v.x)},${f(v.y)}`;
  const left = { x: base.x - u1.y * half, y: base.y + u1.x * half };
  const right = { x: base.x + u1.y * half, y: base.y - u1.x * half };
  const notch = { x: tip.x + u1.x * hs * 0.75, y: tip.y + u1.y * hs * 0.75 };
  return {
    d: `M${pt(s)} Q${pt(c)} ${pt(e)}`,
    head: `M${pt(tip)} L${pt(left)} L${pt(notch)} L${pt(right)} Z`
  };
}

/** 举手越多底色越红（白 → 浅红） */
const heat = t => {
  if (!(t > 0)) return '#ffffff';
  const k = 0.25 + 0.75 * Math.min(1, t);
  const mix = (a, b) => Math.round(a + (b - a) * k);
  return `rgb(${mix(255, 255)},${mix(255, 163)},${mix(255, 158)})`;
};

const seatName = (seat, name) => [name, seat].filter(Boolean).join(' ');

/** 教师端“举手 → 座位图”：全班的派单路径（谁帮了谁、派给谁没接），用来调整派单半径 */
const HelpSeatMap = () => {
  const { classes, classId, setClassId } = useHelpClasses();
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [bases, setBases] = useState([]);
  const [shown, setShown] = useState(['helped', 'unsolved', 'refused']);
  const [radius, setRadius] = useState(null);
  const [selected, setSelected] = useState('');
  const [hover, setHover] = useState(null); // { kind: 'seat' | 'edge', key, x, y }
  const boxRef = useRef(null);

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      const result = await helpAPI.paths(classId, days);
      setData(result);
      setRadius(r => (r == null ? result?.settings?.radius ?? 2 : r));
    } catch (error) {
      message.error(error.response?.data?.message || '获取座位图失败');
    } finally {
      setLoading(false);
    }
  }, [classId, days]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setSelected(''); setRadius(null); }, [classId]);

  const room = data?.room || { rows: 0, cols: 0, desks: [] };
  const seats = useMemo(() => new Map((data?.seats || []).map(s => [s.seat, s])), [data]);
  const pairs = useMemo(() => mergePairs(data?.edges || [], bases), [data, bases]);
  const rows = useMemo(() => byDistance(pairs), [pairs]);
  const maxDistance = Math.max(1, room.rows - 1, room.cols - 1, ...rows.map(r => r.distance));
  const settingRadius = data?.settings?.radius ?? 2;
  const trial = radius == null ? settingRadius : radius;
  const check = useMemo(() => radiusCheck(rows, trial), [rows, trial]);

  const maxRaised = Math.max(1, ...[...seats.values()].map(s => s.raised));
  const maxHelped = Math.max(1, ...[...seats.values()].map(s => s.helped));

  // 要画的路径：每对座位每种结果一条
  const lines = useMemo(() => {
    const list = [];
    for (const outcome of DRAW_ORDER) {
      if (!shown.includes(outcome)) continue;
      for (const p of pairs) {
        if (p[outcome] > 0) list.push({ key: `${p.from}>${p.to}>${outcome}`, outcome, count: p[outcome], pair: p });
      }
    }
    return list;
  }, [pairs, shown]);

  const focus = hover?.kind === 'seat' ? hover.key : selected;
  const lineActive = l => {
    if (hover?.kind === 'edge') return hover.key === l.key;
    if (focus) return l.pair.from === focus || l.pair.to === focus;
    return true;
  };

  const dimmed = label => !!focus && focus !== label && !lines.some(l => lineActive(l) && (l.pair.from === label || l.pair.to === label));

  const desks = new Set(room.desks || []);
  const cells = [];
  for (let row = 0; row < room.rows; row++) {
    for (let col = 0; col < room.cols; col++) {
      const label = `${String.fromCharCode(65 + col)}${row + 1}`;
      if (desks.size && !desks.has(label) && !seats.has(label)) continue;
      cells.push({ label, row, col });
    }
  }
  const width = PAD * 2 + room.cols * W + Math.max(0, room.cols - 1) * GX;
  const height = TOP + room.rows * H + Math.max(0, room.rows - 1) * GY + PAD;

  const point = e => {
    const box = boxRef.current?.getBoundingClientRect();
    return box ? { x: e.clientX - box.left, y: e.clientY - box.top } : { x: 0, y: 0 };
  };
  const enter = (kind, key) => e => setHover({ kind, key, ...point(e) });
  const leave = () => setHover(null);

  const ring = (() => {
    const p = parseSeat(selected);
    if (!p || !(trial > 0)) return null;
    const c0 = Math.max(0, p.col - trial);
    const c1 = Math.min(room.cols - 1, p.col + trial);
    const r0 = Math.max(0, p.row - trial);
    const r1 = Math.min(room.rows - 1, p.row + trial);
    return { x: cellX(c0) - GX / 2 + 2, y: cellY(r0) - GY / 2 + 2, w: cellX(c1) + W - cellX(c0) + GX - 4, h: cellY(r1) + H - cellY(r0) + GY - 4 };
  })();

  const tip = (() => {
    if (!hover) return null;
    if (hover.kind === 'seat') {
      const s = seats.get(hover.key);
      if (!s) return null;
      return (
        <>
          <div style={{ fontWeight: 600 }}>{seatName(s.seat, s.name)}</div>
          <div>举手 {s.raised}：同学解决 {s.byPeer}，老师辅导 {s.byTeacher}，没人帮 {s.unhelped}</div>
          <div>帮同学 {s.helped} 次{s.declined || s.timeout ? `，暂不接单 ${s.declined}，超时 ${s.timeout}` : ''}</div>
        </>
      );
    }
    const line = lines.find(l => l.key === hover.key);
    if (!line) return null;
    const p = line.pair;
    return (
      <>
        <div style={{ fontWeight: 600 }}>{seatName(p.from, seats.get(p.from)?.name)} → {seatName(p.to, seats.get(p.to)?.name)}</div>
        <div>{p.distance} 步 · 派单 {p.offered}，接单 {p.accepted}</div>
        <div>帮好了 {p.helped}，没帮好 {p.unsolved}，拒绝或超时 {p.refused}</div>
      </>
    );
  })();

  const picker = <ClassRangePicker classes={classes} classId={classId} onClass={setClassId} days={days} onDays={setDays} />;
  const hasMap = room.rows > 0 && room.cols > 0;

  return (
    <Card extra={picker} loading={loading && !data}>
      {!data || !hasMap ? <Empty description={data ? '没有座位' : undefined} /> : (
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={16}>
            <Space wrap style={{ marginBottom: 12 }}>
              <Select
                mode="multiple"
                allowClear
                style={{ minWidth: 200 }}
                placeholder="全部派单依据"
                value={bases}
                onChange={setBases}
                options={BASIS_OPTIONS}
                maxTagCount="responsive"
              />
              <Checkbox.Group value={shown} onChange={setShown}>
                {OUTCOMES.map(o => (
                  <Checkbox key={o.key} value={o.key}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <svg width="22" height="8" aria-hidden="true">
                        <line x1="1" y1="4" x2="21" y2="4" stroke={o.color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={o.key === 'refused' ? '4 4' : undefined} />
                      </svg>
                      {o.label}
                    </span>
                  </Checkbox>
                ))}
              </Checkbox.Group>
            </Space>
            <div ref={boxRef} style={{ position: 'relative', overflowX: 'auto' }}>
              <svg
                viewBox={`0 0 ${width} ${height}`}
                width="100%"
                style={{ maxWidth: width * 1.15, display: 'block', margin: '0 auto', userSelect: 'none' }}
                onClick={() => setSelected('')}
                role="img"
                aria-label="举手座位图"
              >
                <defs>
                  <filter id="help-desk-shadow" x="-10%" y="-10%" width="120%" height="140%">
                    <feDropShadow dx="0" dy="1" stdDeviation="1.2" floodColor="#000" floodOpacity="0.08" />
                  </filter>
                </defs>

                <rect x={width / 2 - 70} y={12} width={140} height={26} rx={13} fill="#f5f5f5" />
                <text x={width / 2} y={29} textAnchor="middle" fontSize="12" fill="#8c8c8c">讲台</text>

                {ring && (
                  <rect x={ring.x} y={ring.y} width={ring.w} height={ring.h} rx={14} fill="rgba(22,119,255,0.06)" stroke="#69b1ff" strokeWidth="1.5" strokeDasharray="6 5" />
                )}

                {cells.map(({ label, row, col }) => {
                  const s = seats.get(label);
                  const isSel = selected === label;
                  return (
                    <g
                      key={label}
                      opacity={dimmed(label) ? 0.45 : 1}
                      style={{ cursor: s ? 'pointer' : 'default', transition: 'opacity .15s' }}
                      onMouseEnter={s ? enter('seat', label) : undefined}
                      onMouseMove={s ? enter('seat', label) : undefined}
                      onMouseLeave={leave}
                      onClick={e => { e.stopPropagation(); setSelected(isSel || !s ? '' : label); }}
                    >
                      <rect
                        x={cellX(col)} y={cellY(row)} width={W} height={H} rx={10}
                        fill={s ? heat(s.raised / maxRaised) : '#fafafa'}
                        stroke={isSel ? '#1677ff' : s?.helped ? '#4096ff' : s ? '#d9d9d9' : '#f0f0f0'}
                        strokeWidth={isSel ? 2.5 : s?.helped ? 1.2 + 2.3 * (s.helped / maxHelped) : 1}
                        strokeDasharray={s ? undefined : '4 3'}
                        filter={s ? 'url(#help-desk-shadow)' : undefined}
                      />
                    </g>
                  );
                })}

                <g fill="none" strokeLinecap="round">
                  {lines.map(l => {
                    const active = lineActive(l);
                    const strong = hover?.kind === 'edge' && hover.key === l.key;
                    const w = strokeWidth(l.count) + (strong ? 1 : 0);
                    const arc = arcPath(l.pair.from, l.pair.to, CURVE[l.outcome], w);
                    if (!arc) return null;
                    const color = COLOR[l.outcome];
                    return (
                      <g key={l.key} opacity={active ? (strong ? 1 : 0.85) : 0.07} style={{ transition: 'opacity .15s' }}>
                        <path d={arc.d} stroke="#fff" strokeWidth={w + 3} strokeOpacity="0.85" />
                        <path d={arc.d} stroke={color} strokeWidth={w} strokeDasharray={l.outcome === 'refused' ? '6 6' : undefined} />
                        <path d={arc.head} fill={color} stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
                        <path
                          d={arc.d}
                          stroke="transparent"
                          strokeWidth={14}
                          style={{ cursor: 'pointer', pointerEvents: active ? 'stroke' : 'none' }}
                          onMouseEnter={enter('edge', l.key)}
                          onMouseMove={enter('edge', l.key)}
                          onMouseLeave={leave}
                          onClick={e => e.stopPropagation()}
                        />
                      </g>
                    );
                  })}
                </g>

                {/* 文字画在路径上面，路径穿过桌子时也看得清 */}
                <g pointerEvents="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke">
                  {cells.map(({ label, row, col }) => {
                    const s = seats.get(label);
                    const x = cellX(col);
                    const y = cellY(row);
                    return (
                      <g key={label} opacity={dimmed(label) ? 0.45 : 1}>
                        <text x={x + 7} y={y + 13} fontSize="10" fill="#bfbfbf">{label}</text>
                        {s && (
                          <>
                            <text x={x + W / 2} y={y + 31} textAnchor="middle" fontSize="14" fontWeight="600" fill="#262626">{s.name || ''}</text>
                            {(s.raised > 0 || s.helped > 0) && (
                              <text x={x + W / 2} y={y + 48} textAnchor="middle" fontSize="10.5">
                                {s.raised > 0 && <tspan fill="#cf1322">举 {s.raised}</tspan>}
                                {s.raised > 0 && s.helped > 0 && <tspan fill="#bfbfbf">{' · '}</tspan>}
                                {s.helped > 0 && <tspan fill="#0958d9">帮 {s.helped}</tspan>}
                              </text>
                            )}
                            {s.byTeacher > 0 && (
                              <g stroke="none">
                                <circle cx={x + W - 11} cy={y + 11} r={7} fill="#52c41a" />
                                <text x={x + W - 11} y={y + 14.5} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#fff">{s.byTeacher}</text>
                              </g>
                            )}
                          </>
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
              {tip && (
                <div
                  style={{
                    position: 'absolute', left: hover.x + 14, top: hover.y + 14, pointerEvents: 'none', zIndex: 2,
                    background: 'rgba(0,0,0,0.78)', color: '#fff', fontSize: 12, lineHeight: '20px', padding: '6px 10px', borderRadius: 6, whiteSpace: 'nowrap'
                  }}
                >
                  {tip}
                </div>
              )}
            </div>
            {data.skipped > 0 && <Text type="secondary" style={{ fontSize: 12 }}>另有 {data.skipped} 次派单没有座位</Text>}
          </Col>

          <Col xs={24} xl={8}>
            <Card
              size="small"
              title={(
                <Tooltip title="拖动试算：点座位图上的同学可以看到范围">
                  <span style={{ borderBottom: '1px dashed #bfbfbf' }}>半径试算</span>
                </Tooltip>
              )}
              extra={<Text type="secondary">当前设置 {settingRadius || '不限'}</Text>}
            >
              <Slider
                min={0}
                max={maxDistance}
                value={trial}
                onChange={setRadius}
                marks={{ 0: '不限', [settingRadius]: settingRadius === 0 ? '不限' : '当前' }}
                tooltip={{ formatter: v => (v === 0 ? '不限' : `${v} 步`) }}
              />
              <Row gutter={8} style={{ marginTop: 20 }}>
                <Col span={8}><Statistic title={<Tooltip title="帮好了的路径里，在这个范围内的占比"><span>范围内帮好</span></Tooltip>} value={check.helpedIn ?? '-'} suffix={check.helpedIn == null ? null : '%'} valueStyle={{ fontSize: 20 }} /></Col>
                <Col span={8}><Statistic title="范围内接单" value={check.rateIn ?? '-'} suffix={check.rateIn == null ? null : '%'} valueStyle={{ fontSize: 20 }} /></Col>
                <Col span={8}><Statistic title="范围外接单" value={check.rateOut ?? '-'} suffix={check.rateOut == null ? null : '%'} valueStyle={{ fontSize: 20 }} /></Col>
              </Row>
            </Card>
            <Card size="small" title="按距离" style={{ marginTop: 16 }}>
              {rows.length ? (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap="25%">
                    <CartesianGrid vertical={false} stroke="#f0f0f0" />
                    <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#d9d9d9' }} tick={{ fontSize: 12, fill: '#595959' }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#8c8c8c' }} />
                    <ChartTooltip
                      cursor={{ fill: 'rgba(0,0,0,0.04)' }}
                      formatter={(value, name) => [value, OUTCOMES.find(o => o.key === name)?.label || name]}
                      labelFormatter={(label, payload) => {
                        const rate = payload?.[0]?.payload?.rate;
                        return rate == null ? label : `${label} · 接单率 ${rate}%`;
                      }}
                    />
                    <Legend iconType="circle" iconSize={8} formatter={name => OUTCOMES.find(o => o.key === name)?.label || name} wrapperStyle={{ fontSize: 12 }} />
                    {OUTCOMES.map((o, i) => (
                      <Bar key={o.key} dataKey={o.key} stackId="d" fill={o.color} maxBarSize={36} radius={i === OUTCOMES.length - 1 ? [4, 4, 0, 0] : 0} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
            </Card>
          </Col>
        </Row>
      )}
    </Card>
  );
};

export default HelpSeatMap;
