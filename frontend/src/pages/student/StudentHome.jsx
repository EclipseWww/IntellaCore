import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Skeleton, Tag, Tooltip } from 'antd';
import {
  BookOutlined,
  CodeOutlined,
  EditOutlined,
  FileTextOutlined,
  FormOutlined,
  PartitionOutlined,
  PlayCircleOutlined,
  RightOutlined,
  TableOutlined,
  LinkOutlined,
  VideoCameraOutlined,
  FolderOutlined,
} from '@ant-design/icons';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as ChartTooltip, ReferenceLine, ResponsiveContainer } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { courseManagementAPI, typingAPI, classAPI, helpAPI } from '../../services/api';
import { isGlassSkin, useSkin } from '../../theme/skin';
import SubmissionHistoryModal from '../../components/Course/student/lesson/SubmissionHistoryModal';
import { useResourceDownload } from '../../components/Course/student/lesson/ResourcePreview';
import './StudentHome.css';

/* 学生首页（“首页”菜单）：当前课程一行、提交记录、打字练习。
   一层浅描边分块，颜色随皮肤（玻璃皮肤下为绿色），见 docs/LIQUID_GLASS_GUIDELINES.md */

const SUBMISSION_PREVIEW = 8;
const TYPING_RECENT = 5;
const TYPING_CHART = 20;

// 活动类型按“学生在做什么”分 4 个颜色家族（只用于类型图标，见 docs/LIQUID_GLASS_GUIDELINES.md 第五条）：
// doc 文档作业（靛蓝）、answer 答题（玫红）、code 编程（琥珀）、diagram 图表（青），其余为中性灰
export const ACTIVITY_TYPES = {
  assignment: { label: '作业', icon: <FileTextOutlined />, family: 'doc' },
  quiz: { label: '测验', icon: <FormOutlined />, family: 'answer' },
  fillBlank: { label: '填空', icon: <EditOutlined />, family: 'answer' },
  python: { label: 'Python', icon: <CodeOutlined />, family: 'code' },
  html: { label: 'HTML', icon: <CodeOutlined />, family: 'code' },
  flowchart: { label: '流程图', icon: <PartitionOutlined />, family: 'diagram' },
  spreadsheet: { label: '表格', icon: <TableOutlined />, family: 'diagram' },
  resource: { label: '资源', icon: <FolderOutlined />, family: 'other' },
  video: { label: '视频', icon: <VideoCameraOutlined />, family: 'other' },
  link: { label: '链接', icon: <LinkOutlined />, family: 'other' },
};

const pad = n => String(n).padStart(2, '0');

/** 今天 10:20 / 昨天 10:20 / 12月3日 / 2025年12月3日 */
export const formatWhen = (value, now = new Date()) => {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return '';
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const dayStart = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if (days === 0) return `今天 ${time}`;
  if (days === 1) return `昨天 ${time}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

/** 总练习时间：1 小时以上按小时（一位小数），以下按分钟或秒 */
export const formatDuration = (seconds = 0) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return { value: `${Math.round(s / 360) / 10}`, unit: '小时' };
  if (m > 0) return { value: `${m}`, unit: '分钟' };
  return { value: `${s}`, unit: '秒' };
};

const hasScore = item => item.score !== undefined && item.score !== null;

/** 右侧结果：测验显示正确率（各测验题数、分值不同），其他有分数显示分数，否则显示状态 */
export const submissionResult = (item) => {
  if (item.accuracy !== undefined && item.accuracy !== null) return { accuracy: item.accuracy };
  if (!item.scoreHidden && hasScore(item)) return { score: item.score };
  if (item.status === 'graded' || item.status === 'reviewed' || item.status === 'completed') return { text: '已完成' };
  return { text: '已提交' };
};

/** 正确率分档：80% 以上绿色，60% 以上橙色，以下红色（与测验答题记录一致） */
export const accuracyTier = pct => (pct >= 80 ? 'good' : pct >= 60 ? 'fine' : 'low');

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const dayStart = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();

/** 按天分组的标题：今天 / 昨天 / 12月7日 周日 / 2025年12月7日 */
export const dayLabel = (value, now = new Date()) => {
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return '更早';
  const days = Math.round((dayStart(now) - dayStart(d)) / 86400000);
  if (days === 0) return '今天';
  if (days === 1) return '昨天';
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[d.getDay()]}`;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};

