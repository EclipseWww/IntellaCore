import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Spin, Tooltip, message } from 'antd';
import { DesktopOutlined } from '@ant-design/icons';
import { helpAPI } from '../../../../services/api';
import './ExamsysActivity.css';

const POLL_MS = 8000;
const PART_LABELS = { operation: '操作题', objective: '选择判断题', typing: '打字题' };
const fmt = n => (Math.round(Number(n || 0) * 10) / 10).toString();

/**
 * 课时中的考试系统练习：老师在考试系统中开始这张试卷后，学生点“打开考试系统”自动登录；
 * 交卷后这里显示最好成绩；只评分没交卷时显示评分成绩并标“未交卷”（评分不计分）
 */
const ExamsysActivity = ({ lessonId, activity, onResult }) => {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const countRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await helpAPI.examActivity(lessonId, activity._id);
      setStatus(res);
      setError('');
      const count = res.result?.count || 0;
      if (countRef.current != null && count !== countRef.current) onResult?.();
      countRef.current = count;
    } catch (e) {
      setError(e.response?.data?.message || '加载失败');
    }
  }, [lessonId, activity._id, onResult]);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const open = async () => {
    setOpening(true);
    try {
      const res = await helpAPI.examLaunch(lessonId, activity._id);
      window.location.href = res.url;
      message.success('正在打开考试系统');
    } catch (e) {
      message.error(e.response?.data?.message || '打开失败');
      load();
    } finally {
      setOpening(false);
    }
  };

  const title = status?.paperTitle || activity.examsysSettings?.paperTitle || '';
  if (!status && !error) return <div className="lesson-loading-block"><Spin><div style={{ height: 80 }} /></Spin></div>;

  const result = status?.result;
  const preview = !result ? status?.preview : null;
  return (
    <div className="examsys-activity">
      <div className="examsys-head">
        <DesktopOutlined className="examsys-icon" />
        <div className="examsys-title">
          <div className="examsys-paper">{title || '考试系统练习'}</div>
          <div className={`examsys-state${status?.running ? ' is-running' : ''}`}>
            {error || (status.running ? '考试系统正在进行这张试卷' : '等待老师开始')}
          </div>
        </div>
        <Tooltip title={status?.running ? '' : '老师在考试系统中开始这张试卷后可以打开'}>
          <Button type="primary" size="large" onClick={open} loading={opening} disabled={!status?.running}>
            打开考试系统
          </Button>
        </Tooltip>
      </div>

      {result && (
        <div className="examsys-result">
          <div className="examsys-score">
            <b>{fmt(result.score)}</b><span>/ {fmt(result.maxScore)} 分</span>
            <Tooltip title={`交卷 ${result.count} 次，取最好一次`}><span className="examsys-count">已交卷</span></Tooltip>
          </div>
          {result.parts?.length > 0 && (
            <div className="examsys-parts">
              {result.parts.map(p => (
                <div key={`${p.kind}:${p.key || ''}`} className="examsys-part">
                  <span>{p.label || PART_LABELS[p.kind] || p.kind}</span>
                  <b>{fmt(p.score)}/{fmt(p.maxScore)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {preview && (
        <div className="examsys-result" data-testid="examsys-preview">
          <div className="examsys-score">
            <b>{fmt(preview.score)}</b><span>/ {fmt(preview.maxScore)} 分</span>
            <Tooltip title="交卷后计入成绩和积分">
              <span className="examsys-count is-pending">已评分，未交卷</span>
            </Tooltip>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamsysActivity;
