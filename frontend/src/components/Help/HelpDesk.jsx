import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Outlet } from 'react-router-dom';
import { Button, Progress, Tooltip, message } from 'antd';
import { helpAPI, POINTS_MAYBE_CHANGED } from '../../services/api';
import { notifyPointsChange } from '../../services/achievementService';
import { ClassNoticeModal } from './ClassNotices';
import './Help.css';

// 有事时每 3 秒查询（派单只等 15 秒），页面在后台或本班没开启举手时慢一些
const FAST = 3000;
const SLOW = 10000;
const IDLE = 20000;

export const seatName = (seat, name) => [seat, name].filter(Boolean).join(' ');

// 记住已经提示过的积分结果（刷新页面后不再重复提示）
const SEEN_KEY = 'help-reward-seen';
const readSeen = () => {
  try { return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY)) || []); } catch (e) { return new Set(); }
};

const HelpContext = createContext(null);

/** 举手状态（学生页面）：{ state, refresh, act, busy } */
export const useHelp = () => useContext(HelpContext);

/** 页面告诉全站：现在不能接单（测验、打字考核中） */
export function useHelpBusy(busy) {
  const ctx = useContext(HelpContext);
  const addBusy = ctx?.addBusy;
  useEffect(() => {
    if (!busy || !addBusy) return undefined;
    return addBusy();
  }, [busy, addBusy]);
}

