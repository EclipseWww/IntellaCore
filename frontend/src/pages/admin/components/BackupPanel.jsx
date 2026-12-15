import React, { useEffect, useRef, useState } from 'react';
import { Card, Table, Button, Space, Checkbox, Alert, Modal, Tag, message } from 'antd';
import { CloudDownloadOutlined, CloudUploadOutlined, DeleteOutlined, ReloadOutlined, DatabaseOutlined } from '@ant-design/icons';
import api, { backupAPI } from '../../../services/api';
import BackupPreviewModal from './BackupPreviewModal';

// 备份与恢复：生成备份、导入备份、备份文件列表。导入成功后调用 onImported 刷新控制台数据
const BackupPanel = ({ onImported }) => {
  const [backupLoading, setBackupLoading] = useState(false);
  const [includeAssignments, setIncludeAssignments] = useState(true);
  const [backupList, setBackupList] = useState([]);
  const [backupListLoading, setBackupListLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  const fetchBackupList = async () => {
    try {
      setBackupListLoading(true);
      const response = await api.get('/backup/list');
      setBackupList(response.data.backups || []);
    } catch (error) {
      console.error('获取备份列表失败:', error);
      message.error('获取备份列表失败');
    } finally {
      setBackupListLoading(false);
    }
  };

  useEffect(() => { fetchBackupList(); }, []);

  // 创建备份（后台异步执行，立即返回）
  const handleCreateBackup = async () => {
    try {
      setBackupLoading(true);
      const result = await backupAPI.createBackup({ includeAssignments });
      message.success(result.message || '备份已开始生成，请稍后刷新列表查看');
    } catch (error) {
      console.error('创建备份失败:', error);
      message.error(`创建备份失败: ${error.message}`);
    } finally {
      setBackupLoading(false);
    }
  };

  const handleDownloadBackup = async (filename) => {
    try {
      message.info('开始下载备份文件...');
      const response = await backupAPI.downloadBackup(filename);
      const url = window.URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      message.success('备份下载成功');
    } catch (error) {
      console.error('下载备份失败:', error);
      message.error(`下载备份失败: ${error.message}`);
    }
  };

  // 选完文件先上传预览，确认后凭 previewId 导入
  const handlePreviewBackup = async (file) => {
    try {
      setBackupLoading(true);
      message.loading({ content: '正在读取备份文件...', key: 'importBackup', duration: 0 });
      const formData = new FormData();
      formData.append('backupFile', file);
      const onProgress = (percent) => {
        message.loading({ content: `正在上传备份文件... ${percent}%`, key: 'importBackup', duration: 0 });
      };
      const result = await backupAPI.previewBackup(formData, onProgress);
      message.destroy('importBackup');
      setPreview(result);
    } catch (error) {
      console.error('预览备份失败:', error);
      message.error({ content: error.response?.data?.message || '无法读取备份文件', key: 'importBackup' });
    } finally {
      setBackupLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    try {
      setImporting(true);
      message.loading({ content: '正在导入备份...', key: 'importBackup', duration: 0 });
      await backupAPI.importBackup({ previewId: preview.previewId, includeAssignments });
      message.success({ content: '备份导入成功', key: 'importBackup' });
      setPreview(null);
      onImported?.();
      fetchBackupList();
    } catch (error) {
      console.error('导入备份失败:', error);
      message.error({ content: error?.message ? `导入备份失败：${error.message}` : '导入备份失败', key: 'importBackup' });
      // 预览已失效时关闭弹窗，需重新选择文件
      if (error?.message === '预览已失效，请重新选择备份文件') setPreview(null);
    } finally {
      setImporting(false);
    }
  };

  const handleFileSelect = (event) => {
    const file = event.target.files[0];
    if (file) {
      handlePreviewBackup(file);
      event.target.value = null;
    }
  };

  const handleDeleteBackup = async (filename) => {
    try {
      await api.delete(`/backup/${filename}`);
      message.success('备份文件删除成功');
      fetchBackupList();
    } catch (error) {
      console.error('删除备份失败:', error);
      message.error('删除备份失败: ' + (error.response?.data?.message || error.message));
    }
  };

  const confirmDeleteBackup = (backup) => {
    Modal.confirm({
      title: '确认删除备份',
      content: (
        <div>
          <p>确定要删除备份文件吗？</p>
          <p><strong>文件名:</strong> {backup.name}</p>
          <p><strong>大小:</strong> {backup.sizeFormatted}</p>
          <p><strong>创建时间:</strong> {new Date(backup.createdAt).toLocaleString()}</p>
          <p style={{ color: '#ff4d4f', marginTop: 16 }}><strong>注意：此操作不可撤销！</strong></p>
        </div>
      ),
      okText: '确定删除',
      cancelText: '取消',
      okType: 'danger',
      onOk: () => handleDeleteBackup(backup.name)
    });
  };

  return (
    <div className="admin-section-stack">
      <Card title={<><DatabaseOutlined /> 生成与导入</>}>
        <Alert
          message="系统备份包含所有用户数据、课程内容和文件。导入备份将完全覆盖当前系统数据，请谨慎操作。"
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />
        <Checkbox checked={includeAssignments} onChange={(e) => setIncludeAssignments(e.target.checked)}>
          包含作业文件
        </Checkbox>
        <div className="admin-muted" style={{ margin: '4px 0 16px 24px', fontSize: 12 }}>
          含学生提交的文件和网页素材；同样作用于导入。
        </div>
        <Space wrap>
          <Button type="primary" icon={<CloudDownloadOutlined />} onClick={handleCreateBackup} loading={backupLoading}>
            生成备份
          </Button>
          <Button icon={<CloudUploadOutlined />} onClick={() => fileInputRef.current?.click()} loading={backupLoading}>
            导入系统备份
          </Button>
        </Space>
        <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileSelect} accept=".zip" data-testid="backup-file-input" />
        <BackupPreviewModal
          key={preview?.previewId || 'none'}
          open={Boolean(preview)}
          preview={preview}
          includeAssignments={includeAssignments}
          onIncludeAssignmentsChange={setIncludeAssignments}
          confirmLoading={importing}
          onOk={handleConfirmImport}
          onCancel={() => setPreview(null)}
        />
      </Card>

      <Card
        title="备份文件"
        extra={<Button icon={<ReloadOutlined />} onClick={fetchBackupList} loading={backupListLoading} size="small">刷新</Button>}
      >
        <Table
          dataSource={backupList}
          loading={backupListLoading}
          rowKey="name"
          size="small"
          pagination={false}
          scroll={{ y: 420 }}
          columns={[
            { title: '文件名', dataIndex: 'name', key: 'name', ellipsis: true, width: '40%', render: (name) => (name.startsWith('auto-backup-full-') ? <>{name} <Tag color="green">含作业</Tag></> : name) },
            { title: '文件大小', dataIndex: 'sizeFormatted', key: 'size', width: '15%' },
            { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', width: '25%', render: (date) => new Date(date).toLocaleString() },
            {
              title: '操作',
              key: 'actions',
              width: '20%',
              render: (_, backup) => (
                <Space size="small">
                  <Button type="link" icon={<CloudDownloadOutlined />} onClick={() => handleDownloadBackup(backup.name)} size="small">下载</Button>
                  <Button type="link" danger icon={<DeleteOutlined />} onClick={() => confirmDeleteBackup(backup)} size="small">删除</Button>
                </Space>
              )
            }
          ]}
          locale={{ emptyText: backupListLoading ? '加载中...' : '暂无备份文件' }}
        />
      </Card>
    </div>
  );
};

export default BackupPanel;
