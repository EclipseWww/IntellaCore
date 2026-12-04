import React from 'react';
import { Form, Input, Select } from 'antd';
import { SettingsSection } from './SettingsSection';
import { CodeField } from './ActivityTypeSettings';

const FORMATS = ['DOC', 'DOCX', 'PDF', 'PPT', 'PPTX', 'XLS', 'XLSX', 'ZIP', 'RAR', 'PY', 'TXT', 'C', 'CPP'];

// 课时编辑：练习活动的文件提交与 AI 评分设置（练习自动需要学生提交文件）
const PracticeSubmissionSettings = () => (
  <Form.Item
    noStyle
    shouldUpdate={(prevValues, currentValues) => prevValues.type !== currentValues.type}
  >
    {({ getFieldValue }) => {
      if (getFieldValue('type') !== 'practice') return null;
      return (
        <SettingsSection title="文件提交设置">
          <Form.Item
            name="allowedFormats"
            label="允许的文件格式"
            rules={[
              { required: true, message: '请选择允许的文件格式' },
              {
                validator: (_, value) => {
                  if (!value || value.length <= 1) return Promise.resolve();
                  const hasPpt = value.some(v => v.includes('PPT'));
                  const hasExcel = value.some(v => v.includes('XLS'));
                  const hasWord = value.some(v => v.includes('DOC'));
                  const hasPython = value.some(v => v === 'PY');
                  const typesCount = [hasPpt, hasExcel, hasWord, hasPython].filter(Boolean).length;
                  if (typesCount > 1) {
                    return Promise.reject(new Error('批阅系统限制：不能同时选择多种需专门解析的格式（如 PPT 和 Excel 不能混选）'));
                  }
                  return Promise.resolve();
                }
              }
            ]}
            extra="选择 PPTX 或 XLSX 后，下方会出现自动批阅设置"
          >
            <Select
              mode="multiple"
              placeholder="请选择允许的文件格式"
              options={FORMATS.map(format => ({ value: format, label: format }))}
            />
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prevValues, currentValues) => {
              const prevFormats = prevValues.allowedFormats || [];
              const currentFormats = currentValues.allowedFormats || [];
              return prevFormats.includes('PY') !== currentFormats.includes('PY');
            }}
          >
            {({ getFieldValue: getValue }) => (getValue('allowedFormats') || []).includes('PY') ? (
              <>
                <Form.Item
                  name="aiPrompt"
                  label="AI提示词"
                  extra="为AI提供的指导信息，用于评估学生的代码"
                >
                  <Input.TextArea rows={4} placeholder="请输入AI提示词（可描述评分标准、关键点等）" />
                </Form.Item>
                <Form.Item
                  name="referenceAnswer"
                  label="参考答案（选填）"
                  extra="Python 编程题的参考答案代码，只有教师能看到"
                >
                  <CodeField language="python" height={200} label="Python 参考答案" />
                </Form.Item>
              </>
            ) : null}
          </Form.Item>
        </SettingsSection>
      );
    }}
  </Form.Item>
);

export default PracticeSubmissionSettings;