const timeOf = (value) => {
  const d = new Date(value);
  return !value || Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 提交记录概览：近 7 天提交次数、测验平均正确率、已评分项数 */
export const submissionSummary = (items, now = new Date()) => {
  const weekAgo = dayStart(now) - 6 * 86400000;
  const recent = items.filter(i => i.submittedAt && new Date(i.submittedAt).getTime() >= weekAgo).length;
  const rates = items.map(i => i.accuracy).filter(v => typeof v === 'number');
  const graded = items.filter(i => submissionResult(i).text === undefined).length;
  return {
    recent,
    avgAccuracy: rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null,
    graded,
  };
};

/** 正确率圆环 */
const AccuracyRing = ({ value }) => {
  const r = 15;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <span className={`sh-ring is-${accuracyTier(pct)}`} title={`正确率 ${pct}%`}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
        <circle className="sh-ring-track" cx="20" cy="20" r={r} />
        <circle className="sh-ring-bar" cx="20" cy="20" r={r} strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 20 20)" />
      </svg>
      <b>{pct}<small>%</small></b>
    </span>
  );
};

const loadCourse = async () => {
  const user = JSON.parse(localStorage.getItem('user') || 'null');
  if (!user?.id) throw new Error('no user');
  const settings = await classAPI.getUserClassSettings(user.id);
  if (!settings?.currentCourse) return null;
  const res = await courseManagementAPI.getStudentCourseDetails(settings.currentCourse);
  if (!res?.success || !res.data?.course?._id) throw new Error('bad course');
  const { course, units = [], currentLessonId, currentUnitId } = res.data;
  const unit = units.find(u => u._id === currentUnitId);
  const lesson = unit?.lessons?.find(l => l._id === currentLessonId);
  return {
    id: course._id,
    title: course.title || '',
    unitId: currentUnitId || null,
    unitTitle: unit?.title || '',
    lessonId: currentLessonId || settings.currentLesson || null,
    lessonTitle: lesson?.title || '',
  };
};

const SectionError = ({ onRetry }) => (
  <div className="sh-state">
    加载失败 · <Button type="link" size="small" onClick={onRetry} style={{ padding: 0 }}>重试</Button>
  </div>
);

const useLoader = (fn) => {
  const [state, setState] = useState({ loading: true, error: false, data: null });
  const run = useCallback(async () => {
    setState(s => ({ ...s, loading: true, error: false }));
    try {
      const data = await fn();
      setState({ loading: false, error: false, data });
    } catch (e) {
      console.error('学生首页加载失败:', e);
      setState({ loading: false, error: true, data: null });
    }
  }, [fn]);
  useEffect(() => { run(); }, [run]);
  return [state, run];
};

/* ---------- 当前课程：紧凑的一行 ---------- */
const CourseStrip = ({ state, retry }) => {
  const navigate = useNavigate();
  if (state.loading) return <div className="sh-course"><Skeleton active title={false} paragraph={{ rows: 2, width: ['30%', '50%'] }} /></div>;
  if (state.error) return <div className="sh-course"><SectionError onRetry={retry} /></div>;
  const course = state.data;
  if (!course) return <div className="sh-course is-empty">暂无学习中的课程</div>;

  const open = () => {
    if (course.lessonId) navigate(`/student/course/${course.id}/unit/${course.unitId || 'unknown'}/lesson/${course.lessonId}`);
    else navigate(`/student/course/${course.id}`);
  };
  return (
    <div className="sh-course">
      <div className="sh-course-icon"><BookOutlined /></div>
      <div className="sh-course-main">
        <div className="sh-course-meta">
          <span className="sh-course-title">{course.title}</span>
          {course.unitTitle && <span>{course.unitTitle}</span>}
        </div>
        <div className="sh-course-lesson" title={course.lessonTitle}>{course.lessonTitle || '还没有开始的课时'}</div>
      </div>
      <Button type="link" className="sh-course-all" onClick={() => navigate(`/student/course/${course.id}`)}>全部课时</Button>
      <Button type="primary" icon={<PlayCircleOutlined />} onClick={open} disabled={!course.lessonId}>继续学习</Button>
    </div>
  );
};

