import React, { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Input, Row, Space, Upload, message } from 'antd';
import { GlobalOutlined, UploadOutlined } from '@ant-design/icons';
import { updateSetting } from '../../../services/api';
import { DEFAULT_SCHOOL_NAME, DEFAULT_SITE_NAME, refreshSiteBranding, useSiteBranding } from '../../../utils/siteBranding';

const ICON_ACCEPT = '.png,.jpg,.jpeg,.svg,.ico,.webp,.gif';
const MAX_ICON_BYTES = 256 * 1024;

const readAsDataUrl = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(file);
});

// 系统设置：网站名称、学校名称（登录页底部）、网站图标（浏览器标签页和登录页）
const SiteInfoCard = () => {
  const branding = useSiteBranding();
  const [form] = Form.useForm();
  // undefined：图标不变；''：恢复默认；data URL：新上传的图标
  const [icon, setIcon] = useState(undefined);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    form.setFieldsValue({ siteName: branding.siteName, schoolName: branding.schoolName });
  }, [form, branding.siteName, branding.schoolName]);

  const pickIcon = async (file) => {
    if (file.size > MAX_ICON_BYTES) {
      message.error('图标不能超过 256 KB');
    } else {
      try { setIcon(await readAsDataUrl(file)); } catch { message.error('读取图片失败'); }
    }
    return Upload.LIST_IGNORE;
  };

  const save = async ({ siteName, schoolName }) => {
    try {
      setSaving(true);
      await Promise.all([
        updateSetting('site.name', siteName || ''),
        updateSetting('site.schoolName', schoolName || ''),
        icon !== undefined ? updateSetting('site.icon', icon) : null
      ]);
      setIcon(undefined);
      await refreshSiteBranding();
      message.success('网站信息已保存');
    } catch (e) {
      message.error(e.response?.data?.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const preview = icon === undefined ? (branding.iconUrl || '/favicon.svg') : (icon || '/favicon.svg');
  const customIcon = icon === undefined ? !!branding.iconUrl : !!icon;

  return (
    <Card title={<><GlobalOutlined /> 网站信息</>}>
      <Form form={form} layout="vertical" onFinish={save}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item label="网站名称" name="siteName" tooltip="登录页、学生顶栏和浏览器标签页显示">
              <Input placeholder={DEFAULT_SITE_NAME} maxLength={30} allowClear />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="学校名称" name="schoolName" tooltip="登录页底部显示">
              <Input placeholder={DEFAULT_SCHOOL_NAME} maxLength={40} allowClear />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item label="网站图标" tooltip="浏览器标签页和登录页显示；PNG、SVG、ICO 等，不超过 256 KB，建议正方形">
          <Space size={16} align="center">
            <img src={preview} alt="" width={48} height={48} style={{ objectFit: 'contain', borderRadius: 10, border: '1px solid #e3e8e3', padding: 4, background: '#fff' }} />
            <Upload accept={ICON_ACCEPT} showUploadList={false} beforeUpload={pickIcon}>
              <Button icon={<UploadOutlined />}>上传图标</Button>
            </Upload>
            {customIcon && <Button type="link" onClick={() => setIcon('')}>恢复默认</Button>}
          </Space>
        </Form.Item>
        <div className="admin-form-footer" style={{ justifyContent: 'flex-end' }}>
          <Button type="primary" htmlType="submit" loading={saving}>保存</Button>
        </div>
      </Form>
    </Card>
  );
};

export default SiteInfoCard;
