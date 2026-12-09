import React, { useState } from 'react';
import { Button, Input, Select, Segmented, message } from 'antd';
import { motion, AnimatePresence } from 'framer-motion';
import { SendOutlined, ReloadOutlined, CheckOutlined, PlusOutlined, MinusOutlined, AimOutlined } from '@ant-design/icons';
import { LabPanel, LabHint, useLab } from './labKit';

export const meta = {
    tasks: [
        { id: 'encode', text: '双方用同一种编码规则，成功传送一段文字' },
        { id: 'mismatch', text: '让双方的编码规则不一致，观察出现乱码' },
        { id: 'encap', text: '在发送方逐层封装，再在接收方逐层解封' },
        { id: 'capture', text: '在抓到的数据包里完成 3 个识别挑战' },
    ],
    knowledge: [
        { term: '网络协议', text: '通信双方事先约定的规则，例如数据怎样编码、按什么格式、按什么顺序收发。' },
        { term: 'TCP/IP 四层', text: '应用层、传输层、网络层、网络接口层，每层解决一类问题。' },
        { term: '封装与解封', text: '发送时每层在数据前加上本层的头部；接收时按相反顺序逐层去掉。' },
        { term: '端口号', text: '传输层用端口区分不同的程序，如 80 是 HTTP，443 是 HTTPS，53 是 DNS。' },
    ],
    quiz: [
        { q: '双方编码规则不一致时会出现什么现象？', options: ['传得更快', '收到的是乱码', '自动纠正', '数据变多'], answer: 1, explain: '没有共同的协议，接收方无法正确解读数据。' },
        { q: '发送数据时，哪一层最先给数据加上头部？', options: ['网络接口层', '网络层', '传输层', '应用层'], answer: 2, explain: '应用层产生数据后，由传输层最先加头部，然后是网络层、网络接口层。' },
        { q: 'IP 地址写在哪一层的头部里？', options: ['应用层', '传输层', '网络层', '网络接口层'], answer: 2, explain: '网络层负责寻址，IP 头部里有源 IP 和目的 IP。' },
    ],
};

/* ---------- 活动 1：编码与解码 ---------- */
const RULES = {
    ascii: { label: 'ASCII 编码', encode: c => c, decode: c => c },
    shift: { label: '移位编码（+1）', encode: c => c + 1, decode: c => c - 1 },
    invert: { label: '取反编码', encode: c => 255 - c, decode: c => 255 - c },
};
const toBits = n => (n & 255).toString(2).padStart(8, '0');
const printable = n => (n >= 32 && n < 127 ? String.fromCharCode(n) : '?');

