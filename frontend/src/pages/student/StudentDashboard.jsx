import { getAutoGrade } from '../../utils/submissionGrading';
import AutoGradeFeedback from '../../components/Course/student/AutoGradeFeedback';
import React, { useState, useEffect } from 'react';
import { Layout, Menu, Typography, Card, Row, Col, Button, List, Divider, Empty, Space, message, Modal, Spin, Input, Tooltip } from 'antd';
import {
  BookOutlined,
  RobotOutlined,
  ProjectOutlined,
  EditOutlined,
  PlayCircleOutlined,
  CheckCircleOutlined,
  DownloadOutlined,
  ShoppingOutlined,
  TrophyOutlined,
  MailOutlined,
  CodeOutlined,
  DeleteOutlined,
  FileAddOutlined,
  ArrowLeftOutlined,
  GlobalOutlined,
  FormOutlined
} from '@ant-design/icons';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import CourseAIHelper from '../../components/Course/student/CourseAIHelper';
import StudentHeader from '../../layouts/StudentHeader';
import CourseList from '../../components/Course/student/CourseList';
import TypingPractice from '../../components/Typing/TypingPractice';
import StudentDailyScoreComponent from '../teacher/StudentDailyScore';
import PointShop from './PointShop';
import StudentHome from './StudentHome';
import GameCenter from '../../components/games/GameCenter';
import usePageTitle from '../../hooks/usePageTitle';
import { API_BASE_URL } from '../../services/api';
import * as htmlProjectAPI from '../../services/htmlProjectAPI';
import HtmlEditor from '../../components/HtmlEditor';
import { getShopItems } from '../../services/pointShopService';
import NetworkLab from '../../components/NetworkLab/NetworkLab';
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import { docco } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import QuizPracticeModule from '../../components/Quiz/student/QuizPracticeModule';

// 注册 Python 语言支持
SyntaxHighlighter.registerLanguage('python', python);

const { Content, Sider } = Layout;
const { Title, Text, Paragraph } = Typography;

