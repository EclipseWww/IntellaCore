import React, { useState } from 'react';
import { Button, Tooltip } from 'antd';
import { DeleteOutlined, RightOutlined, TrophyOutlined } from '@ant-design/icons';
import './QuizHistory.css';

const pad = n => String(n).padStart(2, '0');
const formatTime = (time) => {
    if (!time) return '';
    const d = new Date(time);
    const now = new Date();
    const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (d.toDateString() === now.toDateString()) return `今天 ${hm}`;
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return `昨天 ${hm}`;
    const date = `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
    return d.getFullYear() === now.getFullYear() ? date : `${d.getFullYear()}年${date}`;
};
const formatDuration = (start, end) => {
    if (!start || !end) return '';
    const sec = Math.round((new Date(end) - new Date(start)) / 1000);
    if (!(sec > 0) || sec > 6 * 3600) return '';
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m ? `用时 ${m} 分${s ? ` ${s} 秒` : ''}` : `用时 ${s} 秒`;
};

const COLLAPSED = 3;

/**
 * 测验的答题记录（课时页测验活动的开始页下方）
 * submissions：已提交的记录（新的在前）；score 为答对题数
 */
const QuizHistory = ({ submissions, totalCount, showScore, isScale, onView, onDelete, viewDisabledReason }) => {
    const [expanded, setExpanded] = useState(false);
    if (!submissions.length) return null;

    const scored = showScore && !isScale && totalCount > 0;
    const best = scored ? Math.max(...submissions.map(s => s.score || 0)) : null;
    const bestId = scored ? submissions.find(s => (s.score || 0) === best)?._id : null;
    const shown = expanded ? submissions : submissions.slice(0, COLLAPSED);

    return (
        <section className="quiz-history">
            <header className="quiz-history-head">
                <h4>答题记录</h4>
                <span className="quiz-history-count">{submissions.length} 次</span>
                {scored && (
                    <span className="quiz-history-best"><TrophyOutlined /> 最佳 {best}/{totalCount}</span>
                )}
            </header>

            <ul className="quiz-history-list">
                {shown.map(sub => {
                    const score = sub.score || 0;
                    const percent = scored ? Math.round((score / totalCount) * 100) : 0;
                    const tone = percent >= 80 ? 'good' : percent >= 60 ? 'mid' : 'low';
                    const duration = formatDuration(sub.startTime, sub.submitTime);
                    const view = (
                        <Button
                            type="text"
                            size="small"
                            className="quiz-history-view"
                            disabled={!!viewDisabledReason}
                            onClick={() => onView(sub)}
                        >
                            查看 <RightOutlined />
                        </Button>
                    );
                    return (
                        <li key={sub._id} className="quiz-history-item">
                            <span className="quiz-history-no">第 {sub.attemptNumber || '?'} 次</span>
                            <span className="quiz-history-main">
                                {scored ? (
                                    <span className="quiz-history-score">
                                        <span className={`quiz-history-bar is-${tone}`}><i style={{ width: `${percent}%` }} /></span>
                                        <b>{score}/{totalCount}</b>
                                        {sub._id === bestId && submissions.length > 1 && <span className="quiz-history-tag">最佳</span>}
                                    </span>
                                ) : (
                                    <span className="quiz-history-muted">{isScale ? '已提交' : '分数未公布'}</span>
                                )}
                                <span className="quiz-history-meta">
                                    {formatTime(sub.submitTime)}
                                    {duration && <> · {duration}</>}
                                </span>
                            </span>
                            {viewDisabledReason ? <Tooltip title={viewDisabledReason}>{view}</Tooltip> : view}
                            {onDelete && (
                                <Tooltip title="删除这次记录">
                                    <Button type="text" size="small" danger icon={<DeleteOutlined />} aria-label="删除" onClick={() => onDelete(sub._id)} />
                                </Tooltip>
                            )}
                        </li>
                    );
                })}
            </ul>

            {submissions.length > COLLAPSED && (
                <Button type="link" size="small" className="quiz-history-more" onClick={() => setExpanded(v => !v)}>
                    {expanded ? '收起' : `显示全部 ${submissions.length} 次`}
                </Button>
            )}
        </section>
    );
};

export default QuizHistory;
