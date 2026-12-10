import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Popconfirm, Switch, Table, Tag, message } from 'antd';
import { helpAPI } from '../../services/api';
import { compareClasses, formatClassName } from '../../utils/className';
import { HELP_FIELDS, helpFieldControl, helpFieldLabel } from './HelpQueue';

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
  );
};

export default HelpSettings;
