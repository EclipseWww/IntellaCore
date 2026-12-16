import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ConfigProvider, Layout, Menu, Row, Col, Table, Button, message, Modal, Form, Input, Select, Popconfirm, Space, Checkbox, Alert, Typography, Tag, Upload } from 'antd';
import {
  TeamOutlined, EditOutlined, DeleteOutlined, PlusOutlined, KeyOutlined, UploadOutlined, DownloadOutlined,
  DashboardOutlined, UserOutlined, ApartmentOutlined, SettingOutlined, DatabaseOutlined, ToolOutlined
} from '@ant-design/icons';
import usePageTitle from '../../hooks/usePageTitle';
import api from '../../services/api';
import teacherTheme from '../../theme/teacherTheme';
import '../teacher/TeacherDashboard.css';
import '../teacher/LiquidGlassSkin.css';
import './AdminDashboard.css';
import { useAntdTheme, useSkinFeatures } from '../../theme/skin';
import TeacherHeader from '../../layouts/TeacherHeader';
import ScheduleSettings from '../../components/Schedule/ScheduleSettings';
import ScriptsTab from './components/ScriptsTab';
import ArchiveTab from './components/ArchiveTab';
import AdminOverview from './components/AdminOverview';
import SystemSettingsPanel from './components/SystemSettingsPanel';
import BackupPanel from './components/BackupPanel';
import StoragePanel from './components/StoragePanel';
import Logs from './Logs';
import AiUsagePanel from '../../components/AiUsage/AiUsagePanel';
import { formatClassName, classGroupKey, classGroupLabel, compareClassGroupKeys } from '../../utils/className';

const { Content, Sider } = Layout;
const { Option } = Select;
const { Text } = Typography;

// 左侧菜单：按管理员的工作分组（账号 → 教学组织 → 系统设置 → 数据 → 运维）
const MENU_ITEMS = [
  { key: 'overview', icon: <DashboardOutlined />, label: '概览' },
  {
    key: 'users', icon: <UserOutlined />, label: '账号管理',
    children: [
      { key: 'students', label: '学生管理' },
      { key: 'teachers', label: '教师管理' },
    ],
  },
  {
    key: 'org', icon: <ApartmentOutlined />, label: '教学组织',
    children: [
      { key: 'classes', label: '班级管理' },
      { key: 'courses', label: '课程总览' },
      { key: 'schedule', label: '课表设置' },
    ],
  },
  { key: 'settings', icon: <SettingOutlined />, label: '系统设置' },
  {
    key: 'data', icon: <DatabaseOutlined />, label: '数据与存储',
    children: [
      { key: 'backup', label: '备份与恢复' },
      { key: 'storage', label: '存储与清理' },
      { key: 'archive', label: '归档管理' },
    ],
  },
  {
    key: 'ops', icon: <ToolOutlined />, label: '运维',
    children: [
      { key: 'ai-usage', label: 'AI 用量' },
      { key: 'scripts', label: '脚本运行' },
      { key: 'logs', label: '系统日志' },
    ],
  },
];
const FLAT_MENU = MENU_ITEMS.flatMap(item => item.children || [item]);
const MENU_KEYS = FLAT_MENU.map(item => item.key);
const PARENT_OF = Object.fromEntries(MENU_ITEMS.flatMap(item => (item.children || []).map(child => [child.key, item.key])));
// 旧版标签名（如 ?tab=system）兼容到新菜单
const LEGACY_TAB = { system: 'settings' };
const tabFromUrl = () => {
  const tab = new URLSearchParams(window.location.search).get('tab');
  const key = LEGACY_TAB[tab] || tab;
  return MENU_KEYS.includes(key) ? key : 'overview';
};

