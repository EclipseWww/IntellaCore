import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, Checkbox, Col, Empty, Row, Select, Slider, Space, Statistic, Tooltip, Typography, message } from 'antd';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { helpAPI } from '../../services/api';
import { BASIS_OPTIONS, OUTCOMES, byDistance, distanceText, mergePairs, parseSeat, radiusCheck, seatDistance } from '../../utils/helpPaths';
import { ClassRangePicker, useHelpClasses } from './HelpStats';
import './HelpSeatMap.css';

const { Text } = Typography;

// 座位图尺寸（SVG 坐标）：左边、上边留出行号和列号
const W = 84;
const H = 44;
const GX = 36;
const GY = 30;
const LEFT = 36;
const TOP = 64;
const RIGHT = 16;
const BOTTOM = 16;

// 克制的配色：中性灰为底，蓝色只表示帮助，暖色只表示举手
const INK = '#111827';
const SUB = '#6b7280';
const AXIS = '#9ca3af';
const LINE = '#e5e7eb';
const RAISE = '#ea580c';
const HELP = '#2563eb';
const NUM = { fontVariantNumeric: 'tabular-nums' };

const COLOR = Object.fromEntries(OUTCOMES.map(o => [o.key, o.color]));
const CURVE = { helped: 0.12, unsolved: 0.2, refused: 0.28 }; // 同一对座位的三种结果错开弯曲，不重叠
const DRAW_ORDER = ['refused', 'unsolved', 'helped'];
const MAX_FLOW = 40; // 流光只画在选中或悬停的路径上，太多时不画

const cellX = col => LEFT + col * (W + GX);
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
  return Math.min(ux ? W / 2 / ux : Infinity, uy ? H / 2 / uy : Infinity) + 2;
};

const strokeWidth = n => Math.min(3, 1.1 + 0.55 * Math.sqrt(n));
const headSize = w => 5 + w * 1.6;

