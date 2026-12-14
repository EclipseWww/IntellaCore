import React, { useEffect, useState } from 'react';
import { Card, Form, Input, Button, Space, Checkbox, Row, Col, Tooltip, message } from 'antd';
import { ReloadOutlined, RobotOutlined, LockOutlined, ApiOutlined, CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import { getSettings, updateSetting, testAISettings } from '../../../services/api';
import ResourceFileTypesCard from './ResourceFileTypesCard';
import SiteInfoCard from './SiteInfoCard';
import SystemTimeCard from './SystemTimeCard';
import ExamLinkCard from './ExamLinkCard';

// 系统设置：网站信息、系统时间、AI 模型、教师可上传的学习资源类型、学生退出密码、考试系统联动
const SystemSettingsPanel = ({ onSaved }) => {
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTest, setAiTest] = useState(null);
  const [aiForm] = Form.useForm();
  const [logoutPassword, setLogoutPassword] = useState('');
  const [logoutSaving, setLogoutSaving] = useState(false);

  const fetchAISettings = async () => {
    try {
      setAiLoading(true);
      const [baseUrl, apiKey, model, extraBody, rag] = await Promise.all([
        getSettings('ai.baseUrl').catch(() => null),
        getSettings('ai.apiKey').catch(() => null),
        getSettings('ai.model').catch(() => null),
        getSettings('ai.extraBody').catch(() => null),
        getSettings('rag.enabled').catch(() => null)
      ]);
      aiForm.setFieldsValue({
        aiBaseUrl: baseUrl?.value || '',
        aiApiKey: apiKey?.value || '',
        aiModel: model?.value || '',
        aiExtraBody: extraBody?.value || '',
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
        updateSetting('ai.extraBody', (values.aiExtraBody || '').trim()),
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

  // 用表单里当前的值测试（未保存也可以）
  const testAI = async () => {
    const { aiBaseUrl, aiApiKey, aiModel, aiExtraBody } = aiForm.getFieldsValue();
    try {
      setAiTesting(true);
      setAiTest(await testAISettings({ baseUrl: aiBaseUrl, apiKey: aiApiKey, model: aiModel, extraBody: (aiExtraBody || '').trim() }));
    } catch {
      setAiTest({ ok: false, message: '测试失败' });
    } finally {
      setAiTesting(false);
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

  useEffect(() => { fetchAISettings(); }, []);

  return (
    <div className="admin-section-stack">
      <SiteInfoCard />
      <SystemTimeCard />

      <Card title={<><RobotOutlined /> AI 模型设置</>}>
        <Form
          form={aiForm}
          layout="vertical"
          onFinish={saveAISettings}
          initialValues={{ aiBaseUrl: '', aiApiKey: '', aiModel: '', aiExtraBody: '', ragEnabled: false }}
        >
          <Row gutter={16}>
            <Col xs={24} md={14}>
              <Form.Item label="Base URL" name="aiBaseUrl" rules={[{ required: true, message: '请输入 Base URL' }]}>
                <Input placeholder="https://dashscope.aliyuncs.com/compatible-mode/v1" allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item label="模型名称" name="aiModel" rules={[{ required: true, message: '请输入模型名称' }]}>
                <Input placeholder="qwen-turbo" allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="API Key" name="aiApiKey" rules={[{ required: true, message: '请输入 API Key' }]}>
            <Input.Password placeholder="请输入 API Key" visibilityToggle allowClear />
          </Form.Item>
          <Form.Item
            label={<Tooltip title="可选。按服务商文档填写 JSON，随每次请求发送。例如 DeepSeek 等推理模型关闭思考，回答更快、不占输出长度：{&quot;thinking&quot;:{&quot;type&quot;:&quot;disabled&quot;}}">附加参数</Tooltip>}
            name="aiExtraBody"
            rules={[{ validator: (_, v) => {
              if (!v || !v.trim()) return Promise.resolve();
              try {
                const parsed = JSON.parse(v);
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return Promise.resolve();
              } catch { /* 下面统一提示 */ }
              return Promise.reject(new Error('请填写 JSON 对象'));
            } }]}
          >
            <Input.TextArea placeholder='{"thinking":{"type":"disabled"}}' autoSize={{ minRows: 1, maxRows: 4 }} style={{ fontFamily: 'monospace' }} />
          </Form.Item>
          <Form.Item name="ragEnabled" valuePropName="checked">
            <Checkbox>启用知识库智能助教（需配置外部 RAG，默认关闭；教师刷新后生效）</Checkbox>
          </Form.Item>
          <div className="admin-form-footer">
            <Space>
              <Button onClick={testAI} loading={aiTesting} icon={<ApiOutlined />}>测试</Button>
              {aiTest && (aiTest.ok ? (
                <span style={{ color: 'var(--ant-color-success, #52c41a)' }}><CheckCircleFilled /> 可用 · {aiTest.latencyMs} ms</span>
              ) : (
                <Tooltip title={[aiTest.status && `HTTP ${aiTest.status}`, aiTest.providerCode, aiTest.providerMessage].filter(Boolean).join(' · ') || undefined}>
                  <span style={{ color: 'var(--ant-color-error, #ff4d4f)' }}><CloseCircleFilled /> {aiTest.message}</span>
                </Tooltip>
              ))}
            </Space>
            <Space>
              <Button onClick={fetchAISettings} loading={aiLoading} icon={<ReloadOutlined />}>重新读取</Button>
              <Button type="primary" htmlType="submit" loading={aiLoading}>保存</Button>
            </Space>
          </div>
        </Form>
      </Card>

      <ResourceFileTypesCard />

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

      <ExamLinkCard />
    </div>
  );
};

export default SystemSettingsPanel;
