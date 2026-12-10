import React, { useState, useEffect, useMemo } from 'react';
import { Table, Button, Spin, Empty, Tooltip, message } from 'antd';
import { DownloadOutlined, RightOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { learningStatsAPI } from '../../services/api';
import { CATEGORIES, gradeTone } from './StudentDailyScore';
import './StudentDailyScore.css';
import './ClassDailyScores.css';

const GRADES = ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F'];
const GRADE_COLORS = {
  'A+': '#389e0d', A: '#73d13d', 'B+': '#4096ff', B: '#91caff',
  'C+': '#faad14', C: '#ffd666', D: '#ff9c6e', F: '#ff4d4f'
};

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

const downloadCSV = (rows, filename) => {
  const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// 班级学习统计：平日成绩（各项得分）和学习表现（打字速度等）合在一张表里，点学生看详情
const ClassDailyScoresComponent = ({ classId, className = '', semester, onViewStudent }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [dailyScores, setDailyScores] = useState(null);
  const [learning, setLearning] = useState({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!classId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(false);
    setEmpty(false);
    Promise.all([
      learningStatsAPI.getClassDailyScores(classId, { semester }),
      learningStatsAPI.getClassLearningStats(classId, { semester }).catch(() => null)
    ])
      .then(([scores, stats]) => {
        if (cancelled) return;
        if (!scores?.success) { setError(true); return; }
        setDailyScores(scores.data);
        const map = {};
        (stats?.data || []).forEach(s => { map[s.student.id] = s; });
        setLearning(map);
      })
      .catch(err => {
        if (cancelled) return;
        if (err?.response?.status === 404) setEmpty(true);
        else setError(true);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [classId, semester, reloadKey]);

  const rows = useMemo(() => (dailyScores?.studentsScores || []).map(s => ({
    ...s,
    learning: learning[s.student.id]
  })), [dailyScores, learning]);

  // 只显示班里有人得过分的类别
  const shownCategories = useMemo(
    () => CATEGORIES.filter(c => rows.some(r => (r[c.key]?.count || 0) > 0 || (r[c.key]?.score || 0) > 0)),
    [rows]
  );

  const exportCSV = () => {
    if (!rows.length) {
      message.error('没有可导出的成绩');
      return;
    }
    const header = ['排名', '学号', '姓名', '平日成绩', '等级',
      ...shownCategories.flatMap(c => [`${c.name}得分`, `${c.name}项数`]),
      '打字次数', '打字平均速度', '打字准确率'];
    const body = rows.map(r => [
      r.rank, r.student.username, r.student.name, round1(r.dailyScore), r.grade || '',
      ...shownCategories.flatMap(c => [round1(r[c.key]?.score), r[c.key]?.count || 0]),
      r.learning?.typing.totalRecords || 0, r.learning?.typing.averageSpeed || 0, r.learning?.typing.averageAccuracy || 0
    ]);
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    downloadCSV([header, ...body], `${className || '班级'}平日成绩_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.csv`);
  };

  if (loading && !dailyScores) return <div className="daily-score"><div className="ds-state"><Spin /></div></div>;
  if (empty) return <div className="daily-score"><div className="ds-state"><Empty description="班级还没有学生" /></div></div>;
  if (error || !dailyScores) {
    return (
      <div className="daily-score">
        <div className="ds-state">
          <Empty description="成绩加载失败">
            <Button onClick={() => setReloadKey(k => k + 1)}>重试</Button>
          </Empty>
        </div>
      </div>
    );
  }

  const stats = dailyScores.classStats || {};
  const total = stats.totalStudents || rows.length;
  const gradeCounts = GRADES.map(g => ({ grade: g, count: stats.grades?.[g] || 0 })).filter(g => g.count > 0);
  const typingRows = rows.filter(r => r.learning?.typing.totalRecords > 0);
  const avgSpeed = typingRows.length
    ? Math.round(typingRows.reduce((s, r) => s + r.learning.typing.averageSpeed, 0) / typingRows.length)
    : null;

  const columns = [
    {
      title: '排名',
      dataIndex: 'rank',
      width: 64,
      fixed: 'left',
      render: rank => <span className={`cs-rank${rank <= 3 ? ' is-top' : ''}`}>{rank}</span>
    },
    {
      title: '学生',
      key: 'name',
      width: 140,
      fixed: 'left',
      sorter: (a, b) => a.student.name.localeCompare(b.student.name, 'zh-CN'),
      render: (_, r) => (
        <div className="cs-name">
          <div>{r.student.name}</div>
          <div className="ds-muted">{r.student.username}</div>
        </div>
      )
    },
    {
      title: '平日成绩',
      dataIndex: 'dailyScore',
      width: 130,
      defaultSortOrder: 'descend',
      sortDirections: ['descend', 'ascend'],
      sorter: (a, b) => a.dailyScore - b.dailyScore,
      render: (score, r) => (
        <span className="cs-total">
          <b>{round1(score)}</b>
          {r.grade && <span className={`ds-grade is-${gradeTone(r.grade)}`}>{r.grade}</span>}
        </span>
      )
    },
    ...shownCategories.map(c => ({
      title: <Tooltip title={c.rule}><span className="cs-cat"><i style={{ background: c.color }} />{c.name}</span></Tooltip>,
      key: c.key,
      width: 96,
      align: 'right',
      sorter: (a, b) => (a[c.key]?.score || 0) - (b[c.key]?.score || 0),
      render: (_, r) => {
        const count = r[c.key]?.count || 0;
        if (!count && !r[c.key]?.score) return <span className="cs-none">-</span>;
        return (
          <span className="cs-num">
            {round1(r[c.key]?.score)}
            <span className="ds-muted"> / {count} 项</span>
          </span>
        );
      }
    })),
    {
      title: (
        <Tooltip title="本学期全部打字练习（含自由练习）的平均速度">
          <span>打字速度 <QuestionCircleOutlined className="ds-help" /></span>
        </Tooltip>
      ),
      key: 'typingSpeed',
      width: 120,
      align: 'right',
      sorter: (a, b) => (a.learning?.typing.averageSpeed || 0) - (b.learning?.typing.averageSpeed || 0),
      render: (_, r) => {
        const t = r.learning?.typing;
        if (!t?.totalRecords) return <span className="cs-none">-</span>;
        return (
          <Tooltip title={`练习 ${t.totalRecords} 次 · 准确率 ${t.averageAccuracy}% · 达标 ${t.totalPassedCount} 次`}>
            <span className="cs-num">{t.averageSpeed}<span className="ds-muted"> 字/分</span></span>
          </Tooltip>
        );
      }
    },
    {
      key: 'go',
      width: 40,
      fixed: 'right',
      render: () => <RightOutlined className="cs-go" />
    }
  ];

  return (
    <div className="daily-score class-scores">
      <div className={`cs-summary${loading ? ' is-loading' : ''}`}>
        <div className="cs-metric">
          <div className="ds-label">
            班级平均
            <Tooltip title="平日成绩为各项得分之和，每个活动只取最高分">
              <QuestionCircleOutlined className="ds-help" />
            </Tooltip>
          </div>
          <div className="cs-metric-value">{round1(stats.avgScore)}<span className="ds-muted"> 分</span></div>
          <div className="ds-muted">标准差 {round1(stats.stdDev)}</div>
        </div>
        <div className="cs-metric">
          <div className="ds-label">
            合格
            <Tooltip title="等级 C 及以上为合格">
              <QuestionCircleOutlined className="ds-help" />
            </Tooltip>
          </div>
          <div className="cs-metric-value">{stats.passingCount ?? 0}<span className="ds-muted"> / {total} 人</span></div>
          <div className="ds-muted">{total - (stats.passingCount ?? 0)} 人不合格</div>
        </div>
        <div className="cs-metric">
          <div className="ds-label">打字平均速度</div>
          <div className="cs-metric-value">{avgSpeed ?? '-'}{avgSpeed !== null && <span className="ds-muted"> 字/分</span>}</div>
          <div className="ds-muted">{typingRows.length} 人有练习</div>
        </div>
        <div className="cs-metric cs-grades">
          <div className="ds-label">
            等级分布
            <Tooltip title="按全班成绩的平均分和标准差评定">
              <QuestionCircleOutlined className="ds-help" />
            </Tooltip>
          </div>
          <div className="ds-stack" aria-hidden="true">
            {gradeCounts.map(g => (
              <i key={g.grade} style={{ width: `${(g.count / total) * 100}%`, background: GRADE_COLORS[g.grade] }} />
            ))}
          </div>
          <div className="cs-grade-legend">
            {gradeCounts.map(g => (
              <span key={g.grade}><i style={{ background: GRADE_COLORS[g.grade] }} />{g.grade} {g.count}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="ds-items cs-table">
        <div className="ds-items-head">
          <span className="ds-items-title">学生成绩</span>
          <Button size="small" icon={<DownloadOutlined />} onClick={exportCSV} disabled={!rows.length}>导出</Button>
        </div>
        <Table
          columns={columns}
          dataSource={rows}
          rowKey={r => r.student.id}
          loading={loading}
          size="middle"
          pagination={rows.length > 50 ? { pageSize: 50, showSizeChanger: false } : false}
          scroll={{ x: 'max-content' }}
          onRow={r => ({ onClick: () => onViewStudent && onViewStudent(r.student.id), className: 'cs-row' })}
        />
      </div>
    </div>
  );
};

export default ClassDailyScoresComponent;