const EncodingActivity = () => {
    const { done } = useLab();
    const [text, setText] = useState('Hi!');
    const [sender, setSender] = useState('ascii');
    const [receiver, setReceiver] = useState('ascii');
    const [result, setResult] = useState(null);

    const send = () => {
        const chars = [...text].filter(ch => ch.charCodeAt(0) < 128);
        if (!chars.length) {
            message.warning('输入英文字母、数字或符号');
            return;
        }
        const rows = chars.map(ch => {
            const code = RULES[sender].encode(ch.charCodeAt(0)) & 255;
            const back = RULES[receiver].decode(code) & 255;
            return { ch, code, bits: toBits(code), out: printable(back) };
        });
        const ok = rows.every(r => r.out === r.ch);
        setResult({ rows, ok });
        done(ok ? 'encode' : 'mismatch');
    };

    const options = Object.entries(RULES).map(([value, r]) => ({ value, label: r.label }));
    return (
        <div className="lab-grid">
            <LabPanel title="发送方" extra={<LabHint title="把文字按规则变成 0 和 1" />}>
                <div className="lab-field"><label>要发送的文字（英文）</label><Input value={text} maxLength={8} onChange={e => setText(e.target.value)} /></div>
                <div className="lab-field"><label>编码规则</label><Select value={sender} onChange={setSender} options={options} style={{ width: '100%' }} /></div>
                <Button type="primary" icon={<SendOutlined />} onClick={send} style={{ marginTop: 8 }}>发送</Button>
            </LabPanel>
            <LabPanel title="接收方" extra={<LabHint title="把收到的 0 和 1 按规则还原成文字" />}>
                <div className="lab-field"><label>解码规则</label><Select value={receiver} onChange={setReceiver} options={options} style={{ width: '100%' }} /></div>
                <div className="proto-received">
                    <span className="lab-muted">收到的文字</span>
                    <strong className={result ? (result.ok ? 'lab-good' : 'lab-bad') : ''}>{result ? result.rows.map(r => r.out).join('') : '—'}</strong>
                    {result && <span className={result.ok ? 'lab-good' : 'lab-bad'}>{result.ok ? '正确' : '乱码'}</span>}
                </div>
            </LabPanel>
            <LabPanel title="线路上传输的比特" className="span-full">
                {!result && <div className="lab-empty">点“发送”后显示每个字符的编码</div>}
                {result && (
                    <div className="proto-bits">
                        {result.rows.map((r, i) => (
                            <motion.div key={i} className="proto-bit-col" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }}>
                                <div className="proto-bit-char">{r.ch}</div>
                                <code>{r.bits}</code>
                                <div className="lab-muted lab-small">十进制 {r.code}</div>
                                <div className={`proto-bit-out ${r.out === r.ch ? 'lab-good' : 'lab-bad'}`}>{r.out}</div>
                            </motion.div>
                        ))}
                    </div>
                )}
            </LabPanel>
        </div>
    );
};

/* ---------- 活动 2：封装与解封 ---------- */
const LAYERS = [
    { id: 'app', name: '应用层', header: 'HTTP', detail: 'GET /index.html', tone: 'l4' },
    { id: 'tcp', name: '传输层', header: 'TCP 头', detail: '源端口 52310 → 目的端口 80', tone: 'l3' },
    { id: 'ip', name: '网络层', header: 'IP 头', detail: '192.168.1.5 → 39.156.66.10', tone: 'l2' },
    { id: 'eth', name: '网络接口层', header: '帧头', detail: 'MAC 00-1A-2B → 00-3C-4D', tone: 'l1' },
];

const Nested = ({ layers }) => {
    if (!layers.length) return null;
    const [outer, ...inner] = layers;
    return (
        <motion.div layout className={`proto-wrap is-${outer.tone}`} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
            <span className="proto-wrap-tag">{outer.header}</span>
            {inner.length ? <Nested layers={inner} /> : <span className="proto-data">数据：网页请求</span>}
        </motion.div>
    );
};

