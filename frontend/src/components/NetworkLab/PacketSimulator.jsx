import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Slider, Switch, message } from 'antd';
import { motion, AnimatePresence } from 'framer-motion';
import { DesktopOutlined, CloudServerOutlined, SendOutlined, ReloadOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { LabPanel, LabLog, LabHint, LabStat, useLab, sleep } from './labKit';

export const meta = {
    tasks: [
        { id: 'send', text: '把一段文字分包发送出去' },
        { id: 'reorder', text: '按序号把乱序到达的数据包重组成原文' },
        { id: 'retransmit', text: '打开“丢包”，找出丢失的包并请求重传' },
    ],
    knowledge: [
        { term: '分包', text: '较长的数据被切成多个小数据包分别发送，每个包都带有包头。' },
        { term: '序号', text: '包头里的序号标明这个包在原数据中的位置，接收方按序号重组。' },
        { term: '乱序到达', text: '不同的包可能走不同的路径，到达顺序和发送顺序不一定相同。' },
        { term: '确认与重传', text: '接收方发现缺少某个序号时请求重传，发送方重新发送这个包（TCP 的可靠传输）。' },
    ],
    quiz: [
        { q: '接收方靠什么把乱序到达的数据包还原成原来的顺序？', options: ['到达的先后', '包头里的序号', '包的大小', '发送方的 IP'], answer: 1, explain: '每个包都带序号，按序号排列就能还原。' },
        { q: '“Hello World!” 共 12 个字符，每包 5 个字符，需要几个包？', options: ['2 个', '3 个', '5 个', '12 个'], answer: 1, explain: '12 ÷ 5 = 2 余 2，需要 3 个包。' },
        { q: '接收方发现缺少序号 3 的包，应该怎么做？', options: ['直接丢掉全部数据', '用其他包的数据补上', '请求发送方重传 3 号包', '等下一次通信'], answer: 2, explain: '发现缺包就请求重传，这是可靠传输的关键。' },
    ],
};

const now = () => new Date().toLocaleTimeString('zh-CN', { hour12: false });

const PacketCard = ({ packet, dim }) => (
    <div className={`pkt-card${dim ? ' is-dim' : ''}`}>
        <div className="pkt-card-head">#{packet.seq}</div>
        <div className="pkt-card-data">{packet.data.replace(/ /g, '␣')}</div>
    </div>
);

const SortablePacket = ({ packet }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: packet.id });
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1, cursor: 'grab' }}
            {...attributes}
            {...listeners}
        >
            <PacketCard packet={packet} />
        </div>
    );
};

