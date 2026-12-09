import React, { useEffect, useRef, useState } from 'react';
import { Button, AutoComplete, message } from 'antd';
import { motion } from 'framer-motion';
import { DesktopOutlined, CloudServerOutlined, DatabaseOutlined, GlobalOutlined, SearchOutlined, DeleteOutlined } from '@ant-design/icons';
import { LabPanel, LabLog, LabStat, LabHint, useLab, sleep } from './labKit';

export const meta = {
    tasks: [
        { id: 'full', text: '解析一个新域名，看完根、顶级域、权威服务器的查询过程' },
        { id: 'cache', text: '再解析同一个域名，命中缓存，比较用时' },
        { id: 'nx', text: '解析一个不存在的域名，看看返回什么' },
        { id: 'ttl', text: '等缓存的 TTL 到期后再解析一次' },
    ],
    knowledge: [
        { term: '域名的层次', text: '从右往左依次是根、顶级域（cn、com）、二级域（example）、主机名（www）。' },
        { term: '递归查询', text: '本机只问本地 DNS 服务器一次，由它负责查到最终结果再告诉本机。' },
        { term: '迭代查询', text: '本地 DNS 服务器依次询问根、顶级域、权威服务器，每一级只告诉它下一步去问谁。' },
        { term: '缓存与 TTL', text: '查到的结果会缓存起来，TTL（生存时间）内再查直接用缓存，到期后重新查询。' },
    ],
    quiz: [
        { q: '域名 www.example.cn 中，顶级域是？', options: ['www', 'example', 'cn', 'example.cn'], answer: 2, explain: '最右边的 cn 是顶级域。' },
        { q: '本地 DNS 服务器向根服务器查询时，根服务器返回什么？', options: ['网站的 IP 地址', '顶级域服务器的地址', '网页内容', '本机的 IP'], answer: 1, explain: '根服务器只告诉下一步该去问哪个顶级域服务器。' },
        { q: '为什么第二次访问同一个网站通常更快？', options: ['网站变快了', '域名解析结果有缓存', '网线变短了', 'IP 地址变了'], answer: 1, explain: '缓存命中就不用再逐级查询。' },
    ],
};

const RECORDS = {
    'www.example.cn': '39.156.66.10',
    'www.edu.cn': '202.205.109.205',
    'www.baidu.com': '110.242.68.66',
    'www.qq.com': '183.3.226.35',
    'mail.qq.com': '183.47.101.192',
    'www.gov.cn': '61.135.128.103',
};
const TTL = 30; // 演示用的 TTL（秒）

const NODES = {
    pc: { x: 70, y: 160, label: '本机', icon: <DesktopOutlined /> },
    local: { x: 270, y: 160, label: '本地 DNS 服务器', icon: <DatabaseOutlined /> },
    root: { x: 560, y: 45, label: '根服务器', icon: <GlobalOutlined /> },
    tld: { x: 610, y: 160, label: '顶级域服务器', icon: <CloudServerOutlined /> },
    auth: { x: 560, y: 275, label: '权威服务器', icon: <CloudServerOutlined /> },
};
const W = 700;
const H = 320;
const at = id => ({ left: `${(NODES[id].x / W) * 100}%`, top: `${(NODES[id].y / H) * 100}%` });

const splitDomain = domain => {
    const parts = domain.split('.').filter(Boolean);
    return parts.map((p, i) => {
        const fromRight = parts.length - 1 - i;
        const role = fromRight === 0 ? '顶级域' : fromRight === 1 ? '二级域' : '主机名';
        return { p, role, tone: fromRight === 0 ? 'tld' : fromRight === 1 ? 'sld' : 'host' };
    });
};

