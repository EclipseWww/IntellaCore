import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Empty, Modal, Popconfirm, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { ApiOutlined } from '@ant-design/icons';
import { helpAPI } from '../../../services/api';

const { Text } = Typography;

const timeText = t => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '还没用过');

/**
 * 考试系统联动：每个机房一把密钥，填到这个机房的考试系统教师端，哪位老师在这个机房上课都能联动。
 * 密钥只在生成时显示一次。
 */
const ExamLinkCard = () => {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);

  // silent：定时刷新“当前联动”时不弹出错误
  const load = useCallback(async (silent = false) => {
    try {
      const result = await helpAPI.examKeys();
      setRooms(result?.rooms || []);
    } catch (error) {
      if (!silent) message.error(error.response?.data?.message || '获取考试系统密钥失败');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 15e3);
    return () => clearInterval(timer);
  }, [load]);

  const create = async room => {
    setBusyId(room._id);
    try {
      const result = await helpAPI.createExamKey(room._id);
      Modal.success({
        title: `${room.name}的密钥`,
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

  const remove = async room => {
    try {
      await helpAPI.deleteExamKey(room._id);
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  const keyColumn = {
    title: '密钥',
    key: 'key',
    render: (_, r) => (r.exists
      ? <Text type="secondary">…{r.keyTail} · {timeText(r.lastUsedAt)}</Text>
      : <Text type="secondary">未生成</Text>)
  };
  const sessionColumn = {
    title: '当前联动',
    key: 'session',
    render: (_, r) => {
      const st = r.activeSession;
      if (!st) return null;
      if (st.state === 'none') {
        return <Tooltip title={st.message}><Tag color="orange">未找到班级</Tag></Tooltip>;
      }
      return (
        <Space size={4} wrap>
          {st.state === 'exam' ? <Tag color="green">考试中</Tag> : <Tag color="blue">候考</Tag>}
          <Text>{[st.className, st.title].filter(Boolean).join(' · ')}</Text>
          {st.teacherName && <Text type="secondary">{st.teacherName}</Text>}
          <Text type="secondary">关联 {st.matchedCount}/{st.totalCount}</Text>
        </Space>
      );
    }
  };

  const roomColumns = [
    { title: '机房', dataIndex: 'name', key: 'name' },
    keyColumn,
    sessionColumn,
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, r) => (r.exists ? (
        <Space size={0}>
          <Popconfirm title="重新生成密钥？" description="旧密钥立即失效" onConfirm={() => create(r)}>
            <Button size="small" type="link" loading={busyId === r._id}>重新生成</Button>
          </Popconfirm>
          <Popconfirm title="删除密钥？" description="这个机房的考试系统将不能联动" onConfirm={() => remove(r)}>
            <Button size="small" type="link" danger>删除</Button>
          </Popconfirm>
        </Space>
      ) : (
        <Button size="small" type="link" loading={busyId === r._id} onClick={() => create(r)}>生成密钥</Button>
      ))
    }
  ];

  return (
    <Card title={<><ApiOutlined /> 考试系统联动</>}>
      <p className="admin-muted">平台地址 <Text copyable>{window.location.origin}</Text></p>
      <Table
        rowKey="_id"
        size="small"
        loading={loading}
        columns={roomColumns}
        dataSource={rooms}
        pagination={false}
        scroll={{ x: 'max-content' }}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有机房" /> }}
      />
    </Card>
  );
};

export default ExamLinkCard;