const PacketSimulator = () => {
    const { done } = useLab();
    const [text, setText] = useState('Hello World!');
    const [size, setSize] = useState(4);
    const [shuffle, setShuffle] = useState(true);
    const [loss, setLoss] = useState(false);
    const [phase, setPhase] = useState('idle'); // idle | sending | receive | done
    const [packets, setPackets] = useState([]);
    const [flying, setFlying] = useState([]); // 正在网络中的包 { ...packet, lost, key }
    const [received, setReceived] = useState([]);
    const [lostSeqs, setLostSeqs] = useState([]);
    const [logs, setLogs] = useState([]);
    const [stats, setStats] = useState({ sent: 0, lost: 0, resent: 0 });
    const alive = useRef(true);
    const pending = useRef(0);
    const usedLoss = useRef(false);

    useEffect(() => () => { alive.current = false; }, []);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const log = (type, content) => setLogs(prev => [...prev, { type, text: content, time: now() }]);

    const reset = () => {
        setPhase('idle');
        setPackets([]);
        setFlying([]);
        setReceived([]);
        setLostSeqs([]);
        setLogs([]);
        setStats({ sent: 0, lost: 0, resent: 0 });
    };

    // 一个包飞到终点（或在中途丢失）
    const landed = (pkt) => {
        setFlying(prev => prev.filter(p => p.key !== pkt.key));
        if (pkt.lost) {
            setLostSeqs(prev => [...prev, pkt.seq]);
            log('error', `#${pkt.seq} 在网络中丢失`);
        } else {
            setReceived(prev => [...prev, pkt]);
            setLostSeqs(prev => prev.filter(s => s !== pkt.seq));
            log('ok', `收到 #${pkt.seq}「${pkt.data}」`);
        }
        pending.current -= 1;
        if (pending.current === 0) setPhase('receive');
    };

    const launch = async (list, { allowLoss }) => {
        pending.current += list.length;
        for (let i = 0; i < list.length; i++) {
            if (!alive.current) return;
            const lost = allowLoss && Math.random() < 0.3;
            setFlying(prev => [...prev, { ...list[i], lost, key: `${list[i].id}-${Date.now()}-${i}` }]);
            if (lost) setStats(s => ({ ...s, lost: s.lost + 1 }));
            await sleep(420);
        }
    };

    const send = async () => {
        const source = text.trim();
        if (!source) {
            message.warning('先输入要发送的文字');
            return;
        }
        const list = [];
        for (let i = 0; i < source.length; i += size) {
            list.push({ id: `p${i}`, seq: list.length + 1, data: source.slice(i, i + size) });
        }
        let order = list.slice();
        if (shuffle) order = order.sort(() => Math.random() - 0.5);
        // 丢包时至少丢一个，保证能练习重传
        let forcedLoss = null;
        if (loss) forcedLoss = order[Math.floor(Math.random() * order.length)].id;

        setPackets(list);
        setReceived([]);
        setLostSeqs([]);
        setLogs([]);
        setStats({ sent: list.length, lost: 0, resent: 0 });
        setPhase('sending');
        usedLoss.current = loss;
        log('info', `分成 ${list.length} 个包，每包最多 ${size} 个字符`);

        pending.current = 0;
        pending.current += order.length;
        for (let i = 0; i < order.length; i++) {
            if (!alive.current) return;
            const lost = loss && (order[i].id === forcedLoss || Math.random() < 0.2);
            setFlying(prev => [...prev, { ...order[i], lost, key: `${order[i].id}-${i}` }]);
            if (lost) setStats(s => ({ ...s, lost: s.lost + 1 }));
            await sleep(420);
        }
        done('send');
    };

    const resend = async (seq) => {
        const pkt = packets.find(p => p.seq === seq);
        if (!pkt) return;
        log('warn', `请求重传 #${seq}`);
        setLostSeqs(prev => prev.filter(s => s !== seq));
        setStats(s => ({ ...s, resent: s.resent + 1 }));
        setPhase('sending');
        await launch([pkt], { allowLoss: false });
    };

    const handleDragEnd = ({ active, over }) => {
        if (!over || active.id === over.id) return;
        setReceived(items => {
            const from = items.findIndex(i => i.id === active.id);
            const to = items.findIndex(i => i.id === over.id);
            return arrayMove(items, from, to);
        });
    };

    const missing = packets.filter(p => !received.some(r => r.seq === p.seq)).map(p => p.seq);
    const assembled = received.map(p => p.data).join('');

    const verify = () => {
        if (missing.length) {
            message.warning(`还缺 ${missing.map(s => `#${s}`).join('、')}，先请求重传`);
            return;
        }
        if (assembled === text.trim()) {
            setPhase('done');
            log('ok', '重组正确，数据完整');
            done('reorder');
            if (usedLoss.current && stats.resent > 0) done('retransmit');
        } else {
            message.error('顺序不对，按序号从小到大排列');
        }
    };

    const busy = phase === 'sending';

    return (
        <div className="lab-grid">
            <LabPanel title="发送设置" className="span-full">
                <div className="lab-form-row">
                    <div className="lab-field grow">
                        <label>要发送的文字</label>
                        <Input value={text} maxLength={40} onChange={e => setText(e.target.value)} disabled={phase !== 'idle'} />
                    </div>
                    <div className="lab-field" style={{ width: 200 }}>
                        <label>每包字符数：{size}</label>
                        <Slider min={2} max={8} value={size} onChange={setSize} disabled={phase !== 'idle'} />
                    </div>
                    <div className="lab-field">
                        <label>乱序到达 <LabHint title="包走不同路径，到达顺序被打乱" /></label>
                        <Switch checked={shuffle} onChange={setShuffle} disabled={phase !== 'idle'} />
                    </div>
                    <div className="lab-field">
                        <label>丢包 <LabHint title="每个包有一定概率在网络中丢失" /></label>
                        <Switch checked={loss} onChange={setLoss} disabled={phase !== 'idle'} />
                    </div>
                    <div className="lab-field lab-actions">
                        {phase === 'idle'
                            ? <Button type="primary" icon={<SendOutlined />} onClick={send}>发送</Button>
                            : <Button icon={<ReloadOutlined />} onClick={reset} disabled={busy}>重新开始</Button>}
                    </div>
                </div>
            </LabPanel>

            <LabPanel title="网络传输" className="span-full">
                <div className="pkt-net">
                    <div className="pkt-host">
                        <DesktopOutlined />
                        <span>发送方</span>
                    </div>
                    <div className="pkt-lane">
                        <div className="pkt-lane-line" />
                        <AnimatePresence>
                            {flying.map(p => (
                                <motion.div
                                    key={p.key}
                                    className={`pkt-flying${p.lost ? ' is-lost' : ''}`}
                                    initial={{ left: '0%', opacity: 0, y: 0 }}
                                    animate={p.lost
                                        ? { left: '45%', opacity: [0, 1, 1, 0], y: [0, 0, 0, 24] }
                                        : { left: 'calc(100% - 56px)', opacity: 1, y: [0, (p.seq % 3 - 1) * 14, 0] }}
                                    transition={{ duration: p.lost ? 1.2 : 1.4, ease: 'easeInOut' }}
                                    onAnimationComplete={() => landed(p)}
                                >
                                    #{p.seq}
                                    {p.lost && <CloseOutlined className="pkt-lost-mark" />}
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                    <div className="pkt-host">
                        <CloudServerOutlined />
                        <span>接收方</span>
                    </div>
                </div>
                <div className="lab-stats-row">
                    <LabStat label="发送的包" value={stats.sent} />
                    <LabStat label="丢失" value={stats.lost} tone={stats.lost ? 'bad' : undefined} />
                    <LabStat label="重传" value={stats.resent} tone={stats.resent ? 'warn' : undefined} />
                    <LabStat label="已收到" value={`${received.length}/${packets.length || 0}`} tone={packets.length && received.length === packets.length ? 'good' : undefined} />
                </div>
                {packets.length > 0 && (
                    <div className="pkt-source">
                        <span className="lab-muted">发送顺序前的分包：</span>
                        {packets.map(p => <PacketCard key={p.id} packet={p} dim />)}
                    </div>
                )}
            </LabPanel>

            <LabPanel title="接收缓冲区">
                {lostSeqs.length > 0 && phase === 'receive' && (
                    <div className="pkt-missing">
                        <span>缺少</span>
                        {lostSeqs.map(seq => (
                            <Button key={seq} size="small" danger onClick={() => resend(seq)}>#{seq} 请求重传</Button>
                        ))}
                    </div>
                )}
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                    <SortableContext items={received.map(p => p.id)} strategy={rectSortingStrategy}>
                        <div className={`pkt-buffer${phase === 'receive' ? ' is-active' : ''}`}>
                            {received.length === 0 && <div className="lab-empty">等待数据包到达</div>}
                            {received.map(p => <SortablePacket key={p.id} packet={p} />)}
                        </div>
                    </SortableContext>
                </DndContext>
                <div className="pkt-assembled">
                    <span className="lab-muted">重组结果</span>
                    <code>{assembled || '—'}</code>
                    {phase === 'receive' && (
                        <Button type="primary" icon={<CheckOutlined />} onClick={verify}>检查</Button>
                    )}
                    {phase === 'done' && <span className="lab-good"><CheckOutlined /> 与原文一致</span>}
                </div>
                {phase === 'receive' && <div className="lab-muted lab-small">拖动数据包，按序号从小到大排列</div>}
            </LabPanel>

            <LabPanel title="传输记录">
                <LabLog items={logs} empty="点“发送”开始" />
            </LabPanel>
        </div>
    );
};

export default PacketSimulator;
