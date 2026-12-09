import React, { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Space, message, Popconfirm, Typography, Tooltip, Tag, Select } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, DesktopOutlined, CheckOutlined, CloseOutlined, QrcodeOutlined } from '@ant-design/icons';
import { classroomLayoutAPI } from '../../services/api';

const { Text, Paragraph } = Typography;

const seatLabel = (row, col) => `${String.fromCharCode(65 + col)}${row + 1}`;
// 帮助文字：鼠标悬停时显示
const Hint = ({ title, children }) => (
  <Tooltip title={title} mouseEnterDelay={0.3}>
    <span style={{ cursor: 'help' }}>{children}</span>
  </Tooltip>
);
const errorText = (error, fallback) => error?.response?.data?.message || fallback;

const IP_RE = /\b(\d{1,3}(?:\.\d{1,3}){3})\b/;
const SEAT_RE = /\b([A-Za-z])\s*0*(\d{1,2})\b/;

/**
 * 解析老师粘贴的 IP 表：每行一台电脑，含 IP 和座位号（如“172.30.147.71  A1”），
 * 顺序不限，可从 Excel 直接复制两列；没有 IP 的行（如表头）跳过。
 */
function parseIpTable(text, rows, cols) {
  const entries = [];
  const outside = [];
  const unknown = [];
  const duplicates = [];
  const seenIp = new Set();
  const seenSeat = new Set();
  String(text || '').split(/\r?\n/).forEach(line => {
    const ipMatch = IP_RE.exec(line);
    if (!ipMatch) return;
    const ip = ipMatch[1];
    const seatMatch = SEAT_RE.exec(line.replace(ip, ' '));
    if (!seatMatch) { unknown.push(line.trim()); return; }
    const col = seatMatch[1].toUpperCase().charCodeAt(0) - 65;
    const row = Number(seatMatch[2]) - 1;
    const label = seatLabel(row, col);
    if (row < 0 || row >= rows || col >= cols) { outside.push(label); return; }
    if (seenIp.has(ip) || seenSeat.has(label)) { duplicates.push(`${label} ${ip}`); return; }
    seenIp.add(ip);
    seenSeat.add(label);
    entries.push({ row, col, ip, label });
  });
  return { entries, outside, unknown, duplicates };
}

const SOURCE_TEXT = { student: '学生选座', teacher: '老师调整座位（旧版本）', legacy: '原有座位（旧版本生成）', manual: '老师填写', import: '导入 IP 表', register: '登记页确认' };
const STATUS_STYLE = {
  none: { background: '#fff', border: '1px dashed #d9d9d9' },
  pending: { background: '#fff7e6', border: '1px solid #ffd591' },
  confirmed: { background: '#f6ffed', border: '1px solid #b7eb8f' }
};

/**
 * 机房座位与电脑（全校共用，电脑 IP 固定）。
 * 自动记录的为“待确认”，老师确认后才用于自动调座位；老师直接填写的为“已确认”。
 */
