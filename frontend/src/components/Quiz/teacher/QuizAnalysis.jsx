import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Table, Row, Col, Select, Empty, Spin, Tabs, Tag, Button, Space, Modal, message, Tooltip, Segmented, Input } from 'antd';
import { DownloadOutlined, ReloadOutlined, CheckCircleFilled, EyeOutlined, DeleteOutlined, SearchOutlined } from '@ant-design/icons';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTooltip, ResponsiveContainer, Cell
} from 'recharts';
import ReactMarkdown from 'react-markdown';
import { quizAPI, classAPI } from '../../../services/api';
import QuizResult from '../../Quiz/student/QuizResult';
import usePageTitle from '../../../hooks/usePageTitle';
import { formatClassName, classGroupKey, classGroupLabel, compareClassGroupKeys, compareClasses } from '../../../utils/className';
import './QuizAnalysis.css';

// 正确率分档：与学生端答题记录一致
const TIER_COLORS = { good: '#52c41a', mid: '#faad14', low: '#ff7875' };
export const accuracyTier = (pct) => (pct >= 80 ? 'good' : pct >= 60 ? 'mid' : 'low');

const STATUS = {
  DRAFT: { text: '草稿', color: 'default' },
  PUBLISHED: { text: '已发布', color: 'processing' },
  IN_PROGRESS: { text: '进行中', color: 'success' },
  ENDED: { text: '已结束', color: 'default' }
};

const TOOLTIP_STYLE = { borderRadius: 8, border: '1px solid #f0f0f0', boxShadow: '0 4px 12px rgba(0,0,0,.08)' };
const AXIS_TICK = { fontSize: 12, fill: '#8c8c8c' };

/** optionDistribution 的值转整数计数（兼容旧数据） */
const safeCount = (value) => {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num) : 0;
};

/** 旧数据里可能是百分比字符串（如 "48.72"），按作答人次反算 */
const normalizeOptionDistribution = (dist, totalAttempts) => {
  if (!dist || typeof dist !== 'object') return {};
  const keys = Object.keys(dist);
  const isPercentage = keys.some(k => typeof dist[k] === 'string' && dist[k].includes('.'));
  const normalized = {};
  keys.forEach(k => {
    if (isPercentage && totalAttempts > 0) {
      const pct = parseFloat(dist[k]);
      normalized[k] = Number.isFinite(pct) ? Math.round((pct / 100) * totalAttempts) : 0;
    } else {
      normalized[k] = safeCount(dist[k]);
    }
  });
  return normalized;
};

