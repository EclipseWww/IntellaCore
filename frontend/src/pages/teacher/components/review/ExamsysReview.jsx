import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Empty, Spin, Table, Tag, Tooltip, Typography, message } from 'antd';
import { helpAPI } from '../../../../services/api';
import ExamScoreEntryModal from '../../../../components/Classroom/ExamScoreEntryModal';
import { inSelectedClass } from './assignmentReviewUtils';

const { Text } = Typography;

const fmtTime = t => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '-');
const scoreText = b => (b ? `${Math.round(b.score * 10) / 10} / ${Math.round(b.maxScore * 10) / 10}（${b.percent}%）` : '-');

/**
 * ExamsysReview - 考试系统练习的成绩明细，可以为学生补登成绩
 * 已计入：每个计分项的最好得分率、平日成绩分、已发积分；
 * 未计入：在考试系统里交过同一试卷却没有记到本活动的学生及原因；只做过评分预览的学生
 */
const ExamsysReview = ({ lessonId, activityId, selectedClass, onClassOptionsLoaded }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [entry, setEntry] = useState(null); // { studentId, classId }

  useEffect(() => {
    if (!lessonId || !activityId) return undefined;
    let cancelled = false;
    if (!reloadKey) setLoading(true);
    helpAPI.examReview(lessonId, activityId)
      .then(res => {
        if (cancelled) return;
        if (!res?.success) throw new Error(res?.message || '获取明细失败');
        setData(res);
        if (onClassOptionsLoaded) {
          const all = [...res.recorded, ...res.unrecorded, ...res.previewOnly];
          onClassOptionsLoaded([...new Set(all.map(r => r.student.classLabel).filter(Boolean))].sort());
        }
      })
      .catch(err => { if (!cancelled) message.error(err.response?.data?.message || err.message || '获取明细失败'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [lessonId, activityId, reloadKey]);

  if (loading) return <Spin style={{ display: 'block', margin: '40px auto' }} />;
  if (!data) return <Empty description="暂无数据" />;

  const inClass = r => !selectedClass || r.student.classLabel === selectedClass
    || inSelectedClass(selectedClass, r.student.grade, r.student.className, r.student.id);
  const recorded = data.recorded.filter(inClass);
  const unrecorded = data.unrecorded.filter(inClass);
  const previewOnly = data.previewOnly.filter(inClass);

  const studentCols = [
    { title: '座位', dataIndex: ['student', 'seat'], width: 70 },
    { title: '姓名', dataIndex: ['student', 'name'], width: 100 },
    { title: '班级', dataIndex: ['student', 'classLabel'], width: 120 }
  ];

  const entryCol = text => ({
    key: 'entry',
    width: 70,
    fixed: 'right',
    render: (_, r) => (
      <Button size="small" type="link" onClick={() => setEntry({ studentId: r.student.id, classId: r.classId })}>{text}</Button>
    )
  });

  const recordedCols = [
    ...studentCols,
    { title: '最好成绩', key: 'best', width: 150, render: (_, r) => scoreText(r.best), sorter: (a, b) => a.best.percent - b.best.percent },
    { title: '交卷次数', dataIndex: 'count', width: 80 },
    {
      title: '计分项（最好得分率 → 平日成绩分）',
      key: 'items',
      render: (_, r) => r.items.map(it => (
        <Tag key={it.id} color={it.kind === 'operation' ? 'green' : it.kind === 'typing' ? 'cyan' : 'geekblue'} style={{ marginBottom: 4 }}>
          {it.label} {it.percent}% → {it.daily} 分
        </Tag>
      ))
    },
    { title: '平日成绩', dataIndex: 'daily', width: 80, render: (v, r) => <>{v} 分{r.manual && <Tag color="orange" style={{ marginLeft: 4 }}>补登</Tag>}</> },
    { title: '已发积分', dataIndex: 'points', width: 80 },
    { title: '最近交卷', dataIndex: 'lastAt', width: 160, render: fmtTime },
    entryCol('修改')
  ];

  const missCols = [
    ...studentCols,
    { title: '最好成绩', key: 'best', width: 150, render: (_, r) => scoreText(r.best) },
    { title: '次数', dataIndex: 'count', width: 60 },
    { title: '最近一次', dataIndex: 'lastAt', width: 160, render: fmtTime },
    { title: '原因', dataIndex: 'reason', render: v => <Text type="warning">{v}</Text> },
    entryCol('补登')
  ];

  return (
    <div>
      <Card size="small" style={{ marginBottom: 16 }}>
        <Text strong>考试系统试卷：</Text>{data.activity.paperTitle || data.activity.paperKey || <Text type="danger">未选择试卷</Text>}
        {!data.activity.published && <Tag color="orange" style={{ marginLeft: 8 }}>未发布</Tag>}
        <div style={{ marginTop: 6, color: '#64748b', fontSize: 12 }}>
          只有交卷才计分（评分预览不计）。交卷成绩按以下顺序对应到活动：学生 4 小时内从平台本活动点过“打开考试系统”；
          否则看交卷时本班在平台上正在上的那节课里有没有<Tooltip title="未发布的活动不会被对应">已发布的</Tooltip>、同一试卷的考试系统练习。
          评分记录保留 30 天。
        </div>
      </Card>
      {!data.activity.published && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }}
          message="本活动未发布：学生在平台上看不到“打开考试系统”，交卷成绩也不会记到本活动。" />
      )}
      <Card size="small" title={`已计入（${recorded.length} 人）`} style={{ marginBottom: 16 }}>
        <Table rowKey={r => r.student.id} size="small" columns={recordedCols} dataSource={recorded} pagination={false} scroll={{ x: 1000 }} />
      </Card>
      <Card size="small" title={`交过卷但未计入（${unrecorded.length} 人）`} style={{ marginBottom: 16 }}>
        <Table rowKey={r => r.student.id} size="small" columns={missCols} dataSource={unrecorded} pagination={false}
          locale={{ emptyText: '没有' }} />
      </Card>
      <Card size="small" title={`只做了评分预览（${previewOnly.length} 人）`}>
        <Table rowKey={r => r.student.id} size="small" columns={missCols} dataSource={previewOnly} pagination={false}
          locale={{ emptyText: '没有' }} />
      </Card>
      <ExamScoreEntryModal
        open={!!entry}
        onClose={() => setEntry(null)}
        onSaved={() => setReloadKey(k => k + 1)}
        lessonId={lessonId}
        activityId={activityId}
        studentId={entry?.studentId}
        classId={entry?.classId}
      />
    </div>
  );
};

export default ExamsysReview;
