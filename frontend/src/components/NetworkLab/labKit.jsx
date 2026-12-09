import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Button, Progress, Tooltip } from 'antd';
import { ArrowLeftOutlined, CheckOutlined, CloseOutlined, TrophyOutlined } from '@ant-design/icons';

/**
 * 网络实验室公共部分：实验页框架（左侧实验区 + 右侧任务、知识点、检验一下）、任务进度保存、通用小组件。
 * 每个实验组件里用 useLab().done('任务 id') 标记完成任务；进度按学生保存在这台电脑上。
 */

const STORAGE_KEY = 'networkLab:v2';

const currentUserKey = () => {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        return user?._id || user?.id || user?.username || 'guest';
    } catch (e) {
        return 'guest';
    }
};

const readAll = () => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    } catch (e) {
        return {};
    }
};

/** 读取 / 保存当前学生在各实验完成的任务：{ [实验id]: [任务id] } */
export const useLabProgress = () => {
    const userKey = currentUserKey();
    const [progress, setProgress] = useState(() => readAll()[userKey] || {});

    const markDone = useCallback((experimentId, taskId) => {
        setProgress(prev => {
            const list = prev[experimentId] || [];
            if (list.includes(taskId)) return prev;
            const next = { ...prev, [experimentId]: [...list, taskId] };
            try {
                const all = readAll();
                all[userKey] = next;
                localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
            } catch (e) { /* 存不了就只在本次有效 */ }
            return next;
        });
    }, [userKey]);

    return { progress, markDone };
};

const LabContext = createContext({ done: () => {}, isDone: () => false });
export const useLab = () => useContext(LabContext);

