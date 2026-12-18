import React, { useState } from 'react';
import { Badge, Button, Input, Popconfirm, Popover, message } from 'antd';
import { helpAPI } from '../../services/api';
import { BellIcon, noticeTime } from '../Help/ClassNotices';
import './ClassNoticeButton.css';

const MAX_LENGTH = 200;
export const QUICK_PHRASES = ['请保存并提交作品', '还剩 5 分钟', '请看大屏幕', '请安静'];

/**
 * 上课页工具栏：给正在上课的本班发课堂通知，学生必须点“知道了”。
 * 已发通知和已读人数来自举手列表的轮询（useHelpQueue），不单独查询。
 */
export default function ClassNoticeButton({ classId, notices = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    setSending(true);
    try {
      await helpAPI.sendNotice(classId, value);
      message.success('已发送');
      setText('');
      onChange?.();
    } catch (error) {
      message.error(error.response?.data?.message || '发送失败');
    } finally {
      setSending(false);
    }
  };

  const revoke = async id => {
    try {
      await helpAPI.revokeNotice(classId, id);
      message.success('已撤回');
      onChange?.();
    } catch (error) {
      message.error(error.response?.data?.message || '撤回失败');
    }
  };

  const content = (
    <div className="cn-panel">
      <Input.TextArea
        value={text}
        onChange={e => setText(e.target.value)}
        maxLength={MAX_LENGTH}
        showCount
        autoSize={{ minRows: 2, maxRows: 5 }}
        placeholder="通知内容"
        aria-label="通知内容"
      />
      <div className="cn-quick">
        {QUICK_PHRASES.map(p => (
          <button type="button" key={p} className="cn-chip" onClick={() => setText(p)}>{p}</button>
        ))}
      </div>
      <Button type="primary" block onClick={send} loading={sending} disabled={!text.trim()}>发送</Button>
      {notices.length > 0 && (
        <div className="cn-sent">
          {notices.map(n => (
            <div key={n._id} className="cn-sent-item">
              <div className="cn-sent-text">{n.text}</div>
              <div className="cn-sent-meta">
                <span>{noticeTime(n.at)}</span>
                <span>已读 {n.readCount}/{n.total}</span>
                <Popconfirm title="撤回这条通知？" okText="撤回" cancelText="取消" onConfirm={() => revoke(n._id)}>
                  <Button type="link" size="small" danger>撤回</Button>
                </Popconfirm>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen} trigger="click" placement="bottomRight" title="课堂通知" content={content}>
      <Badge count={notices.length} offset={[-5, 5]} color="var(--c-primary, #1677ff)">
        <Button icon={<span className="anticon"><BellIcon size={15} /></span>}>通知</Button>
      </Badge>
    </Popover>
  );
}