const EncapsulationActivity = () => {
    const { done } = useLab();
    // 发送方已经加上的层数（从应用层开始）；sent 后接收方已经去掉的层数
    const [built, setBuilt] = useState(1);
    const [sent, setSent] = useState(false);
    const [removed, setRemoved] = useState(0);

    const senderLayers = LAYERS.slice(0, built).reverse(); // 外层在前
    const receiverLayers = LAYERS.slice(0, LAYERS.length - removed).reverse();

    const unwrap = () => {
        const next = removed + 1;
        setRemoved(next);
        if (next === LAYERS.length - 1) done('encap');
    };
    const restart = () => { setBuilt(1); setSent(false); setRemoved(0); };

    return (
        <div className="lab-grid">
            <LabPanel title="发送方：从上往下逐层封装">
                <ol className="proto-layer-list">
                    {LAYERS.map((l, i) => (
                        <li key={l.id} className={i < built ? `is-on is-${l.tone}` : ''}>
                            <strong>{l.name}</strong>
                            <span>{i < built ? l.detail : '—'}</span>
                        </li>
                    ))}
                </ol>
                <div className="lab-actions">
                    <Button type="primary" icon={<PlusOutlined />} disabled={built >= LAYERS.length || sent} onClick={() => setBuilt(b => b + 1)}>
                        {built < LAYERS.length ? `加上${LAYERS[built].header}` : '封装完成'}
                    </Button>
                    <Button icon={<SendOutlined />} disabled={built < LAYERS.length || sent} onClick={() => setSent(true)}>发送</Button>
                    <Button icon={<ReloadOutlined />} onClick={restart}>重来</Button>
                </div>
            </LabPanel>
            <LabPanel title="接收方：从下往上逐层解封">
                {!sent ? <div className="lab-empty">等待发送方封装完成并发送</div> : (
                    <>
                        <ol className="proto-layer-list is-reverse">
                            {[...LAYERS].reverse().map((l, i) => (
                                <li key={l.id} className={i < removed ? 'is-done' : `is-on is-${l.tone}`}>
                                    <strong>{l.name}</strong>
                                    <span>{i < removed ? '已读取并去掉' : l.detail}</span>
                                </li>
                            ))}
                        </ol>
                        <div className="lab-actions">
                            <Button type="primary" icon={<MinusOutlined />} disabled={removed >= LAYERS.length - 1} onClick={unwrap}>
                                {removed < LAYERS.length - 1 ? `去掉${LAYERS[LAYERS.length - 1 - removed].header}` : '得到原始数据'}
                            </Button>
                        </div>
                    </>
                )}
            </LabPanel>
            <LabPanel title="数据包的样子" className="span-full">
                <div className="proto-nest">
                    <AnimatePresence mode="popLayout">
                        <Nested key={sent ? `r${removed}` : `s${built}`} layers={sent ? receiverLayers : senderLayers} />
                    </AnimatePresence>
                </div>
            </LabPanel>
        </div>
    );
};

/* ---------- 活动 3：抓包分析 ---------- */
const CAPTURE = [
    { no: 1, time: '0.000', src: '192.168.1.5', dst: '114.114.114.114', proto: 'DNS', info: '查询 www.example.cn 的 A 记录',
        layers: [['网络接口层', '以太网帧 00-1A-2B → 00-3C-4D'], ['网络层', 'IP 192.168.1.5 → 114.114.114.114'], ['传输层', 'UDP 端口 53012 → 53'], ['应用层', 'DNS 查询 www.example.cn']] },
    { no: 2, time: '0.021', src: '114.114.114.114', dst: '192.168.1.5', proto: 'DNS', info: 'www.example.cn = 39.156.66.10',
        layers: [['网络接口层', '以太网帧 00-3C-4D → 00-1A-2B'], ['网络层', 'IP 114.114.114.114 → 192.168.1.5'], ['传输层', 'UDP 端口 53 → 53012'], ['应用层', 'DNS 应答 39.156.66.10']] },
    { no: 3, time: '0.025', src: '192.168.1.5', dst: '39.156.66.10', proto: 'TCP', info: '[SYN] 请求建立连接',
        layers: [['网络接口层', '以太网帧'], ['网络层', 'IP 192.168.1.5 → 39.156.66.10'], ['传输层', 'TCP 52310 → 80，SYN']] },
    { no: 4, time: '0.048', src: '39.156.66.10', dst: '192.168.1.5', proto: 'TCP', info: '[SYN, ACK] 同意建立连接',
        layers: [['网络接口层', '以太网帧'], ['网络层', 'IP 39.156.66.10 → 192.168.1.5'], ['传输层', 'TCP 80 → 52310，SYN ACK']] },
    { no: 5, time: '0.049', src: '192.168.1.5', dst: '39.156.66.10', proto: 'TCP', info: '[ACK] 连接建立',
        layers: [['网络接口层', '以太网帧'], ['网络层', 'IP 192.168.1.5 → 39.156.66.10'], ['传输层', 'TCP 52310 → 80，ACK']] },
    { no: 6, time: '0.050', src: '192.168.1.5', dst: '39.156.66.10', proto: 'HTTP', info: 'GET /index.html',
        layers: [['网络接口层', '以太网帧'], ['网络层', 'IP 192.168.1.5 → 39.156.66.10'], ['传输层', 'TCP 52310 → 80'], ['应用层', 'HTTP GET /index.html']] },
    { no: 7, time: '0.093', src: '39.156.66.10', dst: '192.168.1.5', proto: 'HTTP', info: '200 OK（网页内容）',
        layers: [['网络接口层', '以太网帧'], ['网络层', 'IP 39.156.66.10 → 192.168.1.5'], ['传输层', 'TCP 80 → 52310'], ['应用层', 'HTTP 200 OK，text/html']] },
];
const CHALLENGES = [
    { q: '找出“查询网站 IP 地址”的数据包', answer: 1 },
    { q: '找出 TCP 三次握手的第二个包', answer: 4 },
    { q: '找出浏览器“请求网页”的数据包', answer: 6 },
];

