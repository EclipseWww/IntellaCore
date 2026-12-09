import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Segmented, Select, message } from 'antd';
import { StepForwardOutlined, PlayCircleOutlined, ReloadOutlined, CheckOutlined, UndoOutlined } from '@ant-design/icons';
import { LabPanel, LabHint, LabStat, useLab } from './labKit';

export const meta = {
    tasks: [
        { id: 'guess', text: '自己点出一条从源到目的的最短路径' },
        { id: 'dijkstra', text: '单步执行最短路径算法，直到算出结果' },
        { id: 'failure', text: '断开最短路径上的一条链路，看路由重新计算' },
    ],
    knowledge: [
        { term: '路由', text: '路由器根据路由表为每个分组选择下一跳，一站一站把分组送到目的网络。' },
        { term: '链路代价', text: '每条链路的“距离”，可以表示延迟、带宽等，路径代价是各段之和。' },
        { term: '最短路径算法', text: '每次从未确定的节点中选距离最小的一个确定下来，再用它更新邻居的距离（Dijkstra 算法）。' },
        { term: '路由表', text: '记录到每个目的地的下一跳和总代价。链路故障后重新计算，路由表随之更新。' },
    ],
    quiz: [
        { q: 'A→B 代价 2，B→D 代价 3，A→C 代价 1，C→D 代价 5。A 到 D 的最短路径是？', options: ['A→B→D，代价 5', 'A→C→D，代价 6', 'A→D，代价 0', '一样长'], answer: 0, explain: '2 + 3 = 5 小于 1 + 5 = 6。' },
        { q: '路由表里“下一跳”指的是？', options: ['最终目的地', '分组下一步要交给的路由器', '上一个路由器', '发送方'], answer: 1, explain: '每个路由器只负责交给下一跳。' },
        { q: '最短路径上的一条链路断开后会怎样？', options: ['网络永远不通', '重新计算，换一条可用的路径', '分组原路返回', '不受影响'], answer: 1, explain: '只要还有其他路径，路由会重新计算。' },
    ],
};

const NODES = {
    A: { x: 60, y: 170 },
    B: { x: 200, y: 60 },
    C: { x: 200, y: 280 },
    D: { x: 360, y: 170 },
    E: { x: 500, y: 60 },
    F: { x: 500, y: 280 },
    G: { x: 640, y: 170 },
};
const LINKS = [
    ['A', 'B', 2], ['A', 'C', 5], ['B', 'D', 4], ['C', 'D', 1], ['B', 'E', 7],
    ['D', 'E', 2], ['D', 'F', 3], ['C', 'F', 8], ['E', 'G', 3], ['F', 'G', 2],
].map(([a, b, w]) => ({ id: `${a}${b}`, a, b, w }));
const IDS = Object.keys(NODES);
const W = 700;
const H = 340;

const linkBetween = (x, y) => LINKS.find(l => (l.a === x && l.b === y) || (l.a === y && l.b === x));

// Dijkstra，记录每一步的快照用于单步演示
const runDijkstra = (source, broken) => {
    const dist = Object.fromEntries(IDS.map(id => [id, Infinity]));
    const prev = Object.fromEntries(IDS.map(id => [id, null]));
    const fixed = new Set();
    dist[source] = 0;
    const snap = (current, relaxed, text) => ({ current, relaxed, text, dist: { ...dist }, prev: { ...prev }, fixed: new Set(fixed) });
    const steps = [snap(null, [], `开始：${source} 的距离为 0，其余为 ∞`)];
    while (fixed.size < IDS.length) {
        let u = null;
        IDS.forEach(id => { if (!fixed.has(id) && dist[id] < Infinity && (u === null || dist[id] < dist[u])) u = id; });
        if (u === null) break;
        fixed.add(u);
        const relaxed = [];
        const notes = [];
        LINKS.forEach(l => {
            if (broken.includes(l.id)) return;
            const v = l.a === u ? l.b : l.b === u ? l.a : null;
            if (!v || fixed.has(v)) return;
            if (dist[u] + l.w < dist[v]) {
                notes.push(`${v}：${dist[v] === Infinity ? '∞' : dist[v]} → ${dist[u] + l.w}`);
                dist[v] = dist[u] + l.w;
                prev[v] = u;
                relaxed.push(l.id);
            }
        });
        steps.push(snap(u, relaxed, `确定 ${u}（距离 ${dist[u]}）${notes.length ? `，更新 ${notes.join('，')}` : '，没有可更新的邻居'}`));
    }
    return { steps, dist, prev };
};

const pathTo = (prev, source, target) => {
    const path = [];
    for (let n = target; n; n = prev[n]) path.unshift(n);
    return path[0] === source ? path : [];
};

