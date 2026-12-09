import React from 'react';
import { Button, Typography } from 'antd';
import {
  DownloadOutlined,
  EyeOutlined,
  FileOutlined,
  FileWordOutlined,
  FilePdfOutlined,
  FileExcelOutlined,
  FilePptOutlined,
  FileZipOutlined,
  FileImageOutlined,
  FileTextOutlined,
  Html5Outlined,
  VideoCameraOutlined
} from '@ant-design/icons';
import { formatFileSize, resourceExtensionOf, resourceKind, resourceName } from './lessonHelpers';

const { Text } = Typography;

const fileIcon = (resource) => {
  const ext = resourceExtensionOf(resource);
  if (['doc', 'docx'].includes(ext)) return <FileWordOutlined style={{ color: '#2b579a' }} />;
  if (ext === 'pdf') return <FilePdfOutlined style={{ color: '#f40f02' }} />;
  if (['xls', 'xlsx', 'csv'].includes(ext)) return <FileExcelOutlined style={{ color: '#217346' }} />;
  if (['ppt', 'pptx'].includes(ext)) return <FilePptOutlined style={{ color: '#d24726' }} />;
  if (['zip', 'rar', '7z'].includes(ext)) return <FileZipOutlined style={{ color: '#d4a106' }} />;
  if (ext === 'txt') return <FileTextOutlined style={{ color: '#73777a' }} />;
  const kind = resourceKind(resource);
  if (kind === 'image') return <FileImageOutlined style={{ color: '#36cfc9' }} />;
  if (kind === 'video') return <VideoCameraOutlined style={{ color: 'var(--lg-1677ff, #1677ff)' }} />;
  if (kind === 'html') return <Html5Outlined style={{ color: '#e44d26' }} />;
  return <FileOutlined style={{ color: '#8c8c8c' }} />;
};

/**
 * 学习资源：点卡片时，能在页面里看的（图片、视频、网页、PDF、Word）直接打开，其余下载。
 */
const ResourceList = ({ resources, onOpen, onDownload, downloading }) => {
  if (!resources?.length) return null;
  return (
    <section className="lesson-resources">
      <div className="lesson-section-title"><DownloadOutlined /> 学习资源</div>
      <div className="lesson-resource-grid">
        {resources.map((resource, index) => {
          const previewable = resourceKind(resource) !== 'other';
          const name = resourceName(resource) || '未命名文件';
          const busy = !!downloading[resource.path];
          return (
            <div
              key={resource._id || resource.path || index}
              className="lesson-resource-card"
              role="button"
              tabIndex={0}
              onClick={() => onOpen(resource)}
              onKeyDown={event => { if (event.key === 'Enter') onOpen(resource); }}
              title={previewable ? `点击打开：${name}` : `点击下载：${name}`}
            >
              <span className="lesson-resource-icon">{fileIcon(resource)}</span>
              <span className="lesson-resource-text">
                <Text strong ellipsis className="lesson-resource-name">{name}</Text>
                {resource.size ? <Text type="secondary" className="lesson-resource-size">{formatFileSize(resource.size)}</Text> : null}
              </span>
              <span className="lesson-resource-actions" onClick={event => event.stopPropagation()}>
                {previewable && (
                  <Button size="small" type="primary" icon={<EyeOutlined />} onClick={() => onOpen(resource)}>打开</Button>
                )}
                <Button
                  size="small"
                  type={previewable ? 'default' : 'primary'}
                  icon={<DownloadOutlined />}
                  loading={busy}
                  onClick={() => onDownload(resource)}
                >
                  下载
                </Button>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default ResourceList;
