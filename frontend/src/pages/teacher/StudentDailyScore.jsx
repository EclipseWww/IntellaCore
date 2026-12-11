import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Spin, Button, Empty, Tooltip, Segmented } from 'antd';
import { LeftOutlined, RightOutlined, ArrowLeftOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { learningStatsAPI } from '../../services/api';
import usePageTitle from '../../hooks/usePageTitle';
import './StudentDailyScore.css';

// 计分类别：顺序即显示顺序
export const CATEGORIES = [
  { key: 'quiz', name: '测验', color: '#36a37e', rule: '每个测验活动取最高一次，得分 = 答对率 × 10；问卷不计分' },
  { key: 'typing', name: '打字', color: '#5b8ff9', rule: '每个打字活动取最高一次，得分 = 速度 ÷ 目标速度 × 10，最高 10 分' },
  { key: 'assignment', name: '作业', color: '#e8a33d', rule: '每次提交的作业得分（0–10），有老师评分时以老师评分为准' },
  { key: 'python', name: 'Python', color: '#7262d6', rule: '每个 Python 活动取最高一次（0–10）' },
  { key: 'flowchart', name: '流程图', color: '#e8684a', rule: '每个流程图活动取老师评分最高的一次（0–10）' },
  { key: 'fillblank', name: '填空', color: '#3ea6c9', rule: '每个填空活动取最高一次，自动评分加奖励分，最高 10 分' },
  { key: 'spreadsheet', name: '电子表格', color: '#d86fa4', rule: '每个电子表格活动取老师评分最高的一次，折算为 0–10' },
  { key: 'examsys', name: '操作题', color: '#a0785a', rule: '考试系统练习的每道操作题各算一项，取最好一次，得分率 × 10；选择判断题合计算进测验，每道打字题算进打字' }
];
const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));

const GRADE_NAMES = { 'A+': '优秀', A: '优秀', 'B+': '良好', B: '良好', 'C+': '合格', C: '合格', D: '待提高', F: '待提高' };
export const gradeTone = (grade) => {
  if (!grade) return 'none';
  if (grade.startsWith('A')) return 'good';
  if (grade.startsWith('B')) return 'fine';
  if (grade.startsWith('C')) return 'mid';
  return 'low';
};
export const itemTier = (score) => (score >= 8 ? 'good' : score >= 6 ? 'mid' : 'low');

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;

const formatSemester = (value) => {
  if (!value || value === '全部学期') return '全部学期';
  const parts = String(value).split('-');
  return parts.length === 3 ? `${parts[0]}-${parts[1]} 学年第${parts[2]}学期` : value;
};

