import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Drawer, Empty, Input, InputNumber, Modal, Popconfirm, Popover, Select, Space, Switch, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import { SettingOutlined } from '@ant-design/icons';
import { helpAPI } from '../../services/api';
import { HelpTimelineModal } from './HelpTimeline';

const { Text } = Typography;

const POLL = 3000;
const IDLE_POLL = 15000;

/** 上课页：本班举手求助，页面在前台时每 3 秒刷新 */
export function useHelpQueue(classId) {
  const [data, setData] = useState(null);
  const offsetRef = useRef(0);
  const classRef = useRef(classId);
  classRef.current = classId;

  const reload = useCallback(async () => {
    if (!classId) return;
    try {
      const result = await helpAPI.classList(classId);
      if (result?.success && classRef.current === classId) {
        offsetRef.current = result.now - Date.now();
        setData(result);
      }
    } catch (error) {
      // 网络临时不通时下次再试
    }
  }, [classId]);

  // 没开启举手、也没有进行中的求助时慢一些
  const idle = !!data && !data.settings?.enabled && !data.active?.length;
  useEffect(() => {
    reload();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') reload();
    }, idle ? IDLE_POLL : POLL);
    return () => clearInterval(timer);
  }, [reload, idle]);
  useEffect(() => { setData(null); }, [classId]);

  // 上课页工具栏的开关：按班开启或关闭（关闭时进行中的求助一起结束）
  const setEnabled = useCallback(async enabled => {
    if (!classId) return;
    try {
      await helpAPI.updateSettings(classId, { enabled });
      message.success(enabled ? '已允许举手' : '已禁止举手');
    } catch (error) {
      message.error(error.response?.data?.message || '操作失败');
    }
    reload();
  }, [classId, reload]);

  const now = () => Date.now() + offsetRef.current;
  return { data, reload, now, setEnabled };
}

const STATUS = {
  waiting: { color: '#ff4d4f', label: '等老师' },
  offer: { color: '#fa8c16', label: '派单中' },
  peer: { color: '#1677ff', label: '同学帮忙' },
  teacher: { color: '#52c41a', label: '老师辅导' }
};

const kindOf = r => {
  if (r.status === 'helping') return 'peer';
  if (r.status === 'teacher') return 'teacher';
  return r.offer ? 'offer' : 'waiting';
};

/**
 * 座位图用：座位号 -> { kind, color, order, helperSeat, label, text, request }
 * label 是座位上方标签的文字：等老师、派给 D3（正在问 D3 的同学愿不愿意帮）、D3 帮忙（D3 的同学正在帮）、老师辅导
 */
export function helpBySeat(data) {
  const map = {};
  (data?.active || []).forEach((r, index) => {
    if (!r.seat) return;
    const kind = kindOf(r);
    const helperSeat = kind === 'peer' ? r.helperSeat : kind === 'offer' ? r.offer.helperSeat : '';
    map[r.seat] = {
      kind,
      color: STATUS[kind].color,
      order: index + 1,
      helperSeat,
      label: kind === 'offer' ? `派给 ${helperSeat || '同学'}` : kind === 'peer' ? `${helperSeat || '同学'} 帮忙` : STATUS[kind].label,
      text: r.text,
      request: r
    };
  });
  return map;
}

const duration = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
// 还没人处理的求助等待时间：3 分钟起橙色，5 分钟起红色
const waitColor = (kind, waited) => {
  if (kind === 'peer' || kind === 'teacher') return undefined;
  if (waited >= 5 * 60 * 1000) return '#ff4d4f';
  if (waited >= 3 * 60 * 1000) return '#fa8c16';
  return undefined;
};
const seatName = (seat, name) => [seat, name].filter(Boolean).join(' ');

