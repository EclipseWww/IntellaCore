import React, { useState } from 'react';
import { Badge, Button, Modal, Popover } from 'antd';
import './ClassNotices.css';

export const BellIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </svg>
);

export const noticeTime = at => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const NoticeList = ({ notices }) => (
  <div className="class-notice-list">
    {notices.map(n => (
      <div key={n._id} className="class-notice-item">
        <div className="class-notice-text">{n.text}</div>
        <div className="class-notice-time">{noticeTime(n.at)}</div>
      </div>
    ))}
  </div>
);

/**
 * 学生端：没读过的课堂通知弹窗，必须点“知道了”（一次确认全部）。
 * 由 HelpProvider 渲染，数据来自 /help/me 的轮询；游戏全屏时放进全屏元素里。
 */
export function ClassNoticeModal({ notices, onRead, container }) {
  const [sending, setSending] = useState(false);
  if (!notices.length) return null;
  const confirm = async () => {
    setSending(true);
    try {
      await onRead(notices.map(n => n._id));
    } finally {
      setSending(false);
    }
  };
  return (
    <Modal
      open
      centered
      width={440}
      closable={false}
      maskClosable={false}
      keyboard={false}
      getContainer={() => container || document.body}
      zIndex={2000}
      className="class-notice-modal"
      title={<span className="class-notice-title"><BellIcon size={18} />课堂通知</span>}
      footer={<Button type="primary" onClick={confirm} loading={sending}>知道了</Button>}
    >
      <NoticeList notices={notices} />
    </Modal>
  );
}

/** 学生顶栏：本节课的课堂通知，点开回看；下课后不显示 */
export function ClassNoticeBell({ notices }) {
  if (!notices?.length) return null;
  const list = [...notices].reverse();
  return (
    <Popover
      trigger="click"
      placement="bottomRight"
      title="本节课通知"
      content={<div className="class-notice-popover"><NoticeList notices={list} /></div>}
    >
      <Badge count={notices.length} size="small" offset={[-4, 4]}>
        <button type="button" className="class-notice-bell" aria-label="课堂通知">
          <BellIcon size={18} />
        </button>
      </Badge>
    </Popover>
  );
}

export default ClassNoticeBell;
