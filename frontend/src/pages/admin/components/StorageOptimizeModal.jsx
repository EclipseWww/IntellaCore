import React, { useEffect, useState } from 'react';
import { Modal, Spin, Typography, message } from 'antd';
import { storageAPI } from '../../../services/api';

const { Text } = Typography;
const MB = 1024 * 1024;
const formatSize = (bytes = 0) => (bytes >= 1024 * MB ? `${(bytes / 1024 / MB).toFixed(2)} GB` : `${(bytes / MB).toFixed(1)} MB`);

// 存储整理：内容相同的文件只保留一份（各处仍可正常使用），删除重新上传后留下的旧批阅文件
const StorageOptimizeModal = ({ open, onClose, onDone }) => {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setPreview(null);
    setLoading(true);
    storageAPI.previewOptimize()
      .then(data => { if (active) setPreview(data); })
      .catch(error => { if (active) message.error(error.response?.data?.message || error.message || '检查存储失败'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open]);

  const handleOk = async () => {
    try {
      setRunning(true);
      const result = await storageAPI.optimize();
      message.success(`已释放 ${formatSize(result.totalBytes)}`);
      onDone?.();
      onClose();
    } catch (error) {
      message.error(error.response?.data?.message || error.message || '整理存储失败');
    } finally {
      setRunning(false);
    }
  };

  const rows = preview ? [
    preview.duplicates.linkSupported
      ? { label: '重复文件', count: preview.duplicates.files, bytes: preview.duplicates.bytes, tip: '内容相同的文件只保留一份，各处仍可正常使用' }
      : { label: '重复文件', note: '磁盘不支持合并', tip: `服务器的上传目录不支持硬链接（如 Windows 上 Docker 挂载的目录），重复文件 ${preview.duplicates.files} 个（${formatSize(preview.duplicates.bytes)}）无法合并；备份包中仍只存一份` },
    { label: '旧批阅文件', count: preview.grading.files, bytes: preview.grading.bytes, tip: '重新上传参考答案或原始文件后留下的、没有课时再用的文件' }
  ] : [];

  return (
    <Modal
      title="整理存储"
      open={open}
      onCancel={running ? undefined : onClose}
      onOk={handleOk}
      okText="整理"
      confirmLoading={running}
      okButtonProps={{ disabled: loading || !preview || !preview.totalBytes }}
      cancelButtonProps={{ disabled: running }}
      maskClosable={false}
      destroyOnClose
    >
      {loading ? (
        <div className="admin-stats-loading"><Spin /><Text type="secondary">正在检查…</Text></div>
      ) : preview && (
        <>
          {rows.map(row => (
            <div key={row.label} className="admin-stats-row" title={row.tip}>
              <Text strong>{row.label}</Text>
              {row.note ? <Text type="secondary">{row.note}</Text> : (
                <div style={{ textAlign: 'right' }}>
                  <div>{row.count} 个</div>
                  <div className="admin-muted" style={{ fontSize: 12 }}>{formatSize(row.bytes)}</div>
                </div>
              )}
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            {preview.totalBytes ? <Text>可释放 {formatSize(preview.totalBytes)}</Text> : <Text type="secondary">无需整理</Text>}
          </div>
        </>
      )}
    </Modal>
  );
};

export default StorageOptimizeModal;
