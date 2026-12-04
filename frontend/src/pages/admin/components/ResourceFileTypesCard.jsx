import React, { useEffect, useState } from 'react';
import { Button, Card, Popconfirm, Select, Space, Tag, Typography, message } from 'antd';
import { getResourceFileTypes, resetResourceFileTypes, saveResourceFileTypes } from '../../../services/api';

const { Paragraph, Text } = Typography;

// 统一写成 “.pdf” 的样子，方便管理员输入 pdf、PDF、.Pdf 都可以
const toExtension = value => {
  const ext = String(value).trim().toLowerCase();
  return ext && !ext.startsWith('.') ? `.${ext}` : ext;
};

// 系统管理：教师在课时编辑页上传“学习资源”时允许的文件类型
const ResourceFileTypesCard = () => {
  const [info, setInfo] = useState(null);
  const [value, setValue] = useState([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const data = await getResourceFileTypes();
      setInfo(data);
      setValue(data.extensions);
    } catch (error) {
      message.error('读取学习资源类型失败');
    }
  };

  useEffect(() => { load(); }, []);

  const handleChange = list => {
    const next = [];
    list.map(toExtension).forEach(ext => {
      if (!ext || next.includes(ext)) return;
      if (info?.blocked.includes(ext)) {
        message.warning(`${ext} 是可执行程序或脚本，为了学生电脑的安全不能放开`);
        return;
      }
      next.push(ext);
    });
    setValue(next);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const setting = await saveResourceFileTypes(value);
      setInfo(previous => ({ ...previous, extensions: setting.value, customized: true }));
      setValue(setting.value);
      message.success('已保存，教师上传学习资源时立即生效');
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败', 6);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const data = await resetResourceFileTypes();
      setInfo(previous => ({ ...previous, ...data }));
      setValue(data.extensions);
      message.success('已恢复默认类型');
    } catch (error) {
      message.error('恢复默认失败');
    } finally {
      setSaving(false);
    }
  };

  const changed = !!info && value.join(',') !== info.extensions.join(',');

  return (
    <Card
      title="教师可上传的学习资源类型"
      extra={info && <Tag color={info.customized ? 'blue' : 'default'}>{info.customized ? '已自定义' : '默认设置'}</Tag>}
      style={{ marginBottom: 24 }}
    >
      <Paragraph type="secondary" style={{ marginBottom: 12 }}>
        教师在课时编辑页给活动上传“学习资源”时，只能选这些类型的文件。输入扩展名后按回车添加（如 pdf 或 .pdf），点标签上的 × 删除。
        已经上传的资源不受影响，学生仍可下载。
      </Paragraph>
      <Select
        mode="tags"
        style={{ width: '100%' }}
        value={value}
        onChange={handleChange}
        tokenSeparators={[',', '，', '、', ' ']}
        options={(info?.defaults || []).map(ext => ({ value: ext, label: ext }))}
        placeholder="输入扩展名，如 .pdf"
        disabled={!info}
      />
      {info && (
        <Paragraph type="secondary" style={{ margin: '12px 0' }}>
          为了学生电脑的安全，可执行程序和脚本始终不能上传：<Text type="secondary" code>{info.blocked.join(' ')}</Text>。
          HTML 网页（.html、.htm）在学生端的隔离环境中打开，网页里的脚本拿不到学生的登录信息。
        </Paragraph>
      )}
      <Space>
        <Button type="primary" onClick={handleSave} loading={saving} disabled={!changed || !value.length}>保存</Button>
        <Button onClick={() => setValue(info.extensions)} disabled={!changed || saving}>撤销修改</Button>
        <Popconfirm title="恢复为默认的文件类型？" onConfirm={handleReset} disabled={!info?.customized}>
          <Button disabled={!info?.customized || saving}>恢复默认</Button>
        </Popconfirm>
      </Space>
    </Card>
  );
};

export default ResourceFileTypesCard;