// now：服务器时间（学生电脑的时钟可能不准）
const formatDate = (time, now) => {
  const d = new Date(time);
  if (!time || Number.isNaN(d.getTime())) return '';
  const pad = n => String(n).padStart(2, '0');
  const sameYear = d.getFullYear() === new Date(now || Date.now()).getFullYear();
  return `${sameYear ? '' : `${d.getFullYear()}-`}${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const PAGE = 10;

const StudentDailyScoreComponent = ({
  studentId,
  classId,
  onGoBack,
  onPrevStudent,
  onNextStudent,
  hideNavigation = false,
  studentView = false,
  semester
}) => {
  usePageTitle(studentView ? '我的成绩' : '学生平日成绩');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dailyScore, setDailyScore] = useState(null);
  const [studentList, setStudentList] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    learningStatsAPI.getStudentDailyScore(studentId, { semester })
      .then(response => {
        if (cancelled) return;
        if (response?.success) setDailyScore(response.data);
        else setError(true);
      })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [studentId, semester, reloadKey]);

  // 班级名单（按平日成绩从高到低）：用于上一位/下一位和排名
  useEffect(() => {
    if (!classId || studentView) return undefined;
    let cancelled = false;
    learningStatsAPI.getClassDailyScores(classId, { semester })
      .then(response => {
        if (cancelled || !response?.success) return;
        setStudentList((response.data.studentsScores || []).map(s => ({ _id: s.student.id, name: s.student.name })));
      })
      .catch(() => { if (!cancelled) setStudentList([]); });
    return () => { cancelled = true; };
  }, [classId, semester, studentView]);

  useEffect(() => { setFilter('all'); setExpanded(false); }, [studentId]);

  useEffect(() => {
    if (!studentView && dailyScore?.student?.name) {
      document.title = `${dailyScore.student.name} - 平日成绩`;
    }
  }, [dailyScore, studentView]);

  const currentIndex = studentList.findIndex(s => s._id === studentId);
  const prev = currentIndex > 0 ? studentList[currentIndex - 1]._id : null;
  const next = currentIndex >= 0 && currentIndex < studentList.length - 1 ? studentList[currentIndex + 1]._id : null;

  const categories = useMemo(() => {
    if (!dailyScore) return [];
    return CATEGORIES
      .map(c => ({ ...c, score: round1(dailyScore[c.key]?.score), count: dailyScore[c.key]?.count || 0 }))
      .filter(c => c.count > 0 || c.score > 0);
  }, [dailyScore]);

  const items = useMemo(() => (Array.isArray(dailyScore?.items) ? dailyScore.items : []), [dailyScore]);
  const shownItems = useMemo(() => (filter === 'all' ? items : items.filter(i => i.type === filter)), [items, filter]);
  const visibleItems = expanded ? shownItems : shownItems.slice(0, PAGE);

  const changeFilter = useCallback((v) => { setFilter(v); setExpanded(false); }, []);

  const header = (
    <div className="ds-header">
      <div className="ds-header-main">
        {!hideNavigation && onGoBack && (
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={onGoBack} aria-label="返回班级成绩" />
        )}
        <h2 className="ds-title">
          {studentView ? '我的平日成绩' : `${dailyScore?.student?.name || ''} 的平日成绩`}
        </h2>
        {dailyScore && <span className="ds-semester">{formatSemester(dailyScore.semester)}</span>}
      </div>
      {!hideNavigation && studentList.length > 1 && (
        <div className="ds-nav">
          <Tooltip title={prev ? `上一位：${studentList[currentIndex - 1].name}` : ''}>
            <Button icon={<LeftOutlined />} disabled={!prev} onClick={() => prev && onPrevStudent && onPrevStudent(prev)} aria-label="上一位学生" />
          </Tooltip>
          {currentIndex >= 0 && <span className="ds-nav-pos">{currentIndex + 1} / {studentList.length}</span>}
          <Tooltip title={next ? `下一位：${studentList[currentIndex + 1].name}` : ''}>
            <Button icon={<RightOutlined />} disabled={!next} onClick={() => next && onNextStudent && onNextStudent(next)} aria-label="下一位学生" />
          </Tooltip>
        </div>
      )}
    </div>
  );

  if (loading && !dailyScore) {
    return <div className="daily-score">{header}<div className="ds-state"><Spin /></div></div>;
  }
  if (error || !dailyScore) {
    return (
      <div className="daily-score">
        {header}
        <div className="ds-state">
          <Empty description="成绩加载失败">
            <Button onClick={() => setReloadKey(k => k + 1)}>重试</Button>
          </Empty>
        </div>
      </div>
    );
  }

  const total = round1(dailyScore.dailyScore);
  const stats = dailyScore.classStats || {};
  const hasClass = stats.count > 1;
  const avg = round1(stats.avg);
  const diff = round1(total - avg);
  const tone = gradeTone(dailyScore.grade);
  const barTotal = categories.reduce((s, c) => s + c.score, 0);

  return (
    <div className="daily-score">
      {header}

      <div className={`ds-summary${loading ? ' is-loading' : ''}`}>
        <div className="ds-total">
          <div className="ds-label">
            平日成绩
            <Tooltip title="各项得分之和；等级按全班成绩分布评定">
              <QuestionCircleOutlined className="ds-help" />
            </Tooltip>
          </div>
          <div className="ds-total-row">
            <span className="ds-total-value">{total}</span>
            <span className="ds-total-unit">分</span>
            {dailyScore.grade && (
              <span className={`ds-grade is-${tone}`}>{dailyScore.grade} · {(!studentView && tone === 'low') ? '不合格' : (GRADE_NAMES[dailyScore.grade] || '')}</span>
            )}
          </div>
          {hasClass && (
            <div className="ds-compare">
              <span>
                {diff > 0 ? <>比班级平均高 <b className="is-up">{diff}</b> 分</>
                  : diff < 0 ? <>比班级平均低 <b className="is-down">{-diff}</b> 分</>
                    : '与班级平均持平'}
              </span>
              <span className="ds-muted">
                班级平均 {avg}
                {!studentView && ` · 标准差 ${round1(stats.stdDev)}`}
                {!studentView && currentIndex >= 0 && ` · 第 ${currentIndex + 1} 名`}
                {` · ${stats.count} 人`}
              </span>
            </div>
          )}
        </div>

        <div className="ds-parts">
          <div className="ds-label">成绩构成</div>
          {categories.length === 0 ? (
            <div className="ds-muted">还没有计分的活动</div>
          ) : (
            <>
              <div className="ds-stack" aria-hidden="true">
                {barTotal > 0 && categories.filter(c => c.score > 0).map(c => (
                  <i key={c.key} style={{ width: `${(c.score / barTotal) * 100}%`, background: c.color }} />
                ))}
              </div>
              <div className="ds-legend">
                {categories.map(c => (
                  <Tooltip key={c.key} title={c.rule}>
                    <button
                      type="button"
                      className={`ds-legend-item${filter === c.key ? ' is-active' : ''}`}
                      onClick={() => changeFilter(filter === c.key ? 'all' : c.key)}
                    >
                      <i style={{ background: c.color }} />
                      <span className="ds-legend-name">{c.name}</span>
                      <span className="ds-legend-score">{c.score}</span>
                      <span className="ds-legend-count">{c.count} 项</span>
                    </button>
                  </Tooltip>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <div className="ds-items">
          <div className="ds-items-head">
            <span className="ds-items-title">得分明细</span>
            {categories.length > 1 && (
              <Segmented
                size="small"
                value={filter}
                onChange={changeFilter}
                options={[{ label: '全部', value: 'all' }, ...categories.map(c => ({ label: c.name, value: c.key }))]}
              />
            )}
          </div>
          {visibleItems.map((item, idx) => {
            const cat = CATEGORY_MAP[item.type] || { name: item.type, color: '#bfbfbf' };
            const score = round1(item.score);
            return (
              <div className="ds-item" key={`${item.type}-${idx}`} data-testid="ds-item">
                <i className="ds-item-dot" style={{ background: cat.color }} />
                <div className="ds-item-main">
                  <div className="ds-item-title">{item.activityTitle || cat.name}</div>
                  <div className="ds-item-sub">
                    {cat.name}
                    {item.lessonTitle && ` · ${item.lessonTitle}`}
                  </div>
                </div>
                <span className="ds-item-date">{formatDate(item.time, dailyScore.serverTime)}</span>
                <div className="ds-item-score">
                  <div className={`ds-item-bar is-${itemTier(score)}`}><i style={{ width: `${Math.min(100, score * 10)}%` }} /></div>
                  <span className="ds-item-value">{score}</span>
                </div>
              </div>
            );
          })}
          {shownItems.length > PAGE && (
            <button type="button" className="ds-more" onClick={() => setExpanded(e => !e)}>
              {expanded ? '收起' : `显示全部 ${shownItems.length} 项`}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default StudentDailyScoreComponent;
