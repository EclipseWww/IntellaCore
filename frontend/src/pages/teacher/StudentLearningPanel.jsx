import React, { useState, useEffect } from 'react';
import { Spin, Tooltip } from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import { learningStatsAPI } from '../../services/api';
import './StudentDailyScore.css';
import './ClassDailyScores.css';

// 学习表现（仅教师）：本学期全部打字练习、测验和作业提交，放在学生平日成绩下面
const StudentLearningPanel = ({ studentId, semester }) => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return undefined;
    let cancelled = false;
    setLoading(true);
    learningStatsAPI.getStudentLearningStats(studentId, { semester })
      .then(res => { if (!cancelled) setStats(res?.success ? res.data : null); })
      .catch(() => { if (!cancelled) setStats(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [studentId, semester]);

  if (!loading && !stats) return null;

  const t = stats?.typing || {};
  const q = stats?.quiz || {};
  const a = stats?.assignment || {};

  return (
    <div className="daily-score learning-panel">
      <div className="ds-items">
        <div className="ds-items-head">
          <span className="ds-items-title">
            学习表现{' '}
            <Tooltip title="本学期全部练习和提交，包括自由练习和多次提交">
              <QuestionCircleOutlined className="ds-help" />
            </Tooltip>
          </span>
        </div>
        {loading ? <div className="ds-state" style={{ padding: 24 }}><Spin /></div> : (
          <div className="lp-grid">
            <div className="lp-group">
              <div className="lp-group-title">打字练习</div>
              <div className="lp-main">{t.averageSpeed || 0}<span className="ds-muted"> 字/分</span></div>
              <div className="ds-muted">
                {t.totalRecords || 0} 次 · 准确率 {t.averageAccuracy || 0}% · 达标 {t.totalPassedCount || 0} 次
              </div>
            </div>
            <div className="lp-group">
              <div className="lp-group-title">测验</div>
              <div className="lp-main">{q.totalSubmissions || 0}<span className="ds-muted"> 次提交</span></div>
              <div className="ds-muted">平均 {q.averageScore || 0} 分</div>
            </div>
            <div className="lp-group">
              <div className="lp-group-title">作业</div>
              <div className="lp-main">{a.totalSubmissions || 0}<span className="ds-muted"> 份提交</span></div>
              <div className="ds-muted">已批阅 {a.gradedSubmissions || 0} 份 · 平均 {a.averageScore || 0} 分</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentLearningPanel;