/* ---------- 提交记录 ---------- */
const Submissions = ({ state, retry, onViewDetail }) => {
  const navigate = useNavigate();
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState('all');
  const items = state.data || [];
  const types = useMemo(() => Object.keys(ACTIVITY_TYPES).filter(t => items.some(i => i.type === t)), [items]);
  const filtered = filter === 'all' ? items : items.filter(i => i.type === filter);
  const shown = showAll ? filtered : filtered.slice(0, SUBMISSION_PREVIEW);
  const summary = useMemo(() => submissionSummary(items), [items]);
  const groups = useMemo(() => {
    const out = [];
    shown.forEach(item => {
      const label = dayLabel(item.submittedAt);
      if (!out.length || out[out.length - 1].label !== label) out.push({ label, items: [] });
      out[out.length - 1].items.push(item);
    });
    return out;
  }, [shown]);

  const openItem = (item) => {
    const viewable = item.content?.file && (item.type === 'assignment' || item.pptAutoGrade?.score != null || item.excelAutoGrade?.score != null);
    if (viewable) return onViewDetail(item);
    if (item.courseId && item.unitId && item.lessonId && item.activityId) {
      navigate(`/student/course/${item.courseId}/unit/${item.unitId}/lesson/${item.lessonId}?activityId=${item.activityId}`);
    }
  };
  const clickable = item => !!(item.content?.file || (item.courseId && item.unitId && item.lessonId && item.activityId));

  return (
    <section className="sh-panel">
      <header className="sh-panel-head">
        <h3>提交记录</h3>
      </header>
      {state.loading ? (
        <div className="sh-pad"><Skeleton active avatar paragraph={{ rows: 1 }} /><Skeleton active avatar paragraph={{ rows: 1 }} /></div>
      ) : state.error ? (
        <SectionError onRetry={retry} />
      ) : items.length === 0 ? (
        <div className="sh-state">暂无提交记录</div>
      ) : (
        <>
          <div className="sh-pad sh-sub-top">
            <div className="sh-stats sh-stats-3">
              <div className="sh-stat"><span>近 7 天提交</span><b>{summary.recent}</b><small>次</small></div>
              <div className="sh-stat">
                <span>测验平均正确率</span>
                {summary.avgAccuracy === null ? <b className="sh-muted">-</b> : <><b className={`is-${accuracyTier(summary.avgAccuracy)}`}>{summary.avgAccuracy}</b><small>%</small></>}
              </div>
              <div className="sh-stat"><span>已评分</span><b>{summary.graded}</b><small>/ {items.length}</small></div>
            </div>
            {types.length > 1 && (
              <div className="sh-chips" role="tablist">
                {[['all', '全部'], ...types.map(t => [t, ACTIVITY_TYPES[t].label])].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={filter === key}
                    className={`sh-chip${filter === key ? ' is-active' : ''}`}
                    onClick={() => { setFilter(key); setShowAll(false); }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {groups.map(group => (
            <div key={group.label} className="sh-day">
              <div className="sh-day-label">{group.label}</div>
              <ul className="sh-list">
                {group.items.map(item => {
                  const type = ACTIVITY_TYPES[item.type] || { label: '活动', icon: <FileTextOutlined />, family: 'other' };
                  const result = submissionResult(item);
                  const canOpen = clickable(item);
                  const feedbackLabel = item.gradeSource?.includes('auto') ? '自动评阅' : '评语';
                  const sub = [
                    type.label,
                    item.lessonName,
                    item.questionCount ? `答对 ${item.correctCount}/${item.questionCount} 题` : null,
                    timeOf(item.submittedAt),
                  ].filter(Boolean).join(' · ');
                  return (
                    <li
                      key={item.id}
                      data-testid="sh-submission"
                      className={`sh-row${canOpen ? ' is-clickable' : ''}`}
                      onClick={canOpen ? () => openItem(item) : undefined}
                    >
                      <span className={`sh-row-icon is-${type.family}`}>{type.icon}</span>
                      <div className="sh-row-main">
                        <div className="sh-row-title">{item.title || type.label}</div>
                        <div className="sh-row-sub">{sub}</div>
                        {item.feedback && (
                          <Tooltip title={item.feedback} placement="bottomLeft" overlayStyle={{ maxWidth: 420 }}>
                            <div className="sh-row-feedback">{feedbackLabel}：{item.feedback}</div>
                          </Tooltip>
                        )}
                      </div>
                      <div className="sh-row-result">
                        {result.accuracy !== undefined ? <AccuracyRing value={result.accuracy} />
                          : result.score !== undefined ? <span className="sh-score"><b>{result.score}</b><small>分</small></span>
                            : <span className="sh-pill">{result.text}</span>}
                      </div>
                      {canOpen && <RightOutlined className="sh-row-arrow" />}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {filtered.length > SUBMISSION_PREVIEW && (
            <button type="button" className="sh-more" onClick={() => setShowAll(v => !v)}>
              {showAll ? '收起' : `显示全部 ${filtered.length} 条`}
            </button>
          )}
        </>
      )}
    </section>
  );
};

/* ---------- 打字练习 ---------- */
const SpeedTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="sh-chart-tip">
      <div className="sh-muted">{r.when}</div>
      <div><b>{r.speed}</b> 字/分 · 准确率 {r.accuracy}%</div>
    </div>
  );
};

const Typing = ({ state, retry, onOpenTyping }) => {
  const skin = useSkin();
  // 折线用辅助色（玻璃皮肤青色），不和按钮的主色抢
  const accent = isGlassSkin(skin) ? '#3b8ea5' : '#1677ff';
  const { records = [], stats = null } = state.data || {};

  const chart = useMemo(() => records.slice(0, TYPING_CHART).reverse().map((r, i) => ({
    i,
    day: (() => { const d = new Date(r.startTime); return `${d.getMonth() + 1}/${d.getDate()}`; })(),
    when: formatWhen(r.startTime),
    speed: r.speed,
    accuracy: r.accuracy,
  })), [records]);
  const target = records[0]?.targetSpeed;
  const total = formatDuration(stats?.totalPracticeTime);
  const avgSpeed = stats?.averages?.avgSpeed > 0 ? Number(stats.averages.avgSpeed).toFixed(0) : '0';
  const avgAccuracy = stats?.averages?.avgAccuracy > 0 ? Number(stats.averages.avgAccuracy).toFixed(0) : '0';

  return (
    <section className="sh-panel">
      <header className="sh-panel-head">
        <h3>打字练习</h3>
        <Button type="link" size="small" className="sh-head-link" onClick={onOpenTyping}>去练习</Button>
      </header>
      {state.loading ? (
        <div className="sh-pad"><Skeleton active paragraph={{ rows: 4 }} /></div>
      ) : state.error ? (
        <SectionError onRetry={retry} />
      ) : records.length === 0 ? (
        <div className="sh-state">暂无打字记录</div>
      ) : (
        <div className="sh-pad">
          <div className="sh-stats">
            <div className="sh-stat"><span>练习</span><b>{stats?.totalCount ?? records.length}</b><small>次</small></div>
            <div className="sh-stat"><span>总时长</span><b>{total.value}</b><small>{total.unit}</small></div>
            <Tooltip title={`平均准确率 ${avgAccuracy}%`}>
              <div className="sh-stat"><span>平均速度</span><b>{avgSpeed}</b><small>字/分</small></div>
            </Tooltip>
            <Tooltip title={stats?.bestRecord ? `${formatWhen(stats.bestRecord.startTime)} · 准确率 ${stats.bestRecord.accuracy}%` : ''}>
              <div className="sh-stat"><span>最快速度</span><b>{stats?.bestRecord?.speed ?? '-'}</b><small>字/分</small></div>
            </Tooltip>
          </div>

          {chart.length >= 2 && (
            <div className="sh-chart" data-testid="sh-speed-chart">
              <div className="sh-chart-title">速度（最近 {chart.length} 次，字/分）</div>
              <ResponsiveContainer width="100%" height={140}>
                <LineChart data={chart} margin={{ top: 8, right: 16, bottom: 0, left: -24 }}>
                  <CartesianGrid vertical={false} stroke="#eef0ef" />
                  <XAxis dataKey="i" tickFormatter={i => chart[i]?.day} tick={{ fontSize: 11, fill: '#8c8c8c' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={36} />
                  <YAxis tick={{ fontSize: 11, fill: '#8c8c8c' }} axisLine={false} tickLine={false} allowDecimals={false} width={48} domain={[0, 'auto']} />
                  {target > 0 && (
                    <ReferenceLine y={target} stroke="#bfbfbf" strokeDasharray="4 4"
                      label={{ value: `目标 ${target}`, position: 'insideTopRight', fontSize: 11, fill: '#8c8c8c' }} />
                  )}
                  <ChartTooltip content={<SpeedTooltip />} cursor={{ stroke: '#d9d9d9' }} />
                  <Line type="monotone" dataKey="speed" stroke={accent} strokeWidth={2} dot={false}
                    activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2, fill: accent }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="sh-recent">
            {records.slice(0, TYPING_RECENT).map(r => (
              <div key={r._id} className="sh-recent-row" data-testid="sh-typing-row">
                <span className="sh-recent-when">{formatWhen(r.startTime)}</span>
                <span className={r.speed >= r.targetSpeed ? '' : 'is-below'}><b>{r.speed}</b> 字/分</span>
                <span className={r.accuracy >= r.targetAccuracy ? '' : 'is-below'}><b>{r.accuracy}</b>%</span>
                <span className="sh-recent-tag">{r.isPassed ? <Tag className="sh-pass" bordered={false}>达标</Tag> : null}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

/* ---------- 已掌握（考试系统评分点）：没有记录时不显示 ---------- */
const MASTERY_PAPERS = 3;
const Mastery = () => {
  const [papers, setPapers] = useState([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await helpAPI.myMastery();
        if (alive && res?.success) setPapers(res.papers || []);
      } catch {
        // 没有考试系统记录或加载失败时不显示
      }
    })();
    return () => { alive = false; };
  }, []);
  if (!papers.length) return null;
  return (
    <section className="sh-panel" data-testid="sh-mastery">
      <header className="sh-panel-head"><h3>已掌握</h3></header>
      <div className="sh-pad">
        {papers.slice(0, MASTERY_PAPERS).map(p => (
          <div key={p.paper} className="sh-mastery">
            <div className="sh-mastery-title">{p.paper}<span className="sh-count">{p.points.length}</span></div>
            <div>{p.points.map(point => <Tag key={point} className="sh-pass" bordered={false}>{point}</Tag>)}</div>
          </div>
        ))}
      </div>
    </section>
  );
};

/** 首页的提交记录转成作业详情弹窗（与课时页共用）需要的格式 */
export const toHistorySubmission = (item) => {
  // 后端返回 gradeSource：manual 为教师评分，automatic（旧数据）、ppt_auto、excel_auto 为自动评分
  const source = item.gradeSource === 'manual' ? 'manual'
    : ['ppt_auto', 'excel_auto'].includes(item.gradeSource) ? item.gradeSource
      : item.gradeSource ? 'ppt_auto' : undefined;
  return {
    _id: item.id,
    submittedAt: item.submittedAt,
    content: item.content,
    grade: item.teacherScore != null || item.teacherFeedback ? { score: item.teacherScore, feedback: item.teacherFeedback, source } : undefined,
    aiGrade: item.aiGrade,
    pptAutoGrade: item.pptAutoGrade,
    excelAutoGrade: item.excelAutoGrade,
  };
};

/* ---------- 首页 ---------- */
const StudentHome = ({ onOpenTyping }) => {
  const [detail, setDetail] = useState(null);
  const { download } = useResourceDownload();
  const detailSubmissions = useMemo(() => (detail ? [toHistorySubmission(detail)] : []), [detail]);
  const fetchCourse = useCallback(loadCourse, []);
  const fetchSubmissions = useCallback(async () => {
    const res = await courseManagementAPI.getStudentSubmissions();
    if (!res?.success) throw new Error('bad submissions');
    return res.data
      .map(a => ({
        id: a.id,
        type: a.type,
        title: a.title,
        lessonName: a.lessonName,
        courseName: a.courseName,
        status: a.status,
        // 优先教师评分和评语，没有时用 AI 评分
        score: a.score !== undefined ? a.score : a.aiGrade?.score,
        feedback: a.feedback || a.aiGrade?.feedback,
        teacherScore: a.score,
        teacherFeedback: a.feedback,
        submittedAt: a.submitTime,
        content: a.content,
        aiGrade: a.aiGrade,
        gradeSource: a.gradeSource,
        accuracy: a.accuracy,
        correctCount: a.correctCount,
        questionCount: a.questionCount,
        scoreHidden: !!a.scoreHidden,
        pptAutoGrade: a.pptAutoGrade,
        excelAutoGrade: a.excelAutoGrade,
        lessonId: a.lessonId,
        courseId: a.courseId,
        unitId: a.unitId,
        activityId: a.activityId,
      }))
      .sort((x, y) => new Date(y.submittedAt || 0) - new Date(x.submittedAt || 0));
  }, []);
  const fetchTyping = useCallback(async () => {
    const [records, stats] = await Promise.all([typingAPI.getRecords(), typingAPI.getStats()]);
    const list = Array.isArray(records) ? [...records] : [];
    list.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
    return { records: list, stats };
  }, []);

  const [course, retryCourse] = useLoader(fetchCourse);
  const [submissions, retrySubmissions] = useLoader(fetchSubmissions);
  const [typing, retryTyping] = useLoader(fetchTyping);

  return (
    <div className="student-home">
      <CourseStrip state={course} retry={retryCourse} />
      <div className="sh-grid">
        <Submissions state={submissions} retry={retrySubmissions} onViewDetail={setDetail} />
        <div className="sh-side">
          <Typing state={typing} retry={retryTyping} onOpenTyping={onOpenTyping} />
          <Mastery />
        </div>
      </div>
      <SubmissionHistoryModal
        open={!!detail}
        onClose={() => setDetail(null)}
        submissions={detailSubmissions}
        onDownload={file => download(file, { assignment: true })}
        heading={detail ? { title: detail.title, meta: [detail.courseName, detail.lessonName].filter(Boolean).join(' · ') } : null}
      />
    </div>
  );
};

export default StudentHome;
