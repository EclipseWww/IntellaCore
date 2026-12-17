import React, { useState, useEffect } from 'react';
import { Layout, Menu, Typography, Empty } from 'antd';
import {
  BookOutlined,
  RobotOutlined,
  ProjectOutlined,
  EditOutlined,
  PlayCircleOutlined,
  ShoppingOutlined,
  TrophyOutlined,
  MailOutlined,
  CodeOutlined,
  GlobalOutlined,
  FormOutlined,
  AppstoreOutlined,
  BgColorsOutlined
} from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import CourseAIHelper from '../../components/Course/student/CourseAIHelper';
import StudentHeader from '../../layouts/StudentHeader';
import CourseList from '../../components/Course/student/CourseList';
import TypingPractice from '../../components/Typing/TypingPractice';
import StudentDailyScoreComponent from '../teacher/StudentDailyScore';
import PointShop from './PointShop';
import StudentHome from './StudentHome';
import GameCenter from '../../components/games/GameCenter';
import usePageTitle from '../../hooks/usePageTitle';
import { getShopItems } from '../../services/pointShopService';
import NetworkLab from '../../components/NetworkLab/NetworkLab';
import QuizPracticeModule from '../../components/Quiz/student/QuizPracticeModule';
import AiTools from './AiTools';
import AppearanceSettings from './AppearanceSettings';
import { aiToolAPI } from '../../services/api';

const { Content, Sider } = Layout;
const { Title } = Typography;

// 这几项是独立页面，直接跳转（也处理地址里带 ?tab= 打开的情况）
const PAGE_ROUTES = { 'html-editor': '/student/html-editor', email: '/student/email', crowdfunding: '/student/crowdfunding' };

const readUserId = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')?.id || null;
  } catch (e) {
    return null;
  }
};

const StudentDashboard = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedMenu, setSelectedMenu] = useState(searchParams.get('tab') || 'dashboard');
  const [studentId] = useState(readUserId);
  const [hasGameItems, setHasGameItems] = useState(false); // 老师发布了游戏商品才显示游戏中心
  const [hasAiTools, setHasAiTools] = useState(false); // 老师给本班发布了 AI 工具才显示

  usePageTitle();

  useEffect(() => {
    getShopItems()
      .then(response => setHasGameItems(!!response?.success && !!response.hasGameItems))
      .catch(error => {
        console.error('检查游戏商品失败:', error);
        setHasGameItems(false);
      });
  }, []);

  useEffect(() => {
    aiToolAPI.list()
      .then(res => setHasAiTools((res?.data?.tools || []).length > 0))
      .catch(() => setHasAiTools(false));
  }, []);

  // 地址里的 ?tab= 变了（如从别的页面跳到 ?tab=appearance）时切到对应页面
  const tabParam = searchParams.get('tab');
  useEffect(() => {
    if (tabParam) setSelectedMenu(tabParam);
  }, [tabParam]);

  useEffect(() => {
    if (PAGE_ROUTES[selectedMenu]) navigate(PAGE_ROUTES[selectedMenu]);
  }, [selectedMenu, navigate]);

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
        ...(hasAiTools || selectedMenu === 'ai-tools' ? [{ key: 'ai-tools', icon: <AppstoreOutlined />, label: 'AI 工具' }] : []),
      ],
    },
    {
      type: 'group', key: 'g-more', label: '其他', children: [
        { key: 'email', icon: <MailOutlined />, label: '邮件' },
        { key: 'point-shop', icon: <ShoppingOutlined />, label: '积分商店' },
        ...(hasGameItems ? [{ key: 'games', icon: <PlayCircleOutlined />, label: '游戏中心' }] : []),
        { key: 'appearance', icon: <BgColorsOutlined />, label: '界面外观' },
      ],
    },
  ];

  const handleMenuClick = (key) => {
    if (PAGE_ROUTES[key]) {
      navigate(PAGE_ROUTES[key]);
      return;
    }
    setSelectedMenu(key);
    setSearchParams({ tab: key });
  };

  const renderContent = () => {
    switch (selectedMenu) {
      case 'dashboard':
        return <StudentHome onOpenTyping={() => handleMenuClick('typing')} />;
      case 'courses':
        return (
          <div>
            <Title level={2}>我的课程</Title>
            <CourseList />
          </div>
        );
      case 'my-score':
        return studentId ? (
          <StudentDailyScoreComponent studentId={studentId} hideNavigation studentView semester="current" />
        ) : (
          <Empty description="无法获取学生信息" />
        );
      case 'quiz-practice':
        return <QuizPracticeModule />;
      case 'typing':
        return <TypingPractice />;
      case 'network-lab':
        return <NetworkLab />;
      case 'ai-assistant':
        return (
          <div>
            <Title level={2}>AI 助手对话</Title>
            <CourseAIHelper />
          </div>
        );
      case 'ai-tools':
        return <AiTools />;
      case 'point-shop':
        return <PointShop />;
      case 'appearance':
        return <AppearanceSettings />;
      case 'games':
        return <GameCenter onOpenShop={() => handleMenuClick('point-shop')} />;
      default:
        // 独立页面（HTML 编辑器、邮件等）正在跳转
        return PAGE_ROUTES[selectedMenu] ? null : <Title level={2}>开发中...</Title>;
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
        </Content>
      </Layout>
    </Layout>
  );
};

export default StudentDashboard;
