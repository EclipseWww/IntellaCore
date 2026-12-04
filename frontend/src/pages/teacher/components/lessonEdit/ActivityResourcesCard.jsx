import React, { useEffect, useState } from 'react';
import { Button, Popconfirm, Space, Table, Tag, Upload, Typography, message } from 'antd';
import { DeleteOutlined, UploadOutlined, DownloadOutlined, EyeOutlined } from '@ant-design/icons';
import { SettingsSection } from './SettingsSection';
import { fileTypeLabel, formatTime, isAllowedResourceFile } from './lessonEditHelpers';
import { getResourceFileTypes } from '../../../../services/api';
import { isHtmlResource } from '../../../../utils/htmlResource';

// 课时编辑：学习资源（学生端在活动下方显示为可下载的“学习资源”）
const ActivityResourcesCard = ({ activity, formatFileSize, handleDeleteResource, handleDownloadResource, handlePreviewHtmlResource, handleUpload, isDraft }) => {
  const [uploading, setUploading] = useState(false);
  // 管理员设置的可上传类型；读取失败时不在这里拦，交给服务器检查
  const [allowedTypes, setAllowedTypes] = useState(null);

  useEffect(() => {
    let alive = true;
    getResourceFileTypes()
      .then(data => { if (alive) setAllowedTypes(data.extensions); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const resources = activity?.resources || [];

  const upload = async ({ file }) => {
    if (allowedTypes && !isAllowedResourceFile(file.name, allowedTypes)) {
      message.warning(`不支持上传“${file.name}”。管理员允许的类型：${allowedTypes.join('、')}`, 6);
      return;
    }
    setUploading(true);
    try { await handleUpload(file); }
    finally { setUploading(false); }
  };

  return (
    <SettingsSection
      title="学习资源（学生可下载）"
      description="学生在这个活动下方的“学习资源”中下载，适合放素材包、课件、操作说明等。HTML 网页（.html）学生点一下就能直接打开，适合放互动小程序、范例网页；网页需是单个文件，图片等请写成网址或内嵌。要插入正文的图片和视频，请用编辑器里的图片按钮或顶部的“媒体库”。"
      extra={
        <Upload customRequest={upload} accept={allowedTypes?.join(',')} showUploadList={false} disabled={isDraft || uploading}>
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
              width: 220,
              render: (_, record) => (
                <Space size="small">
                  {isHtmlResource(record) && (
                    <Button type="link" size="small" onClick={() => handlePreviewHtmlResource(record)} icon={<EyeOutlined />}>
                      预览
                    </Button>
                  )}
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
