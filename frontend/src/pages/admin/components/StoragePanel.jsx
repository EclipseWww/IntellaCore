import React, { useEffect, useState } from 'react';
import { Card, Row, Col, Button, Space, Alert, Spin, Typography, message } from 'antd';
import { ReloadOutlined, DeleteOutlined, BookOutlined, TeamOutlined, CompressOutlined, FolderOutlined } from '@ant-design/icons';
import api, { getSystemStats } from '../../../services/api';
import FileCleanupModal from './FileCleanupModal';
import StorageOptimizeModal from './StorageOptimizeModal';

const { Text } = Typography;

const FOLDER_LABELS = {
  assignments: '学生作业文件',
  'html-assets': '网页素材',
  public: '微课视频与题目媒体',
  resources: '课时资源',
  'ppt-grading': 'PPT 批阅文件',
  'excel-grading': 'Excel 批阅文件',
  pdf_previews: 'PDF 预览（旧版）',
  'email-attachments': '邮件附件',
  temp: '临时文件'
};

const StatsList = ({ loading, entries, emptyText, renderSub }) => {
  if (loading) {
    return (
      <div className="admin-stats-loading">
        <Spin />
        <Text type="secondary">正在统计文件信息，请稍候...</Text>
      </div>
    );
  }
  if (!entries.length) return <div className="admin-empty">{emptyText}</div>;
  return entries.map(([label, stats]) => (
    <div key={label} className="admin-stats-row">
      <div>
        <Text strong>{label}</Text>
        <div className="admin-muted" style={{ fontSize: 12 }}>{renderSub(stats)}</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div>{stats.fileCount || 0} 个文件</div>
        <div className="admin-muted" style={{ fontSize: 12 }}>{stats.sizeFormatted || '0 B'}</div>
      </div>
    </div>
  ));
};

// 存储与清理：上传目录统计、按课程/班级统计、作业文件清理
const StoragePanel = ({ onCleaned }) => {
  const [systemStats, setSystemStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [optimizeOpen, setOptimizeOpen] = useState(false);
  const [courses, setCourses] = useState([]);
  const [classes, setClasses] = useState([]);

  const fetchSystemStats = async () => {
    try {
      setLoading(true);
      setSystemStats(await getSystemStats());
    } catch (error) {
      console.error('获取系统统计失败:', error);
      message.error('获取系统统计失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSystemStats(); }, []);

  const openCleanupModal = async () => {
    try {
      const [courseResponse, classResponse] = await Promise.all([
        api.get('/admin/courses'),
        api.get('/admin/classes')
      ]);
      setCourses((courseResponse.data || []).map(course => ({
        _id: course._id,
        title: course.title,
        instructor: course.instructor
      })));
      setClasses((classResponse.data || []).sort((a, b) => (a.grade === b.grade ? a.name - b.name : a.grade - b.grade)));
      setCleanupOpen(true);
    } catch (error) {
      console.error('加载数据失败:', error);
      message.error('加载数据失败');
    }
  };

  const uploads = systemStats?.uploadsStats;
  const kpis = [
    { label: '系统总文件', value: uploads?.totalFileCount ?? 0 },
    { label: '占用空间', value: uploads?.totalSizeFormatted || '0 MB' },
    { label: '文件夹', value: uploads ? Object.keys(uploads.folders || {}).length : 0 },
  ];

  return (
    <div className="admin-section-stack">
      <Card
        title="上传目录"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={fetchSystemStats} loading={loading} size="small">刷新统计</Button>
            <Button icon={<CompressOutlined />} onClick={() => setOptimizeOpen(true)} disabled={loading} size="small">整理存储</Button>
            <Button danger icon={<DeleteOutlined />} onClick={openCleanupModal} disabled={loading} size="small">文件清理</Button>
          </Space>
        }
      >
        <div className="admin-kpi-grid admin-kpi-grid-compact">
          {kpis.map(k => (
            <div key={k.label} className="admin-kpi">
              <div className="admin-kpi-label">{k.label}</div>
              <div className="admin-kpi-value">{loading && !uploads ? '—' : k.value}</div>
            </div>
          ))}
        </div>
        <Alert
          style={{ marginTop: 16 }}
          message="文件清理可按课程、班级和提交时间删除旧的作业文件和网页素材，删除后不可恢复。"
          type="warning"
          showIcon
        />
      </Card>

      <Card size="small" title={<><FolderOutlined /> 按目录统计</>}>
        <StatsList
          loading={loading}
          entries={Object.entries(uploads?.folders || {}).sort((a, b) => b[1].size - a[1].size)}
          emptyText="暂无文件"
          renderSub={(s) => FOLDER_LABELS[s.name] || s.name}
        />
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card size="small" title={<><BookOutlined /> 按课程统计</>} styles={{ body: { height: 320, overflow: 'auto' } }}>
            <StatsList
              loading={loading}
              entries={Object.entries(systemStats?.fileStatsByClass?.courses || {})}
              emptyText="暂无课程数据"
              renderSub={(s) => s.instructor || '未知教师'}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card size="small" title={<><TeamOutlined /> 按班级统计</>} styles={{ body: { height: 320, overflow: 'auto' } }}>
            <StatsList
              loading={loading}
              entries={Object.entries(systemStats?.fileStatsByClass?.classes || {})}
              emptyText="暂无班级数据"
              renderSub={(s) => `${s.studentCount || 0} 名学生`}
            />
          </Card>
        </Col>
      </Row>

      <StorageOptimizeModal
        open={optimizeOpen}
        onClose={() => setOptimizeOpen(false)}
        onDone={() => {
          fetchSystemStats();
          onCleaned?.();
        }}
      />

      <FileCleanupModal
        open={cleanupOpen}
        onClose={() => setCleanupOpen(false)}
        courses={courses}
        classes={classes}
        onCleaned={() => {
          fetchSystemStats();
          onCleaned?.();
        }}
      />
    </div>
  );
};

export default StoragePanel;