/**
 * 两个座位之间的弧线：起点、终点停在桌子边缘，往右手方向弯（来回两条分在两边）
 * 返回 { d, head, start, tip }：d 为线（终点让出箭头的长度），head 为箭头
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
  const start = { x: p.x + u0.x * d0, y: p.y + u0.y * d0 };
  const tip = { x: q.x + u1.x * d1, y: q.y + u1.y * d1 };
  const hs = headSize(width);
  const base = { x: tip.x + u1.x * hs, y: tip.y + u1.y * hs };
  const e = { x: tip.x + u1.x * hs * 0.7, y: tip.y + u1.y * hs * 0.7 }; // 线伸进箭头一点，接缝不露缝
  const half = hs * 0.45;
  const f = n => Math.round(n * 10) / 10;
  const pt = v => `${f(v.x)},${f(v.y)}`;
  const left = { x: base.x - u1.y * half, y: base.y + u1.x * half };
  const right = { x: base.x + u1.y * half, y: base.y - u1.x * half };
  const notch = { x: tip.x + u1.x * hs * 0.8, y: tip.y + u1.y * hs * 0.8 };
  return {
    d: `M${pt(start)} Q${pt(c)} ${pt(e)}`,
    head: `M${pt(tip)} L${pt(left)} L${pt(notch)} L${pt(right)} Z`,
    start,
    tip
  };
}

const seatName = (seat, name) => [name, seat].filter(Boolean).join(' ');
const sameHover = (a, b) => (a && b ? a.kind === b.kind && a.key === b.key : a === b);

/** 鼠标旁的提示：挂到 body 上，靠近窗口边缘时翻到另一侧，不会撑出滚动条 */
function FloatTip({ tipRef, children }) {
  return createPortal(
    <div ref={tipRef} className="help-map-tip" style={{ display: children ? 'block' : 'none' }}>{children}</div>,
    document.body
  );
}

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
  const [hover, setHoverState] = useState(null); // { kind: 'seat' | 'edge', key }
  const tipRef = useRef(null);

  // 只在指向的对象变了时更新，鼠标移动不重画座位图
  const setHover = useCallback(next => setHoverState(prev => (sameHover(prev, next) ? prev : next)), []);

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
        if (p[outcome] > 0) {
          const width = strokeWidth(p[outcome]);
          const arc = arcPath(p.from, p.to, CURVE[outcome], width);
          if (arc) list.push({ key: `${p.from}>${p.to}>${outcome}`, id: list.length, outcome, count: p[outcome], pair: p, width, arc });
        }
      }
    }
    // 次数排在前 20% 的路径（至少 2 次）默认突出，其余淡显
    const counts = list.map(l => l.count).sort((a, b) => b - a);
    const cut = Math.max(2, counts[Math.floor(counts.length * 0.2)] || 0);
    return list.map(l => ({ ...l, major: l.count >= cut }));
  }, [pairs, shown]);

  // 只有点选座位时才突出相关路径、其余变淡；鼠标悬停只显示提示，不改变整张图
  const focus = selected;
  const lineActive = l => !focus || l.pair.from === focus || l.pair.to === focus;
  const focused = !!focus;
  const hoveredEdge = l => hover?.kind === 'edge' && hover.key === l.key;
  const lineOpacity = l => {
    if (!lineActive(l)) return 0.05;
    if (focused || hoveredEdge(l)) return 1;
    return l.major ? 0.9 : 0.3;
  };
  const touched = new Set();
  lines.forEach(l => { if (lineActive(l)) { touched.add(l.pair.from); touched.add(l.pair.to); } });
  const dimmed = label => focused && focus !== label && !touched.has(label);

  const desks = new Set(room.desks || []);
  const cells = [];
  for (let row = 0; row < room.rows; row++) {
    for (let col = 0; col < room.cols; col++) {
      const label = `${String.fromCharCode(65 + col)}${row + 1}`;
      if (desks.size && !desks.has(label) && !seats.has(label)) continue;
      cells.push({ label, row, col });
    }
  }
  const width = LEFT + room.cols * W + Math.max(0, room.cols - 1) * GX + RIGHT;
  const height = TOP + room.rows * H + Math.max(0, room.rows - 1) * GY + BOTTOM;

  // 提示框跟着鼠标走：直接改位置，不触发重画
  const moveTip = e => {
    const el = tipRef.current;
    if (!el) return;
    const gap = 14;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x = e.clientX + gap;
    let y = e.clientY + gap;
    if (x + w > window.innerWidth - 8) x = e.clientX - gap - w;
    if (y + h > window.innerHeight - 8) y = e.clientY - gap - h;
    el.style.left = `${Math.max(8, x)}px`;
    el.style.top = `${Math.max(8, y)}px`;
  };
  const leave = () => setHover(null);

  // “距离”范围：直线距离在半径以内的座位（半径 2 含斜对角，不含斜后方隔一个）
  const ring = (() => {
    if (!parseSeat(selected) || !(trial > 0)) return null;
    const cells = [];
    for (let row = 0; row < room.rows; row += 1) {
      for (let col = 0; col < room.cols; col += 1) {
        const label = `${String.fromCharCode(65 + col)}${row + 1}`;
        if (seatDistance(selected, label) <= trial) cells.push({ key: label, x: cellX(col) - 5, y: cellY(row) - 5 });
      }
    }
    return cells;
  })();

  const tip = (() => {
    if (!hover) return null;
    if (hover.kind === 'seat') {
      const s = seats.get(hover.key);
      if (!s) return null;
      return (
        <>
          <div className="help-map-tip-title">{seatName(s.seat, s.name)}</div>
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
        <div className="help-map-tip-title">{seatName(p.from, seats.get(p.from)?.name)} → {seatName(p.to, seats.get(p.to)?.name)}</div>
        <div>距离 {distanceText(p.distance)} · 派单 {p.offered}，接单 {p.accepted}</div>
        <div>帮好了 {p.helped}，没帮好 {p.unsolved}，拒绝或超时 {p.refused}</div>
      </>
    );
  })();

  const picker = <ClassRangePicker classes={classes} classId={classId} onClass={setClassId} days={days} onDays={setDays} />;
  const hasMap = room.rows > 0 && room.cols > 0;
  const flow = focused && lines.filter(lineActive).length <= MAX_FLOW;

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

            <div className="help-map-canvas">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                width="100%"
                style={{ maxWidth: width * 1.2, display: 'block', margin: '0 auto', userSelect: 'none' }}
                onClick={() => setSelected('')}
                onMouseMove={moveTip}
                onMouseLeave={leave}
                role="img"
                aria-label="举手座位图"
              >
                {/* 讲台 */}
                <line x1={LEFT} y1={20} x2={width - RIGHT} y2={20} stroke={LINE} />
                <rect x={width / 2 - 26} y={11} width={52} height={18} rx={9} fill="#fff" stroke={LINE} />
                <text x={width / 2} y={24} textAnchor="middle" fontSize="10.5" fill={SUB} letterSpacing="2">讲台</text>

                {/* 列号、行号 */}
                <g fontSize="10.5" fill={AXIS} style={NUM}>
                  {Array.from({ length: room.cols }, (_, c) => (
                    <text key={c} x={cellX(c) + W / 2} y={TOP - 12} textAnchor="middle">{String.fromCharCode(65 + c)}</text>
                  ))}
                  {Array.from({ length: room.rows }, (_, r) => (
                    <text key={r} x={LEFT - 14} y={cellY(r) + H / 2 + 4} textAnchor="middle">{r + 1}</text>
                  ))}
                </g>

                {ring && (
                  <g className="help-map-ring">
                    {ring.map(c => (
                      <rect key={c.key} x={c.x} y={c.y} width={W + 10} height={H + 10} rx={8} fill="rgba(37,99,235,0.05)" stroke={HELP} strokeOpacity="0.45" strokeDasharray="4 4" />
                    ))}
                  </g>
                )}

                {/* 路径的鼠标感应区：放在桌子下面，只在桌子之间的空隙里响应，和桌子不抢 */}
                <g fill="none">
                  {lines.map(l => (
                    <path
                      key={l.key}
                      d={l.arc.d}
                      stroke="transparent"
                      strokeWidth={12}
                      style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                      onMouseEnter={() => setHover({ kind: 'edge', key: l.key })}
                      onMouseLeave={leave}
                      onClick={e => e.stopPropagation()}
                    />
                  ))}
                </g>

                {/* 桌子：举手越多底色越暖，左边蓝条越长帮人越多 */}
                {cells.map(({ label, row, col }) => {
                  const s = seats.get(label);
                  const isSel = selected === label;
                  const x = cellX(col);
                  const y = cellY(row);
                  const hot = s ? s.raised / maxRaised : 0;
                  const help = s?.helped ? s.helped / maxHelped : 0;
                  return (
                    <g
                      key={label}
                      className="help-map-desk"
                      opacity={dimmed(label) ? 0.4 : 1}
                      style={{ cursor: s ? 'pointer' : 'default' }}
                      onMouseEnter={s ? () => setHover({ kind: 'seat', key: label }) : undefined}
                      onMouseLeave={leave}
                      onClick={e => { e.stopPropagation(); setSelected(isSel || !s ? '' : label); }}
                    >
                      <rect
                        x={x + 0.5} y={y + 0.5} width={W - 1} height={H - 1} rx={4}
                        fill={s ? '#fff' : '#fafafa'}
                        stroke={isSel ? HELP : hover?.kind === 'seat' && hover.key === label ? '#9ca3af' : LINE}
                        strokeWidth={isSel ? 1.5 : 1}
                        strokeDasharray={s ? undefined : '3 3'}
                      />
                      {hot > 0 && <rect x={x + 1} y={y + 1} width={W - 2} height={H - 2} rx={3.5} fill={RAISE} fillOpacity={0.04 + 0.14 * hot} />}
                      {help > 0 && <rect x={x + 1} y={y + H / 2 - (H - 10) * (0.3 + 0.7 * help) / 2} width={2.5} height={(H - 10) * (0.3 + 0.7 * help)} rx={1.25} fill={HELP} />}
                    </g>
                  );
                })}

                {/* 路径（不接收鼠标，由下面的感应区和桌子响应） */}
                <g fill="none" strokeLinecap="round" pointerEvents="none">
                  {lines.map(l => {
                    const active = lineActive(l);
                    const strong = hoveredEdge(l);
                    const color = COLOR[l.outcome];
                    const w = l.width + (strong ? 0.6 : 0);
                    const refused = l.outcome === 'refused';
                    return (
                      <g key={l.key} className="help-map-line" opacity={lineOpacity(l)} data-outcome={l.outcome}>
                        <path d={l.arc.d} stroke="#fff" strokeOpacity="0.9" strokeWidth={w + 2.5} />
                        <path d={l.arc.d} stroke={color} strokeWidth={w} strokeDasharray={refused ? '3 4' : undefined} />
                        {flow && !refused && active && (
                          <path className="help-map-flow" d={l.arc.d} stroke="#fff" strokeOpacity="0.9" strokeWidth={Math.max(1, w * 0.5)} strokeDasharray="1 17" />
                        )}
                        <path d={l.arc.head} fill={color} />
                      </g>
                    );
                  })}
                </g>

                {/* 文字画在路径上面，路径穿过桌子时也看得清 */}
                <g pointerEvents="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" style={NUM}>
                  {cells.map(({ label, row, col }) => {
                    const s = seats.get(label);
                    if (!s) return null;
                    const x = cellX(col);
                    const y = cellY(row);
                    return (
                      <g key={label} className="help-map-desk" opacity={dimmed(label) ? 0.4 : 1}>
                        <text x={x + 10} y={y + 18} fontSize="12.5" fontWeight="500" fill={INK}>{s.name || ''}</text>
                        <text x={x + 10} y={y + 34} fontSize="10.5" fill={AXIS}>
                          {s.raised > 0 ? <><tspan>举</tspan><tspan fill={RAISE} fontWeight="600" dx="2">{s.raised}</tspan></> : null}
                          {s.helped > 0 ? <><tspan dx={s.raised > 0 ? 8 : 0}>帮</tspan><tspan fill={HELP} fontWeight="600" dx="2">{s.helped}</tspan></> : null}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
            <FloatTip tipRef={tipRef}>{tip}</FloatTip>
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
                tooltip={{ formatter: v => (v === 0 ? '不限' : `距离 ${v}`) }}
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