/** 用时（秒）显示为“3分20秒” */
export const formatDuration = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '-';
  const s = Math.round(seconds);
  if (s < 60) return `${s}秒`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m}分${rest}秒` : `${m}分`;
};

const durationSeconds = (s) => (new Date(s.submitTime) - new Date(s.startTime)) / 1000;

const formatTime = (time) => {
  const d = new Date(time);
  if (Number.isNaN(d.getTime())) return '-';
  const pad = n => String(n).padStart(2, '0');
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${sameYear ? '' : `${d.getFullYear()}-`}${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 读取当前皮肤主色，图表 SVG 属性里不能直接用 CSS 变量 */
const readAccent = () => {
  try {
    const v = window.getComputedStyle(document.documentElement).getPropertyValue('--lg-accent').trim();
    return v || '#1677ff';
  } catch (e) {
    return '#1677ff';
  }
};

const Markdown = ({ children }) => (
  <ReactMarkdown components={{ p: ({ children: c }) => <p>{c}</p> }}>{children || ''}</ReactMarkdown>
);

const Metric = ({ label, value, unit, sub }) => (
  <div className="qa-metric">
    <div className="qa-metric-label">{label}</div>
    <div className="qa-metric-value">
      {value}
      {unit && <span className="qa-metric-unit">{unit}</span>}
    </div>
    {sub && <div className="qa-metric-sub">{sub}</div>}
  </div>
);

const ChartBlock = ({ title, children }) => (
  <div className="qa-block">
    <div className="qa-block-title">{title}</div>
    {children}
  </div>
);

const OptionRow = ({ option, index, count, percentage, isSurvey }) => {
  const correct = !isSurvey && option.isCorrect;
  return (
    <div className={`qa-option${correct ? ' is-correct' : ''}`}>
      <span className="qa-option-letter">{String.fromCharCode(65 + index)}</span>
      <div className="qa-option-text"><Markdown>{option.content}</Markdown></div>
      {correct && <CheckCircleFilled className="qa-option-check" />}
      <div className="qa-option-stat">
        <div className="qa-option-bar"><i style={{ width: `${percentage}%` }} /></div>
        <span className="qa-option-num">{count} 人次 · {percentage}%</span>
      </div>
    </div>
  );
};

/** 量表题：单个量表或矩阵量表的评分分布 */
const ScaleDistribution = ({ detail, distribution }) => {
  const level = detail.scaleLevel || 5;
  const levels = Array.from({ length: level }, (_, i) => i + 1);
  const isMatrix = (detail.matrixRows && detail.matrixRows.length > 0)
    || Object.keys(distribution).some(k => k.startsWith('matrix_'));

  const renderLevels = (keyOf, labels) => {
    const counts = levels.map(v => safeCount(distribution[keyOf(v)]));
    const total = counts.reduce((a, b) => a + b, 0);
    const avg = total > 0 ? (levels.reduce((sum, v, i) => sum + v * counts[i], 0) / total).toFixed(2) : '-';
    return { avg, cells: levels.map((v, i) => {
      const pct = total > 0 ? Math.round((counts[i] / total) * 100) : 0;
      return (
        <div className="qa-scale-cell" key={v}>
          <div className="qa-scale-label">{(labels && labels[i]) || `${v}分`}</div>
          <div className="qa-option-bar"><i style={{ width: `${pct}%` }} /></div>
          <div className="qa-scale-num">{counts[i]} 人次 · {pct}%</div>
        </div>
      );
    }) };
  };

  if (isMatrix) {
    let rows = detail.matrixRows || [];
    if (rows.length === 0) {
      const ids = [...new Set(Object.keys(distribution).filter(k => k.startsWith('matrix_')).map(k => k.split('_')[1]))];
      rows = ids.map(id => ({ id, content: id }));
    }
    return rows.map((row, idx) => {
      const rowId = row.id || idx;
      const { avg, cells } = renderLevels(v => `matrix_${rowId}_${v}`);
      return (
        <div key={rowId} className="qa-scale-row">
          <div className="qa-scale-head"><span>{row.content}</span><span className="qa-scale-avg">平均 {avg}</span></div>
          <div className="qa-scale-grid">{cells}</div>
        </div>
      );
    });
  }

  if (!Object.keys(distribution).some(k => k.startsWith('scale_'))) {
    return <div className="qa-muted">暂无评分数据</div>;
  }
  const { avg, cells } = renderLevels(v => `scale_${v}`, detail.scaleLabels);
  return (
    <div className="qa-scale-row">
      <div className="qa-scale-head"><span>评分分布</span><span className="qa-scale-avg">平均 {avg}</span></div>
      <div className="qa-scale-grid">{cells}</div>
    </div>
  );
};

const QuizAnalysis = () => {
  usePageTitle('测验分析');

  const [quizzes, setQuizzes] = useState([]);
  const [quizzesLoading, setQuizzesLoading] = useState(true);
  const [quizzesError, setQuizzesError] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [classes, setClasses] = useState({});
  const [selectedClass, setSelectedClass] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [questionSort, setQuestionSort] = useState('order');
  const [keyword, setKeyword] = useState('');

  const [detailVisible, setDetailVisible] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailSubmission, setDetailSubmission] = useState(null);
  const [detailQuiz, setDetailQuiz] = useState(null);

  const requestRef = useRef(0);

  const fetchQuizzes = useCallback(async () => {
    setQuizzesLoading(true);
    try {
      const response = await quizAPI.quizzes.getList();
      setQuizzes(Array.isArray(response?.data) ? response.data : []);
      setQuizzesError(false);
    } catch (e) {
      setQuizzesError(true);
    } finally {
      setQuizzesLoading(false);
    }
  }, []);

  // 快速切换测验/班级时只采用最后一次请求的结果
  const fetchAnalytics = useCallback(async (quizId, classId, refresh) => {
    const id = ++requestRef.current;
    setLoading(true);
    setError(false);
    try {
      const response = await quizAPI.analytics.getQuizAnalytics(quizId, classId, refresh);
      if (id !== requestRef.current) return;
      setAnalyticsData(response?.data || null);
    } catch (e) {
      if (id !== requestRef.current) return;
      setError(true);
      setAnalyticsData(null);
    } finally {
      if (id === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => { fetchQuizzes(); }, [fetchQuizzes]);

  useEffect(() => {
    (async () => {
      try {
        const response = await classAPI.getTeacherClasses();
        const list = Array.isArray(response?.data) ? response.data.filter(c => c.status !== 'archived') : [];
        const grouped = list.reduce((acc, cls) => {
          const key = classGroupKey(cls);
          (acc[key] = acc[key] || []).push(cls);
          return acc;
        }, {});
        const sorted = {};
        Object.keys(grouped).sort(compareClassGroupKeys).forEach(k => { sorted[k] = grouped[k].sort(compareClasses); });
        setClasses(sorted);
      } catch (e) {
        setClasses({});
      }
    })();
  }, []);

  useEffect(() => {
    if (selectedQuiz) {
      fetchAnalytics(selectedQuiz, selectedClass);
    } else {
      requestRef.current++;
      setAnalyticsData(null);
      setError(false);
      setLoading(false);
    }
  }, [selectedQuiz, selectedClass, fetchAnalytics]);

  const quizObj = useMemo(() => quizzes.find(q => q._id === selectedQuiz) || null, [quizzes, selectedQuiz]);
  const isSurvey = Boolean(quizObj?.isScaleTest || analyticsData?.analytics?.isScaleTest);
  const submissions = useMemo(() => analyticsData?.submissions || [], [analyticsData]);
  const hasData = submissions.length > 0 && !!analyticsData?.analytics;

  const getClassName = (classId) => {
    for (const group of Object.values(classes)) {
      const cls = group.find(c => c._id === classId);
      if (cls) return formatClassName(cls);
    }
    return '';
  };

  // 概览指标：人数按学生去重，人次为提交次数
  const summary = useMemo(() => {
    if (!submissions.length) return null;
    const scores = submissions.map(s => Number(s.score) || 0);
    const durations = submissions.map(durationSeconds).filter(Number.isFinite);
    const students = analyticsData?.studentCount
      ?? new Set(submissions.map(s => String(s.student?.id ?? s.id))).size;
    return {
      students,
      attempts: submissions.length,
      avg: scores.reduce((a, b) => a + b, 0) / scores.length,
      max: Math.max(...scores),
      min: Math.min(...scores),
      avgDuration: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : NaN
    };
  }, [submissions, analyticsData]);

  // 题目列表（保留原题号，排序只改变显示顺序）
  const questions = useMemo(() => {
    const list = analyticsData?.analytics?.questionAnalytics || [];
    const details = analyticsData?.questionDetails || {};
    return list
      .filter(q => q && q.questionId && details[q.questionId])
      .map((q, index) => {
        const detail = details[q.questionId];
        const totalAttempts = typeof q.totalAttempts === 'number' ? q.totalAttempts : 0;
        const correctAttempts = typeof q.correctAttempts === 'number' ? q.correctAttempts : 0;
        const gradable = !isSurvey && detail.type !== 'PSYCHOLOGICAL_SCALE' && detail.type !== 'UNKNOWN';
        return {
          no: index + 1,
          id: q.questionId,
          detail,
          totalAttempts,
          correctAttempts,
          gradable,
          accuracy: totalAttempts > 0 ? Math.round((correctAttempts / totalAttempts) * 100) : 0,
          distribution: normalizeOptionDistribution(q.optionDistribution || {}, totalAttempts)
        };
      });
  }, [analyticsData, isSurvey]);

  const sortedQuestions = useMemo(() => {
    if (questionSort === 'order') return questions;
    const dir = questionSort === 'asc' ? 1 : -1;
    // 不判对错的题目（量表、已删除）排在最后
    return [...questions].sort((a, b) => {
      if (a.gradable !== b.gradable) return a.gradable ? -1 : 1;
      return (a.accuracy - b.accuracy) * dir || a.no - b.no;
    });
  }, [questions, questionSort]);

  const accuracyData = useMemo(() => questions
    .filter(q => q.gradable)
    .map(q => ({ name: `第${q.no}题`, accuracy: q.accuracy, attempts: q.totalAttempts })), [questions]);

  const toChartData = (dist) => Object.entries(dist || {}).map(([range, count]) => ({ range, count }));
  const scoreData = useMemo(() => toChartData(analyticsData?.stats?.scoreDistribution), [analyticsData]);
  const durationData = useMemo(() => toChartData(analyticsData?.stats?.durationDistribution), [analyticsData]);

  const filteredSubmissions = useMemo(() => {
    const k = keyword.trim();
    return k ? submissions.filter(s => (s.student?.name || '').includes(k)) : submissions;
  }, [submissions, keyword]);

  const handleRefresh = async () => {
    if (!selectedQuiz) {
      fetchQuizzes();
      return;
    }
    setRefreshing(true);
    await fetchAnalytics(selectedQuiz, selectedClass, 1);
    setRefreshing(false);
  };

  const handleDeleteSubmission = (submissionId) => {
    Modal.confirm({
      title: '删除这次提交？',
      content: '删除后无法恢复，学生会失去相应积分。',
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          await quizAPI.submissions.delete(submissionId);
          message.success('已删除');
          if (selectedQuiz) fetchAnalytics(selectedQuiz, selectedClass);
        } catch (e) {
          message.error('删除失败');
        }
      }
    });
  };

  const handleExportExcel = async () => {
    if (!selectedQuiz) return;
    try {
      setExporting(true);
      const blob = await quizAPI.submissions.exportToExcel(selectedQuiz, selectedClass);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const classPart = selectedClass ? `-${getClassName(selectedClass)}` : '';
      link.download = `${quizObj?.title || '测验记录'}${classPart}-${new Date().toISOString().split('T')[0]}.xlsx`;
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(link);
    } catch (e) {
      message.error('导出失败，请稍后重试');
    } finally {
      setExporting(false);
    }
  };

  const handleViewSubmission = async (submissionId) => {
    try {
      setDetailLoading(true);
      setDetailVisible(true);
      const [subRes, quizRes] = await Promise.all([
        quizAPI.submissions.getById(submissionId),
        quizAPI.quizzes.getById(selectedQuiz)
      ]);
      setDetailSubmission(subRes.data || subRes);
      setDetailQuiz(quizRes.data || quizRes);
    } catch (e) {
      message.error('答卷加载失败');
      setDetailVisible(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const submissionColumns = [
    {
      title: '学生',
      key: 'student',
      render: (_, r) => r.student?.name || '未知用户',
      sorter: (a, b) => (a.student?.name || '').localeCompare(b.student?.name || '', 'zh'),
    },
    {
      title: '第几次',
      dataIndex: 'attemptNumber',
      key: 'attemptNumber',
      width: 90,
      render: n => `第 ${n || 1} 次`,
    },
    ...(isSurvey ? [] : [{
      title: '得分',
      dataIndex: 'score',
      key: 'score',
      width: 100,
      sorter: (a, b) => a.score - b.score,
    }]),
    {
      title: '用时',
      key: 'duration',
      width: 110,
      render: (_, r) => formatDuration(durationSeconds(r)),
      sorter: (a, b) => durationSeconds(a) - durationSeconds(b),
    },
    {
      title: '提交时间',
      dataIndex: 'submitTime',
      key: 'submitTime',
      width: 150,
      render: formatTime,
      sorter: (a, b) => new Date(a.submitTime) - new Date(b.submitTime),
      defaultSortOrder: 'descend',
    },
    {
      title: '',
      key: 'action',
      width: 96,
      align: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看答卷">
            <Button type="text" size="small" icon={<EyeOutlined />} aria-label="查看答卷"
              onClick={() => handleViewSubmission(record.id || record._id)} />
          </Tooltip>
          <Tooltip title="删除">
            <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除"
              onClick={() => handleDeleteSubmission(record.id || record._id)} />
          </Tooltip>
        </Space>
      ),
    }
  ];

  // 皮肤主色只在数据变化时读取一次
  const accent = useMemo(() => (analyticsData ? readAccent() : '#1677ff'), [analyticsData]);
  const attemptsTip = '同一学生多次作答按多次计';

  const renderOverview = () => (
    <>
      <Row gutter={[16, 16]}>
        {!isSurvey && (
          <Col xs={24} lg={12}>
            <ChartBlock title="分数分布">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={scoreData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="range" tick={AXIS_TICK} />
                  <YAxis allowDecimals={false} tick={AXIS_TICK} />
                  <RechartsTooltip formatter={v => [`${v} 人次`, '提交']} contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(0,0,0,.03)' }} />
                  <Bar dataKey="count" fill={accent} radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </ChartBlock>
          </Col>
        )}
        <Col xs={24} lg={isSurvey ? 24 : 12}>
          <ChartBlock title="用时分布">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={durationData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis dataKey="range" tick={AXIS_TICK} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} />
                <RechartsTooltip formatter={v => [`${v} 人次`, '提交']} contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(0,0,0,.03)' }} />
                <Bar dataKey="count" fill="#8fb8a8" radius={[4, 4, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </ChartBlock>
        </Col>
        {accuracyData.length > 0 && (
          <Col span={24}>
            <ChartBlock title={
              <>
                题目正确率
                <span className="qa-legend">
                  <i style={{ background: TIER_COLORS.good }} />≥80%
                  <i style={{ background: TIER_COLORS.mid }} />60–79%
                  <i style={{ background: TIER_COLORS.low }} />&lt;60%
                </span>
              </>
            }>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={accuracyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="name" tick={AXIS_TICK} />
                  <YAxis domain={[0, 100]} unit="%" tick={AXIS_TICK} />
                  <RechartsTooltip
                    formatter={(v, _n, item) => [`${v}%（${item.payload.attempts} 人次作答）`, '正确率']}
                    contentStyle={TOOLTIP_STYLE}
                    cursor={{ fill: 'rgba(0,0,0,.03)' }}
                  />
                  <Bar dataKey="accuracy" radius={[4, 4, 0, 0]} maxBarSize={40}
                    onClick={() => { setQuestionSort('asc'); setActiveTab('questions'); }}
                    style={{ cursor: 'pointer' }}>
                    {accuracyData.map((d, i) => <Cell key={i} fill={TIER_COLORS[accuracyTier(d.accuracy)]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </ChartBlock>
          </Col>
        )}
      </Row>
    </>
  );

  const renderQuestions = () => (
    <>
      <div className="qa-subbar">
        <span className="qa-muted">共 {questions.length} 题</span>
        {!isSurvey && (
          <Segmented
            size="small"
            value={questionSort}
            onChange={setQuestionSort}
            options={[
              { label: '按题号', value: 'order' },
              { label: '正确率从低到高', value: 'asc' },
              { label: '正确率从高到低', value: 'desc' }
            ]}
          />
        )}
      </div>
      <Row gutter={[16, 16]}>
        {sortedQuestions.map(q => {
          const { detail } = q;
          const isScale = detail.type === 'PSYCHOLOGICAL_SCALE';
          const tier = accuracyTier(q.accuracy);
          return (
            <Col xs={24} lg={12} xxl={8} key={q.id}>
              <div className="qa-question" data-testid="qa-question">
                <div className="qa-question-head">
                  <span className="qa-question-no">第 {q.no} 题</span>
                  {detail.isOrphan && <Tag color="orange">已移出测验</Tag>}
                  {detail.isDeleted && <Tag>已删除</Tag>}
                  <span className="qa-question-spacer" />
                  <Tooltip title={attemptsTip}>
                    <span className="qa-muted">{q.totalAttempts} 人次作答</span>
                  </Tooltip>
                  {q.gradable && (
                    <span className={`qa-accuracy is-${tier}`}>{q.totalAttempts > 0 ? `${q.accuracy}%` : '-'}</span>
                  )}
                </div>
                <div className="qa-question-content"><Markdown>{detail.content}</Markdown></div>
                {isScale ? (
                  <ScaleDistribution detail={detail} distribution={q.distribution} />
                ) : detail.options && detail.options.length > 0 ? (
                  detail.options.map((option, idx) => {
                    const count = safeCount(q.distribution[option._id]);
                    return (
                      <OptionRow
                        key={option._id || idx}
                        option={option}
                        index={idx}
                        count={count}
                        percentage={q.totalAttempts > 0 ? Math.round((count / q.totalAttempts) * 100) : 0}
                        isSurvey={!q.gradable}
                      />
                    );
                  })
                ) : null}
              </div>
            </Col>
          );
        })}
      </Row>
    </>
  );

  const renderSubmissions = () => (
    <>
      <div className="qa-subbar">
        <Input
          allowClear
          size="small"
          prefix={<SearchOutlined />}
          placeholder="搜索学生"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          style={{ width: 200 }}
        />
        <span className="qa-muted">{summary.students} 人 · {summary.attempts} 人次</span>
      </div>
      <Table
        size="middle"
        columns={submissionColumns}
        dataSource={filteredSubmissions}
        rowKey={r => r.id || r._id}
        pagination={{ pageSize: 20, hideOnSinglePage: true, showSizeChanger: false }}
      />
    </>
  );

  const renderBody = () => {
    if (quizzesLoading && quizzes.length === 0) {
      return <div className="qa-state"><Spin /></div>;
    }
    if (quizzesError) {
      return (
        <div className="qa-state">
          <Empty description="测验列表加载失败"><Button onClick={fetchQuizzes}>重试</Button></Empty>
        </div>
      );
    }
    if (!selectedQuiz) {
      return (
        <div className="qa-state">
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={quizzes.length ? '选择一个测验查看分析' : '还没有测验'} />
        </div>
      );
    }
    if (loading && !refreshing) {
      return <div className="qa-state"><Spin /></div>;
    }
    if (error) {
      return (
        <div className="qa-state">
          <Empty description="分析数据加载失败">
            <Button onClick={() => fetchAnalytics(selectedQuiz, selectedClass)}>重试</Button>
          </Empty>
        </div>
      );
    }
    if (!hasData) {
      return (
        <div className="qa-state">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={selectedClass ? `${getClassName(selectedClass) || '该班'}还没有学生提交` : '还没有学生提交'}
          />
        </div>
      );
    }
    return (
      <>
        <div className="qa-metrics">
          <Metric
            label="作答学生"
            value={summary.students}
            unit="人"
            sub={<Tooltip title={attemptsTip}><span>共 {summary.attempts} 人次</span></Tooltip>}
          />
          {!isSurvey && <Metric label="平均分" value={Number(summary.avg.toFixed(1))} unit="分" />}
          {!isSurvey && <Metric label="最高分" value={summary.max} unit="分" />}
          {!isSurvey && <Metric label="最低分" value={summary.min} unit="分" />}
          <Metric label="平均用时" value={formatDuration(summary.avgDuration)} />
        </div>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            { key: 'overview', label: '概览', children: renderOverview() },
            { key: 'questions', label: '题目分析', children: renderQuestions() },
            { key: 'submissions', label: '提交记录', children: renderSubmissions() }
          ]}
        />
      </>
    );
  };

  return (
    <div className="quiz-analysis">
      <div className="qa-header">
        <h2 className="qa-title">测验分析</h2>
        <div className="qa-toolbar">
          <Select
            className="qa-quiz-select"
            placeholder="选择测验"
            value={selectedQuiz}
            onChange={(v) => { setSelectedQuiz(v); setActiveTab('overview'); setKeyword(''); }}
            loading={quizzesLoading}
            showSearch
            optionFilterProp="title"
            optionLabelProp="title"
            options={quizzes.map(q => ({
              value: q._id,
              title: q.title,
              label: (
                <div className="qa-quiz-option">
                  <span className="qa-quiz-option-title">{q.title}</span>
                  {STATUS[q.status] && <Tag color={STATUS[q.status].color}>{STATUS[q.status].text}</Tag>}
                </div>
              )
            }))}
          />
          <Select
            className="qa-class-select"
            placeholder="全部班级"
            allowClear
            value={selectedClass}
            onChange={(v) => setSelectedClass(v ?? null)}
            options={Object.entries(classes).map(([group, list]) => ({
              label: classGroupLabel(group),
              options: list.map(c => ({ value: c._id, label: formatClassName(c) }))
            }))}
          />
          <Tooltip title={selectedQuiz ? '重新统计' : '刷新测验列表'}>
            <Button icon={<ReloadOutlined />} loading={refreshing} onClick={handleRefresh} aria-label="刷新" />
          </Tooltip>
          <Button icon={<DownloadOutlined />} loading={exporting} disabled={!hasData} onClick={handleExportExcel}>
            导出
          </Button>
        </div>
      </div>

      {renderBody()}

      <Modal
        title="答卷详情"
        open={detailVisible}
        onCancel={() => setDetailVisible(false)}
        footer={null}
        width={920}
        destroyOnClose
      >
        {detailLoading ? (
          <div className="qa-state"><Spin /></div>
        ) : detailSubmission && detailQuiz ? (
          <QuizResult
            submission={detailSubmission}
            quiz={{
              ...detailQuiz,
              questions: (detailQuiz.questions || []).map(q => {
                const obj = typeof q.questionId === 'object' && q.questionId !== null ? q.questionId : {};
                return {
                  ...obj,
                  _id: q._id,
                  order: q.order,
                  options: obj.options || [],
                  originalQuestionId: obj._id || q.questionId
                };
              })
            }}
            settings={{ showAnswerAfterSubmit: true, showScoreAfterSubmit: true }}
            answerLabel="学生答案"
          />
        ) : (
          <Empty description="无详情数据" />
        )}
      </Modal>
    </div>
  );
};

export default QuizAnalysis;
