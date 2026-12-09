import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Segmented, Slider, message } from 'antd';
import { motion } from 'framer-motion';
import { DesktopOutlined, CloudServerOutlined, ClusterOutlined, PlayCircleOutlined, ReloadOutlined, CloseOutlined } from '@ant-design/icons';
import { LabPanel, LabLog, LabHint, LabStat, useLab } from './labKit';

export const meta = {
    tasks: [
        { id: 'packet', text: '用分组交换发送一条消息，观察路由器先存储、再转发' },
        { id: 'compare', text: '同一条消息再用报文交换发送，比较两种方式的用时' },
        { id: 'failure', text: '点一个路由器让它故障，数据改走其他路径送达' },
    ],
    knowledge: [
        { term: '存储转发', text: '路由器先把整个分组完整接收、存到缓存里，检查后再转发到下一站。' },
        { term: '报文交换', text: '整条消息作为一个整体逐站转发，每一站都要等整条消息收完。' },
        { term: '分组交换', text: '消息拆成多个小分组，前面的分组转发时后面的分组可以同时传输，像流水线。' },
        { term: '路径选择', text: '某个路由器故障时，分组可以绕过它走其他路径，网络更可靠。' },
    ],
    quiz: [
        { q: '路由器在转发一个分组之前要做什么？', options: ['马上转发收到的第一个比特', '把整个分组收完并存储', '把分组退回发送方', '等所有分组都到齐'], answer: 1, explain: '存储转发：先完整接收、存储，再转发。' },
        { q: '同一条消息经过 3 段链路，哪种方式通常更快？', options: ['报文交换', '分组交换', '一样快', '无法比较'], answer: 1, explain: '分组交换像流水线，各段链路可以同时工作。' },
        { q: '分组交换网络为什么更可靠？', options: ['分组不会出错', '路由器从不故障', '可以绕过故障节点走其他路径', '只有一条路径'], answer: 2, explain: '网状网络有多条路径，故障时可以绕行。' },
    ],
};

const NODES = [
    { id: 'S', label: '发送方', type: 'host', x: 60, y: 150 },
    { id: 'A', label: '路由器 A', type: 'router', x: 240, y: 60 },
    { id: 'B', label: '路由器 B', type: 'router', x: 240, y: 240 },
    { id: 'C', label: '路由器 C', type: 'router', x: 460, y: 60 },
    { id: 'D', label: '路由器 D', type: 'router', x: 460, y: 240 },
    { id: 'R', label: '接收方', type: 'host', x: 640, y: 150 },
];
const LINKS = [['S', 'A'], ['S', 'B'], ['A', 'C'], ['A', 'B'], ['B', 'D'], ['C', 'D'], ['C', 'R'], ['D', 'R']];
const W = 700;
const H = 300;
const nodeById = id => NODES.find(n => n.id === id);
const pos = id => ({ left: `${(nodeById(id).x / W) * 100}%`, top: `${(nodeById(id).y / H) * 100}%` });

// 广度优先找跳数最少的路径，绕开故障路由器
const findPath = (failed) => {
    const prev = { S: null };
    const queue = ['S'];
    while (queue.length) {
        const cur = queue.shift();
        if (cur === 'R') break;
        LINKS.forEach(([a, b]) => {
            const next = a === cur ? b : b === cur ? a : null;
            if (next && !(next in prev) && !failed.includes(next)) {
                prev[next] = cur;
                queue.push(next);
            }
        });
    }
    if (!('R' in prev)) return null;
    const path = [];
    for (let n = 'R'; n; n = prev[n]) path.unshift(n);
    return path;
};

