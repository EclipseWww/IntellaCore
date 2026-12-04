import React, { useEffect, useRef, useState } from 'react';
import { Card, Table, Button, Space, Checkbox, Alert, Modal, message } from 'antd';
import { CloudDownloadOutlined, CloudUploadOutlined, DeleteOutlined, ReloadOutlined, ExclamationCircleOutlined, DatabaseOutlined } from '@ant-design/icons';
import api, { backupAPI } from '../../../services/api';

// 备份与恢复：生成备份、导入备份、备份文件列表。导入成功后调用 onImported 刷新控制台数据
const BackupPanel = ({ onImported }) => {
  const [backupLoading, setBackupLoading] = useState(false);
  const [includeAssignments, setIncludeAssignments] = useState(true);
  const [backupList, setBackupList] = useState([]);
  const [backupListLoading, setBackupListLoading] = useState(false);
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

  const handleImportBackup = (file) => {
    Modal.confirm({
      title: '确认导入备份',
      icon: <ExclamationCircleOutlined />,
      content: (
        <div>
          <Alert
            message="重要警告"
            description="导入备份将覆盖当前系统中的所有数据，此操作不可撤销。确定要继续吗？"
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
          />
          <p>将使用以下设置导入备份：</p>
          <ul style={{ marginLeft: '20px', marginTop: '8px' }}>
            <li>资源文件：<strong>始终导入</strong></li>
            <li>作业文件：<strong style={{ color: includeAssignments ? '#326b59' : '#cf1322' }}>{includeAssignments ? '导入' : '不导入'}</strong></li>
          </ul>
        </div>
      ),
      onOk: async () => {
        try {
          setBackupLoading(true);
          message.loading({ content: '正在上传备份文件...', key: 'importBackup', duration: 0 });
          const formData = new FormData();
          formData.append('backupFile', file);
          formData.append('includeAssignments', includeAssignments.toString());
          const onProgress = (percent) => {
            message.loading({ content: `正在上传备份文件... ${percent}%`, key: 'importBackup', duration: 0 });
          };
          await backupAPI.importBackup(formData, onProgress);
          message.success({ content: '备份导入成功！', key: 'importBackup' });
          onImported?.();
          fetchBackupList();
        } catch (error) {
          console.error('导入备份失败:', error);
          message.error({ content: '导入备份失败', key: 'importBackup' });
        } finally {
          setBackupLoading(false);
        }
      },
      width: 500
    });
  };

  const handleFileSelect = (event) => {
    const file = event.target.files[0];
    if (file) {
      handleImportBackup(file);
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
          数据库数据和资源文件始终包含在备份中；此选项同样作用于导入。
        </div>
        <Space wrap>
          <Button type="primary" icon={<CloudDownloadOutlined />} onClick={handleCreateBackup} loading={backupLoading}>
            生成备份
          </Button>
          <Button icon={<CloudUploadOutlined />} onClick={() => fileInputRef.current?.click()} loading={backupLoading}>
            导入系统备份
          </Button>
        </Space>
        <input type="file" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileSelect} accept=".zip" />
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
            { title: '文件名', dataIndex: 'name', key: 'name', ellipsis: true, width: '40%' },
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