/** 求助现在的处理情况，如“派给 C2 王同学 · 12秒”“D1 李同学 协助中” */
const helpStatusText = (r, now) => {
  const kind = kindOf(r);
  if (kind === 'offer') return `派给 ${seatName(r.offer.helperSeat, r.offer.helperName)} · ${Math.max(0, Math.ceil((r.offer.expiresAt - now()) / 1000))}秒`;
  if (kind === 'peer') return `${seatName(r.helperSeat, r.helperName)} ${r.helperDoneAt ? '已完成协助，待确认' : '协助中'}`;
  return STATUS[kind].label;
};
const takeTip = (r, kind) => (kind === 'peer' ? `收回 ${seatName(r.helperSeat, r.helperName)} 的单，由你去辅导` : kind === 'offer' ? `收回派给 ${seatName(r.offer.helperSeat, r.offer.helperName)} 的单，由你去辅导` : '由你去辅导，不再派给同学');
const closeToast = r => result => (result?.banMinutes
  ? `已取消，${seatName(r.seat, r.studentName)} ${result.banMinutes} 分钟内不能举手${result.auto ? '（本节课第 3 次被取消，自动禁用）' : ''}`
  : '');
const clock = t => (t ? new Date(t).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');

/**
 * “今天”记录：同一位学生同一活动、同样内容、同样结果、没人帮忙也没积分的记录合成一条（反复举手刷屏时不淹没其他记录）
 * @param {Array} closed 按结束时间从新到旧
 * @returns {Array} 每项为最新的那条记录，另加 count（条数）和 firstAt（最早的举手时间）
 */
export function groupClosed(closed = []) {
  const groups = new Map();
  const out = [];
  for (const r of closed) {
    const plain = !r.helperName && (!r.reward || r.reward.state === 'none');
    const key = plain ? [r.student, r.activityId, r.text, r.status, r.closedBy, r.banMinutes || 0].join('|') : null;
    const hit = key && groups.get(key);
    if (hit) {
      hit.count += 1;
      hit.firstAt = Math.min(hit.firstAt, r.createdAt);
      continue;
    }
    const item = { ...r, count: 1, firstAt: r.createdAt };
    if (key) groups.set(key, item);
    out.push(item);
  }
  return out;
}

/** 今天举手最多的学生（5 次及以上，最多 3 位）：[{ name, count }] */
export function frequentRaisers(requests = [], min = 5, limit = 3) {
  const counts = new Map();
  for (const r of requests) {
    const key = String(r.student);
    const cur = counts.get(key) || { name: seatName(r.seat, r.studentName), count: 0 };
    cur.count += 1;
    counts.set(key, cur);
  }
  return [...counts.values()].filter(c => c.count >= min).sort((a, b) => b.count - a.count).slice(0, limit);
}

const REWARD = {
  pending: { color: 'gold', text: '待发放' },
  awarded: { color: 'green', text: '已发放' },
  void: { color: 'default', text: '未发放' },
  revoked: { color: 'default', text: '已撤销' }
};

const call = async (fn, ok) => {
  try {
    const result = await fn();
    const text = typeof ok === 'function' ? ok(result) : ok;
    if (text) message.success(text);
    return true;
  } catch (error) {
    message.error(error.response?.data?.message || '操作失败');
    return false;
  }
};

/** 老师取消求助：可同时禁用这位学生举手几分钟（乱发求助） */
function CloseButton({ onClose }) {
  const [open, setOpen] = useState(false);
  const [minutes, setMinutes] = useState(5);
  const close = banMinutes => {
    setOpen(false);
    onClose(banMinutes);
  };
  const content = (
    <div style={{ width: 220 }}>
      <div style={{ marginBottom: 10 }}>取消这条求助？</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <InputNumber size="small" min={1} max={45} precision={0} value={minutes} onChange={v => setMinutes(v || 1)} addonAfter="分钟" style={{ width: 110 }} />
        <Button size="small" danger onClick={() => close(minutes)} data-testid="help-ban">取消并禁用</Button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button size="small" onClick={() => setOpen(false)}>不</Button>
        <Button size="small" type="primary" danger onClick={() => close(0)}>取消求助</Button>
      </div>
    </div>
  );
  return (
    <Popover trigger="click" open={open} onOpenChange={setOpen} content={content}>
      <Tooltip title={open ? '' : '可同时禁用举手几分钟；本节课第 3 次取消起自动禁用 10 分钟'}>
        <Button size="small" type="text" danger>取消</Button>
      </Tooltip>
    </Popover>
  );
}

function TagEditor({ request, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(request.tag);
  if (!editing) {
    return (
      <Tooltip title="改标签：同一活动同样标签的求助一起改">
        <Tag style={{ cursor: 'pointer', marginInlineEnd: 0 }} color={request.tagBy === 'teacher' ? 'blue' : undefined} onClick={() => { setValue(request.tag); setEditing(true); }}>
          {request.tag || '无标签'}
        </Tag>
      </Tooltip>
    );
  }
  const save = async () => {
    const tag = value.trim();
    setEditing(false);
    if (!tag || tag === request.tag) return;
    if (await call(() => helpAPI.setTag(request._id, tag))) onSaved();
  };
  return <Input size="small" autoFocus maxLength={20} value={value} style={{ width: 120 }} onChange={e => setValue(e.target.value)} onPressEnter={save} onBlur={save} />;
}

/** 数字设置：失去焦点、回车或点上下箭头时保存（打字过程中不保存） */
export function NumberSetting({ value, onSave, ...props }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const commit = v => {
    if (v != null && v !== value) onSave(v);
  };
  return (
    <InputNumber
      size="small"
      style={{ width: 100 }}
      value={draft}
      onChange={setDraft}
      onBlur={() => commit(draft)}
      onPressEnter={() => commit(draft)}
      onStep={commit}
      {...props}
    />
  );
}

/** 可以选择显示举手按钮的活动类型 */
export const HELP_TYPE_OPTIONS = [
  { value: 'practice', label: '练习' },
  { value: 'python', label: 'Python' },
  { value: 'spreadsheet', label: '电子表格' },
  { value: 'flowchart', label: '流程图' },
  { value: 'html', label: '网页' },
  { value: 'fillblank', label: '填空' },
  { value: 'quiz', label: '可重做的测验' },
  { value: 'examsys', label: '考试系统练习' }
];

/** 举手参数（上课页齿轮和“举手 → 设置”共用） */
export const HELP_FIELDS = [
  { key: 'types', label: '可举手的活动', types: true, tip: '这些活动显示举手按钮；测验只给老师，不派给同学' },
  { key: 'peerEnabled', label: '派给同学', switch: true, tip: '先派给附近已完成本活动的同学，其次平日成绩 A+、A 的同学，最后是考试系统练习里掌握了所选知识点的同学；测验不派' },
  { key: 'points', label: '基础积分', props: { min: 0, max: 500, step: 10 } },
  { key: 'radius', label: '距离', props: { min: 0, max: 20, addonAfter: '座' }, tip: '只派给离求助者这个直线距离以内的同学（斜对角约 1.4，设为 2 时含斜对角、不含斜后方隔一个），0 为不限' },
  { key: 'offerSeconds', label: '等待接单', props: { min: 5, max: 60, addonAfter: '秒' } },
  { key: 'maxMultiplier', label: '最高倍数', props: { min: 1, max: 5, step: 0.5 }, tip: '被拒绝或超时一次、多等 1 分钟各加 10%，求助的人比空闲的同学多时加 20%' },
  { key: 'maxRequests', label: '每节课举手', props: { min: 0, max: 20, addonAfter: '次' }, tip: '每人每节课最多举手几次，0 为不限；自己取消、还没叫来人的不算' },
  { key: 'examPass', label: '考试系统完成线', props: { min: 1, max: 100, addonAfter: '%' }, tip: '考试系统练习评分达到满分的这个比例，算做完了，可以派单帮别人' }
];

export const helpFieldLabel = field => (field.tip
  ? <Tooltip title={field.tip}><span style={{ borderBottom: '1px dashed #bfbfbf' }}>{field.label}</span></Tooltip>
  : field.label);

export const helpFieldControl = (field, settings, save) => {
  if (field.switch) return <Switch size="small" checked={!!settings[field.key]} onChange={v => save({ [field.key]: v })} />;
  if (field.types) {
    return (
      <Select
        size="small"
        mode="multiple"
        style={{ width: 220 }}
        maxTagCount="responsive"
        placeholder="不显示举手"
        options={HELP_TYPE_OPTIONS}
        getPopupContainer={trigger => trigger.parentNode}
        value={settings.types || []}
        onChange={v => save({ types: v })}
      />
    );
  }
  return <NumberSetting value={settings[field.key]} onSave={v => save({ [field.key]: v })} {...field.props} />;
};

function SettingsPanel({ classId, settings, onSaved }) {
  const save = async patch => {
    if (await call(() => helpAPI.updateSettings(classId, patch))) onSaved();
  };
  return (
    <div style={{ width: 320 }}>
      {HELP_FIELDS.map(field => (
        <div key={field.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 10 }}>
          {helpFieldLabel(field)}
          {helpFieldControl(field, settings, save)}
        </div>
      ))}
    </div>
  );
}

/**
 * 整理标签：本班今天的求助按活动、标签分组，老师逐个改名（改成同一个名字即合并）。
 * 点“AI 生成”时才调用大模型给出建议；AI 不可用时照样可以手动改。
 */
export function TagTidyModal({ open, onClose, classId, onSaved }) {
  const [groups, setGroups] = useState([]);
  const [names, setNames] = useState({});
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !classId) return undefined;
    let cancelled = false;
    setLoading(true);
    helpAPI.tagGroups(classId)
      .then(result => {
        if (cancelled) return;
        const list = result?.groups || [];
        setGroups(list);
        setNames(Object.fromEntries(list.map(g => [g.key, g.tag])));
      })
      .catch(() => { if (!cancelled) message.error('获取标签失败'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, classId]);

  const generate = async () => {
    setGenerating(true);
    try {
      const result = await helpAPI.suggestTags(classId);
      const list = result?.groups || [];
      setGroups(list);
      setNames(prev => Object.fromEntries(list.map(g => [g.key, g.suggested || prev[g.key] || g.tag])));
    } catch (error) {
      message.error(error.response?.data?.message || 'AI 服务暂时不可用');
    } finally {
      setGenerating(false);
    }
  };

  const changed = groups.filter(g => (names[g.key] || '').trim() && names[g.key].trim() !== g.tag);
  const apply = async () => {
    setSaving(true);
    const ok = await call(
      () => helpAPI.applyTags(classId, changed.map(g => ({ activityId: g.activityId, from: g.tag, to: names[g.key].trim() }))),
      result => `已更新 ${result.count} 条`
    );
    setSaving(false);
    if (ok) {
      onSaved();
      onClose();
    }
  };

  let lastActivity = null;
  return (
    <Modal
      title="整理标签"
      open={open}
      onCancel={onClose}
      width={560}
      footer={[
        <Tooltip key="ai" title="用 AI 给每组起名，意思相同的合并">
          <Button onClick={generate} loading={generating} disabled={!groups.length}>AI 生成</Button>
        </Tooltip>,
        <Button key="ok" type="primary" onClick={apply} loading={saving} disabled={!changed.length}>
          {changed.length ? `应用 ${changed.length} 项` : '应用'}
        </Button>
      ]}
    >
      {loading ? null : !groups.length ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="今天还没有求助" />
      ) : (
        <div style={{ maxHeight: 460, overflowY: 'auto' }}>
          {groups.map(g => {
            const header = g.activityId !== lastActivity;
            lastActivity = g.activityId;
            const edited = (names[g.key] || '').trim() !== g.tag;
            return (
              <React.Fragment key={g.key}>
                {header && <div style={{ margin: '12px 0 6px', fontWeight: 600 }}>{g.activityTitle || '未命名活动'}</div>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
                  <Tooltip title={g.texts.join(' / ')}>
                    <Text style={{ width: 170 }} ellipsis>{g.tag || '无标签'} <Text type="secondary">{g.count}</Text></Text>
                  </Tooltip>
                  <Text type="secondary">→</Text>
                  <Input
                    size="small"
                    maxLength={20}
                    value={names[g.key] ?? ''}
                    onChange={e => setNames(prev => ({ ...prev, [g.key]: e.target.value }))}
                    style={{ flex: 1, ...(edited ? { borderColor: 'var(--c-primary, #1677ff)' } : {}) }}
                  />
                </div>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

const MATCH_BY = {
  manual: { color: 'purple', text: '手动关联' },
  name: { color: 'green', text: '姓名' },
  username: { color: 'blue', text: '学号' },
  ip: { color: 'cyan', text: 'IP' }
};

function ExamLinksTab({ classId, examSession, students, onSaved }) {
  const [onlyUnmatched, setOnlyUnmatched] = useState(false);
  const [savingKey, setSavingKey] = useState('');
  const links = examSession?.links || [];
  const unmatchedCount = links.filter(l => !l.student).length;
  const visible = onlyUnmatched ? links.filter(l => !l.student) : links;
  const options = (students || []).map(s => ({
    value: s._id,
    label: `${s.seatNumber ? `${s.seatNumber} ` : ''}${s.name || ''}${s.username ? ` (${s.username})` : ''}`
  }));

  const bind = async (link, studentId) => {
    setSavingKey(link.identityKey);
    const ok = await call(
      () => helpAPI.examBind(classId, {
        identityKey: link.identityKey,
        examName: link.examName,
        examNumber: link.examNumber,
        ip: link.ip,
        studentId: studentId || null
      }),
      studentId ? '已关联' : '已解除关联'
    );
    setSavingKey('');
    if (ok) onSaved();
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <Tag color={examSession.active ? 'green' : 'default'} style={{ marginInlineEnd: 0 }}>
          {examSession.active ? '实时同步中' : `最近同步 ${clock(examSession.lastSyncAt)}`}
        </Tag>
        <Text strong ellipsis style={{ maxWidth: 160 }}>{examSession.title}</Text>
        <Text type="secondary" style={{ fontSize: 12 }}>
          已关联 {links.length - unmatchedCount}/{links.length}
        </Text>
        <span style={{ flex: 1 }} />
        {unmatchedCount > 0 && (
          <Switch
            size="small"
            checked={onlyUnmatched}
            onChange={setOnlyUnmatched}
            checkedChildren={`未关联 ${unmatchedCount}`}
            unCheckedChildren={`未关联 ${unmatchedCount}`}
          />
        )}
      </div>
      {!visible.length ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={links.length ? '全部已关联' : '暂无在线考生'} />
      ) : (
        visible.map(l => {
          const badge = l.student ? (MATCH_BY[l.matchBy] || { color: 'green', text: '已关联' }) : { color: 'orange', text: '未关联' };
          return (
            <div
              key={l.clientId || l.identityKey}
              style={{
                padding: '8px 10px',
                marginBottom: 8,
                borderRadius: 6,
                background: l.student ? '#fafafa' : '#fff7e6',
                border: `1px solid ${l.student ? '#f0f0f0' : '#ffd591'}`
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Text strong>{l.examName || '未登录'}</Text>
                {l.examNumber && <Text type="secondary" style={{ fontSize: 12 }}>#{l.examNumber}</Text>}
                {l.ip && <Text type="secondary" style={{ fontSize: 12 }}>{l.ip}</Text>}
                <span style={{ flex: 1 }} />
                {l.score != null && (
                  <Tooltip title={l.submitted ? '交卷的最好成绩' : '评分不计分，交卷后计分'}>
                    <Text style={{ fontSize: 12, color: l.submitted ? 'var(--c-primary, #1677ff)' : '#d46b08', fontWeight: 500 }}>
                      {l.submitted ? '已交卷' : '已评分，未交卷'} {l.score}{l.maxScore ? `/${l.maxScore}` : '分'}
                    </Text>
                  </Tooltip>
                )}
                <Tag color={badge.color} style={{ marginInlineEnd: 0 }}>{badge.text}</Tag>
              </div>
              <Select
                size="small"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择对应的平台学生"
                style={{ width: '100%' }}
                loading={savingKey === l.identityKey}
                value={l.student || undefined}
                options={options}
                onChange={v => bind(l, v || null)}
              />
            </div>
          );
        })
      )}
    </div>
  );
}

/** 举手列表（上课页右侧抽屉） */
/**
 * 座位图上点举手的座位：在学生卡片里直接看这条求助并处理（接手辅导、完成、取消），不用打开举手列表
 * onDone：处理成功后调用（关掉卡片）
 */
export function HelpSeatPanel({ request: r, now, reload, onDone }) {
  const kind = kindOf(r);
  const waited = now() - r.createdAt;
  const late = waitColor(kind, waited);
  const act = async (fn, ok) => {
    if (await call(fn, ok)) {
      if (reload) reload();
      if (onDone) onDone();
    }
  };
  return (
    <div data-help-panel>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
        <Tooltip title={r.declined ? `${r.declined} 位同学没接` : ''}>
          <span style={{ color: STATUS[kind].color, fontWeight: 600 }}>{helpStatusText(r, now)}</span>
        </Tooltip>
        <span style={{ color: late || '#8c8c8c', fontWeight: late ? 600 : 400 }}>等了 {duration(waited)}</span>
        {r.teacherOnly && <Tag style={{ marginInlineEnd: 0 }}>找老师</Tag>}
        {r.overLimit && <Tag style={{ marginInlineEnd: 0 }}>超次数</Tag>}
      </div>
      <div style={{ margin: '4px 0 8px', wordBreak: 'break-all' }}>
        <Text type="secondary" style={{ fontSize: 12 }}>{r.activityTitle} · </Text>{r.skills?.length ? r.skills.join('、') : r.text}
        {r.skills?.length > 0 && r.note && <div><Text type="secondary" style={{ fontSize: 12 }}>备注：</Text>{r.note}</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        {kind !== 'teacher' && (
          <Tooltip title={takeTip(r, kind)}>
            <Button size="small" onClick={() => act(() => helpAPI.take(r._id))}>接手辅导</Button>
          </Tooltip>
        )}
        <Tooltip title={kind === 'peer' ? '同学帮忙解决，进入积分结算' : ''}>
          <Button size="small" type="primary" autoInsertSpace={false} onClick={() => act(() => helpAPI.done(r._id))}>完成</Button>
        </Tooltip>
        <CloseButton onClose={minutes => act(() => helpAPI.close(r._id, minutes), closeToast(r))} />
      </div>
    </div>
  );
}

export function HelpQueueDrawer({ open, onClose, classId, data, reload, now, students = [], initialTab = 'active' }) {
  const [timelineId, setTimelineId] = useState(null);
  const closeTimeline = useCallback(() => setTimelineId(null), []);
  const [tab, setTab] = useState(initialTab);
  const [tidyOpen, setTidyOpen] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(timer);
  }, [open]);

  const active = data?.active || [];
  const closed = data?.closed || [];
  const frequent = frequentRaisers([...active, ...closed]);
  const act = async (fn, ok) => {
    if (await call(fn, ok)) reload();
  };

  const statusText = r => helpStatusText(r, now);

  const renderActive = r => {
    const kind = kindOf(r);
    return (
      <div key={r._id} style={{ padding: '10px 12px', borderLeft: `3px solid ${STATUS[kind].color}`, background: '#fafafa', borderRadius: 6, marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Tooltip title={r.helped ? `本节课已得到帮助 ${r.helped} 次` : '本节课首次求助'}>
            <Text strong>{seatName(r.seat, r.studentName)}</Text>
          </Tooltip>
          {(() => {
            const waited = now() - r.createdAt;
            const color = waitColor(kind, waited);
            const text = <Text type={color ? undefined : 'secondary'} strong={!!color} style={{ fontSize: 12, color }}>{duration(waited)}</Text>;
            return color ? <Tooltip title="等待较久，优先处理">{text}</Tooltip> : text;
          })()}
          {r.teacherOnly && (
            <Tooltip title="选了“其他问题”，只给老师">
              <Tag color="default" style={{ marginInlineEnd: 0 }}>找老师</Tag>
            </Tooltip>
          )}
          {r.overLimit && (
            <Tooltip title="本节课举手次数已满，只派给老师">
              <Tag color="default" style={{ marginInlineEnd: 0 }}>超次数</Tag>
            </Tooltip>
          )}
          <span style={{ flex: 1 }} />
          <Tooltip title={r.declined ? `${r.declined} 位同学没接` : ''}>
            <Text style={{ fontSize: 12, color: STATUS[kind].color }}>{statusText(r)}</Text>
          </Tooltip>
        </div>
        <div style={{ margin: '4px 0', wordBreak: 'break-all' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.activityTitle} · </Text>{r.skills?.length ? r.skills.join('、') : r.text}
          {r.skills?.length > 0 && r.note && <div data-testid="help-note"><Text type="secondary" style={{ fontSize: 12 }}>备注：</Text>{r.note}</div>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <TagEditor request={r} onSaved={reload} />
          <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setTimelineId(r._id)}>流转</Button>
          <span style={{ flex: 1 }} />
          {kind !== 'teacher' && (
            <Tooltip title={takeTip(r, kind)}>
              <Button size="small" onClick={() => act(() => helpAPI.take(r._id))}>接手辅导</Button>
            </Tooltip>
          )}
          <Tooltip title={kind === 'peer' ? '同学帮忙解决，进入积分结算' : ''}>
            <Button size="small" type="primary" onClick={() => act(() => helpAPI.done(r._id))}>完成</Button>
          </Tooltip>
          <CloseButton onClose={minutes => act(() => helpAPI.close(r._id, minutes), closeToast(r))} />
        </div>
      </div>
    );
  };

  const outcome = r => {
    if (r.status === 'cancelled') return r.closedBy === 'teacher' ? `老师取消${r.banMinutes ? ` · 禁用 ${r.banMinutes} 分钟` : ''}` : '自己取消';
    if (r.status === 'expired') return '下课关闭';
    if (r.helperName) return `${seatName(r.helperSeat, r.helperName)} 帮忙`;
    return r.closedBy === 'teacher' ? '老师解决' : '自己解决';
  };

  const renderClosed = r => {
    const reward = REWARD[r.reward?.state];
    return (
      <div key={r._id} style={{ padding: '8px 0', borderBottom: '1px solid #f0f0f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Text>{seatName(r.seat, r.studentName)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.count > 1 && clock(r.firstAt) !== clock(r.createdAt) ? `${clock(r.firstAt)}–${clock(r.createdAt)}` : clock(r.createdAt)}</Text>
          {r.count > 1 && <Tag color="orange" style={{ marginInlineEnd: 0 }} data-testid="help-repeat">×{r.count}</Tag>}
          <span style={{ flex: 1 }} />
          <Text type="secondary" style={{ fontSize: 12 }}>{outcome(r)}</Text>
          {reward && (
            <Tooltip title={r.reward.reason || ''}>
              <Tag color={reward.color} style={{ marginInlineEnd: 0 }}>{reward.text} {r.reward.points}</Tag>
            </Tooltip>
          )}
          {(r.reward?.state === 'pending' || r.reward?.state === 'awarded') && (
            <Popconfirm title={`撤销 ${r.helperName} 的 ${r.reward.points} 积分？`} okText="撤销" cancelText="不" onConfirm={() => act(() => helpAPI.revoke(r._id), '已撤销')}>
              <Button size="small" type="link" style={{ padding: 0 }}>撤销</Button>
            </Popconfirm>
          )}
          <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setTimelineId(r._id)}>流转</Button>
        </div>
        <div style={{ fontSize: 12, color: '#8c8c8c', wordBreak: 'break-all' }}>{r.activityTitle} · {r.skills?.length ? r.skills.join('、') : r.text}{r.skills?.length > 0 && r.note ? ` · 备注：${r.note}` : ''}{r.tag ? ` · ${r.tag}` : ''}</div>
      </div>
    );
  };

  return (
    <Drawer
      title={`举手 ${active.length}`}
      placement="right"
      width={420}
      open={open}
      onClose={onClose}
      mask={false}
      extra={data?.settings && (
        <Space>
          <Button size="small" onClick={() => setTidyOpen(true)}>整理标签</Button>
          <Popover trigger="click" placement="bottomRight" content={<SettingsPanel classId={classId} settings={data.settings} onSaved={reload} />}>
            <Button size="small" icon={<SettingOutlined />} />
          </Popover>
        </Space>
      )}
    >
      {(data?.clusters || []).map(c => (
        <div key={`${c.activityId}-${c.tag}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', marginBottom: 8, borderRadius: 6, background: '#fff7e6', border: '1px solid #ffd591' }}>
          <Text strong>{c.ids.length} 人</Text>
          <Text>{c.tag}</Text>
          <Text type="secondary" style={{ fontSize: 12 }} ellipsis>{c.activityTitle}</Text>
          <span style={{ flex: 1 }} />
          <Popconfirm title={`${c.ids.length} 条一起完成？`} okText="完成" cancelText="不" onConfirm={() => act(() => helpAPI.batchDone(classId, c.ids), r => `已完成 ${r.count} 条`)}>
            <Button size="small">全部完成</Button>
          </Popconfirm>
        </div>
      ))}
      <Tabs
        activeKey={tab}
        onChange={setTab}
        size="small"
        items={[
          {
            key: 'active',
            label: `进行中 ${active.length}`,
            children: active.length
              ? active.map(renderActive)
              : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={data && !data.inClass ? '没在上课' : '没有人举手'} />
          },
          {
            key: 'closed',
            label: `今天 ${closed.length}`,
            children: closed.length ? (
              <>
                {frequent.length > 0 && (
                  <Tooltip title="今天举手 5 次及以上">
                    <div data-testid="help-frequent" style={{ fontSize: 12, color: '#d46b08', marginBottom: 4 }}>
                      举手最多：{frequent.map(c => `${c.name} ${c.count}`).join(' · ')}
                    </div>
                  </Tooltip>
                )}
                {groupClosed(closed).map(renderClosed)}
              </>
            ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有记录" />
          },
          ...(data?.examSession ? [{
            key: 'exam',
            label: `考试关联 ${data.examSession.links.filter(l => l.student).length}/${data.examSession.links.length}`,
            children: <ExamLinksTab classId={classId} examSession={data.examSession} students={students} onSaved={reload} />
          }] : [])
        ]}
      />
      <TagTidyModal open={tidyOpen} onClose={() => setTidyOpen(false)} classId={classId} onSaved={reload} />
      <HelpTimelineModal requestId={timelineId} onClose={closeTimeline} />
    </Drawer>
  );
}
