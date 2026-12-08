import React, { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Space, message, Popconfirm, Alert, Typography } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, DesktopOutlined } from '@ant-design/icons';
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

/**
 * 机房（全校共用）。每个座位可以登记电脑 IP（机房电脑 IP 固定）：
 * 学生换电脑经老师同意后，按新电脑的座位自动调整座位。
 */
const SeatIpEditor = ({ layout, open, onClose, onSaved }) => {
  const [ips, setIps] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [startIp, setStartIp] = useState('');

  useEffect(() => {
    if (!open || !layout) return;
    setLoading(true);
    classroomLayoutAPI.getLayout(layout._id)
      .then(detail => {
        const map = {};
        (detail.seats || []).forEach(s => { map[`${s.row},${s.col}`] = s.ip; });
        setIps(map);
      })
      .catch(() => message.error('读取机房电脑 IP 失败'))
      .finally(() => setLoading(false));
  }, [open, layout]);

  if (!layout) return null;
  const { rows, cols } = layout;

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
        if (ip) next[`${r},${c}`] = ip;
      }
    }
    setIps(next);
  };

  const save = async () => {
    const seats = Object.entries(ips)
      .filter(([, ip]) => ip && ip.trim())
      .map(([key, ip]) => {
        const [row, col] = key.split(',').map(Number);
        return { row, col, ip: ip.trim() };
      });
    try {
      setSaving(true);
      await classroomLayoutAPI.updateLayout(layout._id, { seats });
      message.success(`已保存 ${seats.length} 台电脑的 IP`);
      onSaved();
    } catch (error) {
      message.error(errorText(error, '保存失败'));
    } finally {
      setSaving(false);
    }
  };

  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const key = `${r},${c}`;
      cells.push(
        <div key={key} style={{ border: '1px solid #d9d9d9', borderRadius: 6, padding: 6, background: ips[key] ? '#f6ffed' : '#fff' }}>
          <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 4 }}>{seatLabel(r, c)}</div>
          <Input
            size="small"
            value={ips[key] || ''}
            placeholder="电脑 IP"
            onChange={e => setIps(prev => ({ ...prev, [key]: e.target.value }))}
          />
        </div>
      );
    }
  }

  return (
    <Modal
      title={`电脑 IP：${layout.name}`}
      open={open}
      onCancel={onClose}
      onOk={save}
      okText="保存"
      confirmLoading={saving}
      width={Math.min(1200, Math.max(640, cols * 130 + 80))}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="登记每个座位上电脑的 IP。学生换电脑、老师同意登录后，系统按新电脑的座位自动调整座位（座位上原来的同学座位被清空）。学生第一次自己选座位时，也会自动登记那台电脑。"
      />
      <Space style={{ marginBottom: 12 }} wrap>
        <Input
          style={{ width: 200 }}
          placeholder="起始 IP，如 192.168.1.101"
          value={startIp}
          onChange={e => setStartIp(e.target.value)}
        />
        <Button onClick={fillByRow}>从 A1 起按行依次填写</Button>
        <Popconfirm title="清空这个机房登记的全部电脑 IP？" onConfirm={() => setIps({})} okText="清空" cancelText="取消">
          <Button danger>全部清空</Button>
        </Popconfirm>
      </Space>
      {loading ? <Text type="secondary">加载中…</Text> : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(110px, 1fr))`, gap: 8, overflowX: 'auto' }}>
            {cells}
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
      title: '已登记电脑',
      key: 'seatCount',
      render: (_, record) => `${record.seatCount || 0} / ${record.rows * record.cols}`,
    },
    { title: '使用的班级', dataIndex: 'classCount', key: 'classCount', render: v => v || 0 },
    { title: '创建者', key: 'createdBy', render: (_, record) => record.createdBy?.name || '-' },
    {
      title: '操作',
      key: 'action',
      render: (_, record) => (
        <Space>
          <Button type="link" icon={<DesktopOutlined />} onClick={() => setIpLayout(record)}>
            电脑 IP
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