const DNSSimulator = () => {
    const { done } = useLab();
    const [domain, setDomain] = useState('www.example.cn');
    const [busy, setBusy] = useState(false);
    const [active, setActive] = useState(null);
    const [msg, setMsg] = useState(null); // 正在线路上的查询/应答 { from, to, kind, key }
    const [logs, setLogs] = useState([]);
    const [pcCache, setPcCache] = useState({});
    const [localCache, setLocalCache] = useState({});
    const [nowSec, setNowSec] = useState(() => Date.now() / 1000);
    const [result, setResult] = useState(null);
    const [history, setHistory] = useState([]);
    const expired = useRef({});
    const alive = useRef(true);

    useEffect(() => {
        const t = setInterval(() => setNowSec(Date.now() / 1000), 1000);
        return () => { alive.current = false; clearInterval(t); };
    }, []);

    const left = entry => Math.max(0, Math.ceil(entry.expires - nowSec));
    const valid = (cache, name) => cache[name] && left(cache[name]) > 0;

    const hop = async (from, to, kind, text, ms) => {
        if (!alive.current) return;
        setMsg({ from, to, kind, key: `${from}-${to}-${Date.now()}` });
        setActive(to);
        setLogs(prev => [...prev, { type: kind === 'answer' ? 'ok' : kind === 'refer' ? 'warn' : 'info', text, time: `${prev.length + 1}` }]);
        await sleep(ms);
    };

    const resolve = async () => {
        const name = domain.trim().toLowerCase().replace(/\.$/, '');
        if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(name)) {
            message.warning('输入完整的域名，如 www.example.cn');
            return;
        }
        const parts = name.split('.');
        const tld = parts[parts.length - 1];
        const sld = parts.slice(-2).join('.');
        const wasExpired = expired.current[name];
        setBusy(true);
        setLogs([]);
        setResult(null);
        let cost = 0;
        let source;
        let ip = null;

        if (valid(pcCache, name)) {
            cost = 1;
            source = '本机缓存';
            ip = pcCache[name].ip;
            setActive('pc');
            setLogs([{ type: 'ok', text: `本机缓存里有 ${name}，直接使用`, time: '1' }]);
            await sleep(500);
        } else {
            await hop('pc', 'local', 'query', `本机 → 本地 DNS：${name} 的 IP 是多少？（递归查询）`, 900);
            cost += 2;
            if (valid(localCache, name)) {
                source = '本地 DNS 服务器缓存';
                ip = localCache[name].ip;
                cost += 1;
            } else {
                await hop('local', 'root', 'query', `本地 DNS → 根服务器：${name}？`, 900);
                await hop('root', 'local', 'refer', `根服务器：去问 .${tld} 顶级域服务器`, 900);
                await hop('local', 'tld', 'query', `本地 DNS → .${tld} 服务器：${name}？`, 900);
                await hop('tld', 'local', 'refer', `.${tld} 服务器：去问 ${sld} 的权威服务器`, 900);
                await hop('local', 'auth', 'query', `本地 DNS → ${sld} 权威服务器：${name}？`, 900);
                ip = RECORDS[name] || null;
                await hop('auth', 'local', ip ? 'answer' : 'refer', ip ? `权威服务器：${name} = ${ip}` : `权威服务器：${name} 不存在`, 900);
                cost += 60 + Math.round(Math.random() * 30);
                source = '逐级查询';
                if (ip) setLocalCache(prev => ({ ...prev, [name]: { ip, expires: Date.now() / 1000 + TTL } }));
            }
            await hop('local', 'pc', ip ? 'answer' : 'refer', ip ? `本地 DNS → 本机：${name} = ${ip}` : `本地 DNS → 本机：域名不存在`, 900);
            if (ip) setPcCache(prev => ({ ...prev, [name]: { ip, expires: Date.now() / 1000 + TTL } }));
        }

        if (!alive.current) return;
        setMsg(null);
        setActive(null);
        setBusy(false);
        setResult({ name, ip, cost, source });
        setHistory(prev => [{ name, ip, cost, source }, ...prev].slice(0, 6));
        if (!ip) done('nx');
        else if (source === '逐级查询') {
            done('full');
            if (wasExpired) done('ttl');
        } else done('cache');
        expired.current[name] = false;
    };

    // 记下已经过期的缓存，用来判断“到期后再查”
    Object.entries(pcCache).forEach(([name, entry]) => {
        if (left(entry) === 0) expired.current[name] = true;
    });

    const clearCache = () => { setPcCache({}); setLocalCache({}); };
    const cacheRows = Object.entries({ ...localCache, ...pcCache });

    return (
        <div className="lab-grid">
            <LabPanel title="解析域名" className="span-full">
                <div className="lab-form-row">
                    <AutoComplete
                        value={domain}
                        onChange={setDomain}
                        options={[...Object.keys(RECORDS), 'www.no-such-site.cn'].map(v => ({ value: v }))}
                        style={{ width: 280 }}
                        disabled={busy}
                    />
                    <Button type="primary" icon={<SearchOutlined />} onClick={resolve} loading={busy}>解析</Button>
                    <Button icon={<DeleteOutlined />} onClick={clearCache} disabled={busy}>清空缓存</Button>
                </div>
                <div className="dns-parts">
                    {splitDomain(domain.trim().toLowerCase()).map((part, i, arr) => (
                        <React.Fragment key={i}>
                            <span className={`dns-part is-${part.tone}`}><b>{part.p}</b><small>{part.role}</small></span>
                            {i < arr.length - 1 && <span className="dns-dot">.</span>}
                        </React.Fragment>
                    ))}
                    <span className="dns-dot">.</span>
                    <span className="dns-part is-root"><b>（根）</b><small>根</small></span>
                </div>
            </LabPanel>

            <LabPanel title="查询过程" className="span-full">
                <div className="dns-map">
                    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="sf-links">
                        {[['pc', 'local'], ['local', 'root'], ['local', 'tld'], ['local', 'auth']].map(([a, b]) => (
                            <line key={a + b} x1={NODES[a].x} y1={NODES[a].y} x2={NODES[b].x} y2={NODES[b].y}
                                className={`sf-link${msg && ((msg.from === a && msg.to === b) || (msg.from === b && msg.to === a)) ? ' is-active' : ''}`}
                                vectorEffect="non-scaling-stroke" />
                        ))}
                    </svg>
                    {Object.entries(NODES).map(([id, n]) => (
                        <div key={id} className={`sf-node is-server${active === id ? ' is-current' : ''}`} style={at(id)}>
                            <div className="sf-node-icon">{n.icon}</div>
                            <div className="sf-node-label">{n.label}</div>
                        </div>
                    ))}
                    {msg && (
                        <motion.div key={msg.key} className={`dns-msg is-${msg.kind}`} initial={at(msg.from)} animate={at(msg.to)} transition={{ duration: 0.7, ease: 'easeInOut' }}>
                            {msg.kind === 'query' ? '问' : msg.kind === 'answer' ? '答' : '指'}
                        </motion.div>
                    )}
                    <div className="dns-legend">
                        <span><i className="is-query" />查询</span>
                        <span><i className="is-refer" />告诉下一步问谁</span>
                        <span><i className="is-answer" />最终答案</span>
                    </div>
                </div>
                <div className="lab-stats-row">
                    <LabStat label="结果" value={result ? (result.ip || '域名不存在') : '—'} tone={result ? (result.ip ? 'good' : 'bad') : undefined} />
                    <LabStat label="来源" value={result?.source || '—'} />
                    <LabStat label="用时（模拟）" value={result ? `${result.cost} ms` : '—'} />
                </div>
            </LabPanel>

            <LabPanel title="查询记录">
                <LabLog items={logs} empty="点“解析”开始" />
            </LabPanel>

            <LabPanel title="缓存" extra={<LabHint title={`演示用 TTL 为 ${TTL} 秒，到期后缓存失效`} />}>
                {cacheRows.length === 0 ? <div className="lab-empty">暂无缓存</div> : (
                    <table className="lab-table">
                        <thead><tr><th>域名</th><th>IP</th><th>本机</th><th>本地 DNS</th></tr></thead>
                        <tbody>
                            {cacheRows.map(([name, entry]) => (
                                <tr key={name}>
                                    <td>{name}</td>
                                    <td><code>{entry.ip}</code></td>
                                    <td>{pcCache[name] ? (left(pcCache[name]) ? `${left(pcCache[name])} 秒` : <span className="lab-bad">已过期</span>) : '—'}</td>
                                    <td>{localCache[name] ? (left(localCache[name]) ? `${left(localCache[name])} 秒` : <span className="lab-bad">已过期</span>) : '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {history.length > 1 && (
                    <div className="dns-history">
                        <div className="lab-muted lab-small">最近几次用时</div>
                        {history.map((h, i) => (
                            <div key={i} className="dns-history-row">
                                <span>{h.name}</span>
                                <span className="dns-bar" style={{ width: `${Math.min(100, h.cost)}%` }} />
                                <span>{h.cost} ms</span>
                            </div>
                        ))}
                    </div>
                )}
            </LabPanel>
        </div>
    );
};

export default DNSSimulator;