// HTML 编辑器模块组件
const HtmlEditorModule = ({
  htmlProjects,
  setHtmlProjects,
  currentHtmlProject,
  setCurrentHtmlProject,
  htmlLoading,
  setHtmlLoading
}) => {
  const [showProjectList, setShowProjectList] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [saving, setSaving] = useState(false);

  // 获取项目列表
  const fetchProjects = async () => {
    try {
      setHtmlLoading(true);
      const result = await htmlProjectAPI.getProjects();
      if (result.success) {
        setHtmlProjects(result.data);
      }
    } catch (error) {
      console.error('获取HTML项目失败:', error);
      message.error('获取项目列表失败');
    } finally {
      setHtmlLoading(false);
    }
  };

  // 首次加载
  useEffect(() => {
    fetchProjects();
  }, []);

  // 创建新项目
  const handleCreateProject = async () => {
    try {
      setHtmlLoading(true);
      const result = await htmlProjectAPI.createProject({ name: '未命名网页' });
      if (result.success) {
        message.success('项目创建成功');
        setCurrentHtmlProject(result.data);
        setProjectName(result.data.name);
        setShowProjectList(false);
        fetchProjects(); // 刷新列表
      }
    } catch (error) {
      console.error('创建项目失败:', error);
      message.error('创建项目失败');
    } finally {
      setHtmlLoading(false);
    }
  };

  // 打开项目
  const handleOpenProject = async (projectId) => {
    try {
      setHtmlLoading(true);
      const result = await htmlProjectAPI.getProject(projectId);
      if (result.success) {
        setCurrentHtmlProject(result.data);
        setProjectName(result.data.name);
        setShowProjectList(false);
      }
    } catch (error) {
      console.error('打开项目失败:', error);
      message.error('打开项目失败');
    } finally {
      setHtmlLoading(false);
    }
  };

  // 保存项目
  const handleSaveProject = async (code) => {
    if (!currentHtmlProject) return;

    try {
      setSaving(true);
      const result = await htmlProjectAPI.updateProject(currentHtmlProject._id, {
        code,
        name: projectName || currentHtmlProject.name
      });
      if (result.success) {
        setCurrentHtmlProject(result.data);
        fetchProjects(); // 刷新列表
      }
    } catch (error) {
      console.error('保存项目失败:', error);
      throw error; // 让 HtmlEditor 处理错误提示
    } finally {
      setSaving(false);
    }
  };

  // 删除项目
  const handleDeleteProject = async (projectId, e) => {
    e.stopPropagation();
    Modal.confirm({
      title: '确认删除',
      content: '确定要删除这个项目吗？此操作不可恢复。',
      okText: '删除',
      okType: 'danger',
      cancelText: '取消',
      onOk: async () => {
        try {
          const result = await htmlProjectAPI.deleteProject(projectId);
          if (result.success) {
            message.success('项目已删除');
            fetchProjects();
            if (currentHtmlProject && currentHtmlProject._id === projectId) {
              setCurrentHtmlProject(null);
              setShowProjectList(true);
            }
          }
        } catch (error) {
          console.error('删除项目失败:', error);
          message.error('删除项目失败');
        }
      }
    });
  };

  // 返回项目列表
  const handleBackToList = () => {
    setShowProjectList(true);
    setCurrentHtmlProject(null);
  };

  // 更新项目名称
  const handleUpdateName = async () => {
    if (!currentHtmlProject || !projectName.trim()) return;

    try {
      await htmlProjectAPI.updateProject(currentHtmlProject._id, { name: projectName });
      setEditingName(false);
      fetchProjects();
    } catch (error) {
      console.error('更新名称失败:', error);
      message.error('更新名称失败');
    }
  };

  // 渲染项目列表
  if (showProjectList) {
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <Title level={2} style={{ margin: 0 }}>HTML 编辑器</Title>
          <Button type="primary" icon={<FileAddOutlined />} onClick={handleCreateProject} loading={htmlLoading}>
            新建网页
          </Button>
        </div>

        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 10px rgba(0,0,0,0.05)' }}>
          <Spin spinning={htmlLoading}>
            {htmlProjects.length === 0 ? (
              <Empty
                description="暂无网页项目"
                style={{ padding: '60px 0' }}
              >
                <Button type="primary" onClick={handleCreateProject}>创建第一个网页</Button>
              </Empty>
            ) : (
              <Row gutter={[16, 16]}>
                {htmlProjects.map(project => (
                  <Col xs={24} sm={12} md={8} lg={6} key={project._id}>
                    <Card
                      hoverable
                      onClick={() => handleOpenProject(project._id)}
                      style={{ borderRadius: 8 }}
                      bodyStyle={{ padding: 16 }}
                      actions={[
                        <Tooltip title="删除">
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            onClick={(e) => handleDeleteProject(project._id, e)}
                          />
                        </Tooltip>
                      ]}
                    >
                      <div style={{
                        height: 100,
                        background: 'linear-gradient(135deg, var(--lg-667eea, #667eea) 0%, var(--lg-764ba2, #764ba2) 100%)',
                        borderRadius: 8,
                        marginBottom: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}>
                        <CodeOutlined style={{ fontSize: 36, color: 'white' }} />
                      </div>
                      <Text strong ellipsis style={{ display: 'block', marginBottom: 4 }}>
                        {project.name}
                      </Text>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {new Date(project.updatedAt).toLocaleString()}
                      </Text>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </Spin>
        </Card>
      </div>
    );
  }

  // 渲染编辑器
  return (
    <div style={{ height: 'calc(100vh - 150px)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={handleBackToList}>
            返回列表
          </Button>
          {editingName ? (
            <Space>
              <Input
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                style={{ width: 200 }}
                onPressEnter={handleUpdateName}
              />
              <Button type="primary" size="small" onClick={handleUpdateName}>保存</Button>
              <Button size="small" onClick={() => setEditingName(false)}>取消</Button>
            </Space>
          ) : (
            <Title level={4} style={{ margin: 0, cursor: 'pointer' }} onClick={() => setEditingName(true)}>
              {projectName || '未命名网页'} <EditOutlined style={{ fontSize: 14, color: '#999' }} />
            </Title>
          )}
        </Space>
      </div>

      <HtmlEditor
        initialCode={currentHtmlProject?.code}
        onSave={handleSaveProject}
        title={projectName || '未命名网页'}
        style={{ height: 'calc(100% - 50px)' }}
      />
    </div>
  );
};




const StudentDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedMenu, setSelectedMenu] = useState(searchParams.get('tab') || 'dashboard');
  const [currentSpeed, setCurrentSpeed] = useState(35);
  const [showAssignmentDetail, setShowAssignmentDetail] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [currentSubmissionCode, setCurrentSubmissionCode] = useState('');
  const [studentId, setStudentId] = useState(null);
  const [currentSemester, setCurrentSemester] = useState('');
  const [htmlProjects, setHtmlProjects] = useState([]);
  const [currentHtmlProject, setCurrentHtmlProject] = useState(null);
  const [htmlLoading, setHtmlLoading] = useState(false);
  const [hasGameItems, setHasGameItems] = useState(false); // 是否有游戏商品可用

  usePageTitle();

  // 检查是否有游戏商品可用
  const checkGameItems = async () => {
    try {
      const response = await getShopItems();
      if (response.success) {
        setHasGameItems(response.hasGameItems || false);
      }
    } catch (error) {
      console.error('检查游戏商品失败:', error);
      setHasGameItems(false);
    }
  };

  useEffect(() => {
    checkGameItems(); // 检查是否有游戏商品

    // 从本地存储获取用户信息
    const userData = JSON.parse(localStorage.getItem('user'));
    if (userData && userData.id) {
      setStudentId(userData.id);
    }

    // 获取当前学期
    const getCurrentSemester = () => {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1; // 月份从0开始计数

      let academicYear, semester;

      if (currentMonth >= 8) {
        // 8-12月，当前学年的第一学期
        academicYear = `${currentYear}-${currentYear + 1}`;
        semester = 1;
      } else if (currentMonth >= 2 && currentMonth <= 7) {
        // 2-7月，上一学年的第二学期
        academicYear = `${currentYear - 1}-${currentYear}`;
        semester = 2;
      } else {
        // 1月，上一学年的第一学期
        academicYear = `${currentYear - 1}-${currentYear}`;
        semester = 1;
      }

      return `${academicYear}-${semester}`;
    };

    setCurrentSemester(getCurrentSemester());
  }, []);

  // 获取文件类型
  const getFileType = (mimeType, fileName) => {
    const mimeMap = {
      'text/x-python': 'py',
      'text/python': 'py',
      'application/x-python': 'py'
    };

    // 首先尝试从 MIME 类型获取
    if (mimeType && mimeMap[mimeType]) {
      return mimeMap[mimeType];
    }

    // 如果 MIME 类型不匹配，尝试从文件扩展名获取
    const extension = fileName?.split('.').pop()?.toLowerCase();
    return extension === 'py' ? 'py' : null;
  };

  // 获取提交文件的代码内容
  const fetchSubmissionCode = async (submissionId) => {
    try {
      setPreviewLoading(true);
      // 获取token
      const token = localStorage.getItem('token');
      if (!token) {
        message.error('未找到认证token，请重新登录');
        return;
      }

      const response = await fetch(
        `${API_BASE_URL}/api/submissions/${submissionId}/preview?token=${token}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        throw new Error('获取代码内容失败');
      }

      const text = await response.text();
      setCurrentSubmissionCode(text);
    } catch (error) {
      console.error('获取代码内容失败:', error);
      message.error('获取代码内容失败');
      setCurrentSubmissionCode('');
    } finally {
      setPreviewLoading(false);
    }
  };

  // 处理查看详情
  const handleViewDetail = (assignment) => {
    setSelectedAssignment(assignment);
    setShowAssignmentDetail(true);

    // 如果是Python文件，获取代码内容
    if (assignment.content?.file && getFileType(assignment.content.file.mimeType, assignment.content.file.originalName) === 'py') {
      fetchSubmissionCode(assignment.id);
    }
  };

  // 处理资源下载
  const handleResourceDownload = async (resource) => {
    try {
      if (!resource.path) {
        message.error('资源路径无效');
        return;
      }

      // 作业文件下载
      const cleanPath = resource.path.replace('uploads/assignments/', '');
      const response = await fetch(
        `${API_BASE_URL}/api/download/assignment/${cleanPath}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );

      if (!response.ok) {
        throw new Error('下载失败');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = resource.originalName || '作业文件';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      message.success('文件下载成功');
    } catch (error) {
      console.error('下载文件失败:', error);
      message.error('下载文件失败');
    }
  };

  // 格式化文件名
  const formatFileName = (fileName, maxLength = 20) => {
    if (!fileName) return '未知文件';

    const lastDotIndex = fileName.lastIndexOf('.');
    if (lastDotIndex === -1) {
      return fileName.length > maxLength ? fileName.slice(0, maxLength) + '...' : fileName;
    }

    const name = fileName.slice(0, lastDotIndex);
    const extension = fileName.slice(lastDotIndex);

    if (name.length > maxLength) {
      return name.slice(0, maxLength) + '...' + extension;
    }

    return fileName;
  };

  // 格式化文件大小
  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const menuItems = [
    { key: 'dashboard', icon: <ProjectOutlined />, label: '首页' },
    {
      type: 'group', key: 'g-learn', label: '学习', children: [
        { key: 'courses', icon: <BookOutlined />, label: '我的课程' },
        { key: 'my-score', icon: <TrophyOutlined />, label: '我的成绩' },
        { key: 'quiz-practice', icon: <FormOutlined />, label: '测验练习' },
      ],
    },
    {
      type: 'group', key: 'g-tools', label: '工具', children: [
        { key: 'typing', icon: <EditOutlined />, label: '打字练习' },
        { key: 'html-editor', icon: <CodeOutlined />, label: 'HTML 编辑器' },
        { key: 'network-lab', icon: <GlobalOutlined />, label: '网络实验室' },
        { key: 'ai-assistant', icon: <RobotOutlined />, label: 'AI 助手' },
      ],
    },
    {
      type: 'group', key: 'g-more', label: '其他', children: [
        { key: 'email', icon: <MailOutlined />, label: '邮件' },
        { key: 'point-shop', icon: <ShoppingOutlined />, label: '积分商店' },
        // 只有当老师发布了游戏商品时才显示游戏中心
        ...(hasGameItems ? [{ key: 'games', icon: <PlayCircleOutlined />, label: '游戏中心' }] : []),
      ],
    },
  ];

  const handleSpeedUpdate = (speed) => {
    if (speed > 0) {
      setCurrentSpeed(speed);
    }
  };

  // 渲染作业详情弹窗
  const renderAssignmentDetailModal = () => {
    if (!selectedAssignment) return null;

    const file = selectedAssignment.content?.file;
    const token = localStorage.getItem('token');

    const autoGrade = getAutoGrade(selectedAssignment, 'pptAutoGrade') || getAutoGrade(selectedAssignment, 'excelAutoGrade');
    const manualGrade = selectedAssignment.gradeSource === 'manual';
    const isPythonFile = getFileType(file?.mimeType, file?.originalName) === 'py';

    return (
      <Modal
        title={selectedAssignment.score != null || autoGrade ? "作业得分详情" : "作业提交记录"}
        open={showAssignmentDetail}
        onCancel={() => {
          setShowAssignmentDetail(false);
          setSelectedAssignment(null);
          setCurrentSubmissionCode('');
        }}
        width={900}
        className="assignment-feedback-modal"
        rootClassName="assignment-feedback-root"
        footer={null}
        styles={{ body: { maxHeight: '74vh', overflowY: 'auto', padding: '8px 0 0' } }}
      >
        <div className="assignment-feedback-records">
          <section className="assignment-feedback-record">
            <Row justify="space-between" align="middle" style={{ marginBottom: '16px' }}>
              <Col flex="auto">
                <Space size="large" style={{ flexWrap: 'wrap', gap: '8px', width: '100%', justifyContent: 'space-between' }}>
                  <Space size="large" style={{ flexWrap: 'wrap', gap: '8px' }}>
                    <Space>
                      <Text type="secondary">课程：</Text>
                      <Text>{selectedAssignment.courseName}</Text>
                    </Space>
                    <Space>
                      <Text type="secondary">作业：</Text>
                      <Text>{selectedAssignment.title}</Text>
                    </Space>
                    <Space>
                      <Text type="secondary">提交时间：</Text>
                      <Text>{selectedAssignment.submitTime}</Text>
                    </Space>
                  </Space>
                  {selectedAssignment.score != null && (!autoGrade || manualGrade) && (
                    <Space>
                      <CheckCircleOutlined style={{ color: '#52c41a' }} />
                      <Text strong style={{ fontSize: '15px', color: '#52c41a' }}>
                        得分：{selectedAssignment.score}分
                      </Text>
                    </Space>
                  )}
                </Space>
              </Col>
            </Row>

            {file && (
              <Row align="middle" style={{ marginBottom: '16px' }}>
                <Col span={24}>
                  <Button type="link" onClick={() => handleResourceDownload(file)} style={{ padding: 0, height: 'auto', whiteSpace: 'normal', textAlign: 'left' }}>
                    <Space>
                      <DownloadOutlined style={{ color: 'var(--lg-1890ff, #1890ff)' }} />
                      <Text strong>{formatFileName(file.originalName)}</Text>
                      {file.size && <Text type="secondary">({formatFileSize(file.size)})</Text>}
                    </Space>
                  </Button>
                </Col>
              </Row>
            )}

            <Row gutter={[16, 16]}>

              {/* Python文件预览 */}
              {isPythonFile && (
                <Col span={24}>
                  <div style={{ marginTop: '8px' }}>
                    {previewLoading ? (
                      <div style={{ textAlign: 'center', padding: '20px' }}>
                        <Spin tip="加载代码中..." />
                      </div>
                    ) : (
                      <div style={{
                        marginTop: '8px',
                        background: '#f6f8fa',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        border: '1px solid #e8e8e8'
                      }}>
                        <SyntaxHighlighter
                          language="python"
                          style={docco}
                          showLineNumbers={true}
                          customStyle={{
                            margin: 0,
                            padding: '16px',
                            maxHeight: '300px',
                            overflow: 'auto',
                            fontSize: '14px',
                            lineHeight: '1.5',
                            backgroundColor: '#ffffff'
                          }}
                          lineNumberStyle={{
                            minWidth: '3em',
                            paddingRight: '1em',
                            color: '#666',
                            userSelect: 'none'
                          }}
                          wrapLines={true}
                          wrapLongLines={true}
                        >
                          {currentSubmissionCode || currentSubmissionCode === ''
                            ? (currentSubmissionCode || '# 空文件 - 这是一个空的Python文件')
                            : '加载中...'}
                        </SyntaxHighlighter>
                      </div>
                    )}
                  </div>
                </Col>
              )}

              {/* 教师评语 */}
              {selectedAssignment.feedback && (!autoGrade || manualGrade) && (
                <Col span={24}>
                  <section className="assignment-feedback-note"><Text strong>评语</Text>
                    <Paragraph>{selectedAssignment.feedback}</Paragraph>
                  </section>
                </Col>
              )}

              <Col span={24}><AutoGradeFeedback submission={selectedAssignment} /></Col>
              {/* AI评分信息 */}
              {selectedAssignment.aiGrade && selectedAssignment.aiGrade.score !== undefined && !selectedAssignment.feedback && (
                <Col span={24}>
                  <section className="assignment-feedback-note"><Text strong>AI评分反馈</Text>
                    <Paragraph>{selectedAssignment.aiGrade.feedback}</Paragraph>

                    {selectedAssignment.aiGrade.suggestions && selectedAssignment.aiGrade.suggestions.length > 0 && (
                      <>
                        <Divider style={{ margin: '12px 0' }} />
                        <Text strong style={{ display: 'block', marginBottom: '8px' }}>改进建议：</Text>
                        <List
                          size="small"
                          dataSource={selectedAssignment.aiGrade.suggestions}
                          renderItem={(item, index) => (
                            <List.Item>
                              <Text type="secondary">{index + 1}. </Text>
                              {item}
                            </List.Item>
                          )}
                        />
                      </>
                    )}
                  </section>
                </Col>
              )}
            </Row>
          </section>
        </div>
      </Modal>
    );
  };

  // 处理菜单点击，并更新URL参数
  // 这几项是独立页面，直接跳转（也处理地址里带 ?tab= 打开的情况）
  const PAGE_ROUTES = { 'html-editor': '/student/html-editor', email: '/student/email', crowdfunding: '/student/crowdfunding' };
  useEffect(() => {
    if (PAGE_ROUTES[selectedMenu]) navigate(PAGE_ROUTES[selectedMenu]);
  }, [selectedMenu]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMenuClick = (key) => {
    if (PAGE_ROUTES[key]) {
      navigate(PAGE_ROUTES[key]);
      return;
    }
    setSelectedMenu(key);
    // 更新URL查询参数
    setSearchParams({ tab: key });
  };

  const renderContent = () => {
    switch (selectedMenu) {
      case 'ai-assistant':
        return (
          <div>
            <Title level={2}>AI 助手对话</Title>
            <CourseAIHelper />
          </div>
        );
      case 'typing':
        return <TypingPractice onSpeedUpdate={handleSpeedUpdate} />;
      case 'html-editor':
      case 'email':
      case 'crowdfunding':
        return null;
      case 'point-shop':
        return <PointShop />;
      case 'games':
        return <GameCenter />;
      case 'my-score':
        return (
          <div>
            {studentId ? (
              <StudentDailyScoreComponent
                studentId={studentId}
                hideNavigation={true}
                studentView
                semester={currentSemester}
              />
            ) : (
              <Empty description="无法获取学生信息" />
            )}
          </div>
        );
      case 'dashboard':
        return <StudentHome onViewDetail={handleViewDetail} onOpenTyping={() => handleMenuClick('typing')} />;
      case 'courses':
        return (
          <div>
            <Title level={2}>我的课程</Title>
            <CourseList />
          </div>
        );
      case 'network-lab':
        return <NetworkLab />;
      case 'quiz-practice':
        return <QuizPracticeModule />;
      default:
        return <Title level={2}>开发中...</Title>;
    }
  };

  return (
    <Layout className="layout student-dashboard">
      <StudentHeader />
      <Layout>
        <Sider width={200} theme="light" className="student-sider">
          <Menu
            mode="inline"
            selectedKeys={[selectedMenu]}
            items={menuItems}
            onClick={({ key }) => handleMenuClick(key)}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>
        <Content className="content student-content" style={{ padding: '24px', minHeight: 280 }}>
          {renderContent()}
          {renderAssignmentDetailModal()}
        </Content>
      </Layout>
    </Layout>
  );
};

export default StudentDashboard;