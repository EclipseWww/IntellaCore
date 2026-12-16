import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Col, Empty, Row, Segmented, Select, Space, Statistic, Table, Tag, Tooltip, Typography, message } from 'antd';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { helpAPI } from '../../services/api';
import { compareClasses, formatClassName } from '../../utils/className';
import { HelpRecordsDrawer } from './HelpTimeline';
import { skinColor, useSkinState } from '../../theme/skin';

const { Text } = Typography;

export const RANGES = [
  { label: '今天', value: 1 },
  { label: '7 天', value: 7 },
  { label: '30 天', value: 30 },
  { label: '本学期', value: 120 }
];

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);
const secText = s => {
  if (s == null) return '-';
  if (s < 60) return `${s} 秒`;
  return `${Math.floor(s / 60)} 分 ${s % 60} 秒`;
};

function Tile({ title, value, suffix, tip }) {
  const label = tip ? <Tooltip title={tip}><span style={{ borderBottom: '1px dashed #bfbfbf' }}>{title}</span></Tooltip> : title;
  return (
    <Card size="small">
      <Statistic title={label} value={value ?? '-'} suffix={value == null ? null : suffix} />
    </Card>
  );
}

function ChartCard({ title, data, x, y, height = 220 }) {
  const bar = skinColor(useSkinState(), '--c-primary', '#1677ff'); // 柱子用配色的主色（SVG 属性里不能用 CSS 变量）
  return (
    <Card size="small" title={title}>
      {data.length ? (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="#f0f0f0" />
            <XAxis dataKey={x} tickLine={false} axisLine={{ stroke: '#d9d9d9' }} tick={{ fontSize: 12, fill: '#595959' }} />
            <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#8c8c8c' }} />
            <ChartTooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} formatter={value => [value, y.label]} />
            <Bar dataKey={y.key} fill={bar} radius={[4, 4, 0, 0]} maxBarSize={36} />
          </BarChart>
        </ResponsiveContainer>
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
    </Card>
  );
}

/** 任教的班级（默认选正在上课的班） */
export function useHelpClasses() {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(null);
  useEffect(() => {
    helpAPI.settingsList()
      .then(result => {
        const list = [...(result?.classes || [])].sort(compareClasses);
        setClasses(list);
        const live = list.find(c => c.isInClass);
        setClassId((live || list[0])?._id || null);
      })
      .catch(() => setClasses([]));
  }, []);
  return { classes, classId, setClassId };
}

/** 班级、时间段选择（统计、座位图共用） */
export function ClassRangePicker({ classes, classId, onClass, days, onDays }) {
  return (
    <Space wrap>
      <Select
        style={{ width: 160 }}
        value={classId}
        onChange={onClass}
        options={classes.map(c => ({ value: c._id, label: formatClassName(c) }))}
        placeholder="选择班级"
      />
      <Segmented options={RANGES} value={days} onChange={onDays} />
    </Space>
  );
}

/** 教师端“举手 → 统计”：按班级和时间段查看举手、派单、积分情况，用来调整举手参数 */
const HelpStats = () => {
  const { classes, classId, setClassId } = useHelpClasses();
  const [days, setDays] = useState(7);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState(null); // 打开的求助记录：{ student }（student 为空时全班）

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      setData(await helpAPI.stats(classId, days));
    } catch (error) {
      message.error(error.response?.data?.message || '获取举手统计失败');
    } finally {
      setLoading(false);
    }
  }, [classId, days]);
  useEffect(() => { load(); }, [load]);

  const s = data?.summary;
  const daily = useMemo(() => (data?.daily || []).map(d => ({ ...d, label: d.day.slice(5) })), [data]);

  const columns = [
    { title: '座位', dataIndex: 'seat', width: 70, sorter: (a, b) => String(a.seat).localeCompare(String(b.seat)) },
    { title: '姓名', dataIndex: 'name', width: 90 },
    { title: '举手', dataIndex: 'raised', width: 80, sorter: (a, b) => a.raised - b.raised },
    {
      title: <Tooltip title="超过每节课举手次数，只派给老师"><span style={{ borderBottom: '1px dashed #bfbfbf' }}>超次数</span></Tooltip>,
      dataIndex: 'overLimit', width: 90, sorter: (a, b) => a.overLimit - b.overLimit
    },
    { title: '帮助同学', dataIndex: 'helped', width: 100, sorter: (a, b) => a.helped - b.helped },
    { title: '获得积分', dataIndex: 'points', width: 100, sorter: (a, b) => a.points - b.points, defaultSortOrder: 'descend' },
    { title: '暂不接单', dataIndex: 'declined', width: 100, sorter: (a, b) => a.declined - b.declined },
    { title: '超时未接', dataIndex: 'timeout', width: 100, sorter: (a, b) => a.timeout - b.timeout },
    {
      title: '记录', key: 'records', width: 70,
      render: (_, s) => <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setRecords({ student: s })}>查看</Button>
    }
  ];

  return (
    <Card
      extra={<ClassRangePicker classes={classes} classId={classId} onClass={setClassId} days={days} onDays={setDays} />}
      loading={loading && !data}
    >
      {!s ? <Empty /> : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Row gutter={[12, 12]}>
            <Col xs={12} md={6} xl={3}><Tile title="举手" value={s.total} suffix="次" /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="同学解决" value={pct(s.byPeer, s.total)} suffix="%" tip={`${s.byPeer} 次`} /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="老师辅导" value={pct(s.byTeacher, s.total)} suffix="%" tip={`${s.byTeacher} 次`} /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="派单接受率" value={pct(s.accepted, s.offers)} suffix="%" tip={`派单 ${s.offers} 次：接单 ${s.accepted}，暂不接单 ${s.declined}，超时 ${s.timeout}`} /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="等待中位数" value={secText(s.waitMedianSec)} tip="从举手到同学接单或老师点“接手辅导”" /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="协助中位数" value={secText(s.helpMedianSec)} tip="从同学接单到结束" /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="发放积分" value={s.awarded} tip={`发放 ${s.awardedCount} 次，作废 ${s.voidCount} 次，撤销 ${s.revokedCount} 次，待发放 ${s.pendingCount} 次`} /></Col>
            <Col xs={12} md={6} xl={3}><Tile title="超次数" value={s.overLimit} suffix="次" tip={`当前每节课 ${data.settings?.maxRequests || '不限'} 次`} /></Col>
          </Row>

          <Row gutter={[12, 12]}>
            <Col xs={24} lg={12}>
              <ChartCard title="每天举手次数" data={daily} x="label" y={{ key: 'count', label: '举手' }} />
            </Col>
            <Col xs={24} lg={12}>
              <ChartCard title={`获得积分分布（${data.students.length} 人）`} data={data.points} x="label" y={{ key: 'count', label: '人数' }} />
            </Col>
          </Row>

          {(data.tags.length > 0 || data.voidReasons.length > 0) && (
            <Row gutter={[12, 12]}>
              <Col xs={24} lg={12}>
                <Card size="small" title="常见问题">
                  {data.tags.length ? data.tags.map(t => <Tag key={t.tag} style={{ marginBottom: 6 }}>{t.tag} · {t.count}</Tag>) : <Text type="secondary">无</Text>}
                </Card>
              </Col>
              <Col xs={24} lg={12}>
                <Card size="small" title="积分作废原因">
                  {data.voidReasons.length ? data.voidReasons.map(v => <Tag key={v.reason} style={{ marginBottom: 6 }}>{v.reason} · {v.count}</Tag>) : <Text type="secondary">无</Text>}
                </Card>
              </Col>
            </Row>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="small" onClick={() => setRecords({ student: null })}>全部求助记录</Button>
          </div>
          <Table
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={data.students}
            pagination={{ pageSize: 50, hideOnSinglePage: true }}
            scroll={{ x: 'max-content' }}
          />
        </Space>
      )}
      <HelpRecordsDrawer classId={classId} days={days} student={records?.student || null} open={!!records} onClose={() => setRecords(null)} />
    </Card>
  );
};

export default HelpStats;
