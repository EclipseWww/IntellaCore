import React, { useEffect, useRef, useState } from 'react';
import { Button, Segmented, Tag, message } from 'antd';
import { DesktopOutlined, ApartmentOutlined, ClusterOutlined, CloudServerOutlined, DatabaseOutlined, ReloadOutlined } from '@ant-design/icons';
import { LabPanel, LabHint, useLab, sleep } from './labKit';

export const meta = {
    tasks: [
        { id: 'ipconfig', text: '用 ipconfig 查看本机的 IP 地址和默认网关' },
        { id: 'ping', text: '用 ping 测试和网关、网站的连通性' },
        { id: 'tracert', text: '用 tracert 查看到网站经过的路由器' },
        { id: 'nslookup', text: '用 nslookup 查询一个域名的 IP 地址' },
        { id: 'diagnose', text: '在“故障排查”中找出 2 次故障原因' },
    ],
    knowledge: [
        { term: 'ipconfig', text: '显示本机的 IP 地址、子网掩码、默认网关等配置。' },
        { term: 'ping', text: '向目标发送测试包并等待回复，用来判断能不能连通、延迟多大。' },
        { term: 'tracert', text: '逐跳显示到目标经过的路由器，可以看出在哪一段出了问题。' },
        { term: 'nslookup', text: '向 DNS 服务器查询域名对应的 IP 地址。' },
        { term: '排查思路', text: '先看本机配置，再 ping 网关，再 ping 外网 IP，最后 ping 域名，由近到远逐段排查。' },
    ],
    quiz: [
        { q: 'ping 39.156.66.10 能通，ping www.example.cn 提示找不到主机，最可能是？', options: ['网线断了', 'DNS 解析出了问题', '网站关闭了', '网关坏了'], answer: 1, explain: 'IP 能通说明线路正常，域名不行说明解析有问题。' },
        { q: '想知道本机的默认网关，用哪个命令？', options: ['ping', 'tracert', 'ipconfig', 'nslookup'], answer: 2, explain: 'ipconfig 显示 IP、掩码和默认网关。' },
        { q: 'tracert 在第 1 跳之后全部超时，问题最可能出在？', options: ['网关之后的线路或网关本身', '本机的显示器', 'DNS 服务器', '网页代码'], answer: 0, explain: '第 1 跳通常是网关，之后不通说明从网关往外出了问题。' },
    ],
};

const HOSTS = {
    pc: { label: '本机', ip: '192.168.1.100', icon: <DesktopOutlined /> },
    gw: { label: '网关', ip: '192.168.1.1', icon: <ApartmentOutlined /> },
    isp: { label: '运营商路由器', ip: '10.10.0.1', icon: <ClusterOutlined /> },
    core: { label: '骨干路由器', ip: '202.97.33.1', icon: <ClusterOutlined /> },
    web: { label: '网站服务器', ip: '39.156.66.10', icon: <CloudServerOutlined /> },
};
const DNS_SERVER = { label: 'DNS 服务器', ip: '114.114.114.114', icon: <DatabaseOutlined /> };
const DOMAINS = { 'www.example.cn': '39.156.66.10', 'example.cn': '39.156.66.10' };
const ROUTE = ['gw', 'isp', 'core', 'web'];

const FAULTS = [
    { id: 'cable', label: '网线没插好' },
    { id: 'gateway', label: '网关故障' },
    { id: 'dns', label: 'DNS 服务器故障' },
    { id: 'server', label: '网站服务器故障' },
];

// 某个故障下，本机能到达路线上的第几跳（0 表示连网关都到不了）
const reachable = (fault) => {
    if (fault === 'cable') return -1;
    if (fault === 'gateway') return 0;
    if (fault === 'server') return 3;
    return 4;
};

const ms = () => 8 + Math.floor(Math.random() * 25);

