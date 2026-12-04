import React from 'react';
import {
  Button,
  message,
  Space,
  Typography,
  Table,
  Upload,
  Tooltip,
  Popconfirm
} from 'antd';
import {
  DeleteOutlined,
  UploadOutlined,
  CopyOutlined,
  ReloadOutlined
} from '@ant-design/icons';
import { mediaAPI } from '../../../../services/api';


// 课时编辑：顶部“媒体库”抽屉的内容（本课时的公开图片和视频）
const PublicMediaPanel = ({ copyMarkdownMediaCode, copyMediaUrlToClipboard, courseId, formatFileSize, getMediaPreview, handleDeletePublicMedia, handleImageBeforeUpload, lessonId, loadPublicMedias, loadingMedias, publicMedias, setLoadingMedias, unitId }) => (
  <>
    <Typography.Paragraph type="secondary">
      这里的图片和视频属于整个课时，任何活动的正文都能用：点“复制插入代码”，再粘贴到编辑器里。
      在编辑器里用图片按钮上传的图片也会出现在这里。
    </Typography.Paragraph>
    <div style={{ marginBottom: 16 }}>
      <Space wrap>
        <Upload
          customRequest={() => { }}
          beforeUpload={handleImageBeforeUpload}
          showUploadList={false}
          accept="image/*"
        >
          <Button
            type="primary"
            icon={<UploadOutlined />}
          >
            上传图片
          </Button>
        </Upload>
        <Upload
          customRequest={async ({ file }) => {
            // 直接走媒体上传接口
            const formData = new FormData();
            formData.append('media', file);
            try {
              setLoadingMedias(true);
              const resp = await mediaAPI.uploadMedia(courseId, unitId, lessonId, formData);
              if (resp.success) {
                message.success('视频上传成功');
                loadPublicMedias();
              } else {
                message.error('视频上传失败');
              }
            } catch (err) {
              console.error('视频上传失败:', err);
              message.error('视频上传失败: ' + (err.response?.data?.message || err.message));
            } finally {
              setLoadingMedias(false);
            }
          }}
          showUploadList={false}
          accept="video/*"
        >
          <Button
            type="default"
            icon={<UploadOutlined />}
          >
            上传视频
          </Button>
        </Upload>
        <Tooltip title="刷新">
          <Button onClick={loadPublicMedias} icon={<ReloadOutlined />} aria-label="刷新" />
        </Tooltip>
      </Space>
    </div>
    <Table
      loading={loadingMedias}
      locale={{ emptyText: '还没有图片和视频' }}
      dataSource={publicMedias.map(media => ({ ...media, key: media.path }))}
      columns={[
        {
          title: '预览',
          key: 'preview',
          width: 80,
          render: (_, record) => getMediaPreview(record)
        },
        {
          title: '类型',
          dataIndex: 'mediaType',
          key: 'mediaType',
          width: 80,
          render: (type) => type === 'video' ? '视频' : '图片'
        },
        {
          title: '文件名',
          dataIndex: 'filename',
          key: 'filename',
          ellipsis: true,
        },
        {
          title: '大小',
          dataIndex: 'size',
          key: 'size',
          width: 100,
          render: (size) => formatFileSize(size)
        },
        {
          title: '操作',
          key: 'action',
          width: 240,
          render: (_, record) => (
            <Space size={0}>
              <Button
                type="link"
                size="small"
                icon={<CopyOutlined />}
                onClick={() => copyMediaUrlToClipboard(record)}
              >
                复制地址
              </Button>
              <Button
                type="link"
                size="small"
                onClick={() => copyMarkdownMediaCode(record)}
              >
                复制插入代码
              </Button>
              <Popconfirm
                title={`确定要删除这${record.mediaType === 'video' ? '个视频' : '张图片'}吗？`}
                onConfirm={() => handleDeletePublicMedia(record)}
                okText="确定"
                cancelText="取消"
              >
                <Button
                  type="link"
                  danger
                  size="small"
                  icon={<DeleteOutlined />}
                  title={`删除${record.mediaType === 'video' ? '视频' : '图片'}`}
                />
              </Popconfirm>
            </Space>
          )
        }
      ]}
      pagination={{ pageSize: 5, size: 'small' }}
      size="small"
      scroll={{ x: 'max-content' }}
    />
  </>
);

export default PublicMediaPanel;
