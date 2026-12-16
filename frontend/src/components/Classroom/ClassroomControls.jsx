import React from 'react';
import { Tooltip } from 'antd';
import { EyeOutlined, EyeInvisibleOutlined, CheckOutlined } from '@ant-design/icons';
import './ClassroomControls.css';

/** 上课页的权限方块：图标和名称在左，开启 / 关闭在右；开为浅主色实心，关为虚线；说明放在提示里 */
export function TogglePill({ on, icon, label, tip, onChange, disabled = false }) {
  return (
    <Tooltip title={tip}>
      <span className="cc-pill-wrap">
        <button
          type="button"
          className={`cc-pill${on ? ' is-on' : ''}`}
          aria-pressed={!!on}
          disabled={disabled}
          onClick={() => onChange(!on)}
        >
          <span className="cc-pill-name">{icon}<span>{label}</span></span>
          <span className="cc-pill-state">{on ? '开启' : '关闭'}</span>
        </button>
      </span>
    </Tooltip>
  );
}

/** 一个课时活动：点名称发布 / 收回；Python 活动附测试点显示开关，测验活动附测验状态 */
function ActivityPill({ activity, onPublish, onTestCases, onQuizStatus }) {
  const on = !!activity.isPublished;
  const testCasesShown = !activity.pythonSettings?.testCases?.some(tc => tc.isHidden);
  const quiz = activity.type === 'quiz' && activity.quizSettings?.quiz;
  const quizPublished = quiz && quiz.status === 'PUBLISHED';
  return (
    <div className={`cc-act${on ? ' is-on' : ''}`}>
      <Tooltip title={on ? '已发布，点击收回' : '未发布，点击发布'}>
        <button type="button" className="cc-act-main" aria-pressed={on} onClick={() => onPublish(activity, !on)}>
          <span className="cc-dot" />
          <span className="cc-act-title">{activity.title}</span>
        </button>
      </Tooltip>
      {activity.type === 'python' && (
        <Tooltip title={testCasesShown ? '测试点已显示，点击隐藏' : '测试点已隐藏，点击显示'}>
          <button type="button" className="cc-act-sub" aria-label="测试点" onClick={() => onTestCases(activity, !testCasesShown)}>
            {testCasesShown ? <EyeOutlined /> : <EyeInvisibleOutlined />}
          </button>
        </Tooltip>
      )}
      {quiz && (
        <Tooltip title={quizPublished ? '测验已发布，点击转为草稿' : '测验是草稿，学生不能作答，点击发布'}>
          <button type="button" className={`cc-act-sub${quizPublished ? '' : ' is-warn'}`} aria-label="测验状态"
            onClick={() => onQuizStatus(activity, !quizPublished)}>
            {quizPublished ? <CheckOutlined /> : '草稿'}
          </button>
        </Tooltip>
      )}
    </div>
  );
}

/** 活动发布条：课时状态、各活动发布开关、全部发布 */
export function ActivityStrip({
  hasLesson, loading, activities, lessonStatus, publishingLesson, onPublishLesson,
  onPublish, onPublishAll, publishingAll, onTestCases, onQuizStatus,
}) {
  const publishedCount = activities.filter(a => a.isPublished).length;
  let body;
  if (loading) body = <span className="cc-muted">加载中…</span>;
  else if (!hasLesson) body = <span className="cc-muted">选择课时后在这里发布活动</span>;
  else if (!activities.length) body = <span className="cc-muted">本课时没有活动</span>;
  else {
    body = activities.map(activity => (
      <ActivityPill key={activity._id} activity={activity} onPublish={onPublish}
        onTestCases={onTestCases} onQuizStatus={onQuizStatus} />
    ));
  }
  const lessonHidden = hasLesson && lessonStatus && lessonStatus !== 'published';
  return (
    <div className="cc-row cc-activities">
      <div className="cc-act-caption">
        <span className="cc-caption">
          活动
          {hasLesson && activities.length > 0 && <span className="cc-count">{publishedCount}/{activities.length}</span>}
        </span>
        {!loading && hasLesson && publishedCount < activities.length && (
          <button type="button" className="cc-link" disabled={publishingAll} onClick={onPublishAll}>
            {publishingAll ? '发布中…' : '全部发布'}
          </button>
        )}
      </div>
      <div className="cc-act-list">
        {lessonHidden && (
          <Tooltip title="学生看不到这个课时，也不能参加其中的测验">
            <button type="button" className="cc-lesson-warn" disabled={publishingLesson} onClick={onPublishLesson}>
              课时{lessonStatus === 'archived' ? '已归档' : '是草稿'}
              <span className="cc-lesson-warn-action">{publishingLesson ? '发布中…' : '发布课时'}</span>
            </button>
          </Tooltip>
        )}
        {body}
      </div>
    </div>
  );
}
