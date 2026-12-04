import React, { useEffect, useState } from 'react';
import { Button, Card, Spin } from 'antd';
import {
  ReloadOutlined, CheckCircleFilled, ExclamationCircleFilled, RightOutlined,
  UserAddOutlined, UploadOutlined, PlusOutlined, CloudDownloadOutlined, FileTextOutlined, CodeOutlined
} from '@ant-design/icons';
import api, { getSettings, getSystemStats } from '../../../services/api';

const DAY = 24 * 60 * 60 * 1000;

const daysAgoText = (date) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / DAY);
  if (days <= 0) return '今天';
  if (days === 1) return '昨天';
  return `${days} 天前`;
};

// 管理员概览：关键数量、需要关注的事项、常用操作
const AdminOverview = ({ overview, classes, teachers, onNavigate, onRefresh, actions }) => {
  const [backups, setBackups] = useState(null);
  const [aiConfigured, setAiConfigured] = useState(null);
  const [storage, setStorage] = useState(null);

  const loadExtras = () => {
    api.get('/backup/list').then(r => setBackups(r.data.backups || [])).catch(() => setBackups([]));
    Promise.all([getSettings('ai.baseUrl').catch(() => null), getSettings('ai.model').catch(() => null)])
      .then(([baseUrl, model]) => setAiConfigured(!!(baseUrl?.value && model?.value)));
    getSystemStats().then(setStorage).catch(() => setStorage(null));
  };

  useEffect(() => { loadExtras(); }, []);

  const activeClasses = classes.filter(c => c.status !== 'archived');
  const unassignedClasses = activeClasses.filter(c => !c.teacher);
  const idleTeachers = teachers.filter(t => !classes.some(c => c.teacher?._id === t._id));
  const latestBackup = backups && backups.length
    ? backups.reduce((a, b) => (new Date(a.createdAt) > new Date(b.createdAt) ? a : b))
    : null;
  const backupStale = !latestBackup || Date.now() - new Date(latestBackup.createdAt).getTime() > 7 * DAY;

  const kpis = [
    { key: 'students', label: '学生', value: overview.totalStudents, sub: overview.activeStudents != null ? `近 7 天登录 ${overview.activeStudents} 人` : null },
    { key: 'teachers', label: '教师', value: overview.totalTeachers, sub: idleTeachers.length ? `${idleTeachers.length} 人未负责班级` : '均已负责班级' },
    { key: 'classes', label: '班级', value: overview.totalClasses, sub: unassignedClasses.length ? `${unassignedClasses.length} 个未分配教师` : '均已分配教师' },
    { key: 'courses', label: '课程', value: overview.totalCourses, sub: null },
    { key: 'storage', label: '上传文件占用', value: storage?.uploadsStats?.totalSizeFormatted ?? '—', sub: storage?.uploadsStats ? `${storage.uploadsStats.totalFileCount} 个文件` : '正在统计…' },
  ];

  const checks = [
    {
      key: 'backup',
      ok: backups !== null && !backupStale,
      pending: backups === null,
      title: '数据备份',
      desc: backups === null ? '正在检查…'
        : latestBackup ? `最近一次备份：${daysAgoText(latestBackup.createdAt)}（${new Date(latestBackup.createdAt).toLocaleString()}）${backupStale ? '，建议重新备份' : ''}`
          : '还没有备份文件，建议立即生成一次',
      target: 'backup',
    },
    {
      key: 'classes',
      ok: unassignedClasses.length === 0,
      title: '班级任课教师',
      desc: unassignedClasses.length
        ? `${unassignedClasses.length} 个班级未分配教师，教师看不到这些班级`
        : '所有班级都已分配教师',
      target: 'classes',
    },
    {
      key: 'ai',
      ok: aiConfigured === true,
      pending: aiConfigured === null,
      title: 'AI 模型',
      desc: aiConfigured === null ? '正在检查…' : aiConfigured ? '已配置，AI 助手与 AI 评阅可用' : '未配置 Base URL 或模型名称，AI 助手与 AI 评阅不可用',
      target: 'settings',
    },
  ];

  const quickActions = [
    { key: 'add-student', icon: <UserAddOutlined />, label: '新增学生', onClick: actions.addStudent },
    { key: 'import', icon: <UploadOutlined />, label: '批量导入学生', onClick: actions.importStudents },
    { key: 'add-teacher', icon: <UserAddOutlined />, label: '新增教师', onClick: actions.addTeacher },
    { key: 'add-class', icon: <PlusOutlined />, label: '新建班级', onClick: actions.createClass },
    { key: 'backup', icon: <CloudDownloadOutlined />, label: '备份与恢复', onClick: () => onNavigate('backup') },
    { key: 'scripts', icon: <CodeOutlined />, label: '运行维护脚本', onClick: () => onNavigate('scripts') },
    { key: 'logs', icon: <FileTextOutlined />, label: '查看系统日志', onClick: () => onNavigate('logs') },
  ];

  return (
    <div className="admin-overview">
      <div className="admin-page-head">
        <div>
          <h2 className="admin-page-title">系统概览</h2>
          <div className="admin-muted">平台账号、班级与运行状态一览</div>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => { onRefresh(); loadExtras(); }}>刷新</Button>
      </div>

      <div className="admin-kpi-grid">
        {kpis.map(k => (
          <button
            key={k.key}
            type="button"
            className="admin-kpi admin-kpi-link"
            onClick={() => onNavigate(k.key)}
          >
            <div className="admin-kpi-label">{k.label}</div>
            <div className="admin-kpi-value">{k.value ?? '—'}</div>
            {k.sub && <div className="admin-kpi-sub">{k.sub}</div>}
          </button>
        ))}
      </div>

      <div className="admin-overview-grid">
        <Card title="需要关注">
          {checks.map(c => (
            <button key={c.key} type="button" className="admin-check" onClick={() => onNavigate(c.target)}>
              <span className={`admin-check-icon ${c.pending ? 'is-pending' : c.ok ? 'is-ok' : 'is-warn'}`}>
                {c.pending ? <Spin size="small" /> : c.ok ? <CheckCircleFilled /> : <ExclamationCircleFilled />}
              </span>
              <span className="admin-check-body">
                <span className="admin-check-title">{c.title}</span>
                <span className="admin-check-desc">{c.desc}</span>
              </span>
              <RightOutlined className="admin-check-arrow" />
            </button>
          ))}
        </Card>

        <Card title="常用操作">
          <div className="admin-quick-grid">
            {quickActions.map(a => (
              <button key={a.key} type="button" className="admin-quick" onClick={a.onClick}>
                <span className="admin-quick-icon">{a.icon}</span>
                <span>{a.label}</span>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default AdminOverview;
