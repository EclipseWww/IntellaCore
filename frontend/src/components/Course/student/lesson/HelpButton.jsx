import React, { useEffect, useState } from 'react';
import { Button, Input, Popconfirm } from 'antd';
import { helpAPI } from '../../../../services/api';
import { seatName, useHelp, useHelpBusy } from '../../../Help/HelpDesk';

const MAX_SKILLS = 3;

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
  // 表格、演示文稿类活动：先选需要帮助的知识点（最多 3 个，或“其他问题”），文字为补充说明
  const [skillGroups, setSkillGroups] = useState([]);
  const [other, setOther] = useState('其他问题');
  const [picked, setPicked] = useState([]);
  useHelpBusy(!available);

  // 打开面板时加载本活动的常见问题和知识点
  const activityId = activity?._id;
  useEffect(() => {
    if (!open || !lessonId || !activityId || state?.mine) return;
    let cancelled = false;
    helpAPI.tags(lessonId, activityId)
      .then(data => {
        if (cancelled) return;
        setTags(data?.tags || []);
        setSkillGroups(data?.skillGroups || []);
        if (data?.other) setOther(data.other);
      })
      .catch(() => { if (!cancelled) { setTags([]); setSkillGroups([]); } });
    return () => { cancelled = true; };
  }, [open, lessonId, activityId, state?.mine]);
  useEffect(() => { setPicked([]); setText(''); }, [activityId]);

  // 撤销冷却：本节课撤销过两次以上，撤销后要等一会儿（越撤越久）；或老师禁用了举手（服务器给剩余毫秒数，本地倒计时）
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [, setTick] = useState(0);
  const cooldownMs = state?.cooldownMs || 0;
  useEffect(() => { setCooldownUntil(cooldownMs > 0 ? Date.now() + cooldownMs : 0); }, [cooldownMs, state?.now]);
  const waitSeconds = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
  useEffect(() => {
    if (!open || waitSeconds <= 0) return undefined;
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(timer);
  }, [open, waitSeconds]);

  const pickSkill = skillGroups.length > 0;
  const isOther = picked.includes(other);
  const full = picked.length >= MAX_SKILLS;
  // 选了知识点就能提交；选“其他问题”或没有知识点的活动要写问题
  const ready = pickSkill ? picked.length > 0 && (!isOther || !!text.trim()) : !!text.trim();
  // 知识点可多选（最多 3 个）；“其他问题”只能单独选
  const toggle = s => setPicked(list => {
    if (list.includes(s)) return list.filter(x => x !== s);
    if (s === other) return [other];
    const rest = list.filter(x => x !== other);
    return rest.length >= MAX_SKILLS ? rest : [...rest, s];
  });

  const raise = () => act(async () => {
    await helpAPI.raise({ lessonId, activityId, text: text.trim(), ...(pickSkill ? { skills: picked } : {}) });
    setText('');
    setPicked([]);
  });

  const mine = state?.mine;
  if (!state) return null;
  // 举手按钮：本班开启、当前活动可以举手、而且是老师选的活动类型时显示；已经举手时一直显示（查看状态、放下手）
  const typeOk = !state.types || state.types.includes(activity?.type);
  const showButton = !!mine || (state.enabled && canRaise && typeOk);

  const statusLine = () => {
    if (!mine) return null;
    if (mine.status === 'helping' && mine.helperDone) return `${seatName(mine.helperSeat, mine.helperName)} 已完成协助，请确认`;
    if (mine.status === 'helping') return `${seatName(mine.helperSeat, mine.helperName)} 已确认，请等待`;
    if (mine.status === 'teacher') return '老师已确认，请等待';
    if (mine.offer) return `正在匹配 · ${seatName(mine.offer.helperSeat, mine.offer.helperName)}`;
    return `${mine.teacherOnly ? '等待老师' : '排队中'} · 第 ${mine.position || 1} 位`;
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
                      <Button onClick={() => act(() => helpAPI.resolve(mine._id, false))} disabled={busy}>未解决</Button>
                    ) : state.cancels >= 1 ? (
                      <Popconfirm
                        title={`撤销后 ${state.nextMinutes || 1} 分钟内不能再举手`}
                        okText="撤销"
                        cancelText="继续等待"
                        onConfirm={() => act(async () => { await helpAPI.cancel(mine._id); setOpen(false); })}
                      >
                        <Button disabled={busy}>撤销求助</Button>
                      </Popconfirm>
                    ) : (
                      <Button onClick={() => act(async () => { await helpAPI.cancel(mine._id); setOpen(false); })} disabled={busy}>撤销求助</Button>
                    )}
                    {mine.status === 'open' && state.cancels >= 1 ? (
                      <Popconfirm
                        title={`还没人来，算作撤销，${state.nextMinutes || 1} 分钟内不能再举手`}
                        okText="已解决"
                        cancelText="继续等待"
                        onConfirm={() => act(async () => { await helpAPI.resolve(mine._id, true); setOpen(false); })}
                      >
                        <Button type="primary" loading={busy}>已解决</Button>
                      </Popconfirm>
                    ) : (
                      <Button type="primary" onClick={() => act(async () => { await helpAPI.resolve(mine._id, true); setOpen(false); })} loading={busy}>已解决</Button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="help-panel-title">
                    {pickSkill ? '需要帮助的知识点' : '遇到的问题'}
                    {pickSkill && <span className="help-skill-count">最多选 {MAX_SKILLS} 个</span>}
                  </div>
                  {pickSkill && (
                    <div className="help-skills" data-testid="help-skills">
                      {skillGroups.map(g => (
                        <div key={g.name} className="help-skill-group">
                          {skillGroups.length > 1 && <div className="help-skill-name">{g.name}</div>}
                          <div className="help-tags">
                            {g.skills.map(s => (
                              <button type="button" key={s} className={`help-tag${picked.includes(s) ? ' on' : ''}`} disabled={full && !picked.includes(s)} onClick={() => toggle(s)}>{s}</button>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="help-tags">
                        <button type="button" className={`help-tag${isOther ? ' on' : ''}`} onClick={() => toggle(other)}>{other}（找老师）</button>
                      </div>
                    </div>
                  )}
                  {(!pickSkill || isOther) && tags.length > 0 && (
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
                    placeholder={pickSkill ? (isOther ? '写清楚遇到的问题' : '补充说明（可不填）') : (activity ? `${activity.title}：` : '')}
                    onPressEnter={event => {
                      if (!event.shiftKey && ready && waitSeconds <= 0) {
                        event.preventDefault();
                        raise();
                      }
                    }}
                  />
                  {waitSeconds > 0 ? (
                    <div className="help-notice" data-testid="help-cooldown">
                      {state.banned
                        ? `老师暂停了你的举手，${Math.ceil(waitSeconds / 60)} 分钟后可以再举手`
                        : `刚撤销过求助，先回顾一下题目、自己再试一试，${waitSeconds >= 60 ? `${Math.ceil(waitSeconds / 60)} 分钟` : `${waitSeconds} 秒`}后可以再举手`}
                    </div>
                  ) : state.notice ? (
                    <div className="help-notice" data-testid="help-notice">{state.notice}</div>
                  ) : null}
                  <div className="help-card-actions">
                    <Button type="primary" block onClick={raise} loading={busy} disabled={!ready || !activityId || !state.enabled || waitSeconds > 0}>提交求助</Button>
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
