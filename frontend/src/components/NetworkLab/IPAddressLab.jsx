import React, { useMemo, useState } from 'react';
import { Button, Input, Segmented, Slider, message } from 'antd';
import { CheckOutlined, ReloadOutlined } from '@ant-design/icons';
import { LabPanel, LabHint, LabStat, useLab } from './labKit';

export const meta = {
    tasks: [
        { id: 'binary', text: '用 8 个开关拼出 3 个指定的十进制数' },
        { id: 'subnet', text: '连续判断对 3 组主机是否在同一网段' },
        { id: 'v6', text: '把一个 IPv6 地址写成简写形式' },
    ],
    knowledge: [
        { term: 'IPv4 地址', text: '32 位二进制数，分成 4 段，每段 8 位写成 0～255 的十进制，如 192.168.1.100。' },
        { term: '子网掩码', text: '前面连续的 1 表示网络位，后面的 0 表示主机位。/24 表示前 24 位是网络位。' },
        { term: '网络地址', text: 'IP 地址和子网掩码逐位“与”运算的结果。网络地址相同的主机在同一网段，可以直接通信。' },
        { term: 'IPv6', text: '128 位，写成 8 组十六进制；每组开头的 0 可以省略，连续的全 0 组可以用一次“::”代替。' },
    ],
    quiz: [
        { q: '二进制 11000000 等于十进制多少？', options: ['128', '160', '192', '224'], answer: 2, explain: '128 + 64 = 192。' },
        { q: '子网掩码 255.255.255.0 对应的写法是？', options: ['/8', '/16', '/24', '/32'], answer: 2, explain: '前 3 段都是 255，共 24 个 1。' },
        { q: '192.168.1.10/24 和 192.168.2.10/24 在同一网段吗？', options: ['在', '不在'], answer: 1, explain: '网络地址分别是 192.168.1.0 和 192.168.2.0，不同。' },
    ],
};

const WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const toInt = octets => octets.reduce((acc, o) => ((acc << 8) >>> 0) + o, 0) >>> 0;
const toOctets = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const maskInt = bits => (bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0);
const fmt = n => toOctets(n).join('.');
const parseIp = s => {
    const parts = String(s).trim().split('.');
    if (parts.length !== 4) return null;
    const nums = parts.map(p => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
    return nums.every(n => n >= 0 && n <= 255) ? nums : null;
};

/* ---------- 二进制开关 ---------- */
const BinaryActivity = () => {
    const { done } = useLab();
    const [bits, setBits] = useState([0, 0, 0, 0, 0, 0, 0, 0]);
    const [target, setTarget] = useState(() => rand(1, 255));
    const [score, setScore] = useState(0);
    const value = bits.reduce((acc, b, i) => acc + b * WEIGHTS[i], 0);

    const toggle = i => {
        const next = bits.map((b, j) => (j === i ? 1 - b : b));
        setBits(next);
        const v = next.reduce((acc, b, j) => acc + b * WEIGHTS[j], 0);
        if (v === target) {
            const s = score + 1;
            setScore(s);
            message.success(`${target} = ${next.join('')}`);
            if (s >= 3) done('binary');
            setTimeout(() => { setTarget(rand(1, 255)); setBits([0, 0, 0, 0, 0, 0, 0, 0]); }, 700);
        }
    };

    return (
        <LabPanel title="二进制开关" className="span-full" extra={<span className="lab-muted">已完成 {Math.min(score, 3)}/3</span>}>
            <div className="ip-target">拼出 <strong>{target}</strong></div>
            <div className="ip-switches">
                {bits.map((b, i) => (
                    <button key={i} type="button" className={`ip-switch${b ? ' is-on' : ''}`} onClick={() => toggle(i)}>
                        <span className="ip-switch-bit">{b}</span>
                        <span className="ip-switch-weight">{WEIGHTS[i]}</span>
                    </button>
                ))}
            </div>
            <div className="ip-sum">
                {bits.some(Boolean) ? WEIGHTS.filter((_, i) => bits[i]).join(' + ') : '0'} = <strong>{value}</strong>
            </div>
        </LabPanel>
    );
};

/* ---------- 子网计算与同网段判断 ---------- */
const makeQuestion = () => {
    const bits = [16, 24, 24, 26, 28][rand(0, 4)];
    const a = [192, 168, rand(0, 9), rand(1, 254)];
    const same = Math.random() < 0.5;
    const block = 2 ** (32 - bits);
    const net = (toInt(a) & maskInt(bits)) >>> 0;
    const otherNet = same ? net : (net + block * rand(1, 3)) >>> 0;
    let b;
    do {
        b = toOctets((otherNet + rand(1, block - 2)) >>> 0);
    } while (b[3] === 0 || b[3] === 255 || b.join('.') === a.join('.'));
    return { a, b, bits, same };
};

const SubnetActivity = () => {
    const { done } = useLab();
    const [ipText, setIpText] = useState('192.168.1.100');
    const [bits, setBits] = useState(24);
    const [question, setQuestion] = useState(makeQuestion);
    const [streak, setStreak] = useState(0);
    const [feedback, setFeedback] = useState(null);

    const ip = parseIp(ipText);
    const calc = useMemo(() => {
        if (!ip) return null;
        const mask = maskInt(bits);
        const net = (toInt(ip) & mask) >>> 0;
        const bc = (net | (~mask >>> 0)) >>> 0;
        const hosts = bits >= 31 ? 0 : 2 ** (32 - bits) - 2;
        return { mask, net, bc, hosts, first: hosts ? net + 1 : null, last: hosts ? bc - 1 : null };
    }, [ip, bits]);
    const ipBits = ip ? ip.map(o => o.toString(2).padStart(8, '0')).join('') : '';

    const answer = guessSame => {
        const ok = guessSame === question.same;
        const mask = maskInt(question.bits);
        setFeedback({ ok, netA: fmt(toInt(question.a) & mask), netB: fmt(toInt(question.b) & mask) });
        const s = ok ? streak + 1 : 0;
        setStreak(s);
        if (s >= 3) done('subnet');
    };
    const next = () => { setQuestion(makeQuestion()); setFeedback(null); };

    return (
        <>
            <LabPanel title="子网计算器" className="span-full">
                <div className="lab-form-row">
                    <div className="lab-field">
                        <label>IP 地址</label>
                        <Input value={ipText} onChange={e => setIpText(e.target.value)} status={ip ? '' : 'error'} style={{ width: 170 }} />
                    </div>
                    <div className="lab-field grow">
                        <label>前缀长度 /{bits}（子网掩码 {fmt(maskInt(bits))}）</label>
                        <Slider min={8} max={30} value={bits} onChange={setBits} />
                    </div>
                </div>
                {ip && (
                    <div className="ip-bitbar">
                        {ipBits.split('').map((b, i) => (
                            <span key={i} className={`${i < bits ? 'is-net' : 'is-host'}${i % 8 === 7 && i < 31 ? ' is-gap' : ''}`}>{b}</span>
                        ))}
                    </div>
                )}
                <div className="ip-legend"><span className="is-net" />网络位 {bits} 位<span className="is-host" />主机位 {32 - bits} 位</div>
                {calc && (
                    <div className="lab-stats-row">
                        <LabStat label="网络地址" value={fmt(calc.net)} />
                        <LabStat label="广播地址" value={fmt(calc.bc)} />
                        <LabStat label="可用主机范围" value={calc.hosts ? `${fmt(calc.first)} ～ ${fmt(calc.last)}` : '无'} />
                        <LabStat label="可用主机数" value={calc.hosts} tone="good" />
                    </div>
                )}
            </LabPanel>

            <LabPanel title="同一网段吗？" className="span-full" extra={<span className="lab-muted">连续答对 {Math.min(streak, 3)}/3 <LabHint title="分别算出两台主机的网络地址再比较" /></span>}>
                <div className="ip-question">
                    <code>{question.a.join('.')}/{question.bits}</code>
                    <span className="lab-muted">和</span>
                    <code>{question.b.join('.')}/{question.bits}</code>
                </div>
                {!feedback ? (
                    <div className="lab-actions">
                        <Button onClick={() => answer(true)}>同一网段</Button>
                        <Button onClick={() => answer(false)}>不同网段</Button>
                    </div>
                ) : (
                    <div className="lab-actions">
                        <span className={feedback.ok ? 'lab-good' : 'lab-bad'}>
                            {feedback.ok ? '答对了' : '答错了'}：网络地址 {feedback.netA} 和 {feedback.netB}
                        </span>
                        <Button type="primary" onClick={next}>下一题</Button>
                    </div>
                )}
            </LabPanel>
        </>
    );
};

/* ---------- IPv6 ---------- */
const compressV6 = groups => {
    const short = groups.map(g => g.replace(/^0+(?=.)/, '').toLowerCase());
    let best = { start: -1, len: 0 };
    for (let i = 0; i < 8;) {
        if (short[i] !== '0') { i += 1; continue; }
        let j = i;
        while (j < 8 && short[j] === '0') j += 1;
        if (j - i > best.len && j - i >= 2) best = { start: i, len: j - i };
        i = j;
    }
    if (best.start < 0) return short.join(':');
    return `${short.slice(0, best.start).join(':')}::${short.slice(best.start + best.len).join(':')}`;
};
const randomV6 = () => {
    const groups = Array.from({ length: 8 }, () => rand(0, 65535).toString(16).padStart(4, '0'));
    const start = rand(2, 4);
    const len = rand(2, 3);
    for (let i = start; i < start + len; i++) groups[i] = '0000';
    groups[0] = '2001';
    groups[1] = `0${rand(0, 15).toString(16)}b8`;
    return groups;
};

const V6Activity = () => {
    const { done } = useLab();
    const [groups, setGroups] = useState(randomV6);
    const [input, setInput] = useState('');
    const [result, setResult] = useState(null);
    const answer = compressV6(groups);

    const check = () => {
        const ok = input.trim().toLowerCase() === answer;
        setResult(ok);
        if (ok) done('v6');
    };
    const next = () => { setGroups(randomV6()); setInput(''); setResult(null); };

    return (
        <>
            <LabPanel title="IPv6 简写" className="span-full" extra={<LabHint title="每组开头的 0 可以省略；连续的全 0 组用一次 :: 代替" />}>
                <div className="ip-v6-full">
                    {groups.map((g, i) => <code key={i} className={g === '0000' ? 'is-zero' : ''}>{g}</code>)}
                </div>
                <div className="lab-form-row">
                    <Input value={input} onChange={e => { setInput(e.target.value); setResult(null); }} onPressEnter={check} placeholder="写出简写形式" style={{ maxWidth: 360, fontFamily: 'Consolas, monospace' }} />
                    <Button type="primary" icon={<CheckOutlined />} onClick={check}>检查</Button>
                    <Button icon={<ReloadOutlined />} onClick={next}>换一个</Button>
                </div>
                {result !== null && (
                    <div className={result ? 'lab-good' : 'lab-bad'} style={{ marginTop: 10 }}>
                        {result ? '正确' : <>不对，答案是 <code>{answer}</code></>}
                    </div>
                )}
            </LabPanel>
            <LabPanel title="IPv4 和 IPv6" className="span-full">
                <table className="lab-table">
                    <thead><tr><th /><th>IPv4</th><th>IPv6</th></tr></thead>
                    <tbody>
                        <tr><td>长度</td><td>32 位</td><td>128 位</td></tr>
                        <tr><td>地址数量</td><td>约 43 亿</td><td>约 3.4 × 10<sup>38</sup></td></tr>
                        <tr><td>写法</td><td>4 段十进制，用 . 分隔</td><td>8 组十六进制，用 : 分隔</td></tr>
                        <tr><td>例子</td><td><code>192.168.1.1</code></td><td><code>2001:db8::1</code></td></tr>
                    </tbody>
                </table>
            </LabPanel>
        </>
    );
};

const IPAddressLab = () => {
    const [tab, setTab] = useState('binary');
    return (
        <div>
            <Segmented
                className="lab-tabs"
                value={tab}
                onChange={setTab}
                options={[
                    { label: '1 二进制', value: 'binary' },
                    { label: '2 子网与网段', value: 'subnet' },
                    { label: '3 IPv6', value: 'v6' },
                ]}
            />
            <div className="lab-grid">
                {tab === 'binary' && <BinaryActivity />}
                {tab === 'subnet' && <SubnetActivity />}
                {tab === 'v6' && <V6Activity />}
            </div>
        </div>
    );
};

export default IPAddressLab;
