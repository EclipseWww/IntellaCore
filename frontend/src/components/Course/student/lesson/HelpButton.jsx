import React, { useEffect, useState } from 'react';
import { Button, Input } from 'antd';
import { helpAPI } from '../../../../services/api';
import { seatName, useHelp, useHelpBusy } from '../../../Help/HelpDesk';

/** 举手图标（SVG，学生机是 Win7，不用 emoji） */
export const HandIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 11V6a2 2 0 0 0-4 0" />
    <path d="M14 10V4a2 2 0 0 0-4 0v2" />
    <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
    <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.83L7 15" />
  </svg>
);

/**
 * 课时页的举手按钮和面板。状态、派单卡片由全站的 HelpProvider 负责。
 * @param {boolean} canRaise 当前活动可以举手（阅读、视频，只能提交一次的测验、打字考核不能）
 * @param {boolean} available 当前活动可以接单（不在测验、打字考核中）
 * @param {boolean} stacked AI 助手按钮显示时，放在它上面
 */
const HelpButton = ({ lessonId, activity, canRaise = true, available = true, stacked = false }) => {
  const help = useHelp();
  const state = help?.state;
  const busy = !!help?.busy;
  const act = help?.act;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [tags, setTags] = useState([]);
  useHelpBusy(!available);

  // 打开面板时加载本活动的常见问题
  const activityId = activity?._id;
  useEffect(() => {
    if (!open || !lessonId || !activityId || state?.mine) return;
    let cancelled = false;
    helpAPI.tags(lessonId, activityId)
      .then(data => { if (!cancelled) setTags(data?.tags || []); })
      .catch(() => { if (!cancelled) setTags([]); });
    return () => { cancelled = true; };
  }, [open, lessonId, activityId, state?.mine]);

  const raise = () => act(async () => {
    await helpAPI.raise({ lessonId, activityId, text: text.trim() });
    setText('');
  });

  const mine = state?.mine;
  if (!state) return null;
  // 举手按钮：本班开启、当前活动可以举手、而且是老师选的活动类型时显示；已经举手时一直显示（查看状态、放下手）
  const typeOk = !state.types || state.types.includes(activity?.type);
  const showButton = !!mine || (state.enabled && canRaise && typeOk);
  const left = state.left;

  const statusLine = () => {
    if (!mine) return null;
    if (mine.status === 'helping' && mine.helperDone) return `${seatName(mine.helperSeat, mine.helperName)} 说帮好了`;
    if (mine.status === 'helping') return `${seatName(mine.helperSeat, mine.helperName)} 正在过来`;
    if (mine.status === 'teacher') return '老师正在过来';
    if (mine.offer) return `正在请 ${seatName(mine.offer.helperSeat, mine.offer.helperName)}`;
    return `等老师 · 第 ${mine.position || 1} 位`;
  };

  return (
    <>
      {showButton && (
        <div className={`floating-help${stacked ? ' stacked' : ''}`}>
          <Button
            shape="circle"
            size="large"
            className={`floating-help-btn${mine ? ' raised' : ''}${open ? ' active' : ''}`}
            icon={<HandIcon />}
            title="举手"
            onClick={() => setOpen(!open)}
          />
          {open && (
            <div className="help-panel">
              {mine ? (
                <>
                  <div className="help-panel-title">{statusLine()}</div>
                  <div className="help-card-sub">{mine.activityTitle}</div>
                  <div className="help-card-text">{mine.text}</div>
                  <div className="help-card-actions">
                    {mine.status === 'helping' ? (
                      <Button onClick={() => act(() => helpAPI.resolve(mine._id, false))} disabled={busy}>没解决</Button>
                    ) : (
                      <Button onClick={() => act(async () => { await helpAPI.cancel(mine._id); setOpen(false); })} disabled={busy}>放下手</Button>
                    )}
                    <Button type="primary" onClick={() => act(async () => { await helpAPI.resolve(mine._id, true); setOpen(false); })} loading={busy}>解决了</Button>
                  </div>
                </>
              ) : left === 0 ? (
                <div className="help-panel-title">本节课的举手次数用完了</div>
              ) : (
                <>
                  <div className="help-panel-title">
                    卡在哪里？
                    {left != null && <span className="help-left">还能举手 {left} 次</span>}
                  </div>
                  {tags.length > 0 && (
                    <div className="help-tags">
                      {tags.map(tag => (
                        <button type="button" key={tag} className={`help-tag${text === tag ? ' on' : ''}`} onClick={() => setText(tag)}>{tag}</button>
                      ))}
                    </div>
                  )}
                  <Input.TextArea
                    value={text}
                    onChange={event => setText(event.target.value)}
                    maxLength={50}
                    showCount
                    autoSize={{ minRows: 2, maxRows: 3 }}
                    placeholder={activity ? `${activity.title}：` : ''}
                    onPressEnter={event => {
                      if (!event.shiftKey && text.trim()) {
                        event.preventDefault();
                        raise();
                      }
                    }}
                  />
                  <div className="help-card-actions">
                    <Button type="primary" block onClick={raise} loading={busy} disabled={!text.trim() || !activityId || !state.enabled}>举手</Button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default HelpButton;