const NetworkCommands = () => {
    const { done } = useLab();
    const [mode, setMode] = useState('free');
    const [fault, setFault] = useState(null);
    const [lines, setLines] = useState([{ type: 'info', text: '输入 help 查看可用命令' }]);
    const [input, setInput] = useState('');
    const [history, setHistory] = useState([]);
    const [histIdx, setHistIdx] = useState(-1);
    const [running, setRunning] = useState(false);
    const [hops, setHops] = useState([]); // tracert/ping 到达或失败的节点 { id, ok }
    const [solved, setSolved] = useState(0);
    const [answered, setAnswered] = useState(null);
    const termRef = useRef(null);
    const inputRef = useRef(null);
    const alive = useRef(true);

    useEffect(() => () => { alive.current = false; }, []);
    useEffect(() => {
        const term = termRef.current;
        if (term) term.scrollTop = term.scrollHeight;
    }, [lines]);

    const out = (text, type = 'normal') => alive.current && setLines(prev => [...prev, { text, type }]);

    const newCase = () => {
        const next = FAULTS[Math.floor(Math.random() * FAULTS.length)].id;
        setFault(next);
        setAnswered(null);
        setHops([]);
        setLines([{ type: 'warn', text: '同学反映“打不开 www.example.cn”。用命令排查，然后在下方选出原因。' }]);
    };

    const switchMode = (value) => {
        setMode(value);
        if (value === 'case') newCase();
        else {
            setFault(null);
            setHops([]);
            setLines([{ type: 'info', text: '输入 help 查看可用命令' }]);
        }
    };

    const resolveName = (name) => {
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(name)) return { ip: name };
        if (fault === 'cable' || fault === 'gateway' || fault === 'dns') return { error: true };
        return DOMAINS[name] ? { ip: DOMAINS[name] } : { missing: true };
    };

    // 目标 IP 在路线上的位置；不在路线上的外网地址按网站服务器同样的路线
    const routeIndex = (ip) => {
        const idx = ROUTE.findIndex(id => HOSTS[id].ip === ip);
        if (idx >= 0) return idx;
        if (ip === HOSTS.pc.ip || ip === '127.0.0.1') return -2;
        if (ip === DNS_SERVER.ip) return 2;
        return 3;
    };

    const cmdIpconfig = () => {
        out('Windows IP 配置', 'info');
        out('以太网适配器 本地连接:');
        if (fault === 'cable') {
            out('   媒体状态  . . . . . . . . . . . . : 媒体已断开连接', 'error');
            return;
        }
        out(`   IPv4 地址 . . . . . . . . . . . . : ${HOSTS.pc.ip}`, 'ok');
        out('   子网掩码  . . . . . . . . . . . . : 255.255.255.0');
        out(`   默认网关. . . . . . . . . . . . . : ${HOSTS.gw.ip}`, 'ok');
        out(`   DNS 服务器  . . . . . . . . . . . : ${DNS_SERVER.ip}`);
        done('ipconfig');
    };

    const cmdPing = async (target) => {
        if (!target) { out('用法: ping <IP 地址或域名>', 'error'); return; }
        const r = resolveName(target);
        if (r.error || r.missing) {
            out(`Ping 请求找不到主机 ${target}。请检查该名称，然后重试。`, 'error');
            return;
        }
        const idx = routeIndex(r.ip);
        out(`正在 Ping ${target}${target !== r.ip ? ` [${r.ip}]` : ''} 具有 32 字节的数据:`, 'info');
        const reach = reachable(fault);
        const ok = idx === -2 || (idx < reach && !(fault === 'dns' && r.ip === DNS_SERVER.ip));
        let received = 0;
        for (let i = 0; i < 4; i++) {
            await sleep(450);
            if (fault === 'cable' && idx !== -2) out('PING: 传输失败。常见故障。', 'error');
            else if (ok) { received += 1; out(`来自 ${r.ip} 的回复: 字节=32 时间=${idx === -2 ? '<1' : ms() * (idx + 1)}ms TTL=${64 - Math.max(idx, 0)}`, 'ok'); }
            else out('请求超时。', 'error');
        }
        out(`${r.ip} 的 Ping 统计信息: 已发送 = 4，已接收 = ${received}，丢失 = ${4 - received} (${(4 - received) * 25}% 丢失)`);
        if (idx >= 0 && fault !== 'cable') setHops(ROUTE.slice(0, idx + 1).map((id, i) => ({ id, ok: i < reach })));
        done('ping');
    };

    const cmdTracert = async (target) => {
        if (!target) { out('用法: tracert <IP 地址或域名>', 'error'); return; }
        const r = resolveName(target);
        if (r.error || r.missing) {
            out(`无法将目标系统名称 ${target} 解析为 IP 地址。`, 'error');
            return;
        }
        if (fault === 'cable') { out('一般故障。', 'error'); return; }
        const last = Math.max(routeIndex(r.ip), 0);
        out(`通过最多 30 个跃点跟踪到 ${target}${target !== r.ip ? ` [${r.ip}]` : ''} 的路由:`, 'info');
        const reach = reachable(fault);
        const seen = [];
        for (let i = 0; i <= last; i++) {
            await sleep(600);
            const host = HOSTS[ROUTE[i]];
            const ip = i === last ? r.ip : host.ip;
            const ok = i < reach;
            out(ok
                ? `  ${i + 1}   ${String(ms() * (i + 1)).padStart(3)} ms  ${String(ms() * (i + 1)).padStart(3)} ms  ${String(ms() * (i + 1)).padStart(3)} ms  ${ip}`
                : `  ${i + 1}     *        *        *     请求超时。`, ok ? 'ok' : 'error');
            seen.push({ id: ROUTE[i], ok });
            setHops([...seen]);
        }
        out('跟踪完成。', 'info');
        done('tracert');
    };

    const cmdNslookup = async (name) => {
        if (!name) { out('用法: nslookup <域名>', 'error'); return; }
        out(`服务器:  ${DNS_SERVER.ip}`);
        await sleep(500);
        if (fault === 'cable' || fault === 'gateway' || fault === 'dns') {
            out('DNS request timed out.（DNS 请求超时）', 'error');
            return;
        }
        if (DOMAINS[name]) {
            out('非权威应答:', 'info');
            out(`名称:    ${name}`);
            out(`Address:  ${DOMAINS[name]}`, 'ok');
            done('nslookup');
        } else {
            out(`*** ${DNS_SERVER.ip} 找不到 ${name}: Non-existent domain`, 'error');
        }
    };

    const cmdArp = () => {
        if (fault === 'cable') { out('未找到 ARP 项。', 'error'); return; }
        out(`接口: ${HOSTS.pc.ip} --- 0xb`, 'info');
        out('  Internet 地址         物理地址              类型');
        if (fault !== 'gateway') out(`  ${HOSTS.gw.ip.padEnd(20)} 00-3c-4d-5e-6f-70     动态`, 'ok');
        out('  192.168.1.255        ff-ff-ff-ff-ff-ff     静态');
    };

    const cmdNetstat = () => {
        out('活动连接', 'info');
        out('  协议  本地地址              外部地址               状态');
        out(`  TCP   ${HOSTS.pc.ip}:52310   ${HOSTS.web.ip}:443    ${fault ? 'SYN_SENT' : 'ESTABLISHED'}`, fault ? 'error' : 'ok');
        out('  TCP   0.0.0.0:135           0.0.0.0:0              LISTENING');
    };

    const help = () => {
        [
            ['ipconfig', '查看本机 IP 配置'],
            ['ping <目标>', '测试连通性，如 ping 192.168.1.1'],
            ['tracert <目标>', '跟踪路由，如 tracert www.example.cn'],
            ['nslookup <域名>', '查询域名，如 nslookup www.example.cn'],
            ['arp -a', '查看 ARP 缓存'],
            ['netstat', '查看网络连接'],
            ['cls', '清屏'],
        ].forEach(([c, d]) => out(`  ${c.padEnd(18)}${d}`));
    };

    const run = async (raw) => {
        const text = raw.trim();
        if (!text || running) return;
        setHistory(prev => [...prev, text]);
        setHistIdx(-1);
        out(`C:\\> ${text}`, 'prompt');
        const [cmd, arg] = text.toLowerCase().split(/\s+/);
        setRunning(true);
        try {
            if (cmd === 'ipconfig') cmdIpconfig();
            else if (cmd === 'ping') await cmdPing(arg);
            else if (cmd === 'tracert' || cmd === 'traceroute') await cmdTracert(arg);
            else if (cmd === 'nslookup') await cmdNslookup(arg);
            else if (cmd === 'arp') cmdArp();
            else if (cmd === 'netstat') cmdNetstat();
            else if (cmd === 'help' || cmd === '?') help();
            else if (cmd === 'cls' || cmd === 'clear') setLines([]);
            else out(`'${cmd}' 不是内部或外部命令，输入 help 查看可用命令。`, 'error');
        } finally {
            if (alive.current) setRunning(false);
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter') { run(input); setInput(''); }
        else if (e.key === 'ArrowUp' && history.length) {
            e.preventDefault();
            const i = Math.min(histIdx + 1, history.length - 1);
            setHistIdx(i);
            setInput(history[history.length - 1 - i]);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            const i = histIdx - 1;
            setHistIdx(Math.max(i, -1));
            setInput(i >= 0 ? history[history.length - 1 - i] : '');
        }
    };

    const answer = (id) => {
        const ok = id === fault;
        setAnswered({ id, ok });
        if (ok) {
            const s = solved + 1;
            setSolved(s);
            message.success('判断正确');
            if (s >= 2) done('diagnose');
        } else {
            message.error('不对，再用命令确认一下');
        }
    };

    const quick = ['ipconfig', 'ping 192.168.1.1', 'ping 39.156.66.10', 'ping www.example.cn', 'tracert www.example.cn', 'nslookup www.example.cn'];

    return (
        <div className="lab-grid">
            <LabPanel title="命令行" className="span-full" extra={
                <Segmented value={mode} onChange={switchMode} options={[{ label: '自由练习', value: 'free' }, { label: '故障排查', value: 'case' }]} />
            }>
                <div className="cmd-term" ref={termRef} onClick={() => inputRef.current?.focus()}>
                    {lines.map((l, i) => <div key={i} className={`cmd-line is-${l.type}`}>{l.text || '\u00a0'}</div>)}
                    <div className="cmd-input-row">
                        <span>C:\&gt;</span>
                        <input
                            ref={inputRef}
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={onKeyDown}
                            disabled={running}
                            spellCheck={false}
                            autoComplete="off"
                        />
                    </div>
                </div>
                <div className="cmd-quick">
                    {quick.map(q => <Tag key={q} className="cmd-chip" onClick={() => !running && run(q)}>{q}</Tag>)}
                </div>
            </LabPanel>

            <LabPanel title="到网站的路线" extra={<LabHint title="ping 和 tracert 走到哪一站，这里就标到哪一站" />}>
                <div className="cmd-route">
                    {['pc', ...ROUTE].map((id, i) => {
                        const h = hops.find(x => x.id === id);
                        const state = id === 'pc' ? (fault === 'cable' ? 'bad' : 'ok') : h ? (h.ok ? 'ok' : 'bad') : '';
                        return (
                            <React.Fragment key={id}>
                                {i > 0 && <span className={`cmd-route-link${h ? (h.ok ? ' is-ok' : ' is-bad') : ''}`} />}
                                <div className={`cmd-route-node${state ? ` is-${state}` : ''}`}>
                                    <span className="cmd-route-icon">{HOSTS[id].icon}</span>
                                    <span>{HOSTS[id].label}</span>
                                    <code>{HOSTS[id].ip}</code>
                                </div>
                            </React.Fragment>
                        );
                    })}
                </div>
                <div className="lab-muted lab-small" style={{ marginTop: 8 }}>DNS 服务器 {DNS_SERVER.ip}，www.example.cn 对应 {HOSTS.web.ip}</div>
            </LabPanel>

            <LabPanel title={mode === 'case' ? '故障原因是？' : '排查思路'} extra={mode === 'case' && <span className="lab-muted">已找出 {Math.min(solved, 2)}/2</span>}>
                {mode === 'case' ? (
                    <>
                        <div className="cmd-faults">
                            {FAULTS.map(f => (
                                <Button
                                    key={f.id}
                                    disabled={answered?.ok}
                                    type={answered?.id === f.id ? 'primary' : 'default'}
                                    danger={answered?.id === f.id && !answered.ok}
                                    onClick={() => answer(f.id)}
                                >
                                    {f.label}
                                </Button>
                            ))}
                        </div>
                        {answered?.ok && <Button icon={<ReloadOutlined />} onClick={newCase} style={{ marginTop: 12 }}>下一个案例</Button>}
                    </>
                ) : (
                    <ol className="cmd-steps">
                        <li><code>ipconfig</code> 看本机有没有 IP、网关是谁</li>
                        <li><code>ping 192.168.1.1</code> 看能不能到网关</li>
                        <li><code>ping 39.156.66.10</code> 看能不能到外网</li>
                        <li><code>ping www.example.cn</code> 看域名能不能解析</li>
                        <li><code>tracert</code> 看卡在哪一站</li>
                    </ol>
                )}
            </LabPanel>
        </div>
    );
};

export default NetworkCommands;
