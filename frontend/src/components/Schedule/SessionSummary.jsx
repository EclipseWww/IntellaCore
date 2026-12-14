import React, { useEffect, useState } from 'react';
import { Space, Spin, Empty, Progress, Tag, Typography, Tooltip, Collapse, Statistic, Row, Col } from 'antd';
import { scheduleAPI } from '../../services/scheduleAPI';
import { getActivityTypeColor, getActivityTypeShortLabel } from '../../utils/activityTypes';

const { Text } = Typography;

/** 课节小结：出勤、本节课时活动完成情况（截至现在）、举手、积分 */
const SessionSummary = ({ sessionId }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sessionId) return undefined;
    let alive = true;
    setData(null); setError('');
    scheduleAPI.getSessionSummary(sessionId)
      .then(res => { if (alive) setData(res.data); })
      .catch(e => { if (alive) setError(e?.response?.data?.message || '加载失败'); });
    return () => { alive = false; };
  }, [sessionId]);

  if (error) return <Empty description={error} />;
  if (!data) return <Spin />;

  const { attendance: a, lesson, activities, help, points } = data;
  return (
    <Space direction="vertical" style={{ width: '100%' }} size={16}>
      <Row gutter={16}>
        <Col span={6}>
          <Statistic title={a.taken ? '出勤' : <Tooltip title="尚未点名，按全部出勤计">出勤</Tooltip>}
            value={a.present + a.late} suffix={`/ ${a.present + a.late + a.absent + a.leave}`} />
        </Col>
        <Col span={6}><Statistic title="迟到 · 缺勤 · 请假" value={`${a.late} · ${a.absent} · ${a.leave}`} /></Col>
        <Col span={6}><Statistic title="举手" value={help.requests} suffix={<Text type="secondary" style={{ fontSize: 13 }}>解决 {help.solved}</Text>} /></Col>
        <Col span={6}>
          <Statistic title={<Tooltip title="本节课时间内发放的积分，不含购物和众筹">积分</Tooltip>}
            value={points.total} suffix={<Text type="secondary" style={{ fontSize: 13 }}>{points.students} 人</Text>} />
        </Col>
      </Row>

      {help.topSkills.length > 0 && (
        <Space wrap size={4}>
          <Text type="secondary">常问</Text>
          {help.topSkills.map(s => <Tag key={s.skill}>{s.skill} · {s.count}</Tag>)}
        </Space>
      )}

      {!lesson ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未指定课时" /> : (
        <div>
          <Space style={{ marginBottom: 8 }}>
            <Text strong>{lesson.title}</Text>
            <Tooltip title="累计完成情况，含课后补交"><Text type="secondary">截至现在</Text></Tooltip>
          </Space>
          {activities.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有需要完成的活动" /> : (
            <Collapse size="small" items={activities.map(act => ({
              key: act.id,
              collapsible: act.missing.length ? undefined : 'disabled',
              showArrow: act.missing.length > 0,
              label: (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Tag color={getActivityTypeColor(act.type)} style={{ marginInlineEnd: 0 }}>{getActivityTypeShortLabel(act.type)}</Tag>
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{act.title}</span>
                  <Progress style={{ width: 140, margin: 0 }} size="small" showInfo={false}
                    percent={act.total ? Math.round(act.completed / act.total * 100) : 0} />
                  <Text style={{ width: 96, textAlign: 'right' }}>已完成 {act.completed}/{act.total}</Text>
                </div>
              ),
              children: (
                <Space wrap size={[4, 4]} data-testid={`missing-${act.id}`}>
                  {act.missing.map(s => <Tag key={s._id}>{s.seatNumber ? `${s.seatNumber} ` : ''}{s.name}</Tag>)}
                </Space>
              )
            }))} />
          )}
        </div>
      )}
    </Space>
  );
};

export default SessionSummary;
