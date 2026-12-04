import React, { useState } from 'react';
import { Button, Popconfirm, Space, Table, Tag, Upload, Typography } from 'antd';
import { DeleteOutlined, UploadOutlined, DownloadOutlined } from '@ant-design/icons';
import { SettingsSection } from './SettingsSection';
import { fileTypeLabel, formatTime } from './lessonEditHelpers';

// 课时编辑：学习资源（学生端在活动下方显示为可下载的“学习资源”）
const ActivityResourcesCard = ({ activity, formatFileSize, handleDeleteResource, handleDownloadResource, handleUpload, isDraft }) => {
  const [uploading, setUploading] = useState(false);
  const resources = activity?.resources || [];

  const upload = async ({ file }) => {
    setUploading(true);
    try { await handleUpload(file); }
    finally { setUploading(false); }
  };

  return (
    <SettingsSection
      title="学习资源（学生可下载）"
      description="学生在这个活动下方的“学习资源”中下载，适合放素材包、课件、操作说明等。要插入正文的图片和视频，请用编辑器里的图片按钮或顶部的“媒体库”。"
      extra={
        <Upload customRequest={upload} showUploadList={false} disabled={isDraft || uploading}>
          <Button icon={<UploadOutlined />} loading={uploading} disabled={isDraft}>
            {uploading ? '正在上传…' : '上传资源'}
          </Button>
        </Upload>
      }
    >
      {isDraft ? (
        <Typography.Text type="secondary">保存活动后可以上传学习资源。</Typography.Text>
      ) : (
        <Table
          dataSource={resources.map(r => ({ ...r, key: r._id || r.path }))}
          locale={{ emptyText: '还没有学习资源' }}
          columns={[
            {
              title: '文件名',
              key: 'filename',
              ellipsis: true,
              render: (_, record) => record.originalName || record.filename
            },
            {
              title: '类型',
              key: 'type',
              width: 80,
              render: (_, record) => <Tag>{fileTypeLabel(record)}</Tag>
            },
            {
              title: '大小',
              dataIndex: 'size',
              key: 'size',
              width: 100,
              render: (size) => formatFileSize(size)
            },
            {
              title: '上传时间',
              dataIndex: 'uploadTime',
              key: 'uploadTime',
              width: 150,
              render: formatTime
            },
            {
              title: '操作',
              key: 'action',
              width: 150,
              render: (_, record) => (
                <Space size="small">
                  <Button type="link" size="small" onClick={() => handleDownloadResource(record)} icon={<DownloadOutlined />}>
                    下载
                  </Button>
                  <Popconfirm
                    title="确定删除这个资源吗？"
                    description="删除后学生不能再下载。"
                    onConfirm={() => handleDeleteResource(record)}
                  >
                    <Button type="link" danger size="small" icon={<DeleteOutlined />}>删除</Button>
                  </Popconfirm>
                </Space>
              )
            }
          ]}
          pagination={false}
          size="small"
        />
      )}
    </SettingsSection>
  );
};

export default ActivityResourcesCard;
