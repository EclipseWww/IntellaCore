import React from 'react';
import { Form, Input, Modal, Select } from 'antd';

// 课时编辑：课时标题、描述、学习目标（不常改，放在弹窗里）
const LessonInfoModal = ({ open, form, saving, onSave, onCancel }) => (
  <Modal
    title="课时信息"
    open={open}
    okText="保存"
    cancelText="取消"
    confirmLoading={saving}
    onOk={onSave}
    onCancel={onCancel}
    forceRender
    destroyOnClose={false}
  >
    <Form form={form} name="lessonInfo" layout="vertical">
      <Form.Item
        name="title"
        label="课时标题"
        rules={[{ required: true, message: '请输入课时标题' }]}
      >
        <Input placeholder="请输入课时标题" />
      </Form.Item>
      <Form.Item name="description" label="课时描述">
        <Input.TextArea rows={4} placeholder="请输入课时描述" />
      </Form.Item>
      <Form.Item name="objectives" label="学习目标" extra="输入一条后按回车添加">
        <Select mode="tags" placeholder="请输入学习目标" open={false} suffixIcon={null} />
      </Form.Item>
    </Form>
  </Modal>
);

export default LessonInfoModal;