const RoutingLab = () => {
    const { done } = useLab();
    const [source, setSource] = useState('A');
    const [target, setTarget] = useState('G');
    const [broken, setBroken] = useState([]);
    const [mode, setMode] = useState('guess');
    const [picked, setPicked] = useState(['A']);
    const [stepIndex, setStepIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const brokeShortest = useRef(false);

    const result = useMemo(() => runDijkstra(source, broken), [source, broken]);
    const best = pathTo(result.prev, source, target);
    const bestCost = result.dist[target];
    const snap = result.steps[Math.min(stepIndex, result.steps.length - 1)];
    const finishedSteps = stepIndex >= result.steps.length - 1;

    useEffect(() => { setPicked([source]); setStepIndex(0); setPlaying(false); }, [source, target, broken]);
    useEffect(() => {
        if (!playing) return undefined;
        if (finishedSteps) { setPlaying(false); return undefined; }
        const t = setTimeout(() => setStepIndex(i => i + 1), 900);
        return () => clearTimeout(t);
    }, [playing, stepIndex, finishedSteps]);
    useEffect(() => {
        if (mode === 'dijkstra' && finishedSteps && stepIndex > 0) done('dijkstra');
    }, [mode, finishedSteps, stepIndex, done]);
    useEffect(() => {
        if (brokeShortest.current && best.length) { done('failure'); brokeShortest.current = false; }
    }, [best, done]);

    const pickedCost = picked.slice(1).reduce((sum, id, i) => sum + (linkBetween(picked[i], id)?.w || 0), 0);

    const clickNode = id => {
        if (mode !== 'guess') return;
        const last = picked[picked.length - 1];
        if (last === target) return;
        const link = linkBetween(last, id);
        if (!link || broken.includes(link.id) || picked.includes(id)) {
            message.info('只能走到相邻、没有断开的节点');
            return;
        }
        setPicked([...picked, id]);
    };

    const checkGuess = () => {
        if (picked[picked.length - 1] !== target) {
            message.warning(`先走到 ${target}`);
            return;
        }
        if (pickedCost === bestCost) {
            message.success(`代价 ${pickedCost}，就是最短的`);
            done('guess');
        } else {
            message.error(`代价 ${pickedCost}，还有更短的路径`);
        }
    };

    const toggleLink = link => {
        if (mode !== 'failure') return;
        const onBest = best.some((n, i) => i > 0 && linkBetween(best[i - 1], n)?.id === link.id);
        const next = broken.includes(link.id) ? broken.filter(id => id !== link.id) : [...broken, link.id];
        if (onBest && !broken.includes(link.id)) brokeShortest.current = true;
        setBroken(next);
    };

    // 当前要高亮的路径
    const shownPath = mode === 'guess' ? picked : (mode === 'dijkstra' && !finishedSteps ? [] : best);
    const onShown = l => shownPath.some((n, i) => i > 0 && linkBetween(shownPath[i - 1], n)?.id === l.id);
    const nodeOptions = IDS.map(id => ({ value: id, label: `路由器 ${id}` }));

    const table = IDS.filter(id => id !== source).map(id => {
        const p = pathTo(result.prev, source, id);
        return { id, next: p[1] || '—', cost: result.dist[id] };
    });

    return (
        <div className="lab-grid">
            <LabPanel title="网络" className="span-full" extra={
                <div className="lab-form-row" style={{ margin: 0 }}>
                    <span className="lab-muted">源</span>
                    <Select size="small" value={source} options={nodeOptions} onChange={setSource} style={{ width: 100 }} />
                    <span className="lab-muted">目的</span>
                    <Select size="small" value={target} options={nodeOptions.filter(o => o.value !== source)} onChange={setTarget} style={{ width: 100 }} />
                </div>
            }>
                <Segmented
                    className="lab-tabs"
                    value={mode}
                    onChange={setMode}
                    options={[
                        { label: '1 自己选路', value: 'guess' },
                        { label: '2 算法演示', value: 'dijkstra' },
                        { label: '3 链路故障', value: 'failure' },
                    ]}
                />
                <div className="rt-map">
                    <svg viewBox={`0 0 ${W} ${H}`} className="rt-svg">
                        {LINKS.map(l => {
                            const p = NODES[l.a];
                            const q = NODES[l.b];
                            const isBroken = broken.includes(l.id);
                            const relaxed = mode === 'dijkstra' && snap.relaxed.includes(l.id);
                            return (
                                <g key={l.id} className={`rt-link${isBroken ? ' is-broken' : ''}${onShown(l) ? ' is-path' : ''}${relaxed ? ' is-relaxed' : ''}${mode === 'failure' ? ' is-clickable' : ''}`} onClick={() => toggleLink(l)}>
                                    <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="rt-hit" />
                                    <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="rt-line" />
                                    <circle cx={(p.x + q.x) / 2} cy={(p.y + q.y) / 2} r="13" className="rt-weight-bg" />
                                    <text x={(p.x + q.x) / 2} y={(p.y + q.y) / 2 + 4} className="rt-weight">{isBroken ? '×' : l.w}</text>
                                </g>
                            );
                        })}
                        {IDS.map(id => {
                            const n = NODES[id];
                            const cls = [
                                'rt-node',
                                id === source && 'is-source',
                                id === target && 'is-target',
                                mode === 'dijkstra' && snap.fixed.has(id) && 'is-fixed',
                                mode === 'dijkstra' && snap.current === id && 'is-current',
                                mode === 'guess' && picked.includes(id) && 'is-picked',
                            ].filter(Boolean).join(' ');
                            const d = snap.dist[id];
                            return (
                                <g key={id} className={cls} onClick={() => clickNode(id)}>
                                    <circle cx={n.x} cy={n.y} r="24" />
                                    <text x={n.x} y={n.y + 6} className="rt-node-label">{id}</text>
                                    {mode === 'dijkstra' && (
                                        <text x={n.x} y={n.y - 32} className="rt-node-dist">{d === Infinity ? '∞' : d}</text>
                                    )}
                                </g>
                            );
                        })}
                    </svg>
                </div>

                {mode === 'guess' && (
                    <div className="lab-actions">
                        <span>已选：<b>{picked.join(' → ')}</b>，代价 <b>{pickedCost}</b></span>
                        <Button icon={<UndoOutlined />} disabled={picked.length < 2} onClick={() => setPicked(picked.slice(0, -1))}>退一步</Button>
                        <Button type="primary" icon={<CheckOutlined />} onClick={checkGuess}>检查</Button>
                        <LabHint title={`从 ${source} 开始，依次点相邻的路由器，走到 ${target}`} />
                    </div>
                )}
                {mode === 'dijkstra' && (
                    <div className="lab-actions">
                        <Button icon={<StepForwardOutlined />} disabled={finishedSteps} onClick={() => setStepIndex(i => i + 1)}>下一步</Button>
                        <Button icon={<PlayCircleOutlined />} disabled={finishedSteps || playing} onClick={() => setPlaying(true)}>自动播放</Button>
                        <Button icon={<ReloadOutlined />} onClick={() => { setStepIndex(0); setPlaying(false); }}>重来</Button>
                        <span className="rt-step-text">{snap.text}</span>
                    </div>
                )}
                {mode === 'failure' && (
                    <div className="lab-actions">
                        <span className="lab-muted">点链路可以断开或恢复</span>
                        <Button icon={<ReloadOutlined />} disabled={!broken.length} onClick={() => setBroken([])}>全部恢复</Button>
                    </div>
                )}

                <div className="lab-stats-row">
                    <LabStat label="最短路径" value={best.length ? best.join(' → ') : '不通'} tone={best.length ? 'good' : 'bad'} />
                    <LabStat label="总代价" value={best.length ? bestCost : '∞'} />
                    <LabStat label="断开的链路" value={broken.length} tone={broken.length ? 'warn' : undefined} />
                </div>
            </LabPanel>

            {mode === 'dijkstra' && (
                <LabPanel title="距离表" className="span-full">
                    <table className="lab-table">
                        <thead><tr><th>节点</th>{IDS.map(id => <th key={id}>{id}</th>)}</tr></thead>
                        <tbody>
                            <tr><td>距离</td>{IDS.map(id => <td key={id} className={snap.fixed.has(id) ? 'is-fixed' : ''}>{snap.dist[id] === Infinity ? '∞' : snap.dist[id]}</td>)}</tr>
                            <tr><td>前一跳</td>{IDS.map(id => <td key={id}>{snap.prev[id] || '—'}</td>)}</tr>
                        </tbody>
                    </table>
                </LabPanel>
            )}

            <LabPanel title={`路由器 ${source} 的路由表`} className="span-full">
                <table className="lab-table">
                    <thead><tr><th>目的</th><th>下一跳</th><th>总代价</th></tr></thead>
                    <tbody>
                        {table.map(row => (
                            <tr key={row.id} className={row.id === target ? 'is-highlight' : ''}>
                                <td>{row.id}</td><td>{row.next}</td><td>{row.cost === Infinity ? '不可达' : row.cost}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </LabPanel>
        </div>
    );
};

export default RoutingLab;
