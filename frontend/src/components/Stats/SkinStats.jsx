import React, { useCallback, useEffect, useState } from 'react';
import { Button, Empty, Select, Spin, Table, Typography } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import api from '../../services/api';
import { SKINS } from '../../theme/skin';
import { findPalette, swatchColors } from '../../theme/palette';
import { findSkin } from '../../theme/skins';
import { SkinSwatch, swatchStyle } from '../shared/SkinPicker';
import './SkinStats.css';

const { Title } = Typography;

const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const skinLabel = value => (value === 'custom' ? '自己设计的' : SKINS.find(s => s.value === value)?.label || value);
const skinIcon = v => <SkinSwatch value={v === 'custom' ? 'new' : v} className="ss-skin-swatch" />;
const paletteLabel = value => (value === 'custom' ? '自定义颜色' : findPalette(value)?.label || (value === 'default' ? '默认' : value));
// 色块：自定义颜色用彩虹色环；“默认”用液态玻璃（默认外观）自带的配色
const paletteDot = value => (value === 'custom'
  ? { background: 'conic-gradient(#e5484d, #f5a524, #46a758, #12a5b5, #3e63dd, #8e4ec6, #e5484d)' }
  : swatchStyle(swatchColors(value, findSkin('liquid-glass'))));

/** 一组横向条形：名称、条、人数和占比（单一主色，鼠标停在一行上显示完整数字） */
const Bars = ({ rows, total, icon, label, unit = '人' }) => {
  const max = Math.max(1, ...rows.map(r => r.count));
  if (!rows.some(r => r.count)) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无数据" />;
  return (
    <ul className="ss-bars">
      {rows.map(r => (
        <li key={r.value} className="ss-bar-row" title={`${label(r.value)}：${r.count} ${unit}${total ? `（${pct(r.count, total)}%）` : ''}`}>
          <span className="ss-bar-label">{icon(r.value)}<span>{label(r.value)}</span></span>
          <span className="ss-bar-track"><span className="ss-bar" style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <span className="ss-bar-value">{r.count}{total ? <em>{pct(r.count, total)}%</em> : null}</span>
        </li>
      ))}
    </ul>
  );
};

/**
 * 界面皮肤统计（教师工作台“积分与游戏”）：在读行政班学生用什么外观、配色，多少人花积分买过配色。
 * 数据来自 GET /settings/ui-skin/stats，可选一个班看。
 */
const SkinStats = () => {
  const [classId, setClassId] = useState(null);
  const [data, setData] = useState(null);
  const [classOptions, setClassOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const { data: result } = await api.get('/settings/ui-skin/stats', { params: classId ? { classId } : {} });
      setData(result);
      if (!classId) setClassOptions(result.classes.map(c => ({ value: c.id, label: c.name })));
    } catch (e) {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => { load(); }, [load]);

  const tiles = data ? [
    { label: '学生', value: data.students },
    { label: '换过外观或配色', value: data.changed, sub: `${pct(data.changed, data.students)}%` },
    { label: '买过配色', value: data.buyers, sub: `${pct(data.buyers, data.students)}%` },
    { label: '解锁自定义皮肤', value: data.customUnlocked, sub: `${pct(data.customUnlocked, data.students)}%` },
    { label: '花掉积分', value: data.spent, sub: `${data.purchases} 次配色` },
  ] : [];

  const columns = [
    { title: '班级', dataIndex: 'name', key: 'name' },
    { title: '学生', dataIndex: 'students', key: 'students', align: 'right', sorter: (a, b) => a.students - b.students },
    { title: '换过外观或配色', dataIndex: 'changed', key: 'changed', align: 'right', sorter: (a, b) => a.changed - b.changed, render: (v, r) => `${v}（${pct(v, r.students)}%）` },
    { title: '买过配色', dataIndex: 'buyers', key: 'buyers', align: 'right', sorter: (a, b) => a.buyers - b.buyers, render: (v, r) => `${v}（${pct(v, r.students)}%）` },
    { title: '解锁自定义', dataIndex: 'customUnlocked', key: 'customUnlocked', align: 'right', sorter: (a, b) => a.customUnlocked - b.customUnlocked },
    { title: '购买次数', dataIndex: 'purchases', key: 'purchases', align: 'right', sorter: (a, b) => a.purchases - b.purchases },
    { title: '花掉积分', dataIndex: 'spent', key: 'spent', align: 'right', sorter: (a, b) => a.spent - b.spent },
  ];

  return (
    <div className="skin-stats">
      <div className="ss-head">
        <Title level={3} className="ss-title">界面皮肤统计</Title>
        <Select
          className="ss-class"
          allowClear
          placeholder="全部班级"
          options={classOptions}
          value={classId}
          onChange={v => setClassId(v || null)}
          showSearch
          optionFilterProp="label"
        />
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>刷新</Button>
      </div>

      {failed && !data && <Empty description="加载失败" />}
      {data && (
        <Spin spinning={loading}>
          <div className="ss-tiles">
            {tiles.map(t => (
              <div key={t.label} className="ss-tile">
                <div className="ss-tile-label">{t.label}</div>
                <div className="ss-tile-value">{t.value}{t.sub && <span>{t.sub}</span>}</div>
              </div>
            ))}
          </div>

          <div className="ss-grid">
            <section className="ss-panel">
              <h4>正在用的外观</h4>
              <Bars rows={data.skins} total={data.students} label={skinLabel} icon={skinIcon} />
            </section>
            <section className="ss-panel">
              <h4>正在用的配色</h4>
              <Bars rows={data.palettes} total={data.students} label={paletteLabel} icon={v => <i className="ss-dot" style={paletteDot(v)} />} />
            </section>
            <section className="ss-panel">
              <h4>买得最多的配色</h4>
              <Bars rows={data.bought} label={paletteLabel} unit="次" icon={v => <i className="ss-dot" style={paletteDot(v)} />} />
            </section>
          </div>

          {!classId && (
            <section className="ss-panel ss-table">
              <h4>各班情况</h4>
              <Table rowKey="id" size="small" columns={columns} dataSource={data.classes} pagination={false} />
            </section>
          )}
        </Spin>
      )}
      {!data && loading && <div className="ss-loading"><Spin /></div>}
    </div>
  );
};

export default SkinStats;
