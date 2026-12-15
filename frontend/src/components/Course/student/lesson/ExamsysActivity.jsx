import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Spin, Tooltip, message } from 'antd';
import { DesktopOutlined } from '@ant-design/icons';
import { helpAPI } from '../../../../services/api';
import './ExamsysActivity.css';

const POLL_MS = 8000;
const fmt = n => (Math.round(Number(n || 0) * 10) / 10).toString();

/**
 * 课时中的考试系统练习：老师在考试系统中开始这张试卷后，学生点“打开考试系统”自动登录；
 * 交卷后这里显示最好成绩和每个计分项折算的平日成绩、积分（老师补登的标“老师补登”）；
 * 只评分没交卷时标“未交卷”（评分不计分）；交了卷但成绩没同步到平台时提示告诉老师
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
      const sig = res.result ? `${res.result.at}|${res.result.score}|${res.result.daily}` : '';
      if (countRef.current != null && sig !== countRef.current) onResult?.();
      countRef.current = sig;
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
  const unsynced = !result ? status?.unsynced : null;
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
            {result.submitCount > 0 && (
              <Tooltip title={`交卷 ${result.submitCount} 次，每项取最好一次`}><span className="examsys-count">已交卷</span></Tooltip>
            )}
            {result.manual && (
              <Tooltip title="老师在平台上登记的成绩"><span className="examsys-count is-manual">老师补登</span></Tooltip>
            )}
          </div>
          <div className="examsys-earned" data-testid="examsys-earned">
            <span>平日成绩 <b>{fmt(result.daily)}</b> 分</span>
            <span>积分 <b>{result.points}</b></span>
          </div>
          {result.items?.length > 0 && (
            <div className="examsys-parts">
              {result.items.map(it => (
                <Tooltip key={it.id} title={`得分率 ${fmt(it.percent)}%，满分 10 分、100 积分`}>
                  <div className="examsys-part">
                    <span>{it.label}</span>
                    <b>{fmt(it.daily)}<small>/10</small></b>
                  </div>
                </Tooltip>
              ))}
            </div>
          )}
        </div>
      )}

      {unsynced && (
        <div className="examsys-result" data-testid="examsys-unsynced">
          <div className="examsys-score">
            <b>{fmt(unsynced.score)}</b><span>/ {fmt(unsynced.maxScore)} 分</span>
            <Tooltip title="考试系统里已交卷，但成绩没有记到这个活动">
              <span className="examsys-count is-warning">成绩未同步，请告诉老师</span>
            </Tooltip>
          </div>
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
