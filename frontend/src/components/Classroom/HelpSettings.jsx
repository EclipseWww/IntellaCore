import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Descriptions, Popconfirm, Space, Switch, Table, Tag, Typography, message } from 'antd';
import { helpAPI } from '../../services/api';
import { compareClasses, formatClassName } from '../../utils/className';
import { HELP_FIELDS, helpFieldControl, helpFieldLabel } from './HelpQueue';

const { Text } = Typography;

const timeText = t => (t ? new Date(t).toLocaleString('zh-CN', { hour12: false }) : '还没用过');

/** 考试系统联动：生成密钥，填到考试系统教师端；密钥只在生成时显示一次 */
export function ExamLinkCard() {
  const [info, setInfo] = useState(null);
  const [newKey, setNewKey] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setInfo(await helpAPI.examKey());
    } catch (error) {
      setInfo({ exists: false });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    setBusy(true);
    try {
      const result = await helpAPI.createExamKey();
      setNewKey(result.key);
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '生成失败');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    try {
      await helpAPI.deleteExamKey();
      setNewKey('');
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '删除失败');
    }
  };

  return (
    <Card title="考试系统联动" style={{ marginTop: 16 }}>
      <Descriptions size="small" column={1}>
        {info?.activeSession && (
          <Descriptions.Item label="当前联动">
            <Tag color="green">同步中</Tag>
            <Text>{info.activeSession.className} · {info.activeSession.title}</Text>
            <Text type="secondary" style={{ marginLeft: 8 }}>
              已关联 {info.activeSession.matchedCount}/{info.activeSession.totalCount} 人
            </Text>
          </Descriptions.Item>
        )}
        <Descriptions.Item label="平台地址"><Text copyable>{window.location.origin}</Text></Descriptions.Item>
        <Descriptions.Item label="密钥">
          {newKey ? (
            <Text copyable code>{newKey}</Text>
          ) : info?.exists ? (
            <Text type="secondary">…{info.keyTail} · {timeText(info.lastUsedAt)}</Text>
          ) : (
            <Text type="secondary">未生成</Text>
          )}
        </Descriptions.Item>
      </Descriptions>
      <Space>
        {info?.exists ? (
          <>
            <Popconfirm title="重新生成密钥？" description="旧密钥立即失效" onConfirm={create}>
              <Button loading={busy}>重新生成</Button>
            </Popconfirm>
            <Popconfirm title="删除密钥？" description="考试系统将不能联动" onConfirm={remove}>
              <Button danger>删除</Button>
            </Popconfirm>
          </>
        ) : (
          <Button type="primary" onClick={create} loading={busy}>生成密钥</Button>
        )}
      </Space>
    </Card>
  );
}

/** 教师端“举手设置”：任教的每个班单独设置举手参数，可以一键应用到其他班 */
const HelpSettings = () => {
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await helpAPI.settingsList();
      setClasses([...(result?.classes || [])].sort(compareClasses));
    } catch (error) {
      message.error(error.response?.data?.message || '获取举手设置失败');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = cls => async patch => {
    // 先改界面，保存失败时重新读取
    setClasses(list => list.map(c => (c._id === cls._id ? { ...c, settings: { ...c.settings, ...patch } } : c)));
    try {
      await helpAPI.updateSettings(cls._id, patch);
      if (patch.enabled !== undefined) message.success(patch.enabled ? '已允许举手' : '已禁止举手');
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败');
      load();
    }
  };

  const applyToOthers = async cls => {
    const others = classes.filter(c => c._id !== cls._id).map(c => c._id);
    try {
      const result = await helpAPI.batchSettings(others, cls.settings);
      message.success(`已应用到 ${result?.count ?? others.length} 个班`);
      load();
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败');
    }
  };

  const columns = [
    {
      title: '班级',
      key: 'class',
      fixed: 'left',
      render: (_, cls) => (
        <span>
          {formatClassName(cls)}
          {cls.isInClass && <Tag color="green" style={{ marginLeft: 6 }}>上课中</Tag>}
        </span>
      )
    },
    {
      title: '允许举手',
      key: 'enabled',
      render: (_, cls) => <Switch size="small" checked={cls.settings.enabled} onChange={v => save(cls)({ enabled: v })} />
    },
    ...HELP_FIELDS.map(field => ({
      title: helpFieldLabel(field),
      key: field.key,
      render: (_, cls) => helpFieldControl(field, cls.settings, save(cls))
    })),
    {
      title: '',
      key: 'apply',
      render: (_, cls) => classes.length > 1 && (
        <Popconfirm title="把这个班的参数应用到其他班？" description="不改变各班是否允许举手" onConfirm={() => applyToOthers(cls)}>
          <Button size="small" type="link">应用到其他班</Button>
        </Popconfirm>
      )
    }
  ];

  return (
    <>
      <Card title="举手设置">
        <Table
          rowKey="_id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={classes}
          pagination={false}
          scroll={{ x: 'max-content' }}
        />
      </Card>
      <ExamLinkCard />
    </>
  );
};

export default HelpSettings;
