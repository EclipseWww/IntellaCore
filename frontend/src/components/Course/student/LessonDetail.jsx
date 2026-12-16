import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Empty, Layout, Modal, Result, Space, Spin, Tag, Typography, message } from 'antd';
import { ArrowRightOutlined, FormOutlined, ArrowDownOutlined, ReloadOutlined } from '@ant-design/icons';
import { useLocation, useNavigate } from 'react-router-dom';
import usePageTitle from '../../../hooks/usePageTitle';
import { courseManagementAPI } from '../../../services/api';
import {
  WORKSPACE_TYPES,
  SELF_INSTRUCTION_TYPES,
  getActivityInstructions,
  usesAssignmentSubmission
} from '../../../utils/activityTypes';
import MarkdownRenderer from '../../shared/MarkdownRenderer';
import Quiz from '../../Quiz/student/Quiz';
import FillBlankActivity from './FillBlankActivity';
import PythonActivity from './PythonActivity';
import HtmlActivity from './HtmlActivity';
import useLessonData from './lesson/useLessonData';
import ActivityMenu, { activityIcon } from './lesson/ActivityMenu';
import LessonHeader from './lesson/LessonHeader';
import ResourceList from './lesson/ResourceList';
import { useResourceDownload, useResourcePreview } from './lesson/ResourcePreview';
import PracticeSubmission, { PracticeScoreTag } from './lesson/PracticeSubmission';
import TypingActivity from './lesson/TypingActivity';
import ExamsysActivity from './lesson/ExamsysActivity';
import SpreadsheetActivity from './lesson/SpreadsheetActivity';
import FlowchartActivity from './lesson/FlowchartActivity';
import QuizTeachPanel, { quizIdOf } from './lesson/QuizTeachPanel';
import AiAssistant from './lesson/AiAssistant';
import HelpButton from './lesson/HelpButton';
import { canRaiseHelp, isAiBlockedActivity, pickActivityId, selectedActivityStorageKey } from './lesson/lessonHelpers';
import './LessonDetail.css';

const { Content } = Layout;
const { Title, Text } = Typography;

// 这些活动有自己的大块区域（编辑器、表格、测验等），要用满宽度；其余是阅读和交作业，内容居中成一栏
const WIDE_BODY_TYPES = new Set(['quiz', 'typing', 'flowchart', 'spreadsheet', 'html', 'fillblank', 'python', 'examsys']);

const idOf = value => (value && typeof value === 'object' ? value._id : value) || null;

const readUser = () => {
  try { return JSON.parse(localStorage.getItem('user')) || null; } catch (e) { return null; }
};

/**
 * 学生上课的课时页：左侧活动列表，右侧当前活动。
 * 各类活动的数据在打开该活动时才加载（打字、表格、流程图、作业提交记录），
 * 左侧列表的完成情况统一来自课时完成情况接口。
 */
