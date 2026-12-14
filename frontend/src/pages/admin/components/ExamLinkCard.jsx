import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Input, Modal, Popconfirm, Space, Table, Tag, Typography, message } from 'antd';
import { ApiOutlined } from '@ant-design/icons';
import { helpAPI } from '../../../services/api';

const { Text } = Typography;

const timeText = t => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '还没用过');

/** 考试系统联动：管理员为每位教师生成密钥，教师填到考试系统教师端；密钥只在生成时显示一次 */
const ExamLinkCard = () => {
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const result = await helpAPI.examKeys();
      setTeachers(result?.teachers || []);
    } catch (error) {
      message.error(error.response?.data?.message || '获取考试系统密钥失败');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async teacher => {
    setBusyId(teacher._id);
    try {
      const result = await helpAPI.createExamKey(teacher._id);
      Modal.success({
        title: `${teacher.name}的密钥`,
        content: (
          <Space direction="vertical" size={4}>
            <Text type="secondary">只显示这一次</Text>
            <Text copyable code>{result.key}</Text>
          </Space>
        )
      });
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '生成失败');
    } finally {
      setBusyId(null);
    }
  };

  const remove = async teacher => {
    try {
      await helpAPI.deleteExamKey(teacher._id);
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  const shown = useMemo(() => {
    const q = search.trim();
    return q ? teachers.filter(t => `${t.name}${t.username}`.includes(q)) : teachers;
  }, [teachers, search]);

  const columns = [
    {
      title: '教师',
      key: 'name',
      render: (_, t) => (
        <span>
          {t.name} <Text type="secondary">{t.username}</Text>
          {t.role === 'admin' && <Tag style={{ marginLeft: 6 }}>管理员</Tag>}
          {!t.isActive && <Tag color="default" style={{ marginLeft: 6 }}>已停用</Tag>}
        </span>
      )
    },
    {
      title: '密钥',
      key: 'key',
      render: (_, t) => (t.exists
        ? <Text type="secondary">…{t.keyTail} · {timeText(t.lastUsedAt)}</Text>
        : <Text type="secondary">未生成</Text>)
    },
    {
      title: '当前联动',
      key: 'session',
      render: (_, t) => t.activeSession && (
        <Space size={4} wrap>
          <Tag color="green">同步中</Tag>
          <Text>{t.activeSession.className} · {t.activeSession.title}</Text>
          <Text type="secondary">{t.activeSession.matchedCount}/{t.activeSession.totalCount} 人</Text>
        </Space>
      )
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, t) => (t.exists ? (
        <Space size={0}>
          <Popconfirm title="重新生成密钥？" description="旧密钥立即失效" onConfirm={() => create(t)}>
            <Button size="small" type="link" loading={busyId === t._id}>重新生成</Button>
          </Popconfirm>
          <Popconfirm title="删除密钥？" description="考试系统将不能联动" onConfirm={() => remove(t)}>
            <Button size="small" type="link" danger>删除</Button>
          </Popconfirm>
        </Space>
      ) : (
        <Button size="small" type="link" loading={busyId === t._id} onClick={() => create(t)}>生成密钥</Button>
      ))
    }
  ];

  return (
    <Card
      title={<><ApiOutlined /> 考试系统联动</>}
      extra={<Input.Search allowClear placeholder="工号或姓名" style={{ width: 180 }} onChange={e => setSearch(e.target.value)} />}
    >
      <p className="admin-muted">平台地址 <Text copyable>{window.location.origin}</Text></p>
      <Table
        rowKey="_id"
        size="small"
        loading={loading}
        columns={columns}
        dataSource={shown}
        pagination={shown.length > 20 ? { pageSize: 20, size: 'small' } : false}
        scroll={{ x: 'max-content' }}
      />
    </Card>
  );
};

export default ExamLinkCard;