const AdminDashboard = () => {
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState({});
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  // 已归档的班级只在“归档管理”里出现，其余列表和选择框只用未归档的班级
  const activeClasses = useMemo(() => classes.filter(cls => cls.status !== 'archived'), [classes]);
  const [courses, setCourses] = useState([]);

  // 筛选相关状态
  const [selectedGrade, setSelectedGrade] = useState(null);
  const [selectedClass, setSelectedClass] = useState(null);
  const [availableGrades, setAvailableGrades] = useState([]);
  const [availableClassesForFilter, setAvailableClassesForFilter] = useState([]);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0
  });
  const [teacherSearch, setTeacherSearch] = useState(''); // 教师列表按工号/姓名筛选（前端过滤）
  const [filters, setFilters] = useState({
    role: 'all',
    search: ''
  });

  // 模态框状态
  const [userModalVisible, setUserModalVisible] = useState(false);
  const [resetPasswordModalVisible, setResetPasswordModalVisible] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [form] = Form.useForm();
  const [resetPasswordForm] = Form.useForm();

  // 教师班级分配相关状态
  const [teacherAssignModalVisible, setTeacherAssignModalVisible] = useState(false);
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [assignmentForm] = Form.useForm();

  // 新建班级相关状态
  const [createClassModalVisible, setCreateClassModalVisible] = useState(false);
  const [createClassForm] = Form.useForm();

  // 批量分配相关状态
  const [batchAssignModalVisible, setBatchAssignModalVisible] = useState(false);
  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [availableClasses, setAvailableClasses] = useState([]);
  const [teacherOwnedClasses, setTeacherOwnedClasses] = useState([]);
  const [batchAssignForm] = Form.useForm();

  // 批量导入学生相关状态
  const [importStudentModalVisible, setImportStudentModalVisible] = useState(false);
  const [fileList, setFileList] = useState([]);


  // 当前菜单（与 URL ?tab= 同步，刷新或前进后退时保持）
  const [selectedKey, setSelectedKey] = useState(tabFromUrl);
  const [openKeys, setOpenKeys] = useState(() => {
    const parent = PARENT_OF[tabFromUrl()];
    return parent ? [parent] : [];
  });
  const [collapsed, setCollapsed] = useState(false);
  const features = useSkinFeatures();
  const antdTheme = useAntdTheme(teacherTheme); // 教师端主题，有配色时主色跟着配色走
  const currentTitle = FLAT_MENU.find(item => item.key === selectedKey)?.label || '管理员控制台';
  // 标题随页面变化，切走系统日志等子页面后也能恢复
  usePageTitle(selectedKey === 'overview' ? '管理员控制台' : `管理员控制台 - ${currentTitle}`);

  const navigateTo = (key) => {
    if (!MENU_KEYS.includes(key)) return;
    setSelectedKey(key);
    const parent = PARENT_OF[key];
    if (parent) setOpenKeys(keys => (keys.includes(parent) ? keys : [...keys, parent]));
    const url = new URL(window.location);
    url.searchParams.set('tab', key);
    window.history.pushState({}, '', url);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPopState = () => setSelectedKey(tabFromUrl());
    const onResize = () => setCollapsed(window.innerWidth < 768);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('resize', onResize);
    onResize();
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // 获取系统概览
  const fetchOverview = async () => {
    try {
      const response = await api.get('/admin/overview');
      setOverview(response.data);
    } catch (error) {
      message.error('获取系统概览失败');
    }
  };

  // 刷新学生表、教师表与年级筛选（新建/编辑/删除用户、导入学生或备份后调用）
  const refreshUserTables = (page = pagination.current) => {
    fetchStudents(page, pagination.pageSize);
    fetchTeachersData();
    fetchAllStudentsForGrades();
  };

  // 获取所有学生数据（用于年级筛选选项）
  const fetchAllStudentsForGrades = async () => {
    try {
      const response = await api.get('/admin/users', {
        params: {
          role: 'student',
          limit: 10000 // 获取所有学生
        }
      });

      const allStudents = response.data.users;

      // 提取可用的年级列表
      const grades = [...new Set(allStudents
        .filter(student => student.classId && student.classId.grade && student.classId.status !== 'archived')
        .map(student => student.classId.grade)
      )].sort((a, b) => b - a); // 降序排列

      setAvailableGrades(grades);

    } catch (error) {
      console.error('获取年级选项失败:', error);
    }
  };

  // 获取学生数据（带筛选和分页）
  const fetchStudents = async (page = 1, pageSize = 10) => {
    try {
      setLoading(true);

      // 如果有筛选条件，获取所有学生然后前端分页
      if (selectedGrade || selectedClass) {
        const params = {
          role: 'student',
          limit: 10000 // 获取所有学生
        };

        // 添加搜索条件
        if (filters.search) {
          params.search = filters.search;
        }

        const response = await api.get('/admin/users', { params });
        let allStudents = response.data.users;

        // 应用筛选
        if (selectedGrade) {
          allStudents = allStudents.filter(student =>
            student.classId && student.classId.grade === selectedGrade
          );
        }

        if (selectedClass) {
          allStudents = allStudents.filter(student =>
            student.classId && student.classId._id === selectedClass
          );
        }

        // 前端分页
        const startIndex = (page - 1) * pageSize;
        const endIndex = startIndex + pageSize;
        const paginatedStudents = allStudents.slice(startIndex, endIndex);

        setStudents(paginatedStudents);
        setPagination({
          current: page,
          pageSize: pageSize,
          total: allStudents.length
        });

      } else {
        // 没有筛选条件，使用后端分页
        const params = {
          page,
          limit: pageSize,
          role: 'student'
        };

        // 添加搜索条件
        if (filters.search) {
          params.search = filters.search;
        }

        const response = await api.get('/admin/users', { params });
        setStudents(response.data.users);
        setPagination({
          current: response.data.page,
          pageSize: pageSize,
          total: response.data.total
        });
      }

    } catch (error) {
      message.error('获取学生列表失败');
    } finally {
      setLoading(false);
    }
  };

  // 获取班级列表
  const fetchClasses = async () => {
    try {
      const response = await api.get('/admin/classes');
      setClasses(response.data);
      setAvailableClassesForFilter((response.data || []).filter(cls => cls.status !== 'archived'));
    } catch (error) {
      message.error('获取班级列表失败');
    }
  };

  // 处理年级筛选变化
  const handleGradeChange = (grade) => {
    setSelectedGrade(grade);
    setSelectedClass(null); // 清空班级选择

    if (grade) {
      // 筛选出该年级的班级
      const classesForGrade = activeClasses.filter(cls => cls.grade === grade);
      setAvailableClassesForFilter(classesForGrade);
    } else {
      // 显示所有班级
      setAvailableClassesForFilter(activeClasses);
    }
  };

  // 处理班级筛选变化
  const handleClassChange = (classId) => {
    setSelectedClass(classId);
  };

  // 年级、班级、搜索词变化后重新获取学生（放在副作用里，保证用的是更新后的筛选条件）
  const studentFiltersMountedRef = useRef(false);
  useEffect(() => {
    if (!studentFiltersMountedRef.current) {
      studentFiltersMountedRef.current = true; // 首次加载由初始化流程获取
      return;
    }
    fetchStudents(1, pagination.pageSize);
  }, [selectedGrade, selectedClass, filters.search]);

  // 获取教师数据
  const fetchTeachersData = async () => {
    try {
      const response = await api.get('/admin/users', {
        params: {
          role: 'teacher',
          limit: 1000
        }
      });
      setTeachers(response.data.users);
    } catch (error) {
      message.error('获取教师列表失败');
    }
  };

  // 获取课程列表
  const fetchCourses = async () => {
    try {
      const response = await api.get('/admin/courses');
      setCourses(response.data);
    } catch (error) {
      message.error('获取课程列表失败');
    }
  };

  useEffect(() => {
    fetchOverview();
    fetchStudents(); // 获取学生数据和分页
    fetchTeachersData(); // 获取教师数据
    fetchClasses();
    fetchCourses();
    fetchAllStudentsForGrades(); // 获取所有学生的年级信息
  }, []);

  // 处理筛选变化
  const handleFilterChange = (key, value) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);
  };

  // 创建/编辑用户
  const handleUserSubmit = async (values) => {
    try {
      if (editingUser) {
        // 编辑用户
        await api.put(`/admin/users/${editingUser._id}`, values);
        message.success('用户更新成功');
      } else {
        // 创建用户
        await api.post('/admin/users', values);
        message.success('用户创建成功');
      }

      setUserModalVisible(false);
      setEditingUser(null);
      form.resetFields();
      refreshUserTables();
      fetchOverview();
    } catch (error) {
      message.error(error.response?.data?.message || '操作失败');
    }
  };

  // 删除用户
  const handleDeleteUser = async (userId) => {
    try {
      await api.delete(`/admin/users/${userId}`);
      message.success('用户删除成功');
      // 学生/教师列表与顶部统计都要刷新
      refreshUserTables();
      fetchOverview();
    } catch (error) {
      message.error('删除用户失败');
    }
  };

  // 重置密码
  const handleResetPassword = async (values) => {
    try {
      await api.post(`/admin/users/${editingUser._id}/reset-password`, values);
      message.success('密码重置成功');
      setResetPasswordModalVisible(false);
      setEditingUser(null);
      resetPasswordForm.resetFields();
    } catch (error) {
      message.error(error.response?.data?.message || '重置密码失败');
    }
  };

  // 获取教师列表
  const fetchTeachers = async () => {
    try {
      setTeachersLoading(true);
      const response = await api.get('/admin/teachers');
      setTeachers(response.data || []);
    } catch (error) {
      console.error('获取教师列表失败:', error);
      message.error('获取教师列表失败');
    } finally {
      setTeachersLoading(false);
    }
  };

  // 打开教师分配模态框
  const openTeacherAssignModal = async (classItem) => {
    await fetchTeachers();
    assignmentForm.setFieldsValue({
      classId: classItem._id,
      teacherId: classItem.teacher?._id
    });
    setTeacherAssignModalVisible(true);
  };

  // 分配教师到班级
  const handleTeacherAssignment = async (values) => {
    try {
      await api.post('/admin/assign-teacher', {
        classId: values.classId,
        teacherId: values.teacherId
      });
      message.success('教师分配成功');
      setTeacherAssignModalVisible(false);
      assignmentForm.resetFields();
      fetchClasses(); // 刷新班级列表
    } catch (error) {
      console.error('分配教师失败:', error);
      message.error('分配教师失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 创建新班级
  const handleCreateClass = async (values) => {
    try {
      await api.post('/admin/class', values);
      message.success('班级创建成功');
      setCreateClassModalVisible(false);
      createClassForm.resetFields();
      fetchClasses(); // 刷新班级列表
    } catch (error) {
      console.error('创建班级失败:', error);
      message.error('创建班级失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 打开批量分配模态框
  const openBatchAssignModal = async () => {
    try {
      await fetchTeachers();
      setBatchAssignModalVisible(true);
    } catch (error) {
      console.error('打开批量分配模态框失败:', error);
    }
  };

  // 选择教师后获取相关班级信息
  const handleTeacherSelect = async (teacherId) => {
    try {
      const teacher = teachers.find(t => t._id === teacherId);
      setSelectedTeacher(teacher);

      // 获取该教师负责的班级
      const teacherClassesResponse = await api.get(`/admin/teacher/${teacherId}/classes`);
      setTeacherOwnedClasses((teacherClassesResponse.data.classes || []).filter(cls => cls.status !== 'archived'));

      // 获取所有班级（包括已分配给其他教师的）
      const allClassesResponse = await api.get('/admin/classes');
      const allClasses = (allClassesResponse.data || []).filter(cls => cls.status !== 'archived');

      // 按年级分组，然后按班级名称排序
      const sortedClasses = allClasses.sort((a, b) => {
        // 先按年级排序（降序，新年级在前）
        if (a.grade !== b.grade) {
          return b.grade - a.grade;
        }
        // 年级相同时按班级名称排序（升序）
        return a.name - b.name;
      });

      setAvailableClasses(sortedClasses);

      // 设置表单初始值
      const currentlyAssigned = allClasses
        .filter(cls => cls.teacher && cls.teacher._id === teacherId)
        .map(cls => cls._id);

      batchAssignForm.setFieldsValue({
        teacherId: teacherId,
        assignedClasses: currentlyAssigned
      });
    } catch (error) {
      console.error('获取教师班级信息失败:', error);
      message.error('获取教师班级信息失败');
    }
  };

  // 批量分配教师
  const handleBatchAssign = async (values) => {
    try {
      const { teacherId, assignedClasses } = values;

      // 计算要分配和取消分配的班级
      const currentAssigned = teacherOwnedClasses.map(cls => cls._id);
      const newAssigned = assignedClasses || [];

      const assignClassIds = newAssigned.filter(id => !currentAssigned.includes(id));
      const unassignClassIds = currentAssigned.filter(id => !newAssigned.includes(id));

      const response = await api.post('/admin/batch-assign-teacher', {
        teacherId,
        assignClassIds,
        unassignClassIds
      });

      const { results } = response.data;

      // 显示操作结果
      let successMsg = [];
      if (results.assigned.length > 0) {
        successMsg.push(`成功分配: ${results.assigned.join(', ')}`);
      }
      if (results.unassigned.length > 0) {
        successMsg.push(`成功取消分配: ${results.unassigned.join(', ')}`);
      }

      if (successMsg.length > 0) {
        message.success(successMsg.join('; '));
      }

      if (results.errors.length > 0) {
        message.warning(`部分操作失败: ${results.errors.join('; ')}`);
      }

      setBatchAssignModalVisible(false);
      batchAssignForm.resetFields();
      setSelectedTeacher(null);
      setAvailableClasses([]);
      setTeacherOwnedClasses([]);
      fetchClasses(); // 刷新班级列表
    } catch (error) {
      console.error('批量分配失败:', error);
      message.error('批量分配失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 下载学生导入模板
  const downloadStudentTemplate = async () => {
    try {
      const response = await api.get('/admin/template/students/download', {
        responseType: 'blob'
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', '学生导入模板.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      message.success('模板下载成功');
    } catch (error) {
      console.error('下载模板失败:', error);
      message.error('下载模板失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 处理文件列表改变
  const handleFileListChange = ({ fileList }) => {
    const newFileList = fileList.map(file => ({
      ...file,
      status: 'done'
    }));
    setFileList(newFileList.slice(-1)); // 只保留最后一个文件
  };

  // 处理文件上传前的检查
  const beforeUpload = (file) => {
    const isExcel = file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.type === 'application/vnd.ms-excel';
    if (!isExcel) {
      message.error('只能上传 Excel 文件！');
      return false;
    }
    return true;
  };

  // 处理文件上传
  const handleFileUpload = async (file) => {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.post('/admin/students/import', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      message.success(response.data.message);
      setImportStudentModalVisible(false);
      setFileList([]);

      // 刷新相关数据
      fetchClasses();
      refreshUserTables(1);
      fetchOverview();
    } catch (error) {
      console.error('导入学生失败:', error);
      message.error('导入学生失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 概览页与各页面共用的快捷操作
  const openCreateUser = (role) => {
    setEditingUser(null);
    form.resetFields();
    form.setFieldsValue({ role });
    setUserModalVisible(true);
  };
  const openCreateClass = async () => {
    await fetchTeachers();
    setCreateClassModalVisible(true);
  };
  const refreshAll = () => {
    fetchOverview();
    refreshUserTables();
    fetchClasses();
    fetchCourses();
  };

  const renderSection = (title, description, extra, children) => (
    <div className="admin-section">
      <div className="admin-page-head">
        <div>
          <h2 className="admin-page-title">{title}</h2>
          {description && <div className="admin-muted">{description}</div>}
        </div>
        {extra && <Space wrap>{extra}</Space>}
      </div>
      {children}
    </div>
  );

  const renderStudents = () => renderSection(
    '学生管理',
    `共 ${overview.totalStudents ?? '—'} 名学生；学生密码可不设置，上课时免密码登录`,
    [
      <Button key="import" icon={<UploadOutlined />} onClick={() => setImportStudentModalVisible(true)}>批量导入</Button>,
      <Button key="add" type="primary" icon={<PlusOutlined />} onClick={() => openCreateUser('student')}>新增学生</Button>,
    ],
    <>
      <div style={{ marginBottom: 16 }}>
        <Row gutter={16} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Select
              placeholder="选择年级"
              style={{ width: '100%' }}
              value={selectedGrade}
              onChange={handleGradeChange}
              allowClear
            >
              {availableGrades.map(grade => (
                <Option key={grade} value={grade}>{grade}级</Option>
              ))}
            </Select>
          </Col>
          <Col xs={24} sm={8}>
            <Select
              placeholder="选择班级"
              style={{ width: '100%' }}
              value={selectedClass}
              onChange={handleClassChange}
              allowClear
              disabled={!selectedGrade}
            >
              {availableClassesForFilter
                .filter(cls => !selectedGrade || cls.grade === selectedGrade)
                .map(cls => (
                  <Option key={cls._id} value={cls._id}>
                    {cls.grade}级{cls.name}班
                  </Option>
                ))}
            </Select>
          </Col>
          <Col xs={24} sm={8}>
            <Input.Search
              placeholder="搜索学号或姓名"
              onSearch={(value) => handleFilterChange('search', value)}
              allowClear
            />
          </Col>
        </Row>
      </div>
      <Table
        dataSource={students}
        loading={loading}
        rowKey="_id"
        pagination={{
          ...pagination,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条/共 ${total} 条`,
          onChange: (page, pageSize) => {
            fetchStudents(page, pageSize);
          },
          onShowSizeChange: (current, size) => {
            fetchStudents(1, size);
          }
        }}
        columns={[
          { title: '学号', dataIndex: 'username', key: 'username', width: 120 },
          { title: '姓名', dataIndex: 'name', key: 'name', width: 100 },
          {
            title: '年级',
            key: 'grade',
            width: 80,
            render: (_, record) => record.classId?.grade || '-'
          },
          {
            title: '班级',
            key: 'class',
            width: 100,
            render: (_, record) => record.classId ?
              formatClassName(record.classId) : '-'
          },
          {
            title: '座位号',
            dataIndex: 'seatNumber',
            key: 'seatNumber',
            width: 80,
            render: (seat) => seat || '-'
          },
          {
            title: '性别',
            dataIndex: 'gender',
            key: 'gender',
            width: 60,
            render: (gender) => {
              const genderMap = { male: '男', female: '女', other: '-' };
              return genderMap[gender] || '-';
            }
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 150,
            render: (date) => new Date(date).toLocaleString()
          },
          {
            title: '操作',
            key: 'actions',
            width: 200,
            fixed: 'right',
            render: (_, record) => (
              <Space size="small">
                <Button
                  type="link"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setEditingUser(record);
                    form.setFieldsValue({
                      name: record.name,
                      role: record.role,
                      gender: record.gender,
                      classId: record.classId?._id,
                      seatNumber: record.seatNumber
                    });
                    setUserModalVisible(true);
                  }}
                >
                  编辑
                </Button>
                <Button
                  type="link"
                  size="small"
                  icon={<KeyOutlined />}
                  onClick={() => {
                    setEditingUser(record);
                    setResetPasswordModalVisible(true);
                  }}
                >
                  重置密码
                </Button>
                <Popconfirm
                  title="确定要删除这个学生吗？"
                  onConfirm={() => handleDeleteUser(record._id)}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            )
          }
        ]}
        scroll={{ x: 1200 }}
      />
    </>
  );

  const renderTeachers = () => renderSection(
    '教师管理',
    '教师账号由管理员创建；负责班级在“班级管理”中分配',
    [<Button key="add" type="primary" icon={<PlusOutlined />} onClick={() => openCreateUser('teacher')}>新增教师</Button>],
    <>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Input.Search
          placeholder="搜索工号或姓名"
          style={{ width: 300 }}
          onSearch={(value) => setTeacherSearch(value.trim())}
          allowClear
        />
      </div>
      <Table
        dataSource={teacherSearch
          ? teachers.filter(t => (t.username || '').includes(teacherSearch) || (t.name || '').includes(teacherSearch))
          : teachers}
        loading={loading}
        rowKey="_id"
        pagination={{
          defaultPageSize: 10,
          showSizeChanger: true,
          showQuickJumper: true,
          showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条/共 ${total} 条`
        }}
        columns={[
          { title: '工号', dataIndex: 'username', key: 'username', width: 120 },
          { title: '姓名', dataIndex: 'name', key: 'name', width: 100 },
          {
            title: '负责班级',
            key: 'classes',
            width: 200,
            render: (_, record) => {
              const teacherClasses = activeClasses.filter(cls => cls.teacher?._id === record._id);
              return teacherClasses.length > 0 ?
                teacherClasses.map(cls => formatClassName(cls)).join(', ') :
                <Text type="secondary">未分配班级</Text>;
            }
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 150,
            render: (date) => new Date(date).toLocaleString()
          },
          {
            title: '操作',
            key: 'actions',
            width: 200,
            fixed: 'right',
            render: (_, record) => (
              <Space size="small">
                <Button
                  type="link"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => {
                    setEditingUser(record);
                    form.setFieldsValue({
                      name: record.name,
                      role: record.role,
                      gender: record.gender
                    });
                    setUserModalVisible(true);
                  }}
                >
                  编辑
                </Button>
                <Button
                  type="link"
                  size="small"
                  icon={<KeyOutlined />}
                  onClick={() => {
                    setEditingUser(record);
                    setResetPasswordModalVisible(true);
                  }}
                >
                  重置密码
                </Button>
                <Popconfirm
                  title="确定要删除这个教师吗？"
                  onConfirm={() => handleDeleteUser(record._id)}
                  okText="确定"
                  cancelText="取消"
                >
                  <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              </Space>
            )
          }
        ]}
        scroll={{ x: 1000 }}
      />
    </>
  );

  const renderClasses = () => renderSection(
    '班级管理',
    '新建班级、为班级分配任课教师；学生可通过 Excel 批量导入，不存在的班级会自动创建',
    [
      <Button key="batch" icon={<TeamOutlined />} onClick={openBatchAssignModal}>批量分配教师</Button>,
      <Button key="import" icon={<UploadOutlined />} onClick={() => setImportStudentModalVisible(true)}>批量导入学生</Button>,
      <Button key="add" type="primary" icon={<PlusOutlined />} onClick={openCreateClass}>新建班级</Button>,
    ],
    <>
      <Table
        dataSource={activeClasses}
        rowKey="_id"
        columns={[
          {
            title: '班级名称',
            dataIndex: 'name',
            key: 'name',
            render: (name, record) => formatClassName(record)
          },
          {
            title: '任课教师',
            dataIndex: 'teacher',
            key: 'teacher',
            filters: [{ text: '未分配', value: 'none' }],
            onFilter: (value, record) => !record.teacher,
            render: (teacher) => teacher?.name || (
              <Text type="secondary">未分配</Text>
            )
          },
          {
            title: '学生数量',
            dataIndex: 'studentCount',
            key: 'studentCount'
          },
          {
            title: '创建时间',
            dataIndex: 'createdAt',
            key: 'createdAt',
            render: (date) => new Date(date).toLocaleString()
          },
          {
            title: '操作',
            key: 'actions',
            render: (_, record) => (
              <Space size="small">
                <Button
                  type="link"
                  icon={<TeamOutlined />}
                  onClick={() => openTeacherAssignModal(record)}
                  size="small"
                >
                  分配教师
                </Button>
              </Space>
            )
          }
        ]}
      />
    </>
  );

  const renderCourses = () => renderSection(
    '课程总览',
    '全校教师创建的课程（只读），课程内容由教师在教师工作台中维护',
    null,
    <>
      <Table
        dataSource={courses}
        rowKey="_id"
        columns={[
          { title: '课程名称', dataIndex: 'title', key: 'title' },
          { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
          { title: '任课教师', dataIndex: 'instructor', key: 'instructor', render: (instructor) => instructor?.name || '未分配' },
          { title: '创建时间', dataIndex: 'createdAt', key: 'createdAt', render: (date) => new Date(date).toLocaleString() }
        ]}
      />
    </>
  );

  const getContent = () => {
    switch (selectedKey) {
      case 'students': return renderStudents();
      case 'teachers': return renderTeachers();
      case 'classes': return renderClasses();
      case 'courses': return renderCourses();
      case 'schedule': return renderSection('课表设置', '节次时间、上课日与自动上课规则，对所有教师生效', null, <ScheduleSettings />);
      case 'settings': return renderSection('系统设置', 'AI 服务、教师可上传的文件类型与学生退出密码', null, <SystemSettingsPanel />);
      case 'backup': return renderSection('备份与恢复', '备份全部账号、课程与文件；建议每周至少备份一次并下载到其他电脑保存', null, <BackupPanel onImported={() => { refreshAll(); refreshUserTables(1); }} />);
      case 'storage': return renderSection('存储与清理', '上传目录占用情况与作业文件清理', null, <StoragePanel onCleaned={fetchOverview} />);
      case 'archive': return renderSection('归档管理', '毕业或升年级时归档班级，归档后可恢复', null, <ArchiveTab active classes={classes} />);
      case 'ai-usage': return renderSection('AI 用量', '各功能调用大模型的次数和 token', null, <AiUsagePanel admin classes={classes.filter(c => c.status !== 'archived')} />);
      case 'scripts': return renderSection('脚本运行', '升级后的数据修复与维护脚本', null, <ScriptsTab active />);
      case 'logs': return <Logs embedded />;
      default:
        return (
          <AdminOverview
            overview={overview}
            classes={classes}
            teachers={teachers}
            onNavigate={navigateTo}
            onRefresh={refreshAll}
            actions={{
              addStudent: () => openCreateUser('student'),
              addTeacher: () => openCreateUser('teacher'),
              importStudents: () => setImportStudentModalVisible(true),
              createClass: openCreateClass,
            }}
          />
        );
    }
  };

  // 液态玻璃皮肤：与教师工作台相同，侧栏离屏幕边缘 12px
  const glass = features.floatingLayout;
  const navWidth = collapsed ? 80 : 224;
  const navGap = glass ? 12 : 0;

  return (
    <ConfigProvider theme={antdTheme}>
    <Layout className={`teacher-workspace admin-workspace${glass ? ' lg-skin' : ''}`} style={{ minHeight: '100vh' }}>
      <TeacherHeader collapsed={collapsed} title={currentTitle} showSchedule={false} fallbackName="管理员" />
      <Layout style={{ paddingTop: 64 }}>
        {glass && <div className="lg-sider-backdrop" style={{ width: navWidth }} aria-hidden="true" />}
        <Sider
          width={224}
          collapsible
          collapsed={collapsed}
          onCollapse={(value) => setCollapsed(value)}
          className="custom-sider teacher-sider"
          style={{
            background: glass ? 'transparent' : '#fff',
            overflow: 'auto',
            height: `calc(100vh - ${64 + navGap}px)`, // 液态玻璃：顶端紧贴顶栏（药丸下方已有留白），底部和左边留 navGap
            position: 'fixed',
            top: 64,
            left: navGap,
            zIndex: 10
          }}
        >
          <div className="teacher-nav-caption">{collapsed ? '管理' : '管理员控制台'}</div>
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            {...(collapsed ? {} : { openKeys, onOpenChange: setOpenKeys })}
            style={{ borderRight: 0 }}
            items={MENU_ITEMS}
            onClick={({ key }) => navigateTo(key)}
          />
        </Sider>
        <Layout style={{ marginLeft: navWidth + navGap * 2, transition: 'margin-left 0.2s' }}>
          <Content className="teacher-content" style={{ minHeight: 'calc(100vh - 64px)' }}>
            <div className="teacher-page-surface">{getContent()}</div>
          </Content>
        </Layout>
      </Layout>

      {/* 教师分配模态框 */}
      <Modal
        title="分配教师"
        open={teacherAssignModalVisible}
        onCancel={() => {
          setTeacherAssignModalVisible(false);
          assignmentForm.resetFields();
        }}
        onOk={() => assignmentForm.submit()}
        confirmLoading={teachersLoading}
        width={500}
      >
        <Form
          form={assignmentForm}
          layout="vertical"
          onFinish={handleTeacherAssignment}
        >
          <Form.Item name="classId" style={{ display: 'none' }}>
            <Input type="hidden" />
          </Form.Item>

          <Form.Item
            name="teacherId"
            label="选择教师"
            rules={[{ required: true, message: '请选择教师' }]}
          >
            <Select
              placeholder="请选择教师"
              loading={teachersLoading}
              showSearch
              filterOption={(input, option) =>
                option.children.toLowerCase().includes(input.toLowerCase())
              }
            >
              {teachers.map(teacher => (
                <Option key={teacher._id} value={teacher._id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{teacher.name} ({teacher.username})</span>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      负责 {teacher.classCount} 个班级
                    </Text>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Alert
            message="提示"
            description="分配教师后，该教师将成为此班级的班主任，可以管理班级学生和查看班级相关数据。"
            type="info"
            showIcon
            style={{ marginTop: 16 }}
          />
        </Form>
      </Modal>

      {/* 新建班级模态框 */}
      <Modal
        title="新建班级"
        open={createClassModalVisible}
        onCancel={() => {
          setCreateClassModalVisible(false);
          createClassForm.resetFields();
        }}
        onOk={() => createClassForm.submit()}
        width={500}
      >
        <Form
          form={createClassForm}
          layout="vertical"
          onFinish={handleCreateClass}
        >
          <Form.Item
            name="grade"
            label="年级"
            rules={[
              { required: true, message: '请输入年级' },
              {
                pattern: /^\d{4}$/,
                message: '年级必须是四位数年份，例如：2024'
              }
            ]}
          >
            <Input
              placeholder="请输入年级，例如：2024"
              maxLength={4}
            />
          </Form.Item>

          <Form.Item
            name="name"
            label="班级编号"
            rules={[
              { required: true, message: '请输入班级编号' },
              {
                pattern: /^\d+$/,
                message: '班级编号必须是数字'
              }
            ]}
          >
            <Input
              placeholder="请输入班级编号，例如：1"
              maxLength={2}
            />
          </Form.Item>

          <Form.Item
            name="teacherId"
            label="班主任（可选）"
          >
            <Select
              placeholder="请选择班主任（可不选）"
              allowClear
              showSearch
              filterOption={(input, option) =>
                option.children.toLowerCase().includes(input.toLowerCase())
              }
            >
              {teachers.map(teacher => (
                <Option key={teacher._id} value={teacher._id}>
                  {teacher.name} ({teacher.username})
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Alert
            message="提示"
            description="创建班级后，可以通过班级管理页面为班级分配或更换班主任。"
            type="info"
            showIcon
            style={{ marginTop: 16 }}
          />
        </Form>
      </Modal>

      {/* 批量分配教师模态框 */}
      <Modal
        title="批量分配教师"
        open={batchAssignModalVisible}
        onCancel={() => {
          setBatchAssignModalVisible(false);
          batchAssignForm.resetFields();
          setSelectedTeacher(null);
          setAvailableClasses([]);
          setTeacherOwnedClasses([]);
        }}
        onOk={() => batchAssignForm.submit()}
        width={700}
      >
        <Form
          form={batchAssignForm}
          layout="vertical"
          onFinish={handleBatchAssign}
        >
          <Form.Item
            name="teacherId"
            label="选择教师"
            rules={[{ required: true, message: '请选择教师' }]}
          >
            <Select
              placeholder="请选择要分配班级的教师"
              loading={teachersLoading}
              showSearch
              onChange={handleTeacherSelect}
              filterOption={(input, option) =>
                option.children.toLowerCase().includes(input.toLowerCase())
              }
            >
              {teachers.map(teacher => (
                <Option key={teacher._id} value={teacher._id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>{teacher.name} ({teacher.username})</span>
                    <Text type="secondary" style={{ fontSize: '12px' }}>
                      当前负责 {teacher.classCount} 个班级
                    </Text>
                  </div>
                </Option>
              ))}
            </Select>
          </Form.Item>

          {selectedTeacher && (
            <>
              <Alert
                message={`当前选择教师: ${selectedTeacher.name}`}
                description={`当前负责 ${teacherOwnedClasses.length} 个班级`}
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
              />

              <Form.Item
                name="assignedClasses"
                label="分配班级"
                extra="选中的班级将分配给该教师，取消选中将取消分配"
              >
                <Checkbox.Group style={{ width: '100%' }}>
                  <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                    {(() => {
                      // 按年级分组
                      const groupedClasses = availableClasses.reduce((groups, classItem) => {
                        const grade = classGroupKey(classItem); // 社团/选修单独一组
                        if (!groups[grade]) {
                          groups[grade] = [];
                        }
                        groups[grade].push(classItem);
                        return groups;
                      }, {});

                      // 按年级排序（降序）
                      const sortedGrades = Object.keys(groupedClasses).sort(compareClassGroupKeys);

                      return sortedGrades.map(grade => (
                        <div key={grade} style={{ marginBottom: 24 }}>
                          <div style={{
                            fontSize: '16px',
                            fontWeight: 'bold',
                            marginBottom: 12,
                            color: 'var(--c-primary, #1890ff)',
                            borderBottom: '1px solid #f0f0f0',
                            paddingBottom: 8
                          }}>
                            {classGroupLabel(grade)}
                          </div>
                          <Row gutter={[16, 12]}>
                            {groupedClasses[grade].map(classItem => {
                              const isCurrentlyAssigned = classItem.teacher && classItem.teacher._id === selectedTeacher._id;
                              const isAssignedToOther = classItem.teacher && classItem.teacher._id !== selectedTeacher._id;

                              return (
                                <Col span={8} key={classItem._id}>
                                  <div style={{
                                    border: '1px solid #d9d9d9',
                                    borderRadius: '6px',
                                    padding: '12px',
                                    backgroundColor: isAssignedToOther ? '#f5f5f5' : (isCurrentlyAssigned ? '#f6ffed' : '#fff'),
                                    transition: 'all 0.3s'
                                  }}>
                                    <Checkbox
                                      value={classItem._id}
                                      disabled={isAssignedToOther}
                                      style={{ width: '100%' }}
                                    >
                                      <div style={{ marginLeft: 8 }}>
                                        <div style={{
                                          fontSize: '14px',
                                          fontWeight: '500',
                                          color: isAssignedToOther ? '#999' : '#333'
                                        }}>
                                          {classItem.type === 'elective' ? formatClassName(classItem) : `${classItem.name}班`}
                                        </div>
                                        <div style={{
                                          fontSize: '12px',
                                          color: '#666',
                                          marginTop: 4
                                        }}>
                                          {classItem.studentCount || 0} 名学生
                                        </div>
                                        <div style={{
                                          fontSize: '11px',
                                          marginTop: 4,
                                          height: '16px'
                                        }}>
                                          {isAssignedToOther && (
                                            <Tag color="orange" size="small">
                                              {classItem.teacher?.name || '其他教师'}
                                            </Tag>
                                          )}
                                          {isCurrentlyAssigned && (
                                            <Tag color="green" size="small">
                                              当前负责
                                            </Tag>
                                          )}
                                          {!classItem.teacher && (
                                            <Tag color="default" size="small">
                                              未分配
                                            </Tag>
                                          )}
                                        </div>
                                      </div>
                                    </Checkbox>
                                  </div>
                                </Col>
                              );
                            })}
                          </Row>
                        </div>
                      ));
                    })()}
                  </div>
                </Checkbox.Group>
              </Form.Item>

              <Alert
                message="操作说明"
                description={
                  <div>
                    <p>• 勾选班级表示分配给该教师，取消勾选表示取消分配</p>
                    <p>• 已分配给其他教师的班级显示为灰色且无法选择</p>
                    <p>• 班级按年级分组显示，同年级内按班级编号排序</p>
                    <p>• 标签颜色说明：<Tag color="green" size="small">当前负责</Tag> <Tag color="orange" size="small">其他教师</Tag> <Tag color="default" size="small">未分配</Tag></p>
                  </div>
                }
                type="info"
                showIcon
                style={{ marginTop: 16 }}
              />
            </>
          )}
        </Form>
      </Modal>

      {/* 批量导入学生模态框 */}
      <Modal
        title="批量导入学生"
        open={importStudentModalVisible}
        onCancel={() => {
          setImportStudentModalVisible(false);
          setFileList([]);
        }}
        onOk={() => {
          if (fileList[0]) {
            handleFileUpload(fileList[0].originFileObj);
          } else {
            message.warning('请选择要上传的文件');
          }
        }}
        width={600}
      >
        <div style={{ marginBottom: 16 }}>
          <p>请下载模板文件，按照模板格式填写学生信息后上传：</p>
          <Button
            type="link"
            icon={<DownloadOutlined />}
            onClick={downloadStudentTemplate}
          >
            下载模板
          </Button>
        </div>

        <Upload
          beforeUpload={beforeUpload}
          onChange={handleFileListChange}
          fileList={fileList}
          maxCount={1}
          customRequest={({ file, onSuccess }) => {
            // 立即将文件状态标记为成功
            onSuccess();
            return false;
          }}
        >
          <Button icon={<UploadOutlined />}>选择文件</Button>
        </Upload>

        <div style={{ marginTop: 16 }}>
          <Alert
            message="注意事项"
            description={
              <ul style={{ marginBottom: 0, paddingLeft: 20 }}>
                <li>仅支持 Excel 文件格式（.xlsx, .xls）</li>
                <li>请严格按照模板格式填写</li>
                <li>学号必须是唯一的，不能与现有学生重复</li>
                <li>密码可以不填（学生上课时免密码登录）；填写时至少6位</li>
                <li>年级必须是四位数年份（如2024）</li>
                <li>班级必须是整数</li>
                <li>如果班级不存在会自动创建（无班主任）</li>
                <li>管理员可以为任何班级导入学生</li>
              </ul>
            }
            type="info"
            showIcon
          />
        </div>
      </Modal>

      {/* 用户编辑模态框 */}
      <Modal
        title={editingUser ? '编辑用户' : '新增用户'}
        open={userModalVisible}
        onCancel={() => {
          setUserModalVisible(false);
          setEditingUser(null);
          form.resetFields();
        }}
        footer={null}
        width={600}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleUserSubmit}
        >
          {!editingUser && (
            <>
              <Form.Item
                name="username"
                label="用户名"
                rules={[{ required: true, message: '请输入用户名' }]}
              >
                <Input placeholder="请输入用户名" />
              </Form.Item>
              <Form.Item
                name="password"
                label="密码"
                dependencies={['role']}
                rules={[
                  ({ getFieldValue }) => ({
                    required: getFieldValue('role') !== 'student',
                    message: '请输入密码'
                  }),
                  { min: 6, message: '密码至少6个字符' }
                ]}
                extra="学生可不填（上课时免密码登录）；教师和管理员必须填写"
              >
                <Input.Password placeholder="请输入密码" />
              </Form.Item>
            </>
          )}

          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, message: '请输入姓名' }]}
          >
            <Input placeholder="请输入姓名" />
          </Form.Item>

          <Form.Item
            name="role"
            label="角色"
            rules={[{ required: true, message: '请选择角色' }]}
          >
            <Select placeholder="请选择角色">
              <Option value="student">学生</Option>
              <Option value="teacher">教师</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="gender"
            label="性别"
          >
            <Select placeholder="请选择性别">
              <Option value="male">男</Option>
              <Option value="female">女</Option>
              <Option value="other">其他</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="classId"
            label="班级"
          >
            <Select placeholder="请选择班级" allowClear>
              {/* 学生账号只能归属行政班；社团/选修在教学班中添加成员 */}
              {/* 编辑原属已归档班级的学生时，仍列出原班级 */}
              {[...activeClasses.filter(cls => cls.type !== 'elective'),
                ...classes.filter(cls => cls.status === 'archived' && cls._id === editingUser?.classId?._id)].map(cls => (
                <Option key={cls._id} value={cls._id}>{formatClassName(cls)}</Option>
              ))}
            </Select>
          </Form.Item>

          {editingUser && (
            <Form.Item
              name="isActive"
              label="账户状态"
              valuePropName="checked"
            >
              <Select>
                <Option value={true}>激活</Option>
                <Option value={false}>禁用</Option>
              </Select>
            </Form.Item>
          )}

          <Form.Item>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => {
                setUserModalVisible(false);
                setEditingUser(null);
                form.resetFields();
              }}>
                取消
              </Button>
              <Button type="primary" htmlType="submit">
                {editingUser ? '更新' : '创建'}
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码模态框 */}
      <Modal
        title="重置密码"
        open={resetPasswordModalVisible}
        onCancel={() => {
          setResetPasswordModalVisible(false);
          setEditingUser(null);
          resetPasswordForm.resetFields();
        }}
        footer={null}
      >
        <Form
          form={resetPasswordForm}
          layout="vertical"
          onFinish={handleResetPassword}
        >
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, message: '密码至少6个字符' }
            ]}
          >
            <Input.Password placeholder="请输入新密码" />
          </Form.Item>

          <Form.Item>
            <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
              <Button onClick={() => {
                setResetPasswordModalVisible(false);
                setEditingUser(null);
                resetPasswordForm.resetFields();
              }}>
                取消
              </Button>
              <Button type="primary" htmlType="submit">
                重置密码
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
    </ConfigProvider>
  );
};

export default AdminDashboard;
