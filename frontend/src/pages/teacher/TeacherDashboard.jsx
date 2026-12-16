import { getSettings } from '../../services/api';
import React, { useState, useEffect } from 'react';
import { ConfigProvider, Layout, Menu, Tabs } from 'antd';
import teacherTheme from '../../theme/teacherTheme';
import './TeacherDashboard.css';
import './LiquidGlassSkin.css';
import { useAntdTheme, useSkinFeatures } from '../../theme/skin';
import TeacherHeader from '../../layouts/TeacherHeader';
import PendingReviews from '../../components/Review/PendingReviews';
import ReviewHistory from '../../components/Review/ReviewHistory';
import CourseList from './CourseList';
import AssignmentReview from './AssignmentReview';
import TeacherHtmlGallery from './TeacherHtmlGallery';
import AiToolManagement from './AiToolManagement';
import AiUsagePage from './AiUsagePage';
import HelpPage from '../../components/Classroom/HelpPage';
import { HandIcon } from '../../components/Course/student/lesson/HelpButton';
import HelpMastery from '../../components/Classroom/HelpMastery';
import DashboardWelcome from './components/DashboardWelcome';
import UserManual from './components/UserManual';
import ClassManagement from '../../components/Class/ClassManagement';
import TeacherSchedule from '../../components/Schedule/TeacherSchedule';
import GameManagement from '../../components/games/GameManagement';
import ClassroomManagement from '../../components/Classroom/ClassroomManagement';
import ClassroomLayoutManagement from '../../components/Classroom/ClassroomLayoutManagement';
import TypingTextManagement from '../../components/Typing/TypingTextManagement';
import TypingScoreManagement from '../../components/Typing/TypingScoreManagement';
import QuestionBank from '../../components/Quiz/teacher/QuestionBank';
import QuizManagement from '../../components/Quiz/teacher/QuizManagement';
import QuizAnalysis from '../../components/Quiz/teacher/QuizAnalysis';
import QuestionAnalysis from '../../components/Quiz/teacher/QuestionAnalysis';
import FreePracticeManagement from '../../components/Quiz/teacher/FreePracticeManagement';
import FreePracticeRecords from '../../components/Quiz/teacher/FreePracticeRecords';
import ClassWrongQuestions from '../../components/Quiz/teacher/ClassWrongQuestions';
import AiTeachingAssistant from '../../components/AiRag/AiTeachingAssistant';
import LearningStatsManagement from '../../components/Stats/LearningStatsManagement';
import PointShopManagement from './PointShopManagement';
import SkinStats from '../../components/Stats/SkinStats';
import {
  DesktopOutlined,
  CalendarOutlined,
  EditOutlined,
  BookOutlined,
  TeamOutlined,
  FormOutlined,
  RobotOutlined,
  ShoppingOutlined,
  GlobalOutlined,
  QuestionCircleOutlined
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

const { Content, Sider } = Layout;

/** AI 对话审核：待审核、审核历史两个标签页 */
const ReviewManagement = ({ tab = 'pending', onTabChange }) => (
  <Tabs
    activeKey={tab}
    onChange={onTabChange}
    destroyInactiveTabPane
    items={[
      { key: 'pending', label: '待审核', children: <PendingReviews /> },
      { key: 'history', label: '审核历史', children: <ReviewHistory /> }
    ]}
  />
);

// 菜单按使用频率分组：上课、课表在最上面，举手跟在教学后面，班级与机房等设置类在下面
const MENU_ITEMS = [
  { key: 'classroom', icon: <DesktopOutlined />, label: '上课' },
  { key: 'schedule', icon: <CalendarOutlined />, label: '课表' },
  {
    key: 'teaching', icon: <BookOutlined />, label: '教学',
    children: [
      { key: 'course', label: '课程管理' },
      { key: 'assignment', label: '作业批阅' },
      { key: 'stats', label: '学习统计' },
      { key: 'help-mastery', label: '掌握情况' },
    ],
  },
  { key: 'help', icon: <span className="anticon"><HandIcon size={14} /></span>, label: '举手' },
  {
    key: 'quiz', icon: <FormOutlined />, label: '测验',
    children: [
      { key: 'question-bank', label: '题库管理' },
      { key: 'question-analysis', label: '题目分析' },
      { key: 'quiz-management', label: '试卷管理' },
      { key: 'quiz-analysis', label: '试卷分析' },
      { key: 'free-practice', label: '自由练习设置' },
      { key: 'free-practice-records', label: '练习记录' },
      { key: 'class-wrong-questions', label: '班级错题' },
    ],
  },
  {
    key: 'typing', icon: <EditOutlined />, label: '打字',
    children: [
      { key: 'typing-text', label: '文本管理' },
      { key: 'typing-score', label: '打字记录' },
    ],
  },
  {
    key: 'works', icon: <GlobalOutlined />, label: '作品与交流',
    children: [
      { key: 'html-gallery', label: '网页作品' },
      { key: 'email', label: '邮件系统' },
    ],
  },
  {
    key: 'ai', icon: <RobotOutlined />, label: 'AI',
    children: [
      { key: 'ai-tools', label: 'AI 工具' },
      { key: 'ai-review', label: 'AI 对话审核' },
      { key: 'ai-usage', label: 'AI 用量' },
      // 知识库智能助教：系统设置里开启知识库后才显示
      { key: 'ai-lesson', label: 'AI 备课', rag: true },
      { key: 'ai-quiz', label: 'AI 出题', rag: true },
      { key: 'ai-chat', label: 'AI 聊天', rag: true },
    ],
  },
  {
    key: 'rewards', icon: <ShoppingOutlined />, label: '积分与游戏',
    children: [
      { key: 'point-shop', label: '积分商店' },
      { key: 'games', label: '游戏管理' },
      { key: 'skin-stats', label: '界面皮肤统计' },
    ],
  },
  {
    key: 'class-room', icon: <TeamOutlined />, label: '班级与机房',
    children: [
      { key: 'class', label: '班级管理' },
      { key: 'classroom-layout', label: '机房管理' },
    ],
  },
  { key: 'manual', icon: <QuestionCircleOutlined />, label: '平台手册' },
];
const PARENT_OF = Object.fromEntries(MENU_ITEMS.flatMap(item => (item.children || []).map(child => [child.key, item.key])));
// 旧地址（?tab=help-settings 等）兼容到合并后的页面和标签页
const LEGACY_TAB = {
  'help-stats': ['help', 'stats'],
  'help-settings': ['help', 'settings'],
  'pending-reviews': ['ai-review', 'pending'],
  'review-history': ['ai-review', 'history'],
};
const readUrl = () => {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab') || 'classroom';
  const [key, sub] = LEGACY_TAB[tab] || [tab, params.get('sub')];
  return { key, sub: sub || undefined };
};

const TeacherDashboard = () => {
  const [{ key: selectedKey, sub }, setLocation] = useState(readUrl);
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const features = useSkinFeatures();
  const antdTheme = useAntdTheme(teacherTheme); // 教师端主题，有配色时主色跟着配色走
  const glass = features.floatingLayout;
  // 液态玻璃皮肤下侧栏离屏幕边缘 12px，像一块漂浮的玻璃
  const navWidth = collapsed ? 80 : 224;
  const navGap = glass ? 12 : 0;
  const [ragEnabled, setRagEnabled] = useState(false);
  useEffect(() => {
    getSettings('rag.enabled').then(s => setRagEnabled(s?.value === true)).catch(() => setRagEnabled(false));
  }, []);

  // 前进、后退时按地址栏切换页面
  useEffect(() => {
    const onPopState = () => setLocation(readUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const menuItems = MENU_ITEMS.map(item => (item.children
    ? { ...item, children: item.children.filter(child => !child.rag || ragEnabled).map(({ rag, ...child }) => child) }
    : item));

  const go = (key, nextSub) => {
    setLocation({ key, sub: nextSub });
    const newUrl = new URL(window.location);
    newUrl.searchParams.set('tab', key);
    if (nextSub) newUrl.searchParams.set('sub', nextSub);
    else newUrl.searchParams.delete('sub');
    window.history.pushState({}, '', newUrl);
  };
  const handleMenuClick = key => go(key);
  const handleSubChange = nextSub => go(selectedKey, nextSub);

  const handleResize = () => {
    setCollapsed(window.innerWidth < 768);
  };

  useEffect(() => {
    window.addEventListener('resize', handleResize);
    handleResize(); // 初始化时检查窗口大小
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const getContent = () => {
    if (!ragEnabled && ['ai-lesson', 'ai-quiz', 'ai-chat'].includes(selectedKey)) return <DashboardWelcome />;
    switch (selectedKey) {
      case 'classroom':
        return <ClassroomManagement />;
      case 'schedule':
        return <TeacherSchedule />;
      case 'games':
        return <GameManagement />;
      case 'classroom-layout':
        return <ClassroomLayoutManagement />;
      case 'course':
        return <CourseList />;
      case 'class':
        return <ClassManagement />;
      case 'assignment':
        return <AssignmentReview />;
      case 'ai-review':
        return <ReviewManagement tab={sub} onTabChange={handleSubChange} />;
      case 'typing-text':
        return <TypingTextManagement />;
      case 'typing-score':
        return <TypingScoreManagement />;
      case 'question-bank':
        return <QuestionBank />;
      case 'quiz-management':
        return <QuizManagement />;
      case 'free-practice':
        return <FreePracticeManagement />;
      case 'free-practice-records':
        return <FreePracticeRecords />;
      case 'class-wrong-questions':
        return <ClassWrongQuestions />;
      case 'quiz-analysis':
        return <QuizAnalysis />;
      case 'question-analysis':
        return <QuestionAnalysis />;
      case 'ai-lesson':
        return <AiTeachingAssistant mode="lesson" />;
      case 'ai-quiz':
        return <AiTeachingAssistant mode="quiz" />;
      case 'ai-chat':
        return <AiTeachingAssistant mode="chat" />;
      case 'skin-stats':
        return <SkinStats />;
      case 'point-shop':
        return <PointShopManagement />;
      case 'stats':
        return <LearningStatsManagement />;
      case 'email':
        navigate('/teacher/email');
        return null;
      case 'html-gallery':
        return <TeacherHtmlGallery />;
      case 'ai-tools':
        return <AiToolManagement />;
      case 'ai-usage':
        return <AiUsagePage />;
      case 'help':
        return <HelpPage tab={sub} onTabChange={handleSubChange} />;
      case 'help-mastery':
        return <HelpMastery />;
      case 'manual':
        return <UserManual />;
      default:
        return <DashboardWelcome />;
    }
  };

  return (
    <ConfigProvider theme={antdTheme}>
    <Layout className={`teacher-workspace${glass ? ' lg-skin' : ''}`} style={{ minHeight: '100vh' }}>
      <TeacherHeader collapsed={collapsed} title={selectedKey === 'classroom' ? '课堂管理' : menuItems.flatMap(item => item.children || [item]).find(item => item.key === selectedKey)?.label || '教师工作台'} />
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
            borderRight: '1px solid #f0f0f0',
            overflow: 'auto',
            height: `calc(100vh - ${64 + navGap}px)`, // 液态玻璃：顶端紧贴顶栏（药丸下方已有留白），底部和左边留 navGap
            position: 'fixed',
            top: 64,
            left: navGap,
            zIndex: 10
          }}
        >
          <div className="teacher-nav-caption">{collapsed ? '教学' : '教学工作台'}</div>
          <Menu
            mode="inline"
            selectedKeys={[selectedKey]}
            defaultOpenKeys={PARENT_OF[selectedKey] ? [PARENT_OF[selectedKey]] : []}
            style={{
              borderRight: 0
            }}
            items={menuItems}
            onClick={({ key }) => handleMenuClick(key)}
          />
        </Sider>
        <Layout style={{ marginLeft: navWidth + navGap * 2, transition: 'margin-left 0.2s' }}>
          <Content className="teacher-content"
            style={{
              background: '#fff',
              borderRadius: '4px',
              padding: 24,
              margin: '0px',
              minHeight: 'calc(100vh - 64px)'
            }}
          >
            <div className="teacher-page-surface">{getContent()}</div>
          </Content>
        </Layout>
      </Layout>
    </Layout>
    </ConfigProvider>
  );
};

export default TeacherDashboard;