const LessonDetail = ({ lessonId, courseId: routeCourseId, unitId: routeUnitId, initialActivityId = null }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isTeacherSimulation = new URLSearchParams(location.search).get('mode') === 'simulation' && readUser()?.role === 'teacher';

  const { lesson, activities, loading, progress, refreshProgress, allowAiUsage } = useLessonData(lessonId, {
    onNewActivities: added => message.info({ content: `老师发布了新活动：${added.map(item => item.title).join('、')}`, duration: 6 })
  });
  usePageTitle(lesson?.title);

  // 作业提交、提交记录按课时自身所属的课程和单元（地址里的可能过时或是 unknown）
  const courseId = idOf(lesson?.course) || routeCourseId;
  const unitId = idOf(lesson?.unit) || routeUnitId;

  const [selectedId, setSelectedId] = useState(null);
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 1200);
  const [submissionMap, setSubmissionMap] = useState({}); // 作业提交记录：{ activityId: [submission] }
  const [showTeachPanel, setShowTeachPanel] = useState(false);
  const practiceRef = useRef(null);

  // ===== 选择活动（按活动 ID） =====
  const requestedId = new URLSearchParams(location.search).get('activityId') || initialActivityId;
  const appliedRequest = useRef(null);
  useEffect(() => {
    if (!activities.length) {
      setSelectedId(null);
      return;
    }
    const exists = id => id && activities.some(activity => String(activity._id) === String(id));
    if (requestedId && requestedId !== appliedRequest.current && exists(requestedId)) {
      appliedRequest.current = requestedId;
      setSelectedId(String(requestedId));
      return;
    }
    setSelectedId(prev => (exists(prev) ? prev : pickActivityId(activities, {
      storedId: localStorage.getItem(selectedActivityStorageKey(lessonId))
    })));
  }, [activities, requestedId, lessonId]);

  useEffect(() => {
    if (!selectedId) return;
    localStorage.setItem(selectedActivityStorageKey(lessonId), selectedId);
    localStorage.removeItem(`lesson-${lessonId}-selected-task`); // 旧版按序号记录，已不用
  }, [selectedId, lessonId]);

  const index = activities.findIndex(activity => String(activity._id) === String(selectedId));
  const activity = index >= 0 ? activities[index] : null;
  const nextActivity = index >= 0 ? activities[index + 1] : null;

  // ===== 未保存修改的提醒（在线表格只能手动保存） =====
  const dirtyRef = useRef(false);
  const setDirty = useCallback(value => { dirtyRef.current = !!value; }, []);
  useEffect(() => {
    const beforeUnload = event => {
      if (!dirtyRef.current) return undefined;
      event.preventDefault();
      event.returnValue = '';
      return '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);

  const confirmLeave = useCallback(go => {
    if (!dirtyRef.current) {
      go();
      return;
    }
    Modal.confirm({
      title: '表格还有没保存的修改',
      content: '离开后这些修改会丢失。要先回去点“保存”吗？',
      okText: '不保存，离开',
      okButtonProps: { danger: true },
      cancelText: '回去保存',
      onOk: () => {
        dirtyRef.current = false;
        go();
      }
    });
  }, []);

  const selectActivity = useCallback(id => {
    if (String(id) === String(selectedId)) return;
    confirmLeave(() => {
      setSelectedId(String(id));
      setShowTeachPanel(false);
      window.scrollTo(0, 0);
    });
  }, [selectedId, confirmLeave]);

  const handleBack = () => confirmLeave(() => navigate('/student'));

  // ===== 作业提交记录（练习、HTML 网页）：打开该活动时加载 =====
  const fetchSubmissions = useCallback(async activityId => {
    if (!courseId || !unitId) return;
    try {
      const data = await courseManagementAPI.getSubmissionHistory(courseId, unitId, lessonId, activityId);
      setSubmissionMap(prev => ({ ...prev, [activityId]: Array.isArray(data) ? data : [] }));
    } catch (error) {
      if (error.response?.status === 404) setSubmissionMap(prev => ({ ...prev, [activityId]: [] }));
      else console.error('获取提交记录失败:', error);
    }
  }, [courseId, unitId, lessonId]);

  const activityId = activity?._id;
  const activityRequiresSubmission = activity ? usesAssignmentSubmission(activity) : false;
  useEffect(() => {
    if (activityId && activityRequiresSubmission) fetchSubmissions(activityId);
  }, [activityId, activityRequiresSubmission, fetchSubmissions]);

  const afterAssignmentSubmit = useCallback(async activityId => {
    await fetchSubmissions(activityId);
    refreshProgress();
  }, [fetchSubmissions, refreshProgress]);

  // ===== 学习资源 =====
  const { download, downloading } = useResourceDownload();
  const { openResource, openVideo, previewElement } = useResourcePreview({ download });

  if (loading) {
    return <div className="lesson-page-loading"><Spin size="large" tip="加载中…"><div style={{ height: 120 }} /></Spin></div>;
  }

  if (!lesson) {
    return (
      <Result
        status="404"
        title="课时不存在"
        subTitle="课时可能已被删除，或网络暂时不通。"
        extra={[
          <Button key="reload" icon={<ReloadOutlined />} onClick={() => window.location.reload()}>重新加载</Button>,
          <Button key="back" type="primary" onClick={() => navigate('/student')}>返回首页</Button>
        ]}
      />
    );
  }

  const aiVisible = allowAiUsage && !!activity && !isAiBlockedActivity(activity);

  const renderBody = () => {
    const instructions = getActivityInstructions(activity);
    switch (activity.type) {
      case 'quiz':
        return (
          <>
            {isTeacherSimulation && showTeachPanel && <QuizTeachPanel activity={activity} onVideoLinkClick={openVideo} />}
            <Quiz
              key={activity._id}
              quizId={quizIdOf(activity)}
              settings={activity.quizSettings}
              mode="embedded"
              isTeacher={isTeacherSimulation}
              activityId={activity._id}
              lessonId={lessonId}
              onComplete={() => {
                message.success('测验完成！');
                refreshProgress();
              }}
            />
          </>
        );
      case 'typing':
        return <TypingActivity key={activity._id} lessonId={lessonId} activity={activity} onComplete={refreshProgress} />;
      case 'flowchart':
        return <FlowchartActivity key={activity._id} lessonId={lessonId} activity={activity} instructions={instructions} onSaved={refreshProgress} />;
      case 'spreadsheet':
        return <SpreadsheetActivity key={activity._id} lessonId={lessonId} activity={activity} onSaved={refreshProgress} onDirtyChange={setDirty} />;
      case 'html':
        return (
          <HtmlActivity
            key={activity._id}
            lessonId={lessonId}
            activity={activity}
            submission={submissionMap[activity._id]?.[0]}
            readOnlySubmit={isTeacherSimulation}
            onSubmitSuccess={() => afterAssignmentSubmit(activity._id)}
          />
        );
      case 'fillblank':
        return (
          <FillBlankActivity
            key={activity._id}
            lessonId={lessonId}
            activityId={activity._id}
            content={activity.fillBlankSettings?.content}
            instructions={instructions}
            showCorrectAfterSubmit={activity.fillBlankSettings?.showCorrectAfterSubmit}
            onSubmitSuccess={refreshProgress}
          />
        );
      case 'python':
        return (
          <PythonActivity
            key={activity._id}
            lessonId={lessonId}
            activityId={activity._id}
            pythonSettings={activity.pythonSettings}
            instructions={instructions}
            onSubmitSuccess={refreshProgress}
          />
        );
      case 'examsys':
        return <ExamsysActivity key={activity._id} lessonId={lessonId} activity={activity} onResult={refreshProgress} />;
      default:
        return null;
    }
  };

  const renderActivity = () => {
    if (!activities.length) {
      return (
        <div className="lesson-empty">
          <Empty description="老师还没有发布活动。发布后这里会自动出现，不用刷新页面。" />
        </div>
      );
    }
    if (!activity) return null;

    // HTML、Python 是整页编辑器：编辑器工具栏已显示活动名称，不再显示活动标题栏
    const workspace = WORKSPACE_TYPES.has(activity.type);
    // 需要提交文件的活动（练习）；HTML 网页的提交在编辑器里完成
    const practice = usesAssignmentSubmission(activity) && activity.type !== 'html';
    const instructions = getActivityInstructions(activity);
    const submissions = submissionMap[activity._id] || [];

    return (
      <div className={`activity-detail${workspace ? ' activity-detail-workspace' : ''}${WIDE_BODY_TYPES.has(activity.type) ? '' : ' activity-detail-reading'}`}>
        {!workspace && (
          <div className="activity-header">
            <div className="activity-header-main">
              <span className="activity-header-icon">{activityIcon(activity)}</span>
              <Title level={4} className="activity-header-title">{index + 1}. {activity.title}</Title>
              {activity.type === 'typing' && activity.typingSettings?.allowOnce && (
                <Tag color="gold">考核模式：只能完成一次</Tag>
              )}
            </div>
            <Space wrap>
              {isTeacherSimulation && activity.type === 'quiz' && (
                <Button icon={<FormOutlined />} onClick={() => setShowTeachPanel(!showTeachPanel)}>
                  {showTeachPanel ? '关闭讲题' : '讲题模式'}
                </Button>
              )}
              {practice && <PracticeScoreTag submissions={submissions} />}
              {practice && (
                <Button
                  type="primary"
                  icon={<ArrowDownOutlined />}
                  onClick={() => practiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                >
                  {submissions.length ? '重新提交' : '提交作业'}
                </Button>
              )}
            </Space>
          </div>
        )}

        <ResourceList resources={activity.resources} onOpen={openResource} onDownload={download} downloading={downloading} />

        {/* 活动说明：流程图、HTML、填空、Python 在各自的编辑器内显示，其余显示在这里 */}
        {!SELF_INSTRUCTION_TYPES.has(activity.type) && instructions && (
          <div className="activity-content">
            <MarkdownRenderer content={instructions} onVideoLinkClick={openVideo} />
          </div>
        )}

        {renderBody()}

        {practice && (
          <PracticeSubmission
            key={activity._id}
            ref={practiceRef}
            activity={activity}
            courseId={courseId}
            unitId={unitId}
            lessonId={lessonId}
            submissions={submissions}
            onSubmitted={afterAssignmentSubmit}
            onDownload={download}
          />
        )}

        {!workspace && (
          <div className="lesson-next">
            {nextActivity ? (
              <Button type="primary" size="large" onClick={() => selectActivity(nextActivity._id)}>
                下一个：{index + 2}. {nextActivity.title} <ArrowRightOutlined />
              </Button>
            ) : (
              <Text type="secondary">这是本课时的最后一个活动</Text>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <Layout className="lesson-page">
      <ActivityMenu
        activities={activities}
        progress={progress}
        selectedId={selectedId}
        onSelect={selectActivity}
        collapsed={collapsed}
        onCollapse={setCollapsed}
        onBack={handleBack}
      />
      <Layout>
        <Content className="lesson-content">
          <LessonHeader lesson={lesson} />
          {renderActivity()}
        </Content>
      </Layout>

      {!isTeacherSimulation && (
        <HelpButton
          lessonId={lessonId}
          activity={activity}
          canRaise={canRaiseHelp(activity)}
          available={!isAiBlockedActivity(activity)}
          stacked={aiVisible}
        />
      )}
      <AiAssistant
        enabled={aiVisible}
        courseId={courseId}
        unitId={unitId}
        lessonId={lessonId}
        activityId={activity?._id}
        lessonTitle={lesson.title}
        lessonDescription={lesson.description}
      />
      {previewElement}
    </Layout>
  );
};

export default LessonDetail;