const SeatIpEditor = ({ layout, open, onClose, onSaved }) => {
  const [cells, setCells] = useState({});
  const [loadedAt, setLoadedAt] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const load = () => {
    if (!layout) return;
    setLoading(true);
    classroomLayoutAPI.getLayout(layout._id)
      .then(detail => {
        const map = {};
        (detail.seats || []).forEach(s => { map[`${s.row},${s.col}`] = { ...s, status: s.status || 'pending' }; });
        setCells(map);
        setLoadedAt(new Date().toISOString());
        setDirty(false);
      })
      .catch(() => message.error('读取机房座位记录失败'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) load();
  }, [open, layout]);

  if (!layout) return null;
  const { rows, cols } = layout;
  const list = Object.values(cells).filter(c => c.ip);
  const pendingCount = list.filter(c => c.status !== 'confirmed').length;
  const confirmedCount = list.length - pendingCount;

  const update = (key, patch) => {
    setCells(prev => ({ ...prev, [key]: { ...prev[key], ...patch } }));
    setDirty(true);
  };
  const editIp = (key, ip) => update(key, { ip, status: 'confirmed', source: 'manual', note: undefined });
  const clearCell = key => {
    setCells(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDirty(true);
  };
  const confirmAll = () => {
    setCells(prev => Object.fromEntries(Object.entries(prev).map(([k, c]) => [k, { ...c, status: 'confirmed' }])));
    setDirty(true);
  };

  const parsed = parseIpTable(importText, rows, cols);
  // 导入：表里的座位直接为已确认；同一台电脑原来登记在别的座位的记录去掉
  const applyImport = () => {
    if (!parsed.entries.length) {
      message.warning('没有识别到 IP 和座位号');
      return;
    }
    setCells(prev => {
      const ips = new Set(parsed.entries.map(e => e.ip));
      const next = Object.fromEntries(Object.entries(prev).filter(([, c]) => !ips.has(c.ip)));
      parsed.entries.forEach(e => {
        next[`${e.row},${e.col}`] = { row: e.row, col: e.col, ip: e.ip, status: 'confirmed', source: 'import', note: '导入 IP 表', updatedAt: new Date().toISOString() };
      });
      return next;
    });
    setDirty(true);
    setImportOpen(false);
    setImportText('');
    message.success(`已填入 ${parsed.entries.length} 个座位`);
  };

  const save = async () => {
    const seats = Object.entries(cells)
      .filter(([, c]) => c.ip && c.ip.trim())
      .map(([key, c]) => {
        const [row, col] = key.split(',').map(Number);
        return { row, col, ip: c.ip.trim(), status: c.status, source: c.source, note: c.note, updatedAt: c.updatedAt };
      });
    try {
      setSaving(true);
      const res = await classroomLayoutAPI.updateLayout(layout._id, { seats, loadedAt });
      const changed = res?.seatSync?.changed || 0;
      message.success(changed ? `已保存，${changed} 名学生的座位已更新` : '已保存');
      onSaved();
    } catch (error) {
      message.error(errorText(error, '保存失败'));
    } finally {
      setSaving(false);
    }
  };

  // 与上课页座位图方向一致（老师视角）：讲台在下方，第 1 排靠近讲台，A 列在右侧
  const grid = [];
  for (let r = rows - 1; r >= 0; r--) {
    for (let c = cols - 1; c >= 0; c--) {
      const key = `${r},${c}`;
      const cell = cells[key];
      const status = cell?.ip ? (cell.status === 'confirmed' ? 'confirmed' : 'pending') : 'none';
      const tip = cell?.ip && [
        SOURCE_TEXT[cell.source] && `来源：${SOURCE_TEXT[cell.source]}`,
        cell.note,
        cell.updatedAt && `时间：${new Date(cell.updatedAt).toLocaleString('zh-CN')}`
      ].filter(Boolean).join('\n');
      grid.push(
        <div key={key} className={`rs-cell is-${status}`} style={{ ...STATUS_STYLE[status], borderRadius: 6, padding: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <Tooltip title={tip ? <span style={{ whiteSpace: 'pre-line' }}>{tip}</span> : null}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>{seatLabel(r, c)}</span>
              {status === 'pending' && <Text type="warning" style={{ fontSize: 11, marginLeft: 4 }}>待确认</Text>}
              {status === 'confirmed' && <Text type="success" style={{ fontSize: 11, marginLeft: 4 }}>已确认</Text>}
            </Tooltip>
            {cell?.ip && (
              <span>
                {status === 'pending' && (
                  <Tooltip title="确认">
                    <CheckOutlined style={{ color: '#52c41a', cursor: 'pointer', marginRight: 6 }} onClick={() => update(key, { status: 'confirmed' })} />
                  </Tooltip>
                )}
                <Tooltip title="清空">
                  <CloseOutlined style={{ color: '#999', cursor: 'pointer' }} onClick={() => clearCell(key)} />
                </Tooltip>
              </span>
            )}
          </div>
          <Input
            size="small"
            value={cell?.ip || ''}
            placeholder="未登记"
            onChange={e => editIp(key, e.target.value)}
          />
        </div>
      );
    }
  }

  return (
    <Modal
      title={<Hint title="学生座位跟随绑定的电脑。电脑确认后，座位图按绑定显示；老师调座位时，绑定一并改为新座位的电脑。">座位与电脑：{layout.name}</Hint>}
      className="room-modal"
      rootClassName="room-modal-root"
      open={open}
      onCancel={() => {
        if (!dirty) { onClose(); return; }
        Modal.confirm({ title: '放弃未保存的修改？', okText: '放弃', cancelText: '继续编辑', onOk: onClose, className: 'room-modal', rootClassName: 'room-modal-root' });
      }}
      onOk={save}
      okText="保存"
      confirmLoading={saving}
      width={Math.min(1200, Math.max(680, cols * 140 + 80))}
    >
      <Space style={{ marginBottom: 12 }} wrap>
        <Hint title="待确认：学生首次选座时自动记录，确认后才生效"><Text>已确认 {confirmedCount}/{rows * cols}{pendingCount > 0 && <Text type="warning"> · 待确认 {pendingCount}</Text>}</Text></Hint>
        <Tooltip title="将待确认记录全部设为已确认"><Button type="primary" disabled={!pendingCount} onClick={confirmAll}>全部确认</Button></Tooltip>
        <Tooltip title="从 Excel 粘贴 IP 和座位号"><Button onClick={() => setImportOpen(true)}>导入 IP 表</Button></Tooltip>
        <Popconfirm title="清空全部记录？" onConfirm={() => { setCells({}); setDirty(true); }} okText="清空" cancelText="取消">
          <Tooltip title="只清空电脑记录，学生座位不变"><Button danger>全部清空</Button></Tooltip>
        </Popconfirm>
      </Space>
      {loading ? <Text type="secondary">加载中…</Text> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(120px, 1fr))`, gap: 8, overflowX: 'auto' }}>
            {grid}
          </div>
          <div className="seat-desk" style={{ textAlign: 'center', marginTop: 12, padding: 8, background: '#fafafa', border: '1px dashed #d9d9d9', borderRadius: 6 }}>
            讲台
          </div>
        </>
      )}
      <Modal
        title={<Hint title="每行一个 IP 和座位号，顺序不限，表头自动跳过。A1 即 A 列第 1 排。">导入 IP 表</Hint>}
        className="room-modal"
        rootClassName="room-modal-root"
        open={importOpen}
        onCancel={() => setImportOpen(false)}
        onOk={applyImport}
        okText={`填入 ${parsed.entries.length} 个`}
        okButtonProps={{ disabled: !parsed.entries.length }}
        width={560}
      >
        <Input.TextArea
          rows={10}
          value={importText}
          onChange={e => setImportText(e.target.value)}
          placeholder={'从 Excel 粘贴 IP 和座位号两列\n172.30.147.71\tA1\n172.30.147.72\tA2'}
        />
        {importText.trim() && (
          <div style={{ marginTop: 8, fontSize: 13 }}>
            <div>识别到 {parsed.entries.length} 台</div>
            {parsed.outside.length > 0 && <div><Text type="warning">超出范围：{parsed.outside.join('、')}</Text></div>}
            {parsed.duplicates.length > 0 && <div><Text type="warning">重复：{parsed.duplicates.join('、')}</Text></div>}
            {parsed.unknown.length > 0 && <div><Text type="warning">{parsed.unknown.length} 行无座位号</Text></div>}
          </div>
        )}
      </Modal>
    </Modal>
  );
};

/**
 * 登记电脑：开启后得到登记码和登记页地址。可用教室管理软件把地址推送到所有学生电脑，
 * 打开登记页的电脑会出现在下面的“待确认的电脑”里，老师在教师机上逐台或一次确认；
 * 也可以在学生电脑上点座位确认。没开登记时，列表里也有按学生绑定推断出来的电脑。2 小时后自动失效。
 */
const RegistrationModal = ({ layout, open, onClose }) => {
  const [reg, setReg] = useState(null);
  const [progress, setProgress] = useState(null);
  const [computers, setComputers] = useState(null);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(null);

  const refresh = async () => {
    try {
      const [detail, list] = await Promise.all([
        classroomLayoutAPI.getLayout(layout._id),
        classroomLayoutAPI.getComputers(layout._id)
      ]);
      const seats = (detail.seats || []).filter(s => s.row < detail.rows && s.col < detail.cols);
      const confirmed = seats.filter(s => s.status === 'confirmed').length;
      setProgress({ confirmed, pending: seats.length - confirmed, total: detail.rows * detail.cols });
      const active = detail.registration?.code && new Date(detail.registration.expiresAt) > new Date();
      setReg(active ? { code: detail.registration.code, expiresAt: detail.registration.expiresAt } : null);
      setComputers(list.computers || []);
    } catch (e) {
      // 忽略，下次再刷新
    }
  };

  useEffect(() => {
    if (!open || !layout) return undefined;
    setEdits({});
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [open, layout]);

  if (!layout) return null;
  const link = reg ? `${window.location.origin}/room-register?code=${reg.code}` : '';
  const seatOptions = [];
  for (let r = 0; r < layout.rows; r++) {
    for (let c = 0; c < layout.cols; c++) seatOptions.push({ value: seatLabel(r, c), label: seatLabel(r, c) });
  }
  const list = computers || [];
  const isConfirmedRow = row => row.current?.status === 'confirmed';
  const defaultSeat = row => (isConfirmedRow(row) ? row.current.seat : (row.suggestedSeat || row.current?.seat || null));
  const seatOf = row => edits[row.ip] ?? defaultSeat(row);
  // 一次确认：推断可靠、还没确认、老师没有改过座位的电脑
  const bulkRows = list.filter(row => row.reliable && !isConfirmedRow(row) && (edits[row.ip] ?? row.suggestedSeat) === row.suggestedSeat);

  const start = async () => {
    setBusy(true);
    try {
      setReg(await classroomLayoutAPI.startRegistration(layout._id));
    } catch (e) {
      message.error(errorText(e, '开启登记失败'));
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    setBusy(true);
    try {
      await classroomLayoutAPI.stopRegistration(layout._id);
      setReg(null);
      message.success('已结束登记');
    } catch (e) {
      message.error(errorText(e, '结束登记失败'));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (items, key, replace = false) => {
    setConfirming(key);
    try {
      const res = await classroomLayoutAPI.confirmComputers(layout._id, items, replace);
      const failed = res.results.filter(r => !r.ok);
      if (items.length === 1 && failed.length === 1 && failed[0].conflict) {
        Modal.confirm({
          title: '确认替换',
          className: 'room-modal',
          rootClassName: 'room-modal-root',
          content: failed[0].message,
          okText: '替换',
          cancelText: '取消',
          onOk: () => confirm(items, key, true)
        });
        return;
      }
      const synced = res.synced ? `，${res.synced} 名学生座位已更新` : '';
      if (failed.length) {
        Modal.warning({
          title: `${failed.length} 台未确认`,
          className: 'room-modal',
          rootClassName: 'room-modal-root',
          content: (
            <div style={{ maxHeight: 240, overflowY: 'auto' }}>
              {failed.map(f => <div key={f.ip}>{f.ip} → {f.seat}：{f.message}</div>)}
            </div>
          )
        });
      } else {
        message.success(`已确认 ${res.confirmed} 台电脑${synced}`);
      }
      setEdits(prev => {
        const next = { ...prev };
        res.results.filter(r => r.ok).forEach(r => delete next[r.ip]);
        return next;
      });
      refresh();
    } catch (e) {
      message.error(errorText(e, '确认失败'));
    } finally {
      setConfirming(null);
    }
  };

  const columns = [
    {
      title: '电脑',
      key: 'ip',
      width: 170,
      render: (_, row) => (
        <>
          <Text code>{row.ip}</Text>
          {row.online && <Tooltip title="登记页已打开"><Tag color="green" style={{ marginLeft: 6 }}>在线</Tag></Tooltip>}
        </>
      )
    },
    {
      title: '当前记录',
      key: 'current',
      width: 110,
      render: (_, row) => {
        if (row.current) {
          return isConfirmedRow(row)
            ? <Text type="success">{row.current.seat} 已确认</Text>
            : <Text type="warning">{row.current.seat} 待确认</Text>;
        }
        return row.otherRoom ? <Text type="secondary">在“{row.otherRoom}”</Text> : <Text type="secondary">没有</Text>;
      }
    },
    {
      title: <Hint title="绑定该电脑的学生中，最多人坐的座位。灰色表示不可靠。">推断</Hint>,
      key: 'suggest',
      render: (_, row) => (
        <Tooltip
          title={<>
            {!row.reliable && row.problem && <div style={{ marginBottom: 4 }}>{row.problem}</div>}
            {row.students.map((st, i) => <div key={i}>{st.className} {st.name}：{st.seat || '无座位'}</div>)}
          </>}
        >
          <span style={{ cursor: 'default' }}>
            {row.suggestedSeat
              ? <Text type={row.reliable ? undefined : 'secondary'} strong={row.reliable}>{row.suggestedSeat} <Text type="secondary">{row.agree}/{row.seated}</Text></Text>
              : <Text type="secondary">—</Text>}
          </span>
        </Tooltip>
      )
    },
    {
      title: '座位',
      key: 'seat',
      width: 110,
      render: (_, row) => (
        <Select
          size="small"
          showSearch
          style={{ width: 90 }}
          placeholder="选择"
          value={seatOf(row) || undefined}
          options={seatOptions}
          onChange={v => setEdits(prev => ({ ...prev, [row.ip]: v }))}
        />
      )
    },
    {
      title: '',
      key: 'action',
      width: 80,
      render: (_, row) => {
        const seat = seatOf(row);
        const same = isConfirmedRow(row) && seat === row.current.seat;
        return (
          <Button
            size="small"
            type={same ? 'default' : 'primary'}
            disabled={!seat || same}
            loading={confirming === row.ip}
            onClick={() => confirm([{ ip: row.ip, seat }], row.ip)}
          >
            {same ? '已确认' : '确认'}
          </Button>
        );
      }
    }
  ];

  return (
    <Modal title={<Hint title="把登记页推送到学生电脑，在教师机或学生电脑上确认座位。确认后，绑定该电脑的学生座位随之更新。">登记电脑：{layout.name}</Hint>} open={open} onCancel={onClose} footer={null} width={920} className="room-modal" rootClassName="room-modal-root">
      {progress && <Paragraph type="secondary"><Hint title="已确认的电脑 / 座位总数">已确认 {progress.confirmed}/{progress.total}</Hint></Paragraph>}
      {reg ? (
        <>
          <div style={{ marginBottom: 8 }}>
            <Hint title="登记码，仅供老师使用"><Text strong style={{ fontSize: 28, letterSpacing: 6 }}>{reg.code}</Text></Hint>
            <Text type="secondary" style={{ marginLeft: 12 }}>
              {new Date(reg.expiresAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 失效
            </Text>
          </div>
          <Paragraph><Hint title="用教室管理软件推送到学生电脑，或在浏览器打开 /room-register 输入登记码"><Text copyable={{ text: link }}>{link}</Text></Hint></Paragraph>
          <Space style={{ marginBottom: 16 }}>
            <Button onClick={start} loading={busy}>延长 2 小时</Button>
            <Button danger onClick={stop} loading={busy}>结束登记</Button>
          </Space>
        </>
      ) : (
        <div style={{ marginBottom: 16 }}>
          <Tooltip title="生成登记码，2 小时内有效"><Button type="primary" icon={<QrcodeOutlined />} onClick={start} loading={busy}>开启登记</Button></Tooltip>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0', flexWrap: 'wrap', gap: 8 }}>
        <Hint title="已打开登记页的电脑，以及有学生绑定但未确认的电脑"><Text strong>待确认的电脑 {list.length}</Text></Hint>
        <Popconfirm
          title={`按推断确认 ${bulkRows.length} 台电脑？`}
          okText="确认"
          cancelText="取消"
          disabled={!bulkRows.length}
          onConfirm={() => confirm(bulkRows.map(row => ({ ip: row.ip, seat: row.suggestedSeat })), 'bulk')}
        >
          <Tooltip title="仅确认推断可靠的电脑：至少 2 名学生、70% 以上坐同一座位、无冲突">
            <Button type="primary" disabled={!bulkRows.length} loading={confirming === 'bulk'}>
              全部按推断确认 {bulkRows.length}
            </Button>
          </Tooltip>
        </Popconfirm>
      </div>
      <Table
        size="small"
        rowKey="ip"
        loading={computers === null}
        dataSource={list}
        columns={columns}
        pagination={list.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
        locale={{ emptyText: '没有待确认的电脑' }}
      />
    </Modal>
  );
};

const ClassroomLayoutManagement = () => {
  const [layouts, setLayouts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingLayout, setEditingLayout] = useState(null);
  const [ipLayout, setIpLayout] = useState(null);
  const [regLayout, setRegLayout] = useState(null);
  const [form] = Form.useForm();

  const fetchLayouts = async () => {
    try {
      setLoading(true);
      const data = await classroomLayoutAPI.getLayouts();
      setLayouts(data || []);
    } catch (error) {
      message.error('获取机房列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLayouts();
  }, []);

  const handleSubmit = async (values) => {
    try {
      if (editingLayout) {
        await classroomLayoutAPI.updateLayout(editingLayout._id, values);
        message.success('机房已更新');
      } else {
        await classroomLayoutAPI.createLayout(values);
        message.success('机房已创建');
      }
      setModalVisible(false);
      form.resetFields();
      setEditingLayout(null);
      fetchLayouts();
    } catch (error) {
      message.error(errorText(error, editingLayout ? '更新失败' : '创建失败'));
    }
  };

  const handleEdit = (record) => {
    setEditingLayout(record);
    form.setFieldsValue(record);
    setModalVisible(true);
  };

  const handleDelete = async (id) => {
    try {
      await classroomLayoutAPI.deleteLayout(id);
      message.success('删除成功');
      fetchLayouts();
    } catch (error) {
      message.error(errorText(error, '删除失败'));
    }
  };

  const columns = [
    { title: '机房名称', dataIndex: 'name', key: 'name' },
    { title: '描述', dataIndex: 'description', key: 'description' },
    { title: '行数', dataIndex: 'rows', key: 'rows' },
    { title: '列数', dataIndex: 'cols', key: 'cols' },
    {
      title: <Hint title="已确认的电脑 / 座位总数">座位与电脑</Hint>,
      key: 'seatCount',
      render: (_, record) => (
        <Space size={4}>
          <Text>{record.confirmedCount || 0}/{record.rows * record.cols}</Text>
          {record.pendingCount > 0 && <Tag color="orange">待确认 {record.pendingCount}</Tag>}
          {record.registration?.code && new Date(record.registration.expiresAt) > new Date() && <Tooltip title="登记码有效中"><Tag color="processing">登记中</Tag></Tooltip>}
        </Space>
      ),
    },
    { title: <Hint title="机房全校共用。班级在座位图下方选择机房；只有一个机房时，未选的班级也用它。">使用的班级</Hint>, dataIndex: 'classCount', key: 'classCount', render: v => v || 0 },
    { title: '创建者', key: 'createdBy', render: (_, record) => record.createdBy?.name || '-' },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
          <Button type="link" icon={<QrcodeOutlined />} onClick={() => setRegLayout(record)}>
            登记电脑
          </Button>
          <Button type="link" icon={<DesktopOutlined />} onClick={() => setIpLayout(record)}>
            座位与电脑
          </Button>
          <Button type="link" icon={<EditOutlined />} onClick={() => handleEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个机房吗？"
            onConfirm={() => handleDelete(record._id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ marginBottom: 16 }}>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingLayout(null);
            form.resetFields();
            setModalVisible(true);
          }}
        >
          新建机房
        </Button>
      </div>

      <Table columns={columns} dataSource={layouts} rowKey="_id" loading={loading} />

      <Modal
        title={editingLayout ? '编辑机房' : '新建机房'}
        open={modalVisible}
        onCancel={() => {
          setModalVisible(false);
          setEditingLayout(null);
          form.resetFields();
        }}
        onOk={form.submit}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="name" label="机房名称" rules={[{ required: true, message: '请输入机房名称' }]}>
            <Input placeholder="请输入机房名称" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea placeholder="请输入机房描述" />
          </Form.Item>
          <Form.Item name="rows" label={<Hint title="缩小后，超出范围的电脑记录会被删除">行数</Hint>} rules={[{ required: true, message: '请输入行数' }]}>
            <InputNumber min={1} max={20} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="cols"
            label={<Hint title="缩小后，超出范围的电脑记录会被删除">列数</Hint>}
            rules={[{ required: true, message: '请输入列数' }]}
          >
            <InputNumber min={1} max={20} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <RegistrationModal
        layout={regLayout}
        open={!!regLayout}
        onClose={() => { setRegLayout(null); fetchLayouts(); }}
      />

      <SeatIpEditor
        layout={ipLayout}
        open={!!ipLayout}
        onClose={() => setIpLayout(null)}
        onSaved={() => {
          setIpLayout(null);
          fetchLayouts();
        }}
      />
    </div>
  );
};

export default ClassroomLayoutManagement;
