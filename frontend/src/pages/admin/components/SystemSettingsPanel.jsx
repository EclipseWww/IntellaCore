import React, { useEffect, useState } from 'react';
import { Card, Form, Input, Button, Space, Checkbox, Alert, Row, Col, Radio, message } from 'antd';
import { ReloadOutlined, RobotOutlined, LockOutlined, BgColorsOutlined } from '@ant-design/icons';
import { getSettings, updateSetting } from '../../../services/api';
import ResourceFileTypesCard from './ResourceFileTypesCard';
import { TEACHER_SKIN_KEY, TEACHER_SKINS } from '../../../theme/teacherSkin';

// 系统设置：AI 模型、教师可上传的学习资源类型、教师工作台皮肤、学生退出密码
const SystemSettingsPanel = ({ onSaved }) => {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiForm] = Form.useForm();
  const [logoutPassword, setLogoutPassword] = useState('');
  const [logoutSaving, setLogoutSaving] = useState(false);
  const [skin, setSkin] = useState(null);
  const [skinSaving, setSkinSaving] = useState(false);

  const fetchAISettings = async () => {
    try {
      setAiLoading(true);
      const [baseUrl, apiKey, model, rag] = await Promise.all([
        getSettings('ai.baseUrl').catch(() => null),
        getSettings('ai.apiKey').catch(() => null),
        getSettings('ai.model').catch(() => null),
        getSettings('rag.enabled').catch(() => null)
      ]);
      aiForm.setFieldsValue({
        aiBaseUrl: baseUrl?.value || '',
        aiApiKey: apiKey?.value || '',
        aiModel: model?.value || '',
        ragEnabled: rag?.value === true
      });
    } catch (e) {
      console.error(e);
      message.error('获取AI设置失败');
    } finally {
      setAiLoading(false);
    }
  };

  const saveAISettings = async (values) => {
    try {
      setAiLoading(true);
      await Promise.all([
        updateSetting('ai.baseUrl', values.aiBaseUrl),
        updateSetting('ai.apiKey', values.aiApiKey),
        updateSetting('ai.model', values.aiModel),
        updateSetting('rag.enabled', values.ragEnabled === true)
      ]);
      message.success('AI 设置已保存');
      onSaved?.();
    } catch (e) {
      console.error(e);
      message.error('保存AI设置失败');
    } finally {
      setAiLoading(false);
    }
  };

  const saveLogoutPassword = async () => {
    try {
      setLogoutSaving(true);
      await updateSetting('studentLogoutPassword', logoutPassword);
      setLogoutPassword('');
      message.success('退出密码已更新');
    } catch {
      message.error('保存失败');
    } finally {
      setLogoutSaving(false);
    }
  };

  const saveSkin = async (value) => {
    const previous = skin;
    setSkin(value);
    try {
      setSkinSaving(true);
      await updateSetting(TEACHER_SKIN_KEY, value);
      message.success('皮肤已保存，教师刷新页面后生效');
    } catch {
      setSkin(previous);
      message.error('保存皮肤失败');
    } finally {
      setSkinSaving(false);
    }
  };

  useEffect(() => {
    fetchAISettings();
    getSettings(TEACHER_SKIN_KEY).then(s => setSkin(s?.value || 'default')).catch(() => setSkin('default'));
  }, []);

  return (
    <div className="admin-section-stack">
      <Card title={<><RobotOutlined /> AI 模型设置</>}>
        <Form
          form={aiForm}
          layout="vertical"
          onFinish={saveAISettings}
          initialValues={{ aiBaseUrl: '', aiApiKey: '', aiModel: '', ragEnabled: false }}
        >
          <Row gutter={16}>
            <Col xs={24} md={14}>
              <Form.Item label="Base URL" name="aiBaseUrl" rules={[{ required: true, message: '请输入 Base URL' }]}>
                <Input placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item label="模型名称" name="aiModel" rules={[{ required: true, message: '请输入模型名称' }]}>
                <Input placeholder="gpt-4o-mini 或其他" allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="API Key" name="aiApiKey" rules={[{ required: true, message: '请输入 API Key' }]}>
            <Input.Password placeholder="请输入 API Key" visibilityToggle allowClear />
          </Form.Item>
          <Form.Item name="ragEnabled" valuePropName="checked">
            <Checkbox>启用知识库智能助教（需配置外部 RAG，默认关闭；教师刷新后生效）</Checkbox>
          </Form.Item>
          <div className="admin-form-footer">
            <Alert type="info" showIcon message="保存后新配置将在约 60 秒内自动生效（服务端缓存）。" />
            <Space>
              <Button onClick={fetchAISettings} loading={aiLoading} icon={<ReloadOutlined />}>重新读取</Button>
              <Button type="primary" htmlType="submit" loading={aiLoading}>保存</Button>
            </Space>
          </div>
        </Form>
      </Card>

      <ResourceFileTypesCard />

      <Card title={<><BgColorsOutlined /> 教师工作台皮肤</>}>
        <p className="admin-muted">所有教师共用同一个皮肤，选择后立即保存，教师刷新页面后生效。学生页面不受影响。</p>
        <Radio.Group className="admin-skin-options" value={skin} disabled={skin === null || skinSaving} onChange={e => saveSkin(e.target.value)}>
          {TEACHER_SKINS.map(s => (
            <Radio key={s.value} value={s.value} className="admin-skin-option">
              <span className={`admin-skin-swatch admin-skin-swatch-${s.value}`} aria-hidden="true"><i /><i /></span>
              <span className="admin-skin-text"><strong>{s.label}</strong><span>{s.description}</span></span>
            </Radio>
          ))}
        </Radio.Group>
      </Card>

      <Card title={<><LockOutlined /> 学生退出密码</>}>
        <p className="admin-muted">学生在电脑上退出登录时需要输入此密码。允许空密码和短密码；保存空密码后，学生无需输入密码即可确认退出。</p>
        <Space wrap>
          <Input.Password
            style={{ width: 280 }}
            placeholder="可留空，最多72个字符"
            maxLength={72}
            value={logoutPassword}
            onChange={e => setLogoutPassword(e.target.value)}
          />
          <Button type="primary" loading={logoutSaving} onClick={saveLogoutPassword}>保存退出密码</Button>
        </Space>
      </Card>
    </div>
  );
};

export default SystemSettingsPanel;
