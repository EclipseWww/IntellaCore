import React, { useState } from 'react';
import { Progress } from 'antd';
import {
    SendOutlined,
    RetweetOutlined,
    ApartmentOutlined,
    GlobalOutlined,
    CloudServerOutlined,
    NodeIndexOutlined,
    CodeOutlined,
    CheckOutlined,
    RightOutlined,
} from '@ant-design/icons';
import './NetworkLab.css';
import { LabShell, useLabProgress } from './labKit';

import PacketSimulator, { meta as packetMeta } from './PacketSimulator';
import StoreForwardSimulator, { meta as storeMeta } from './StoreForwardSimulator';
import ProtocolAnalyzer, { meta as protocolMeta } from './ProtocolAnalyzer';
import IPAddressLab, { meta as ipMeta } from './IPAddressLab';
import DNSSimulator, { meta as dnsMeta } from './DNSSimulator';
import RoutingLab, { meta as routingMeta } from './RoutingLab';
import NetworkCommands, { meta as commandsMeta } from './NetworkCommands';

const GROUPS = [
    {
        title: '数据怎样传输',
        items: [
            { id: 'packet', title: '数据分包与传输', desc: '分包、乱序、丢包与重传', icon: <SendOutlined />, component: PacketSimulator, ...packetMeta },
            { id: 'store-forward', title: '存储转发', desc: '分组交换和报文交换谁更快', icon: <RetweetOutlined />, component: StoreForwardSimulator, ...storeMeta },
            { id: 'protocol', title: '网络协议', desc: '编码、分层封装、抓包分析', icon: <ApartmentOutlined />, component: ProtocolAnalyzer, ...protocolMeta },
        ],
    },
    {
        title: '地址与域名',
        items: [
            { id: 'ip', title: 'IP 地址', desc: '二进制、子网掩码、IPv6', icon: <GlobalOutlined />, component: IPAddressLab, ...ipMeta },
            { id: 'dns', title: '域名解析', desc: '逐级查询、缓存与 TTL', icon: <CloudServerOutlined />, component: DNSSimulator, ...dnsMeta },
        ],
    },
    {
        title: '路由与排查',
        items: [
            { id: 'routing', title: '路由选择', desc: '最短路径算法、链路故障', icon: <NodeIndexOutlined />, component: RoutingLab, ...routingMeta },
            { id: 'coding', title: '网络命令', desc: 'ping、tracert，排查网络故障', icon: <CodeOutlined />, component: NetworkCommands, ...commandsMeta },
        ],
    },
];
const ALL = GROUPS.flatMap(g => g.items);
const taskCount = exp => exp.tasks.length + (exp.quiz?.length ? 1 : 0);

const NetworkLab = () => {
    const [currentId, setCurrentId] = useState(null);
    const { progress, markDone } = useLabProgress();
    const current = ALL.find(e => e.id === currentId);

    if (current) {
        const Experiment = current.component;
        return (
            <div className="network-lab">
                <LabShell experiment={current} progress={progress} markDone={markDone} onBack={() => setCurrentId(null)}>
                    <Experiment />
                </LabShell>
            </div>
        );
    }

    const doneOf = exp => Math.min((progress[exp.id] || []).length, taskCount(exp));
    const finishedCount = ALL.filter(e => doneOf(e) === taskCount(e)).length;
    let order = 0;

    return (
        <div className="network-lab">
            <div className="lab-home-head">
                <div>
                    <h2>网络实验室</h2>
                    <p>动手做实验，弄懂数据在网络里怎样走</p>
                </div>
                <div className="lab-home-progress">
                    <Progress type="circle" size={64} percent={Math.round((finishedCount / ALL.length) * 100)} format={() => `${finishedCount}/${ALL.length}`} />
                    <span>已完成的实验</span>
                </div>
            </div>

            {GROUPS.map(group => (
                <section key={group.title} className="lab-home-group">
                    <h3>{group.title}</h3>
                    <div className="lab-home-grid">
                        {group.items.map(exp => {
                            order += 1;
                            const total = taskCount(exp);
                            const doneCount = doneOf(exp);
                            const finished = doneCount === total;
                            return (
                                <button key={exp.id} type="button" className={`lab-card${finished ? ' is-finished' : ''}`} onClick={() => setCurrentId(exp.id)}>
                                    <span className="lab-card-icon">{exp.icon}</span>
                                    <span className="lab-card-main">
                                        <span className="lab-card-title">
                                            <span className="lab-card-no">{order}</span>
                                            {exp.title}
                                            {finished && <span className="lab-card-done"><CheckOutlined /> 已完成</span>}
                                        </span>
                                        <span className="lab-card-desc">{exp.desc}</span>
                                        <span className="lab-card-progress">
                                            <span className="lab-card-bar"><i style={{ width: `${(doneCount / total) * 100}%` }} /></span>
                                            <span>{doneCount}/{total}</span>
                                        </span>
                                    </span>
                                    <RightOutlined className="lab-card-arrow" />
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}
        </div>
    );
};

export default NetworkLab;
