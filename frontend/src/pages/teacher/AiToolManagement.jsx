import React, { useCallback, useEffect, useState } from 'react';
import {
  Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, Tooltip, Typography, Upload, message
} from 'antd';
import { PlusOutlined, UploadOutlined, QuestionCircleOutlined, FileTextOutlined } from '@ant-design/icons';
import AiToolFrame from '../../components/AiTool/AiToolFrame';
import { aiToolAPI, classAPI } from '../../services/api';
import { formatClassName } from '../../utils/className';

const { Text } = Typography;

const formatSize = bytes => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const API_KEY_WARNING = '网页里有 API Key，建议删除（系统会代为调用 AI）';

// 教师端：上传和发布 AI 工具（单个 HTML 网页，经系统调用大模型）
const AiToolManagement = () => {
  const [tools, setTools] = useState([]);
  const [loading, setLoading] = useState(false);
  const [classes, setClasses] = useState([]);
  const [editing, setEditing] = useState(null); // null 关闭；{} 新建；tool 编辑
  const [file, setFile] = useState(null); // { name, size, html }
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(null);
  const [form] = Form.useForm();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiToolAPI.list();
      setTools(res.data?.tools || []);
    } catch {
      message.error('获取 AI 工具失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    classAPI.getTeacherClasses().then(res => setClasses(res.data || [])).catch(() => setClasses([]));
  }, [load]);

  const openEditor = (tool) => {
    setFile(null);
    setEditing(tool || {});
    form.setFieldsValue(tool ? {
      title: tool.title,
      description: tool.description,
      classes: (tool.classes || []).map(c => c._id || c),
      dailyLimit: tool.dailyLimit,
      maxTokens: tool.maxTokens,
      enabled: tool.enabled
    } : { title: '', description: '', classes: [], dailyLimit: 20, maxTokens: 4096, enabled: true });
  };

  const readFile = (picked) => {
    if (picked.size > 2 * 1024 * 1024) {
      message.error('HTML 文件不能超过 2 MB');
      return Upload.LIST_IGNORE;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const html = String(reader.result || '');
      setFile({ name: picked.name, size: picked.size, html });
      if (!form.getFieldValue('title')) {
        const titleMatch = html.match(/<title[^>]*>([^<]{1,50})<\/title>/i);
        form.setFieldsValue({ title: (titleMatch ? titleMatch[1] : picked.name.replace(/\.html?$/i, '')).trim().slice(0, 50) });
      }
    };
    reader.readAsText(picked, 'UTF-8');
    return false;
  };

  const save = async () => {
    const values = await form.validateFields();
    const isNew = !editing?._id;
    if (isNew && !file) {
      message.error('请上传 HTML 文件');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...values, ...(file ? { html: file.html } : {}) };
      const res = isNew ? await aiToolAPI.create(payload) : await aiToolAPI.update(editing._id, payload);
      if (res.data?.apiKeyFound) message.warning(API_KEY_WARNING, 6);
      else message.success('已保存');
      setEditing(null);
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (tool, enabled) => {
    try {
      await aiToolAPI.update(tool._id, { enabled });
      setTools(list => list.map(t => (t._id === tool._id ? { ...t, enabled } : t)));
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败');
    }
  };

  const remove = async (tool) => {
    try {
      await aiToolAPI.remove(tool._id);
      message.success('已删除');
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  const openPreview = async (tool) => {
    try {
      const res = await aiToolAPI.get(tool._id);
      setPreview(res.data);
      if (res.data?.apiKeyFound && res.data?.canEdit) message.warning(API_KEY_WARNING, 6);
    } catch {
      message.error('打开失败');
    }
  };

  const columns = [
    {
      title: '名称',
      dataIndex: 'title',
      render: (title, tool) => (
        <div>
          <Text strong>{title}</Text>
          {tool.description && <div><Text type="secondary" style={{ fontSize: 12 }}>{tool.description}</Text></div>}
        </div>
      )
    },
    {
      title: '发布班级',
      dataIndex: 'classes',
      render: list => (list?.length ? list.map(c => <Tag key={c._id}>{formatClassName(c)}</Tag>) : <Text type="secondary">未发布</Text>)
    },
    {
      title: '使用',
      dataIndex: 'usage',
      width: 150,
      render: (usage, tool) => (
        <Tooltip title={`共 ${(usage.tokens || 0).toLocaleString('zh-CN')} tokens · 每人每天 ${tool.dailyLimit} 次 · 单次最多 ${tool.maxTokens} tokens`}>
          <span>今天 {usage.today} · 共 {usage.total} 次 · {usage.students} 人</span>
        </Tooltip>
      )
    },
    { title: '上传者', dataIndex: ['createdBy', 'name'], width: 100, render: (name, tool) => name || tool.createdBy?.username || '' },
    {
      title: '启用',
      dataIndex: 'enabled',
      width: 70,
      render: (enabled, tool) => <Switch size="small" checked={enabled} disabled={!tool.canEdit} onChange={v => toggle(tool, v)} />
    },
    {
      title: '操作',
      width: 170,
      render: (_, tool) => (
        <Space size={4}>
          <Button type="link" size="small" onClick={() => openPreview(tool)}>打开</Button>
          {tool.canEdit && <Button type="link" size="small" onClick={() => openEditor(tool)}>编辑</Button>}
          {tool.canEdit && (
            <Popconfirm title="删除这个工具？" onConfirm={() => remove(tool)}>
              <Button type="link" size="small" danger>删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ];

  return (
    <Card
      title="AI 工具"
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>上传</Button>}
    >
      <Table rowKey="_id" loading={loading} columns={columns} dataSource={tools} pagination={false} locale={{ emptyText: '还没有 AI 工具' }} />

      <Modal
        title={editing?._id ? '编辑 AI 工具' : '上传 AI 工具'}
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={save}
        okText="保存"
        confirmLoading={saving}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item
            label={(
              <Space size={4}>
                HTML 文件
                <Tooltip title="单个 HTML 文件，不超过 2 MB。网页用 IntellaAI.chat() 或 OpenAI 兼容的 fetch('…/chat/completions') 调用 AI，由系统代为调用，不需要 API Key。详见平台手册“AI & 智能特性”。">
                  <QuestionCircleOutlined style={{ color: '#999' }} />
                </Tooltip>
              </Space>
            )}
            required={!editing?._id}
          >
            <Space>
              <Upload accept=".html,.htm,text/html" showUploadList={false} beforeUpload={readFile}>
                <Button icon={<UploadOutlined />}>{editing?._id ? '替换' : '选择文件'}</Button>
              </Upload>
              {file ? (
                <Text><FileTextOutlined /> {file.name} · {formatSize(file.size)}</Text>
              ) : editing?._id ? (
                <Text type="secondary">{formatSize(editing.htmlSize || 0)}</Text>
              ) : null}
            </Space>
          </Form.Item>
          <Form.Item label="名称" name="title" rules={[{ required: true, message: '请填写名称' }, { max: 50 }]}>
            <Input maxLength={50} />
          </Form.Item>
          <Form.Item label="简介" name="description" rules={[{ max: 200 }]}>
            <Input.TextArea maxLength={200} autoSize={{ minRows: 1, maxRows: 3 }} />
          </Form.Item>
          <Form.Item label="发布班级" name="classes">
            <Select
              mode="multiple"
              placeholder="不选则只有老师能用"
              optionFilterProp="label"
              options={classes.map(c => ({ value: c._id, label: formatClassName(c) }))}
            />
          </Form.Item>
          <Space size={16} wrap>
            <Form.Item label="每人每天次数" name="dailyLimit">
              <InputNumber min={1} max={200} />
            </Form.Item>
            <Form.Item
              label={<Tooltip title="单次回答最多输出的 token 数。改写整个网页需要较多，一般 4096。">单次最多输出</Tooltip>}
              name="maxTokens"
            >
              <InputNumber min={256} max={8192} step={256} />
            </Form.Item>
            <Form.Item label="启用" name="enabled" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      <Modal
        title={preview?.title}
        open={!!preview}
        onCancel={() => setPreview(null)}
        footer={null}
        width="95vw"
        style={{ top: 16 }}
        styles={{ body: { height: 'calc(100vh - 120px)', padding: 0 } }}
        destroyOnClose
      >
        {preview && <AiToolFrame toolId={preview._id} html={preview.html} title={preview.title} />}
      </Modal>
    </Card>
  );
};

export default AiToolManagement;