const StoreForwardSimulator = () => {
    const { done } = useLab();
    const [text, setText] = useState('HELLO');
    const [mode, setMode] = useState('packet');
    const [speed, setSpeed] = useState(1);
    const [failed, setFailed] = useState([]);
    const [running, setRunning] = useState(false);
    const [tick, setTick] = useState(0);
    const [queues, setQueues] = useState({});
    const [transit, setTransit] = useState([]);
    const [delivered, setDelivered] = useState([]);
    const [path, setPath] = useState(null);
    const [logs, setLogs] = useState([]);
    const [results, setResults] = useState({});
    const sim = useRef(null);
    const timer = useRef(null);

    const tickMs = 700 / speed;
    useEffect(() => () => clearInterval(timer.current), []);

    const log = (type, content, t) => setLogs(prev => [...prev, { type, text: content, time: `t=${t}` }]);

    const reset = () => {
        clearInterval(timer.current);
        setRunning(false);
        setTick(0);
        setQueues({});
        setTransit([]);
        setDelivered([]);
        setPath(null);
        setLogs([]);
    };

    const toggleRouter = (node) => {
        if (running || node.type !== 'router') return;
        setFailed(prev => (prev.includes(node.id) ? prev.filter(id => id !== node.id) : [...prev, node.id]));
    };

    // 每个时间单位：链路上的分组前进一格，到站的存入路由器缓存；空闲的节点从缓存取出一个分组转发
    const step = () => {
        const s = sim.current;
        s.t += 1;
        const t = s.t;
        const arrived = [];
        s.transit = s.transit.filter(item => {
            item.left -= 1;
            if (item.left > 0) return true;
            arrived.push(item);
            return false;
        });
        arrived.forEach(item => {
            s.busy[item.from] = false;
            if (item.to === 'R') {
                s.delivered.push(item.pkt);
                log('ok', `接收方收到「${item.pkt.data}」`, t);
            } else {
                s.queues[item.to] = [...(s.queues[item.to] || []), item.pkt];
                log('info', `${nodeById(item.to).label} 存储「${item.pkt.data}」`, t);
            }
        });
        s.path.slice(0, -1).forEach((nodeId, i) => {
            if (s.busy[nodeId] || !(s.queues[nodeId] || []).length) return;
            const [pkt, ...rest] = s.queues[nodeId];
            s.queues[nodeId] = rest;
            const to = s.path[i + 1];
            s.busy[nodeId] = true;
            s.transit.push({ pkt, from: nodeId, to, left: pkt.size, total: pkt.size, key: `${pkt.id}-${nodeId}` });
            if (nodeId !== 'S') log('warn', `${nodeById(nodeId).label} 转发「${pkt.data}」→ ${nodeById(to).label}`, t);
        });

        setTick(t);
        setQueues({ ...s.queues });
        setTransit([...s.transit]);
        setDelivered([...s.delivered]);

        if (s.delivered.length === s.total) {
            clearInterval(timer.current);
            setRunning(false);
            log('ok', `全部送达，用时 ${t} 个时间单位`, t);
            setResults(prev => {
                const next = { ...prev, [s.mode]: t };
                if (next.packet && next.message) done('compare');
                return next;
            });
            if (s.mode === 'packet') done('packet');
            if (s.failed.length) done('failure');
        }
    };

    const start = () => {
        const msg = text.trim().toUpperCase();
        if (!msg) {
            message.warning('先输入要发送的消息');
            return;
        }
        const route = findPath(failed);
        if (!route) {
            message.error('没有可用的路径，少让几个路由器故障');
            return;
        }
        reset();
        const pkts = mode === 'packet'
            ? msg.split('').map((ch, i) => ({ id: `p${i}`, data: ch, size: 1 }))
            : [{ id: 'm', data: msg, size: msg.length }];
        sim.current = { t: -1, mode, failed: [...failed], path: route, queues: { S: pkts }, transit: [], busy: {}, delivered: [], total: pkts.length };
        setPath(route);
        setQueues({ S: pkts });
        setRunning(true);
        setLogs([{ type: 'info', time: 't=0', text: `${mode === 'packet' ? `拆成 ${pkts.length} 个分组` : '整条消息一起发送'}，路径 ${route.map(id => nodeById(id).label).join(' → ')}` }]);
        step(); // t=0：发送方发出第一个分组
        timer.current = setInterval(step, tickMs);
    };

    const onPath = (a, b) => {
        if (!path) return false;
        const i = path.indexOf(a);
        const j = path.indexOf(b);
        return i >= 0 && j >= 0 && Math.abs(i - j) === 1;
    };
    const hops = path ? path.length - 1 : 3;
    const n = text.trim().length || 1;

    return (
        <div className="lab-grid">
            <LabPanel title="实验设置" className="span-full">
                <div className="lab-form-row">
                    <div className="lab-field">
                        <label>消息</label>
                        <Input value={text} maxLength={8} onChange={e => setText(e.target.value)} disabled={running} style={{ width: 140 }} />
                    </div>
                    <div className="lab-field">
                        <label>交换方式 <LabHint title="分组交换：每个字符一个分组；报文交换：整条消息一起传" /></label>
                        <Segmented value={mode} onChange={setMode} disabled={running} options={[{ label: '分组交换', value: 'packet' }, { label: '报文交换', value: 'message' }]} />
                    </div>
                    <div className="lab-field" style={{ width: 160 }}>
                        <label>速度 ×{speed}</label>
                        <Slider min={0.5} max={3} step={0.5} value={speed} onChange={setSpeed} disabled={running} />
                    </div>
                    <div className="lab-field lab-actions">
                        <Button type="primary" icon={<PlayCircleOutlined />} onClick={start} disabled={running}>开始</Button>
                        <Button icon={<ReloadOutlined />} onClick={reset} disabled={running}>清空</Button>
                    </div>
                </div>
            </LabPanel>

            <LabPanel
                title="网络拓扑"
                className="span-full"
                extra={<span className="lab-muted lab-small">点路由器可设为故障</span>}
            >
                <div className="sf-topo">
                    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="sf-links">
                        {LINKS.map(([a, b]) => {
                            const p = nodeById(a);
                            const q = nodeById(b);
                            const broken = failed.includes(a) || failed.includes(b);
                            return (
                                <line
                                    key={`${a}${b}`}
                                    x1={p.x} y1={p.y} x2={q.x} y2={q.y}
                                    className={`sf-link${onPath(a, b) ? ' is-active' : ''}${broken ? ' is-broken' : ''}`}
                                    vectorEffect="non-scaling-stroke"
                                />
                            );
                        })}
                    </svg>
                    {NODES.map(node => {
                        const stored = queues[node.id] || [];
                        const isFailed = failed.includes(node.id);
                        return (
                            <div
                                key={node.id}
                                className={`sf-node is-${node.type}${isFailed ? ' is-failed' : ''}${path?.includes(node.id) ? ' on-path' : ''}`}
                                style={pos(node.id)}
                                onClick={() => toggleRouter(node)}
                            >
                                <div className="sf-node-icon">
                                    {node.type === 'router' ? <ClusterOutlined /> : node.id === 'S' ? <DesktopOutlined /> : <CloudServerOutlined />}
                                    {isFailed && <CloseOutlined className="sf-fail-mark" />}
                                </div>
                                <div className="sf-node-label">{node.label}</div>
                                {node.id !== 'R' && stored.length > 0 && (
                                    <div className="sf-queue">
                                        {stored.map(p => <span key={p.id}>{p.data}</span>)}
                                    </div>
                                )}
                                {node.id === 'R' && delivered.length > 0 && (
                                    <div className="sf-queue is-done">
                                        {delivered.map(p => <span key={p.id}>{p.data}</span>)}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                    {transit.map(item => (
                        <motion.div
                            key={item.key}
                            className={`sf-packet${item.total > 1 ? ' is-message' : ''}`}
                            initial={pos(item.from)}
                            animate={pos(item.to)}
                            transition={{ duration: (item.total * tickMs) / 1000, ease: 'linear' }}
                        >
                            {item.pkt.data}
                        </motion.div>
                    ))}
                </div>
                <div className="lab-stats-row">
                    <LabStat label="当前时间" value={`t = ${tick}`} />
                    <LabStat label="分组交换用时" value={results.packet ?? '—'} tone={results.packet ? 'good' : undefined} />
                    <LabStat label="报文交换用时" value={results.message ?? '—'} tone={results.message ? 'warn' : undefined} />
                    <LabStat label={`理论值（${n} 字符，${hops} 段链路）`} value={`${n + hops - 1} / ${n * hops}`} />
                </div>
            </LabPanel>

            <LabPanel title="转发记录" className="span-full">
                <LabLog items={logs} empty="选好交换方式后点“开始”" maxHeight={220} />
            </LabPanel>
        </div>
    );
};

export default StoreForwardSimulator;