const CaptureActivity = () => {
    const { done } = useLab();
    const [selected, setSelected] = useState(1);
    const [solved, setSolved] = useState([]);
    const current = CHALLENGES.findIndex((_, i) => !solved.includes(i));
    const pkt = CAPTURE.find(p => p.no === selected);

    const check = () => {
        if (current < 0) return;
        if (selected === CHALLENGES[current].answer) {
            const next = [...solved, current];
            setSolved(next);
            message.success('找对了');
            if (next.length === CHALLENGES.length) done('capture');
        } else {
            message.error('不是这个包，看看协议和说明');
        }
    };

    return (
        <div className="lab-grid">
            <LabPanel title="抓到的数据包" className="span-full" extra={<LabHint title="点一行查看这个包每一层的内容" />}>
                <div className="cap-table-wrap">
                    <table className="cap-table">
                        <thead>
                            <tr><th>序号</th><th>时间(秒)</th><th>源地址</th><th>目的地址</th><th>协议</th><th>说明</th></tr>
                        </thead>
                        <tbody>
                            {CAPTURE.map(p => (
                                <tr key={p.no} className={`${selected === p.no ? 'is-selected' : ''} is-${p.proto.toLowerCase()}`} onClick={() => setSelected(p.no)}>
                                    <td>{p.no}</td><td>{p.time}</td><td>{p.src}</td><td>{p.dst}</td><td><span className="cap-proto">{p.proto}</span></td><td>{p.info}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </LabPanel>
            <LabPanel title={`第 ${selected} 个包的分层内容`}>
                <div className="cap-layers">
                    {[...pkt.layers].reverse().map(([layer, detail]) => (
                        <div key={layer} className="cap-layer">
                            <strong>{layer}</strong>
                            <span>{detail}</span>
                        </div>
                    ))}
                </div>
            </LabPanel>
            <LabPanel title="识别挑战">
                <ol className="cap-challenges">
                    {CHALLENGES.map((c, i) => (
                        <li key={i} className={solved.includes(i) ? 'is-done' : i === current ? 'is-current' : ''}>
                            {solved.includes(i) && <CheckOutlined />} {c.q}
                        </li>
                    ))}
                </ol>
                {current >= 0
                    ? <Button type="primary" icon={<AimOutlined />} onClick={check}>选中的第 {selected} 个包就是</Button>
                    : <span className="lab-good"><CheckOutlined /> 全部完成</span>}
            </LabPanel>
        </div>
    );
};

const ProtocolAnalyzer = () => {
    const [tab, setTab] = useState('encode');
    return (
        <div>
            <Segmented
                className="lab-tabs"
                value={tab}
                onChange={setTab}
                options={[
                    { label: '1 编码与解码', value: 'encode' },
                    { label: '2 封装与解封', value: 'encap' },
                    { label: '3 抓包分析', value: 'capture' },
                ]}
            />
            {tab === 'encode' && <EncodingActivity />}
            {tab === 'encap' && <EncapsulationActivity />}
            {tab === 'capture' && <CaptureActivity />}
        </div>
    );
};

export default ProtocolAnalyzer;
