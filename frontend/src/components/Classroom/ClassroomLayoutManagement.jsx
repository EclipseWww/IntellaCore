import React, { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Space, message, Popconfirm, Alert, Typography, Tooltip, Tag } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, DesktopOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import { classroomLayoutAPI } from '../../services/api';

const { Text } = Typography;

const seatLabel = (row, col) => `${String.fromCharCode(65 + col)}${row + 1}`;
const errorText = (error, fallback) => error?.response?.data?.message || fallback;

// 由起始 IP 推算第 n 台电脑的 IP（只递增最后一段）
function nthIp(start, n) {
  const m = /^(\d+\.\d+\.\d+\.)(\d+)$/.exec(String(start || '').trim());
  if (!m) return null;
  const last = Number(m[2]) + n;
  return last <= 255 ? `${m[1]}${last}` : null;
}

const SOURCE_TEXT = { student: '学生选座', teacher: '老师调整座位', legacy: '原有座位', manual: '老师填写' };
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
  const [startIp, setStartIp] = useState('');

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

  const fillByRow = () => {
    if (!nthIp(startIp, 0)) {
      message.warning('请填写正确的起始 IP，例如 192.168.1.101');
      return;
    }
    const next = {};
    let n = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ip = nthIp(startIp, n++);
        if (ip) next[`${r},${c}`] = { row: r, col: c, ip, status: 'confirmed', source: 'manual' };
      }
    }
    setCells(next);
    setDirty(true);
  };

  const importLegacy = async () => {
    try {
      const res = await classroomLayoutAPI.importLegacy(layout._id);
      message.success(res.added ? `由原有座位生成了 ${res.added} 条待确认记录` : '没有可以生成的新记录（空座位在原有数据里没有记录）');
      load();
    } catch (error) {
      message.error(errorText(error, '生成失败'));
    }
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
      await classroomLayoutAPI.updateLayout(layout._id, { seats, loadedAt });
      message.success('已保存');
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
        <div key={key} style={{ ...STATUS_STYLE[status], borderRadius: 6, padding: 6 }}>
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
      title={`座位与电脑：${layout.name}`}
      open={open}
      onCancel={onClose}
      onOk={save}
      okText="保存"
      confirmLoading={saving}
      width={Math.min(1200, Math.max(680, cols * 140 + 80))}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="不用专门登记：学生第一次登录选座位时，系统自动记下他用的电脑（待确认）；上课时在座位图上把在线学生调到正确的座位，记录也会一起改正。检查无误后确认，确认后学生换电脑、老师同意登录时，会自动移到新电脑的座位。也可以直接填写电脑 IP（直接为已确认）。"
      />
      <Space style={{ marginBottom: 12 }} wrap>
        <Text>已确认 <Text strong type="success">{confirmedCount}</Text>，待确认 <Text strong type="warning">{pendingCount}</Text>，共 {rows * cols} 个座位</Text>
        <Button type="primary" disabled={!pendingCount} onClick={confirmAll}>全部确认</Button>
        <Popconfirm
          title="由各班原有的座位和学生登录电脑生成待确认记录？只填空座位，不改动已有记录。"
          onConfirm={importLegacy}
          disabled={dirty}
          okText="生成"
          cancelText="取消"
        >
          <Tooltip title={dirty ? '请先保存当前修改' : null}>
            <Button disabled={dirty}>由原有座位生成</Button>
          </Tooltip>
        </Popconfirm>
      </Space>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input
          style={{ width: 200 }}
          placeholder="起始 IP，如 192.168.1.101"
          value={startIp}
          onChange={e => setStartIp(e.target.value)}
        />
        <Popconfirm title="按起始 IP 从 A1 起按行重新填写全部座位（替换现有记录）？" onConfirm={fillByRow} okText="填写" cancelText="取消">
          <Button>从 A1 起按行依次填写</Button>
        </Popconfirm>
        <Popconfirm title="清空这个机房的全部座位记录？" onConfirm={() => { setCells({}); setDirty(true); }} okText="清空" cancelText="取消">
          <Button danger>全部清空</Button>
        </Popconfirm>
      </Space>
      {loading ? <Text type="secondary">加载中…</Text> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(120px, 1fr))`, gap: 8, overflowX: 'auto' }}>
            {grid}
          </div>
          <div style={{ textAlign: 'center', marginTop: 12, padding: 8, background: '#fafafa', border: '1px dashed #d9d9d9', borderRadius: 6 }}>
            讲台
          </div>
        </>
      )}
    </Modal>
  );
};

const ClassroomLayoutManagement = () => {
  const [layouts, setLayouts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingLayout, setEditingLayout] = useState(null);
  const [ipLayout, setIpLayout] = useState(null);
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
      title: '座位与电脑',
      key: 'seatCount',
      render: (_, record) => (
        <Space size={4}>
          <Tag color="green">已确认 {record.confirmedCount || 0}</Tag>
          {record.pendingCount > 0 && <Tag color="orange">待确认 {record.pendingCount}</Tag>}
          <Text type="secondary">共 {record.rows * record.cols} 座</Text>
        </Space>
      ),
    },
    { title: '使用的班级', dataIndex: 'classCount', key: 'classCount', render: v => v || 0 },
    { title: '创建者', key: 'createdBy', render: (_, record) => record.createdBy?.name || '-' },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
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
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="机房全校共用，所有老师都可以查看和修改。班级在座位图里选择使用哪个机房；全校只有一个机房时，没选机房的班级也使用它。"
      />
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
          <Form.Item name="rows" label="行数" rules={[{ required: true, message: '请输入行数' }]}>
            <InputNumber min={1} max={20} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item
            name="cols"
            label="列数"
            rules={[{ required: true, message: '请输入列数' }]}
            extra={editingLayout ? '减少行数或列数时，超出范围的座位登记的电脑 IP 会一并去掉' : null}
          >
            <InputNumber min={1} max={20} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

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
