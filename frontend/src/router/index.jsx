import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import PrivateRoute from './PrivateRoute';
import InitializationGate from '../components/shared/InitializationGate';
import DeferredLoading from '../components/shared/DeferredLoading';
import PageUnavailable from '../components/shared/PageUnavailable';
import RouteErrorBoundary from '../components/shared/RouteErrorBoundary';
// 液态玻璃皮肤下给没有专门样式的页面加彩色背景和玻璃卡片（默认皮肤不改变页面）
import SkinFrame from '../components/shared/SkinFrame';
// 学生页面外层：任何页面都能收到同学的求助派单
import { HelpLayout } from '../components/Help/HelpDesk';
const Login = lazy(() => import('../pages/common/Login'));
const Setup = lazy(() => import('../pages/common/Setup'));

const TeacherDashboard = lazy(() => import('../pages/teacher/TeacherDashboard'));
const StudentDashboard = lazy(() => import('../pages/student/StudentDashboard'));
const CourseDetail = lazy(() => import('../pages/CourseDetail'));
const CourseList = lazy(() => import('../pages/teacher/CourseList'));
const CourseForm = lazy(() => import('../pages/teacher/CourseForm'));
const UnitList = lazy(() => import('../pages/teacher/UnitList'));
const TeacherCourseDetail = lazy(() => import('../pages/teacher/TeacherCourseDetail'));
const LessonEdit = lazy(() => import('../pages/teacher/LessonEdit'));
const LessonPage = lazy(() => import('../pages/student/LessonPage'));
const SeatSelection = lazy(() => import('../pages/student/SeatSelection'));
const RoomRegister = lazy(() => import('../pages/common/RoomRegister'));
const GamePage = lazy(() => import('../pages/student/GamePage'));
const PointShopManagement = lazy(() => import('../pages/teacher/PointShopManagement'));
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard'));
const Logs = lazy(() => import('../pages/admin/Logs'));
const Messages = lazy(() => import('../pages/student/Messages'));
const ChatAudit = lazy(() => import('../pages/teacher/ChatAudit'));
const SpreadsheetList = lazy(() => import('../pages/common/SpreadsheetList'));
const SpreadsheetPage = lazy(() => import('../pages/common/SpreadsheetPage'));
const EmailClient = lazy(() => import('../pages/common/EmailClient'));
const HtmlEditorPage = lazy(() => import('../pages/student/HtmlEditorPage'));
const HtmlGallery = lazy(() => import('../pages/student/HtmlGallery'));
const TeacherHtmlGallery = lazy(() => import('../pages/teacher/TeacherHtmlGallery'));
const ExamConfiguration = lazy(() => import('../pages/teacher/ExamConfiguration'));

const Router = () => {
  return (
    <RouteErrorBoundary>
    <Suspense fallback={<DeferredLoading />}>
    <Routes>
      {/* 公共路由 */}
      <Route path="/login" element={<InitializationGate><Login /></InitializationGate>} />
      <Route path="/setup" element={<Setup />} />
      {/* 电脑登记页：在学生电脑上打开，凭老师开启登记时得到的登记码 */}
      <Route path="/room-register" element={<RoomRegister />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* 教师路由 */}
      <Route element={<PrivateRoute role="teacher" />}>
        <Route path="/teacher" element={<TeacherDashboard />} />
        <Route path="/teacher/logs" element={<SkinFrame><Logs /></SkinFrame>} />
        <Route path="/teacher/courses" element={<SkinFrame><CourseList /></SkinFrame>} />
        <Route path="/teacher/course/create" element={<SkinFrame><CourseForm /></SkinFrame>} />
        <Route path="/teacher/course/:courseId" element={<SkinFrame><TeacherCourseDetail /></SkinFrame>} />
        <Route path="/teacher/course/:courseId/units" element={<SkinFrame><UnitList /></SkinFrame>} />
        <Route path="/teacher/course/:courseId/unit/:unitId/lesson/:lessonId/edit" element={<LessonEdit />} />
        <Route path="/teacher/point-shop" element={<SkinFrame><PointShopManagement /></SkinFrame>} />
        <Route path="/teacher/chat-audit" element={<SkinFrame variant="bare"><ChatAudit /></SkinFrame>} />
        <Route path="/teacher/spreadsheets" element={<SkinFrame><SpreadsheetList /></SkinFrame>} />
        <Route path="/teacher/spreadsheet/new" element={<SkinFrame variant="bare"><SpreadsheetPage /></SkinFrame>} />
        <Route path="/teacher/spreadsheet/:id" element={<SkinFrame variant="bare"><SpreadsheetPage /></SkinFrame>} />
        <Route path="/teacher/email" element={<SkinFrame variant="bare"><EmailClient /></SkinFrame>} />
        <Route path="/teacher/html-gallery" element={<SkinFrame><TeacherHtmlGallery /></SkinFrame>} />
        <Route path="/teacher/exam-config" element={<SkinFrame><ExamConfiguration /></SkinFrame>} />
      </Route>

      {/* 学生路由 */}
      <Route element={<PrivateRoute role="student" />}>
        <Route element={<HelpLayout />}>
          <Route path="/student" element={<StudentDashboard />} />
          <Route path="/student/seat-selection" element={<SeatSelection />} />
          <Route path="/student/course/:courseId" element={<CourseDetail />} />
          <Route path="/student/course/:courseId/unit/:unitId/lesson/:lessonId" element={<LessonPage />} />
          <Route path="/student/point-shop" element={<Navigate to="/student?tab=point-shop" replace />} />
          <Route path="/student/games" element={<SkinFrame><GamePage /></SkinFrame>} />
          <Route path="/student/games/:recordId" element={<SkinFrame><GamePage /></SkinFrame>} />
          <Route path="/student/messages" element={<SkinFrame variant="bare"><Messages /></SkinFrame>} />
          <Route path="/student/spreadsheets" element={<SkinFrame><SpreadsheetList /></SkinFrame>} />
          <Route path="/student/spreadsheet/new" element={<SkinFrame variant="bare"><SpreadsheetPage /></SkinFrame>} />
          <Route path="/student/spreadsheet/:id" element={<SkinFrame variant="bare"><SpreadsheetPage /></SkinFrame>} />
          <Route path="/student/email" element={<SkinFrame variant="bare"><EmailClient /></SkinFrame>} />
          <Route path="/student/html-editor" element={<HtmlEditorPage />} />
          <Route path="/student/html-editor/:id" element={<HtmlEditorPage />} />
          <Route path="/student/html-gallery" element={<HtmlGallery />} />
          <Route path="/student/html-gallery/:id" element={<HtmlGallery />} />
        </Route>
      </Route>

      {/* 管理员路由 */}
      <Route element={<PrivateRoute role="admin" />}>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/logs" element={<SkinFrame><Logs /></SkinFrame>} />
      </Route>

      <Route path="*" element={<PageUnavailable />} />
    </Routes>
    </Suspense>
    </RouteErrorBoundary>
  );
};

export default Router;