// 游戏等全屏时，卡片放进全屏元素里才看得到
function useFullscreenElement() {
  const [el, setEl] = useState(() => document.fullscreenElement || null);
  useEffect(() => {
    const onChange = () => setEl(document.fullscreenElement || null);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  return el;
}

/**
 * 学生端全站的举手：定时查询状态，在任何页面弹出派单卡片（别人求助）、帮忙卡片（接单后）、
 * “帮好了”确认卡片（自己求助时），并提示积分结果。课时页的举手按钮从这里读状态。
 */
export function HelpProvider({ children }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  const offsetRef = useRef(0);
  const seenRef = useRef(readSeen());
  const busyCountRef = useRef(0);
  const fullscreenEl = useFullscreenElement();

  // 只派单给正在看本网站的同学：页面在前台、窗口有焦点（切到 Excel、PPT 时没有焦点），而且不在测验、打字考核中
  const refresh = useCallback(async () => {
    try {
      const looking = !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
      const data = await helpAPI.me(busyCountRef.current === 0 && looking);
      if (!data?.success) return;
      offsetRef.current = data.now - Date.now();
      setState(data);
      // 积分随这里一起查，顶栏不再单独轮询
      if (typeof data.points === 'number') notifyPointsChange(data.points);
      for (const r of data.rewards || []) {
        const key = `${r._id}:${r.state}`;
        if (seenRef.current.has(key)) continue;
        seenRef.current.add(key);
        if (r.state === 'awarded') {
          message.success(`协助 ${r.studentName} 完成，+${r.points} 积分`);
          window.dispatchEvent(new Event(POINTS_MAYBE_CHANGED));
        }
        else if (r.state === 'pending') message.info(`积分待发放：${r.studentName} 提交并提高得分后到账 ${r.points} 积分`);
        else if (r.state === 'void') message.warning(`本次未计积分：${r.reason}`);
      }
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seenRef.current].slice(-50)));
    } catch (error) {
      // 网络临时不通时下次再试
    }
  }, []);

  const addBusy = useCallback(() => {
    busyCountRef.current += 1;
    refresh();
    return () => {
      busyCountRef.current -= 1;
      refresh();
    };
  }, [refresh]);

  const hasWork = !!(state?.mine || state?.offer || state?.helping);
  const interval = !state?.enabled && !hasWork ? IDLE : (document.hidden ? SLOW : FAST);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, interval);
    const onVisible = () => { if (!document.hidden) refresh(); };
    // 切回网页、或从 Excel 等窗口回来时马上告诉服务器（可以接单了）；离开时也告诉
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    window.addEventListener('blur', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('blur', refresh);
    };
  }, [refresh, interval]);

  const offer = state?.offer;
  const offerId = offer?._id;

  // 派单倒计时
  useEffect(() => {
    if (!offerId) return undefined;
    const timer = setInterval(() => setTick(t => t + 1), 250);
    return () => clearInterval(timer);
  }, [offerId]);

  // 有人求助时标题闪烁
  useEffect(() => {
    if (!offerId) return undefined;
    const original = document.title;
    let on = false;
    const timer = setInterval(() => {
      on = !on;
      document.title = on ? '【同学求助】' : original;
    }, 800);
    return () => {
      clearInterval(timer);
      document.title = original;
    };
  }, [offerId]);

  const act = useCallback(async (fn, okText) => {
    setBusy(true);
    try {
      await fn();
      if (okText) message.success(okText);
      return true;
    } catch (error) {
      message.error(error.response?.data?.message || '操作失败');
      return false;
    } finally {
      setBusy(false);
      refresh();
    }
  }, [refresh]);

  // 课堂通知：点了“知道了”马上关掉，不等下一次查询
  const [ackedNotices, setAckedNotices] = useState(() => new Set());
  const unreadNotices = (state?.notices || []).filter(n => !n.read && !ackedNotices.has(n._id));
  const readNotices = useCallback(async ids => {
    await Promise.all(ids.map(id => helpAPI.readNotice(id).catch(() => {})));
    setAckedNotices(prev => new Set([...prev, ...ids]));
  }, []);

  const value = useMemo(() => ({ state, refresh, act, busy, addBusy }), [state, refresh, act, busy, addBusy]);

  const helping = state?.helping;
  const mine = state?.mine;
  const remaining = offer ? Math.max(0, offer.expiresAt - (Date.now() + offsetRef.current)) : 0;
  const total = (offer?.seconds || 15) * 1000;

  const cards = (
    <div className="help-cards">
      {offer && (
        <div className="help-card help-offer">
          <div className="help-card-head">
            <span className="help-card-title">求助请求 · {seatName(offer.seat, offer.studentName)}</span>
            <span className="help-points">+{offer.points} 积分</span>
          </div>
          <div className="help-card-sub">{offer.activityTitle}</div>
          {offer.text && <div className="help-card-text">{offer.text}</div>}
          <Progress percent={Math.round((remaining / total) * 100)} showInfo={false} size="small" strokeColor="#fa8c16" />
          <div className="help-card-actions">
            <Button onClick={() => act(() => helpAPI.decline(offer._id))} disabled={busy}>暂不接单</Button>
            <Button type="primary" onClick={() => act(() => helpAPI.accept(offer._id), '已接单')} loading={busy}>接单</Button>
          </div>
        </div>
      )}

      {helping && !offer && (
        <div className="help-card help-helping">
          <div className="help-card-head">
            <span className="help-card-title">协助中 · {seatName(helping.seat, helping.studentName)}</span>
            <Tooltip title="对方确认已解决（或你点“完成协助”后 2 分钟未回应），且举手后提交了这个活动，积分到账">
              <span className="help-points">+{helping.points} 积分</span>
            </Tooltip>
          </div>
          {helping.text && <div className="help-card-text">{helping.text}</div>}
          <div className="help-card-hint">请对方指出卡在哪一步，讲清思路，由对方自己操作</div>
          {/* 只有“完成协助”：只让自己可以接下一单，解决没有由求助者确认。帮忙时人不在座位上，被别人点了也不影响结果；不放“转交他人” */}
          <div className="help-card-actions">
            <Button size="small" type="primary" onClick={() => act(() => helpAPI.finish(helping._id), '已完成，等待对方确认')} loading={busy}>完成协助</Button>
          </div>
        </div>
      )}

      {mine?.status === 'helping' && (
        <div className="help-card help-helping">
          <div className="help-card-title">{seatName(mine.helperSeat, mine.helperName)} {mine.helperDone ? '已完成协助，请确认' : '已确认，请等待'}</div>
          <div className="help-card-text">{mine.text}</div>
          <div className="help-card-actions">
            <Button size="small" onClick={() => act(() => helpAPI.resolve(mine._id, false))} disabled={busy}>未解决</Button>
            <Button size="small" type="primary" onClick={() => act(() => helpAPI.resolve(mine._id, true))} loading={busy}>已解决</Button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <HelpContext.Provider value={value}>
      {children}
      {createPortal(cards, fullscreenEl || document.body)}
      <ClassNoticeModal notices={unreadNotices} onRead={readNotices} container={fullscreenEl} />
    </HelpContext.Provider>
  );
}

/** 学生路由外层：所有学生页面都能收到派单 */
export function HelpLayout() {
  return (
    <HelpProvider>
      <Outlet />
    </HelpProvider>
  );
}

export default HelpProvider;
