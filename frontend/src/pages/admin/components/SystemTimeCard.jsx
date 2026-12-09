import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Descriptions, Popconfirm, Space, Tag, message } from 'antd';
import { ClockCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../../../services/api';

// 相差多久：2 分 3 秒、1 小时 5 分、3 天 2 小时
export const formatDuration = (ms) => {
  let s = Math.round(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400); s %= 86400;
  const h = Math.floor(s / 3600); s %= 3600;
  const m = Math.floor(s / 60); s %= 60;
  if (d) return `${d} 天${h ? ` ${h} 小时` : ''}`;
  if (h) return `${h} 小时${m ? ` ${m} 分` : ''}`;
  if (m) return `${m} 分${s ? ` ${s} 秒` : ''}`;
  return `${s} 秒`;
};

// diff = 服务器时间 - 对比的时间；2 秒以内算一致（含网络延迟）
export const describeDiff = (diff) => {
  if (Math.abs(diff) < 2000) return { text: '一致', ok: true };
  return { text: `服务器${diff > 0 ? '快' : '慢'} ${formatDuration(diff)}`, ok: false };
};

// 系统设置：查看服务器时间，与本机、网络时间对比并校对
const SystemTimeCard = () => {
  const [info, setInfo] = useState(null); // { skew：服务器时间 - 本机时间, offsetMs, timeZone }
  const [now, setNow] = useState(Date.now());
  const [network, setNetwork] = useState(null); // { diffMs, server } 或 { error }
  const [busy, setBusy] = useState('');

  const apply = (data, sentAt) => {
    const receivedAt = Date.now();
    setInfo(prev => ({
      skew: data.serverTime + (receivedAt - sentAt) / 2 - receivedAt,
      offsetMs: data.offsetMs,
      timeZone: data.timeZone || prev?.timeZone
    }));
  };

  const load = useCallback(async () => {
    try {
      const sentAt = Date.now();
      const { data } = await api.get('/settings/system-time');
      apply(data, sentAt);
    } catch {
      message.error('读取服务器时间失败');
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const checkNetwork = async () => {
    try {
      setBusy('check');
      const { data } = await api.post('/settings/system-time/network-check');
      setNetwork({ diffMs: -data.diffMs, server: data.server });
    } catch (e) {
      setNetwork({ error: e.response?.data?.message || '对比失败' });
    } finally {
      setBusy('');
    }
  };

  const calibrate = async (source) => {
    try {
      setBusy(source);
      const sentAt = Date.now();
      const { data } = await api.put('/settings/system-time', source === 'reference' ? { source, time: Date.now() } : { source });
      apply(data, sentAt);
      setNetwork(null);
      message.success(source === 'reset' ? '已恢复服务器时钟' : '已校对');
    } catch (e) {
      message.error(e.response?.data?.message || '校对失败');
    } finally {
      setBusy('');
    }
  };

  const local = describeDiff(info?.skew || 0);
  const serverNow = now + (info?.skew || 0);
  const fmt = t => dayjs(t).format('YYYY-MM-DD HH:mm:ss');

  return (
    <Card
      title={<><ClockCircleOutlined /> 系统时间</>}
      extra={<Button type="text" icon={<ReloadOutlined />} onClick={load} />}
    >
      <Descriptions column={1} size="small" labelStyle={{ width: 96 }}>
        <Descriptions.Item label="服务器时间">
          <Space size={8} wrap>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{info ? fmt(serverNow) : '-'}</span>
            {info?.timeZone && <span className="admin-muted">{info.timeZone}</span>}
            {!!info?.offsetMs && (
              <Tag color="green" title="服务器时钟不准，已按校对结果调整">
                已校对 {info.offsetMs > 0 ? '+' : '-'}{formatDuration(info.offsetMs)}
              </Tag>
            )}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="本机时间">
          <Space size={8} wrap>
            <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(now)}</span>
            {info && <Tag color={local.ok ? 'default' : 'orange'}>{local.text}</Tag>}
          </Space>
        </Descriptions.Item>
        <Descriptions.Item label="网络时间">
          {!network ? <span className="admin-muted">未对比</span>
            : network.error ? <span className="admin-muted">{network.error}</span>
              : (
                <Space size={8} wrap>
                  <Tag color={describeDiff(network.diffMs).ok ? 'default' : 'orange'}>{describeDiff(network.diffMs).text}</Tag>
                  <span className="admin-muted">{network.server}</span>
                </Space>
              )}
        </Descriptions.Item>
      </Descriptions>
      <Space wrap style={{ marginTop: 16 }}>
        <Button onClick={checkNetwork} loading={busy === 'check'}>对比网络时间</Button>
        <Popconfirm title="按网络时间校对服务器时间？" onConfirm={() => calibrate('network')}>
          <Button loading={busy === 'network'}>按网络时间校对</Button>
        </Popconfirm>
        <Popconfirm title="按这台电脑的时间校对服务器时间？" description={`本机时间 ${fmt(now)}`} onConfirm={() => calibrate('reference')}>
          <Button loading={busy === 'reference'}>按本机时间校对</Button>
        </Popconfirm>
        {!!info?.offsetMs && (
          <Popconfirm title="取消校对，恢复使用服务器时钟？" onConfirm={() => calibrate('reset')}>
            <Button type="link" loading={busy === 'reset'}>取消校对</Button>
          </Popconfirm>
        )}
      </Space>
    </Card>
  );
};

export default SystemTimeCard;