/** 检验一下：单选小题，答对全部后完成 quiz 任务 */
const LabQuiz = ({ questions, onPassed, passed }) => {
    const [picked, setPicked] = useState({});
    const allRight = questions.every((q, i) => picked[i] === q.answer);

    useEffect(() => {
        if (allRight && !passed) onPassed();
    }, [allRight, passed, onPassed]);

    return (
        <div className="lab-quiz">
            {questions.map((q, i) => {
                const choice = picked[i];
                const answered = choice !== undefined;
                return (
                    <div key={i} className="lab-quiz-item">
                        <div className="lab-quiz-q">{i + 1}. {q.q}</div>
                        <div className="lab-quiz-options">
                            {q.options.map((opt, j) => {
                                let state = '';
                                if (answered && j === choice) state = j === q.answer ? 'is-right' : 'is-wrong';
                                return (
                                    <button
                                        key={j}
                                        type="button"
                                        className={`lab-quiz-option ${state}`}
                                        onClick={() => setPicked(prev => ({ ...prev, [i]: j }))}
                                    >
                                        <span className="lab-quiz-letter">{String.fromCharCode(65 + j)}</span>
                                        <span>{opt}</span>
                                        {state === 'is-right' && <CheckOutlined className="lab-quiz-mark" />}
                                        {state === 'is-wrong' && <CloseOutlined className="lab-quiz-mark" />}
                                    </button>
                                );
                            })}
                        </div>
                        {answered && (
                            <div className={`lab-quiz-tip ${choice === q.answer ? 'is-right' : 'is-wrong'}`}>
                                {choice === q.answer ? q.explain : '再想想'}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

/**
 * 实验页框架
 * experiment: { id, title, tasks: [{ id, text }], knowledge: [{ term, text }], quiz: [{ q, options, answer, explain }] }
 */
export const LabShell = ({ experiment, progress, markDone, onBack, children }) => {
    const doneList = progress[experiment.id] || [];
    const tasks = useMemo(() => [
        ...experiment.tasks,
        ...(experiment.quiz?.length ? [{ id: 'quiz', text: '答对“检验一下”的全部题目' }] : []),
    ], [experiment]);
    const doneCount = tasks.filter(t => doneList.includes(t.id)).length;
    const finished = doneCount === tasks.length;

    const done = useCallback(taskId => markDone(experiment.id, taskId), [markDone, experiment.id]);
    const ctx = useMemo(() => ({ done, isDone: id => doneList.includes(id) }), [done, doneList]);
    const passQuiz = useCallback(() => done('quiz'), [done]);

    return (
        <LabContext.Provider value={ctx}>
            <div className="lab-page">
                <div className="lab-page-head">
                    <Button icon={<ArrowLeftOutlined />} onClick={onBack}>实验列表</Button>
                    <div className="lab-page-title">
                        <span className="lab-page-icon">{experiment.icon}</span>
                        <h2>{experiment.title}</h2>
                    </div>
                    <div className="lab-page-progress">
                        <span>任务 {doneCount}/{tasks.length}</span>
                        <Progress percent={Math.round((doneCount / tasks.length) * 100)} showInfo={false} size="small" style={{ width: 120, margin: 0 }} />
                    </div>
                </div>

                <div className="lab-page-body">
                    <div className="lab-stage">{children}</div>

                    <aside className="lab-side">
                        <section className="lab-side-card">
                            <h4>实验任务</h4>
                            {finished && (
                                <div className="lab-finished"><TrophyOutlined /> 全部完成</div>
                            )}
                            <ul className="lab-tasks">
                                {tasks.map((task, i) => {
                                    const ok = doneList.includes(task.id);
                                    return (
                                        <li key={task.id} className={ok ? 'is-done' : ''}>
                                            <span className="lab-task-check">{ok ? <CheckOutlined /> : i + 1}</span>
                                            <span>{task.text}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>

                        {experiment.knowledge?.length > 0 && (
                            <section className="lab-side-card">
                                <h4>知识点</h4>
                                <dl className="lab-knowledge">
                                    {experiment.knowledge.map(k => (
                                        <React.Fragment key={k.term}>
                                            <dt>{k.term}</dt>
                                            <dd>{k.text}</dd>
                                        </React.Fragment>
                                    ))}
                                </dl>
                            </section>
                        )}

                        {experiment.quiz?.length > 0 && (
                            <section className="lab-side-card">
                                <h4>检验一下</h4>
                                <LabQuiz questions={experiment.quiz} passed={doneList.includes('quiz')} onPassed={passQuiz} />
                            </section>
                        )}
                    </aside>
                </div>
            </div>
        </LabContext.Provider>
    );
};

/** 实验区里的一块白色面板 */
export const LabPanel = ({ title, extra, children, className = '', bodyClassName = '' }) => (
    <section className={`lab-panel ${className}`}>
        {(title || extra) && (
            <header className="lab-panel-head">
                <h3>{title}</h3>
                {extra && <div className="lab-panel-extra">{extra}</div>}
            </header>
        )}
        <div className={`lab-panel-body ${bodyClassName}`}>{children}</div>
    </section>
);

/** 过程记录：一条条按时间排列，type: info | ok | warn | error */
export const LabLog = ({ items, empty = '还没有记录', maxHeight = 260 }) => (
    <div className="lab-log" style={{ maxHeight }}>
        {items.length === 0 && <div className="lab-empty">{empty}</div>}
        {items.map((item, i) => (
            <div key={i} className={`lab-log-item is-${item.type || 'info'}`}>
                {item.time && <span className="lab-log-time">{item.time}</span>}
                <span className="lab-log-text">{item.text}</span>
            </div>
        ))}
    </div>
);

/** 小提示图标（说明放在悬停提示里，界面不放大段文字） */
export const LabHint = ({ title }) => (
    <Tooltip title={title}>
        <span className="lab-hint">?</span>
    </Tooltip>
);

/** 数值统计块 */
export const LabStat = ({ label, value, tone }) => (
    <div className={`lab-stat ${tone ? `is-${tone}` : ''}`}>
        <div className="lab-stat-value">{value}</div>
        <div className="lab-stat-label">{label}</div>
    </div>
);

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
