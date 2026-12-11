import React, { useCallback, useEffect, useState } from 'react';
import { Card, Col, Empty, Progress, Row, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { helpAPI } from '../../services/api';
import { compareClasses, formatClassName } from '../../utils/className';

const { Text } = Typography;

/** 教师端“掌握情况”：考试系统评分点，按试卷看全班哪些点没掌握、谁没掌握 */
const HelpMastery = () => {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState(null);
  const [paper, setPaper] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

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

  const load = useCallback(async () => {
    if (!classId) return;
    setLoading(true);
    try {
      const result = await helpAPI.mastery(classId, paper);
      setData(result);
      if (result.paper !== paper) setPaper(result.paper);
    } catch (error) {
      message.error(error.response?.data?.message || '获取掌握情况失败');
    } finally {
      setLoading(false);
    }
  }, [classId, paper]);
  useEffect(() => { load(); }, [load]);

  const total = data?.points?.length || 0;
  const columns = [
    { title: '座位', dataIndex: 'seat', width: 70, sorter: (a, b) => String(a.seat).localeCompare(String(b.seat)) },
    { title: '姓名', dataIndex: 'name', width: 90 },
    {
      title: '已掌握',
      key: 'passed',
      width: 120,
      sorter: (a, b) => a.passed.length - b.passed.length,
      render: (_, s) => (s.passed.length || s.lost.length
        ? <Tooltip title={s.passed.join('、')}>{s.passed.length} / {total}</Tooltip>
        : <Text type="secondary">未评分</Text>)
    },
    {
      title: '未掌握',
      key: 'lost',
      sorter: (a, b) => a.lost.length - b.lost.length,
      render: (_, s) => s.lost.map(p => <Tag key={p} color="orange" style={{ marginBottom: 4 }}>{p}</Tag>)
    },
    {
      title: '求助',
      key: 'asked',
      width: 200,
      render: (_, s) => s.asked.map(a => <Tag key={a.tag} style={{ marginBottom: 4 }}>{a.tag}{a.count > 1 ? ` ×${a.count}` : ''}</Tag>)
    }
  ];

  return (
    <Card
      title="掌握情况"
      extra={(
        <Space wrap>
          <Select
            style={{ width: 160 }}
            value={classId}
            onChange={v => { setClassId(v); setPaper(''); }}
            options={classes.map(c => ({ value: c._id, label: formatClassName(c) }))}
            placeholder="选择班级"
          />
          <Select
            style={{ width: 220 }}
            value={paper || undefined}
            onChange={setPaper}
            options={(data?.papers || []).map(p => ({ value: p, label: p }))}
            placeholder="选择试卷"
            disabled={!data?.papers?.length}
          />
        </Space>
      )}
      loading={loading && !data}
    >
      {!data?.paper ? <Empty description="还没有考试系统评分记录" /> : (
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={8}>
            <Card size="small" title={<Tooltip title="评过分的学生中得过分的比例，低的在前">评分点通过率</Tooltip>}>
              {data.points.map(p => (
                <div key={p.point} style={{ marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                    <Text ellipsis style={{ maxWidth: '75%' }}>{p.point}</Text>
                    <Text type="secondary">{p.passed}/{p.tried}</Text>
                  </div>
                  <Progress percent={p.rate} size="small" strokeColor={p.rate < 60 ? '#fa8c16' : '#1677ff'} />
                </div>
              ))}
            </Card>
          </Col>
          <Col xs={24} xl={16}>
            <Table
              size="small"
              rowKey="id"
              columns={columns}
              dataSource={data.students}
              pagination={false}
              scroll={{ y: 560 }}
            />
          </Col>
        </Row>
      )}
    </Card>
  );
};

export default HelpMastery;
