import React, { useState, useEffect, useRef, useMemo } from 'react';
import { message, Select, Space, Typography, Button, Cascader, Tag, Tooltip, Drawer, Badge, List, Empty, Modal } from 'antd';
import { classAPI, courseManagementAPI, lessonAPI, loginRequestAPI, learningStatsAPI } from '../../services/api';
import { lessonSummary, currentSemester } from './seatStats';
import { inTz } from '../../utils/scheduleTime';
import SeatingChart from './SeatingChart';
import RandomPickModal from './RandomPickModal';
import RandomGroupModal from './RandomGroupModal';
import ClassroomTools from './ClassroomTools';
import { useGroups, groupBySeatMap } from './randomGroups';
import { usePickedIds, onlineStudents, studentKey } from './randomPick';
import SubmissionStatusDrawer from './SubmissionStatusDrawer';
import SessionSummary from '../Schedule/SessionSummary';
import { HelpQueueDrawer, helpBySeat, useHelpQueue } from './HelpQueue';
import ClassNoticeButton from './ClassNoticeButton';
import { HandIcon } from '../Course/student/lesson/HelpButton';
import { RocketOutlined, UserSwitchOutlined, SwapOutlined, LaptopOutlined, LinkOutlined, RobotOutlined, LoginOutlined, FileDoneOutlined } from '@ant-design/icons';
import { TogglePill, ActivityStrip } from './ClassroomControls';
import { quizAPI } from '../../services/api';
import { formatClassName } from '../../utils/className';
import { isTrackedActivity } from '../../utils/activityTypes';

const { Option } = Select;
const { Text } = Typography;

const ClassroomManagement = () => {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState(() => {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const userId = user.id || user._id; // Handle both id formats
      return userId ? (localStorage.getItem(`selected-classroom-${userId}`) || null) : null;
    } catch (e) {
      return null;
    }
  });
  const help = useHelpQueue(selectedClass);
  const [settings, setSettings] = useState({
    allowIpChange: false,
    isInClass: false,
    allowAiUsage: false,
    currentLesson: null,
    autoRedirectToLesson: false
  });
  const [summarySessionId, setSummarySessionId] = useState(null); // 下课后“查看小结”
  const [options, setOptions] = useState([]); // 级联选择器的选项
  const [selectedKeys, setSelectedKeys] = useState([]); // 选中的课程、单元、课时

  const [activities, setActivities] = useState([]);
  const [currentLessonStatus, setCurrentLessonStatus] = useState(null);
  const [publishingLesson, setPublishingLesson] = useState(false);
  const [publishingAll, setPublishingAll] = useState(false);

  // 当前课时各活动的完成情况（所有活动类型统一）：{ studentId: { activityId: { state, done, score, text, detail } } }
  const [lessonProgress, setLessonProgress] = useState({});
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [showAssignmentWindow, setShowAssignmentWindow] = useState(false);
  // 提交情况抽屉里查看的其他课时（不改变班级当前课时）：{ keys, activities, progress, loading }；null 表示看当前课时
  const [otherLesson, setOtherLesson] = useState(null);
  const otherSeqRef = useRef(0);
  const submissionsInFlightRef = useRef(false);
  const submissionsSeqRef = useRef(0);
  const [refreshingSubmissions, setRefreshingSubmissions] = useState(false);
  const [submissionsUpdatedAt, setSubmissionsUpdatedAt] = useState(null);
  const [loadingActivities, setLoadingActivities] = useState(false);

  // 登录请求相关状态
  const [loginRequests, setLoginRequests] = useState([]);
  const [loadingLoginRequests, setLoadingLoginRequests] = useState(false);
  const [loginRequestDrawerVisible, setLoginRequestDrawerVisible] = useState(false);
  const [helpDrawerVisible, setHelpDrawerVisible] = useState(false);
  const [helpDrawerTab, setHelpDrawerTab] = useState('active');
  const loginRequestPollingRef = useRef(null);

  // 随机抽问：已抽名单按班级+当天保存；抽中的座位在弹窗关闭后再高亮 10 秒
  const { pickedIds, addPicked, resetPicked } = usePickedIds(selectedClass);
  const [randomPickOpen, setRandomPickOpen] = useState(false);
  const [pickHighlightId, setPickHighlightId] = useState(null);
  const pickHighlightTimerRef = useRef(null);
  const clearPickHighlightTimer = () => {
    clearTimeout(pickHighlightTimerRef.current);
    pickHighlightTimerRef.current = null;
  };
  useEffect(() => () => clearTimeout(pickHighlightTimerRef.current), []);
  useEffect(() => { clearTimeout(pickHighlightTimerRef.current); setPickHighlightId(null); }, [selectedClass]);
  const openRandomPick = () => {
    clearPickHighlightTimer();
    setPickHighlightId(null);
    setRandomPickOpen(true);
  };
  const closeRandomPick = () => {
    setRandomPickOpen(false);
    clearPickHighlightTimer();
    pickHighlightTimerRef.current = setTimeout(() => setPickHighlightId(null), 10000);
  };
  const handlePicked = (student) => {
    const id = studentKey(student);
    addPicked(id);
    setPickHighlightId(id);
  };
  const handleResetPicked = () => {
    resetPicked();
    setPickHighlightId(null);
  };
  const hasOnlineStudents = onlineStudents(students).length > 0;

  // 随机分组：结果按班级+当天保存（只存学生 id）
  const { groups: randomGroups, setGroups: setRandomGroups, clearGroups: clearRandomGroups } = useGroups(selectedClass, students);
  const groupBySeat = useMemo(() => (randomGroups.length ? groupBySeatMap(randomGroups) : null), [randomGroups]);
  const [randomGroupOpen, setRandomGroupOpen] = useState(false);
  // 座位图上的平日成绩和等级（本学期），换班级时重新取，之后每 2 分钟刷新
  const [dailyScores, setDailyScores] = useState({});
  useEffect(() => {
    setDailyScores({});
    if (!selectedClass) return undefined;
    let cancelled = false;
    const load = () => learningStatsAPI.getClassDailyScores(selectedClass, { semester: currentSemester() })
      .then(res => {
        if (cancelled || !res?.success) return;
        const map = {};
        (res.data?.studentsScores || []).forEach(s => { map[String(s.student.id)] = { dailyScore: s.dailyScore, grade: s.grade }; });
        setDailyScores(map);
      })
      .catch(() => {});
    load();
    const timer = setInterval(load, 120000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [selectedClass]);
  // 座位图用：本课时各活动的完成情况和得分（所有活动类型统一由完成情况接口提供），以及平日成绩和等级
  const seatStudents = useMemo(() => {
    // 和“提交情况”抽屉一样只算已发布的活动（没发布的学生做不了，不应算“没交”）
    const trackedActivities = activities.filter(activity => activity.isPublished !== false && isTrackedActivity(activity));
    return students.map(student => ({
      ...student,
      submissionStats: lessonSummary(trackedActivities, lessonProgress[student._id] || {}),
      ...(dailyScores[String(student._id)] || {})
    }));
  }, [students, activities, lessonProgress, dailyScores]);

  // ───── 与课表联动：上课前/开课时自动切到这节课的班级，并刷新课时 ─────
  const selectedClassRef = useRef(selectedClass);
  useEffect(() => { selectedClassRef.current = selectedClass; }, [selectedClass]);
  const handleClassChangeRef = useRef(null);
  const fetchClassSettingsRef = useRef(null);
  useEffect(() => {
    const seenKey = 'classroom-auto-session';
    const onNow = (e) => {
      const cur = e.detail && e.detail.current;
      if (!cur || !cur.classId) return;
      // 同一节课只自动切换一次；之后教师手动换班级不会被拉回来
      const key = `${cur.sessionId}:${cur.lesson ? cur.lesson._id : ''}`;
      if (sessionStorage.getItem(seenKey) === key) return;
      const firstTime = !(sessionStorage.getItem(seenKey) || '').startsWith(`${cur.sessionId}:`);
      sessionStorage.setItem(seenKey, key);
      if (firstTime && String(selectedClassRef.current) !== String(cur.classId)) {
        handleClassChangeRef.current && handleClassChangeRef.current(String(cur.classId));
        message.info(`已切换到正在上课的班级：${formatClassName(cur.class)}（${cur.periodName}）`);
      } else if (String(selectedClassRef.current) === String(cur.classId)) {
        fetchClassSettingsRef.current && fetchClassSettingsRef.current();
      }
    };
    window.addEventListener('schedule-now', onNow);
    return () => window.removeEventListener('schedule-now', onNow);
  }, []);

  // 处理Python测试用例显示/隐藏
  const handlePythonTestCaseVisibility = async (activity, show) => {
    try {
      const isHidden = !show; // show=true means isHidden=false

      // 构建更新对象，将所有测试用例的 isHidden 属性设置为新值
      const updatedTestCases = activity.pythonSettings?.testCases?.map(tc => ({
        ...tc,
        isHidden: isHidden
      })) || [];

      // 调用API更新活动详情
      await lessonAPI.updateActivityDetails(activity.lessonId, activity._id, {
        pythonSettings: {
          testCases: updatedTestCases
        }
      });

      // 更新本地状态
      setActivities(prev => prev.map(a =>
        a._id === activity._id ? {
          ...a,
          pythonSettings: {
            ...a.pythonSettings,
            testCases: updatedTestCases
          }
        } : a
      ));

      message.success(show ? '已显示测试点详情' : '已隐藏测试点详情');
    } catch (error) {
      console.error('更新测试点可见性失败:', error);
      message.error('更新测试点可见性失败');
    }
  };

  // 处理测验发布状态 (Draft/Published)
  const handleQuizPublishStatus = async (activity, published) => {
    try {
      const quizId = activity.quizSettings?.quiz?._id || activity.quizSettings?.quiz;
      if (!quizId) {
        message.error('未找到关联的测验');
        return;
      }

      // 只有当当前状态与目标状态不一致时才调用 API
      // 如果 published=true，我们需要状态为 PUBLISHED
      // 如果 published=false，我们需要状态为 DRAFT
      // quizAPI.quizzes.publish 只是切换状态，不接受参数，所以我们需要先检查当前状态

      // 因为 quizAPI.quizzes.publish 是一个 toggle 操作，我们需要小心使用
      // 最好是后端提供确定的 publish/unpublish 接口，或者我们先获取最新状态

      // 假设 publish 接口就是切换状态
      await quizAPI.quizzes.publish(quizId);

      // 更新本地状态
      setActivities(prev => prev.map(a => {
        if (a._id === activity._id && a.quizSettings?.quiz) {
          return {
            ...a,
            quizSettings: {
              ...a.quizSettings,
              quiz: {
                ...a.quizSettings.quiz,
                status: published ? 'PUBLISHED' : 'DRAFT'
              }
            }
          };
        }
        return a;
      }));

      message.success(published ? '测验已发布' : '测验已转为草稿');
    } catch (error) {
      console.error('更新测验状态失败:', error);
      message.error('更新测验状态失败');
    }
  };

  // 获取当前班级在本课时的完成情况（一次请求包含所有活动类型）
  // silent：自动刷新时不显示“加载中”，避免表格闪烁
  const fetchLessonProgress = async (lessonId, { silent = false } = {}) => {
    if (!lessonId || !selectedClass) return;

    // 自动刷新时若上一次请求未完成则跳过；切换课时等主动请求总是执行，且只采用最新一次的结果
    if (silent && submissionsInFlightRef.current) return;
    submissionsInFlightRef.current = true;
    const seq = ++submissionsSeqRef.current;
    const isLatest = () => seq === submissionsSeqRef.current;

    if (!silent) setLoadingSubmissions(true);
    try {
      const response = await lessonAPI.getProgress(lessonId, selectedClass);
      if (isLatest() && response.success) setLessonProgress(response.data.progress || {});
    } catch (error) {
      console.error('获取课时完成情况失败:', error);
      if (!silent) message.error('获取作业提交情况失败');
    } finally {
      if (isLatest()) {
        submissionsInFlightRef.current = false;
        setLoadingSubmissions(false);
      }
    }
  };

  // 获取登录请求
  const fetchLoginRequests = async () => {
    if (!selectedClass) return;

    setLoadingLoginRequests(true);
    try {
      const response = await loginRequestAPI.getPendingRequests(selectedClass);
      if (response.success) {
        setLoginRequests(response.requests || []);
      }
    } catch (error) {
      console.error('获取登录请求失败:', error);
    } finally {
      setLoadingLoginRequests(false);
    }
  };

  // 同意登录请求
  const handleApproveLoginRequest = async (requestId) => {
    try {
      const response = await loginRequestAPI.approveRequest(requestId);
      if (response.success) {
        message.success(response.message || '已同意登录请求');
        if (response.seatMoves?.length) window.dispatchEvent(new Event('refresh-class-students'));
        fetchLoginRequests(); // 刷新列表
      }
    } catch (error) {
      console.error('同意登录请求失败:', error);
      message.error('操作失败');
    }
  };

  // 拒绝登录请求
  const handleRejectLoginRequest = async (requestId) => {
    try {
      const response = await loginRequestAPI.rejectRequest(requestId);
      if (response.success) {
        message.success('已拒绝登录请求');
        fetchLoginRequests(); // 刷新列表
      }
    } catch (error) {
      console.error('拒绝登录请求失败:', error);
      message.error('操作失败');
    }
  };

  // 批量同意所有请求
  const handleBulkApprove = async () => {
    if (!selectedClass || loginRequests.length === 0) return;

    try {
      const response = await loginRequestAPI.bulkApprove(selectedClass);
      if (response.success) {
        message.success(response.message || `已同意 ${response.count} 个登录请求`);
        if (response.seatMoves?.length) window.dispatchEvent(new Event('refresh-class-students'));
        fetchLoginRequests(); // 刷新列表
      }
    } catch (error) {
      console.error('批量同意失败:', error);
      message.error('批量操作失败');
    }
  };

  // 批量拒绝所有请求
  const handleBulkReject = async () => {
    if (!selectedClass || loginRequests.length === 0) return;

    try {
      const response = await loginRequestAPI.bulkReject(selectedClass);
      if (response.success) {
        message.success(`已拒绝 ${response.count} 个登录请求`);
        fetchLoginRequests(); // 刷新列表
      }
    } catch (error) {
      console.error('批量拒绝失败:', error);
      message.error('批量操作失败');
    }
  };

  // 登录请求轮询
  useEffect(() => {
    if (selectedClass) {
      // 立即获取一次
      fetchLoginRequests();

      // 每10秒轮询一次
      loginRequestPollingRef.current = setInterval(() => {
        fetchLoginRequests();
      }, 10000);
    }

    return () => {
      if (loginRequestPollingRef.current) {
        clearInterval(loginRequestPollingRef.current);
      }
    };
  }, [selectedClass]);

  useEffect(() => {
    const fetchClasses = async () => {
      try {
        const response = await classAPI.getTeacherClasses();
        // 将班级按年级分组；社团/选修单独一组（键为 elective）
        const groupedClasses = response.data.reduce((acc, cls) => {
          const key = cls.type === 'elective' ? 'elective' : cls.grade;
          if (!acc[key]) {
            acc[key] = [];
          }
          acc[key].push(cls);
          return acc;
        }, {});
        setClasses(groupedClasses);
        // 只有在没有已选择班级时，才设置默认班级
        let savedClass = null;
        try {
          const user = JSON.parse(localStorage.getItem('user') || '{}');
          const userId = user.id || user._id;
          if (userId) {
            savedClass = localStorage.getItem(`selected-classroom-${userId}`);
          }
        } catch (e) { }
        if (!savedClass && response.data.length > 0) {
          setSelectedClass(response.data[0]._id);
          try {
            const user = JSON.parse(localStorage.getItem('user') || '{}');
            const userId = user.id || user._id;
            if (userId) {
              localStorage.setItem(`selected-classroom-${userId}`, response.data[0]._id);
            }
          } catch (e) {
            console.error('Error saving selected class preference', e);
          }
        }
      } catch (error) {
        console.error('获取班级列表失败:', error);
        message.error('获取班级列表失败');
      }
    };

    fetchClasses();
  }, []);

  useEffect(() => {
    if (selectedKeys && selectedKeys.length === 3 && options.length > 0) {
      const [courseId, unitId, lessonId] = selectedKeys;
      // 当选择的课时变化时，加载课时活动和提交情况
      loadActivitiesForLesson(courseId, unitId, lessonId);
      // 这里获取完成情况，是级联选择变化后触发的数据获取
      // handleCascaderChange中不再单独调用此函数，避免重复请求
      fetchLessonProgress(lessonId);
    }
  }, [selectedKeys, options]);

  // 获取课程、单元、课时数据
  useEffect(() => {
    const fetchCourseData = async () => {
      if (!selectedClass) return;

      // 清空活动状态
      setActivities([]);

      try {
        const response = await courseManagementAPI.getTeacherCourses();
        const courseData = response.data || [];

        // 过滤出对当前班级可见的课程
        const filteredCourses = courseData.filter(course =>
          course.isPublic ||
          (course.accessibleClasses && course.accessibleClasses.includes(selectedClass))
        );

        // 构建级联选择器的选项
        const cascaderOptions = await Promise.all(filteredCourses.map(async course => {
          const unitsResponse = await courseManagementAPI.getUnits(course._id);
          const units = unitsResponse.data || [];

          return {
            value: course._id,
            label: course.title,
            children: await Promise.all(units.map(async unit => {
              const lessonsResponse = await courseManagementAPI.getLessons(course._id, unit._id);
              const lessons = lessonsResponse.success ? lessonsResponse.data : [];


              return {
                value: unit._id,
                label: unit.title,
                children: lessons.map(lesson => ({
                  value: lesson._id,
                  label: (
                    <span>
                      {lesson.title}
                      {lesson.status === 'draft' && (
                        <Tag color="orange" style={{ marginLeft: 8 }}>草稿</Tag>
                      )}
                      {lesson.status === 'archived' && (
                        <Tag style={{ marginLeft: 8 }}>已归档</Tag>
                      )}
                    </span>
                  ),
                  lesson: lesson // Store the full lesson object for later use
                }))
              };
            }))
          };
        }));

        setOptions(cascaderOptions);
        // 在设置完选项后，获取班级设置
        await fetchClassSettings();
        if (selectedKeys && selectedKeys.length === 3) {
          const [courseId, unitId, lessonId] = selectedKeys;
          const course = cascaderOptions.find(c => c.value === courseId);
          if (course) {
            const unit = course.children.find(u => u.value === unitId);
            if (unit) {
              const lessonItem = unit.children.find(l => l.value === lessonId);
              if (lessonItem && lessonItem.lesson) {
                setCurrentLessonStatus(lessonItem.lesson.status || 'draft');
                setActivities(lessonItem.lesson.activities.map(activity => ({
                  ...activity,
                  lessonId: lessonId
                })));
              }
            }
          }
        }
      } catch (error) {
        console.error('获取课程数据失败:', error);
        message.error('获取课程数据失败');
      }
    };

    fetchCourseData();
  }, [selectedClass]);

  // 处理级联选择变化
  const handleCascaderChange = (value) => {
    setSelectedKeys(value);

    // 清除旧的提交记录和相关状态
    setLessonProgress({});
    setActivities([]);

    if (value && value.length === 3) {
      const [courseId, unitId, lessonId] = value;

      const course = options.find(c => c.value === courseId);
      if (course) {
        const unit = course.children?.find(u => u.value === unitId);
        if (unit) {
          const lessonItem = unit.children?.find(l => l.value === lessonId);
          if (lessonItem && lessonItem.lesson) {
            setCurrentLessonStatus(lessonItem.lesson.status || 'draft');
          }
          if (lessonItem && lessonItem.lesson && lessonItem.lesson.activities) {
            // Set only the activities for the selected lesson
            const newActivities = lessonItem.lesson.activities.map(activity => ({
              ...activity,
              lessonId: lessonId
            }));

            setActivities(newActivities);






          } else {
            // 如果没有活动数据，设置空数组
            setActivities([]);
          }
        }
      }
      // 更新当前课程、单元和课时
      updateClassSettings('currentCourse', courseId);
      updateClassSettings('currentUnit', unitId);
      updateClassSettings('currentLesson', lessonId);
    } else if (value && value.length === 2) {
      setCurrentLessonStatus(null);
      const [courseId, unitId] = value;
      // 只更新课程和单元
      updateClassSettings('currentCourse', courseId);
      updateClassSettings('currentUnit', unitId);
      updateClassSettings('currentLesson', null);
    } else if (value && value.length === 1) {
      setCurrentLessonStatus(null);
      const [courseId] = value;
      // 只更新课程
      updateClassSettings('currentCourse', courseId);
      updateClassSettings('currentUnit', null);
      updateClassSettings('currentLesson', null);
    } else {
      setCurrentLessonStatus(null);
      // 清空所有选择
      updateClassSettings('currentCourse', null);
      updateClassSettings('currentUnit', null);
      updateClassSettings('currentLesson', null);
    }
  };

  // 定期从服务器获取学生信息（在线状态、座位号等）
  useEffect(() => {
    if (!selectedClass) return;

    const fetchStudentInfo = async () => {
      try {
        const response = await classAPI.getClassOnlineStudents(selectedClass);
        // 获取学生基本信息（包含在线状态、IP等）
        const onlineStudents = (response.data || []).map(student => ({
          ...student,
          ip: student.ip
        }));
        setStudents(onlineStudents);

      } catch (error) {
        console.error('获取学生信息失败:', error);
      }
    };

    const onRefresh = () => {
      fetchStudentInfo();
    };
    // 监听来自子组件的刷新事件
    window.addEventListener('refresh-class-students', onRefresh);

    // 首次加载
    fetchStudentInfo();

    // 每30秒更新一次在线状态
    const timer = setInterval(fetchStudentInfo, 30000);

    return () => {
      clearInterval(timer);
      window.removeEventListener('refresh-class-students', onRefresh);
    };
  }, [selectedClass]);

  // 获取班级设置
  const fetchClassSettings = async () => {
    if (!selectedClass) return;
    try {
      const response = await classAPI.getClassDetails(selectedClass);
      const data = response.data;

      // 更新设置
      setSettings({
        allowIpChange: data.allowIpChange,
        isInClass: data.isInClass,
        allowAiUsage: data.allowAiUsage,
        currentLesson: data.currentLesson,
        autoRedirectToLesson: data.autoRedirectToLesson,
        gameOpenUntil: data.gameOpenUntil || null,
        scheduledEndTime: data.scheduledEndTime || null
      });

      let keys = [];
      // 如果有当前课程、单元和课时，设置级联选择器的值
      if (data.currentCourse?._id && data.currentUnit?._id && data.currentLesson?._id) {
        keys = [
          data.currentCourse._id,
          data.currentUnit._id,
          data.currentLesson._id
        ];
      } else if (data.currentCourse?._id && data.currentUnit?._id) {
        keys = [
          data.currentCourse._id,
          data.currentUnit._id
        ];
      } else if (data.currentCourse?._id) {
        keys = [data.currentCourse._id];
      }

      setSelectedKeys(keys);

      // 如果有课时，直接加载活动
      if (keys.length === 3) {
        const [courseId, unitId, lessonId] = keys;

        // 在这里加载活动
        await loadActivitiesForLesson(courseId, unitId, lessonId);
        // 注：不需要在这里调用fetchLessonProgress
        // 因为setSelectedKeys(keys)会触发useEffect中的调用
      }
    } catch (error) {
      console.error('获取班级设置失败:', error);
    }
  };

  // 修改 loadActivitiesForLesson
  const loadActivitiesForLesson = async (courseId, unitId, lessonId) => {
    setLoadingActivities(true);
    try {
      // 从 options 中查找对应的课时
      const course = options.find(c => c.value === courseId);
      if (course) {
        const unit = course.children?.find(u => u.value === unitId);
        if (unit) {
          const lessonItem = unit.children?.find(l => l.value === lessonId);
          if (lessonItem && lessonItem.lesson && lessonItem.lesson.activities) {
            setCurrentLessonStatus(lessonItem.lesson.status || 'draft');
            const newActivities = lessonItem.lesson.activities.map(activity => ({
              ...activity,
              lessonId: lessonId
            }));

            setActivities(newActivities);







            setLoadingActivities(false);
            return;
          }
        }
      }

      // 如果在 options 中找不到，则直接从 API 获取
      const lessonResponse = await courseManagementAPI.getLesson(courseId, unitId, lessonId);
      if (lessonResponse.success && lessonResponse.data) {
        setCurrentLessonStatus(lessonResponse.data.status || 'draft');
        // 确保 activities 存在且是数组
        const newActivities = (lessonResponse.data.activities || []).map(activity => ({
          ...activity,
          lessonId: lessonId
        }));

        setActivities(newActivities);






      } else {
        // 如果没有获取到数据，设置一个空数组
        setActivities([]);
      }
    } catch (error) {
      console.error('加载课时活动失败:', error);
      // 出错时设置空数组
      setActivities([]);
    } finally {
      setLoadingActivities(false);
    }
  };

  // 更新班级设置
  const updateClassSettings = async (key, value) => {
    try {
      const res = await classAPI.updateClassSettings(selectedClass, { [key]: value });
      setSettings(prev => ({ ...prev, [key]: value }));
      return res;
    } catch (error) {
      console.error('更新班级设置失败:', error);
      message.error('更新班级设置失败');
      return null;
    }
  };

  // 下课成功后提示，可直接打开本节课的小结
  const notifyClassEnded = (sessionId) => {
    const key = `class-ended-${sessionId}`;
    message.success({
      key,
      duration: 8,
      content: (
        <span>
          已下课
          <Button type="link" size="small" onClick={() => { message.destroy(key); setSummarySessionId(sessionId); }}>
            查看小结
          </Button>
        </span>
      )
    });
  };

  // 修改班级选择的处理函数
  const handleClassChange = (classId) => {
    // 清空所有与班级相关的状态，避免数据刷新问题
    setLessonProgress({});
    setActivities([]);
    setCurrentLessonStatus(null);
    setSelectedKeys([]);
    setStudents([]);
    setOtherLesson(null);

    // 更新选定的班级
    setSelectedClass(classId);
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      const userId = user.id || user._id;
      if (userId) {
        localStorage.setItem(`selected-classroom-${userId}`, classId);
      }
    } catch (e) {
      console.error('Error saving selected class preference', e);
    }
  };

  handleClassChangeRef.current = handleClassChange;
  fetchClassSettingsRef.current = fetchClassSettings;

  // 提前开放游戏中心（不必等学生登录满 35 分钟），到本节课下课自动失效
  const gameOpen = settings.gameOpenUntil && new Date(settings.gameOpenUntil) > new Date();
  const toggleGameOpen = async () => {
    try {
      const res = await classAPI.updateClassSettings(selectedClass, { openGameCenter: !gameOpen });
      setSettings(prev => ({ ...prev, gameOpenUntil: res.data?.gameOpenUntil || null }));
      message.success(gameOpen ? '已恢复：学生登录满 35 分钟后才能玩游戏' : '已为本班开放游戏中心，到下课时自动关闭');
    } catch (e) {
      message.error('操作失败');
    }
  };

  // 打开模拟学生页面
  const openStudentSimulation = () => {
    if (!selectedKeys || selectedKeys.length < 3) {
      message.warning('请先选择具体的课时');
      return;
    }

    const [courseId, unitId, lessonId] = selectedKeys;

    // 使用路径参数格式构建URL
    const url = `/student/course/${courseId}/unit/${unitId}/lesson/${lessonId}`;

    // 如果需要额外的模拟模式参数，可以添加查询参数
    const params = new URLSearchParams({
      mode: 'simulation',
      classId: selectedClass
    });

    // 打开新窗口并传递参数
    window.open(`${url}?${params.toString()}`, '_blank');
  };

  // 重新拉取当前课时全部活动的提交情况（打开“作业提交情况”时、手动刷新、自动刷新共用）
  const refreshAllSubmissions = async ({ silent = true } = {}) => {
    if (otherLesson) {
      await fetchOtherLesson(otherLesson.keys, { silent });
      setSubmissionsUpdatedAt(new Date());
      return;
    }
    if (!selectedClass || !selectedKeys || selectedKeys.length !== 3) return;
    const lessonId = selectedKeys[2];
    await fetchLessonProgress(lessonId, { silent });
    setSubmissionsUpdatedAt(new Date());
  };
  // 定时器里调用最新的闭包，避免拿到旧的班级/课时
  const refreshAllSubmissionsRef = useRef(refreshAllSubmissions);
  refreshAllSubmissionsRef.current = refreshAllSubmissions;

  const handleManualRefreshSubmissions = async () => {
    setRefreshingSubmissions(true);
    try {
      await refreshAllSubmissionsRef.current({ silent: true });
    } finally {
      setRefreshingSubmissions(false);
    }
  };

  // “作业提交情况”打开时立即刷新一次，之后每 20 秒自动刷新（页面在后台时暂停）
  useEffect(() => {
    if (!showAssignmentWindow) return undefined;
    handleManualRefreshSubmissions();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refreshAllSubmissionsRef.current({ silent: true });
    }, 20000);
    return () => clearInterval(timer);
  }, [showAssignmentWindow]); // 换班级/课时由原有流程加载，定时器通过 ref 始终用最新的班级与课时

  // 处理显示作业浮窗：每次打开都从当前课时开始
  const handleToggleAssignmentWindow = () => {
    if (!showAssignmentWindow) setOtherLesson(null);
    setShowAssignmentWindow(!showAssignmentWindow);
  };

  // 抽屉里查看其他课时：重新取课时（活动发布状态以服务器为准）和本班完成情况；只采用最新一次请求的结果
  const fetchOtherLesson = async (keys, { silent = false } = {}) => {
    const [courseId, unitId, lessonId] = keys;
    const seq = ++otherSeqRef.current;
    if (!silent) setOtherLesson({ keys, activities: [], progress: {}, loading: true });
    try {
      const [lessonRes, progressRes] = await Promise.all([
        courseManagementAPI.getLesson(courseId, unitId, lessonId),
        lessonAPI.getProgress(lessonId, selectedClass)
      ]);
      if (seq !== otherSeqRef.current) return;
      setOtherLesson({
        keys,
        activities: (lessonRes?.data?.activities || []).map(a => ({ ...a, lessonId })),
        progress: progressRes?.data?.progress || {},
        loading: false
      });
    } catch (error) {
      if (seq !== otherSeqRef.current) return;
      console.error('获取课时完成情况失败:', error);
      if (!silent) message.error('获取作业提交情况失败');
      setOtherLesson(prev => (prev ? { ...prev, loading: false } : prev));
    }
  };

  const handleDrawerLessonChange = async (keys) => {
    if (!keys || keys.length !== 3) return;
    if (selectedKeys?.length === 3 && keys[2] === selectedKeys[2]) {
      otherSeqRef.current += 1; // 丢弃还没返回的其他课时请求
      setOtherLesson(null);
      return;
    }
    await fetchOtherLesson(keys);
    setSubmissionsUpdatedAt(new Date());
  };

  // 处理活动发布状态变更
  const handlePublishCurrentLesson = async () => {
    if (!selectedKeys || selectedKeys.length !== 3 || publishingLesson) return;
    const [courseId, unitId, lessonId] = selectedKeys;
    setPublishingLesson(true);
    try {
      await courseManagementAPI.updateLessonStatus(courseId, unitId, lessonId, 'published');
      setCurrentLessonStatus('published');
      setOptions(prev => prev.map(course => (course.value !== courseId ? course : {
        ...course,
        children: (course.children || []).map(unit => (unit.value !== unitId ? unit : {
          ...unit,
          children: (unit.children || []).map(item => (item.value !== lessonId ? item : {
            ...item,
            label: <span>{item.lesson?.title}</span>,
            lesson: item.lesson ? { ...item.lesson, status: 'published' } : item.lesson
          }))
        }))
      })));
      message.success('课时已发布');
    } catch (error) {
      console.error('发布课时失败:', error);
      message.error(error.response?.data?.message || '发布课时失败');
    } finally {
      setPublishingLesson(false);
    }
  };

  const handleActivityPublishChange = async (activity, checked) => {
    try {
      await lessonAPI.updateActivityPublishStatus(activity.lessonId, activity._id, checked);

      // 直接更新本地状态，不触发重新请求
      setActivities(prev => prev.map(a =>
        a._id === activity._id ? { ...a, isPublished: checked } : a
      ));

      // 不需要设置 shouldFetchTypingRecords 或 shouldFetchQuizSubmissions，因为活动类型没有变化
    } catch (error) {
      console.error('更新活动状态失败:', error);
      message.error('更新活动状态失败');
    }
  };

  // 课时选择框的显示：课程/单元在前面先省略，课时名不省略
  const renderLessonPath = (labels, selected = []) => {
    const names = selected.map(opt => opt?.lesson?.title || (typeof opt?.label === 'string' ? opt.label : '')).filter(Boolean);
    if (names.length < 2) return names[0] || labels.join(' / ');
    const last = names[names.length - 1];
    return (
      <span title={names.join(' / ')} style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
        <span style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', color: '#8c8c8c' }}>{names.slice(0, -1).join(' / ')}</span>
        <span style={{ flex: 'none', whiteSpace: 'pre' }}> / {last}</span>
      </span>
    );
  };

  const toggleInClass = async () => {
    const newStatus = !settings.isInClass;
    const res = await updateClassSettings('isInClass', newStatus);
    // 上课时课表可能自动切换了课时，刷新显示
    if (newStatus) fetchClassSettings();
    else if (res?.endedSessionId) notifyClassEnded(res.endedSessionId);
  };

  const examLinks = help.data?.examSession ? (help.data.examSession.links || []) : null;
  const examMatched = examLinks ? examLinks.filter(l => l.student).length : 0;

  // 一次发布本课时所有未发布的活动
  const handlePublishAllActivities = async () => {
    const pending = activities.filter(a => !a.isPublished);
    if (!pending.length || publishingAll) return;
    setPublishingAll(true);
    // 逐个发布（同一课时文档，不并发保存）；失败的由接口提示，其余照常发布
    const done = new Set();
    try {
      for (const a of pending) {
        try {
          await lessonAPI.updateActivityPublishStatus(a.lessonId, a._id, true);
          done.add(a._id);
        } catch (e) { /* 接口已提示 */ }
      }
      if (done.size === pending.length) message.success('已全部发布');
    } finally {
      setActivities(prev => prev.map(a => (done.has(a._id) ? { ...a, isPublished: true } : a)));
      setPublishingAll(false);
    }
  };

  return (
    <div style={{ margin: '16px 0' }}>
      <div className="cc-panel">
        <div className="cc-main">
        {/* 第一行：班级、课时（拉伸填满），后面跟待处理事项 */}
        <div className="cc-row cc-head">
          <Select
            style={{ width: 150 }}
            value={selectedClass}
            onChange={handleClassChange}
            placeholder="选择班级"
            popupMatchSelectWidth={false}
            aria-label="班级"
          >
            {Object.entries(classes)
              // 行政班按年级从新到旧，社团/选修排在最后
              .sort(([gradeA], [gradeB]) => (gradeA === 'elective') - (gradeB === 'elective') || Number(gradeB) - Number(gradeA))
              .map(([grade, gradeClasses]) => (
              <Select.OptGroup key={grade} label={grade === 'elective' ? '社团 / 选修' : `${grade}级`}>
                {[...gradeClasses].sort((a, b) => {
                  if (grade === 'elective') return String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN');
                  const numA = Number(a.name);
                  const numB = Number(b.name);
                  if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
                  return String(a.name).localeCompare(String(b.name));
                }).map(cls => (
                  <Option key={cls._id} value={cls._id}>
                    {formatClassName(cls)}
                  </Option>
                ))}
              </Select.OptGroup>
            ))}
          </Select>
          {/* 基准宽 260、最多 460：右侧按钮多时先收窄选择框 */}
          <Cascader
            style={{ flex: '1 1 260px', minWidth: 200, maxWidth: 520 }}
            displayRender={renderLessonPath}
            options={options}
            value={selectedKeys}
            onChange={handleCascaderChange}
            placeholder="选择课程 / 单元 / 课时"
            changeOnSelect={false}
            expandTrigger="click"
            dropdownMenuColumnStyle={{ minWidth: 180, maxHeight: 600 }}
            popupClassName="classroom-course-cascader-popup"
            aria-label="课时"
          />
          <style>{`
            .classroom-course-cascader-popup .ant-cascader-menu {
              min-width: 200px !important;
              max-height: 600px !important;
            }
            .classroom-course-cascader-popup .ant-cascader-menu-item {
              padding: 8px 16px !important;
              font-size: 14px !important;
            }
          `}</style>

          {(help.data?.inClass || help.data?.settings?.enabled || help.data?.active?.length > 0 || examLinks || loginRequests.length > 0) && (
          <div className="cc-group">
            {help.data?.inClass && (
              <ClassNoticeButton classId={selectedClass} notices={help.data.notices} onChange={help.reload} />
            )}
            {(help.data?.settings?.enabled || help.data?.active?.length > 0) && (
              <Badge count={help.data?.active?.length || 0} offset={[-5, 5]}>
                <Button
                  icon={<span className="anticon"><HandIcon size={15} /></span>}
                  onClick={() => { setHelpDrawerTab('active'); setHelpDrawerVisible(true); }}
                >
                  举手
                </Button>
              </Badge>
            )}
            {examLinks && (
              <Badge count={examLinks.length - examMatched} offset={[-5, 5]}>
                <Tooltip title={`考试系统账号已关联 ${examMatched}/${examLinks.length} 人`}>
                  <Button icon={<LinkOutlined />} onClick={() => { setHelpDrawerTab('exam'); setHelpDrawerVisible(true); }}>
                    考试关联 {examMatched}/{examLinks.length}
                  </Button>
                </Tooltip>
              </Badge>
            )}
            {loginRequests.length > 0 && (
              <Badge count={loginRequests.length} offset={[-5, 5]}>
                <Button icon={<UserSwitchOutlined />} onClick={() => setLoginRequestDrawerVisible(true)}>
                  登录请求
                </Button>
              </Badge>
            )}
          </div>
          )}
        </div>

        {/* 第二行：学生权限，等宽方块填满整行 */}
        <div className="cc-row">
          <span className="cc-caption">学生</span>
          <div className="cc-perms">
            <TogglePill
              on={settings.allowAiUsage}
              icon={<RobotOutlined />}
              label="AI"
              tip={settings.allowAiUsage ? '学生可以使用 AI，点击关闭' : '学生不能使用 AI，点击开放'}
              onChange={(checked) => updateClassSettings('allowAiUsage', checked)}
            />
            <TogglePill
              on={!!help.data?.settings?.enabled}
              icon={<span className="anticon"><HandIcon size={13} /></span>}
              label="举手"
              tip={help.data?.settings?.enabled ? '学生可以在课时页举手求助，点击关闭' : '学生不能举手，点击开放'}
              disabled={!help.data}
              onChange={help.setEnabled}
            />
            <TogglePill
              on={settings.autoRedirectToLesson}
              icon={<LoginOutlined />}
              label="直达课时"
              tip={!settings.currentLesson ? '先选择课时' : (settings.autoRedirectToLesson ? '学生登录后直接进入本课时，点击关闭' : '学生登录后停在首页，点击改为直接进入本课时')}
              disabled={!settings.currentLesson}
              onChange={(checked) => updateClassSettings('autoRedirectToLesson', checked)}
            />
            <TogglePill
              on={settings.allowIpChange}
              icon={<SwapOutlined />}
              label="换电脑"
              tip={settings.allowIpChange ? '学生可以换一台电脑（IP）登录，点击关闭' : '换电脑（IP）登录需要老师同意，点击允许'}
              onChange={(checked) => updateClassSettings('allowIpChange', checked)}
            />
            <TogglePill
              on={gameOpen}
              icon={<RocketOutlined />}
              label="游戏"
              tip={gameOpen
                ? `已提前开放，${inTz(settings.gameOpenUntil).format('HH:mm')} 自动关闭，点击关闭`
                : (settings.isInClass ? '现在就开放游戏中心，不必等登录满 35 分钟，下课自动关闭' : '上课后才能提前开放游戏')}
              disabled={!settings.isInClass && !gameOpen}
              onChange={toggleGameOpen}
            />
          </div>
        </div>

        {/* 第三行：活动发布 */}
        <ActivityStrip
          hasLesson={selectedKeys?.length === 3}
          loading={loadingActivities}
          activities={activities}
          lessonStatus={currentLessonStatus}
          publishingLesson={publishingLesson}
          onPublishLesson={handlePublishCurrentLesson}
          onPublish={handleActivityPublishChange}
          onPublishAll={handlePublishAllActivities}
          publishingAll={publishingAll}
          onTestCases={handlePythonTestCaseVisibility}
          onQuizStatus={handleQuizPublishStatus}
        />
        </div>

        {/* 右侧固定一栏：上课 / 下课、提交情况、课堂工具 */}
        <div className="cc-side">
          <div className="cc-side-class">
            {settings.isInClass && <span className="cc-live">上课中</span>}
            <Button
              className="cc-class-btn"
              type="primary"
              danger={settings.isInClass}
              disabled={!selectedClass}
              onClick={toggleInClass}
            >
              {settings.isInClass ? '下课' : '上课'}
            </Button>
          </div>
          <Button
            block
            icon={<FileDoneOutlined />}
            type={showAssignmentWindow ? 'primary' : 'default'}
            ghost={showAssignmentWindow}
            onClick={handleToggleAssignmentWindow}
            disabled={!selectedClass}
          >
            提交情况
          </Button>
          <ClassroomTools
            layout="grid"
            classId={selectedClass}
            hasOnlineStudents={hasOnlineStudents}
            onSimulate={openStudentSimulation}
            onPick={openRandomPick}
            onGroup={() => setRandomGroupOpen(true)}
          />
        </div>
      </div>

      {/* 座位图 */}
      <SeatingChart
        students={seatStudents}
        onUpdateSeat={(updatedStudents) => {
          setStudents(updatedStudents);
        }}
        classId={selectedClass}
        helpBySeat={helpBySeat(help.data)}
        helpNow={help.now}
        onHelpChanged={help.reload}
        highlightStudentId={pickHighlightId}
        groupBySeat={groupBySeat}
      />

      <RandomPickModal
        open={randomPickOpen}
        onClose={closeRandomPick}
        students={students}
        pickedIds={pickedIds}
        onPicked={handlePicked}
        onReset={handleResetPicked}
      />

      <RandomGroupModal
        open={randomGroupOpen}
        onClose={() => setRandomGroupOpen(false)}
        students={students}
        groups={randomGroups}
        onGroups={setRandomGroups}
        onClear={clearRandomGroups}
      />

      <Modal open={!!summarySessionId} title="课堂小结" width={720} footer={null}
        onCancel={() => setSummarySessionId(null)} destroyOnClose>
        {summarySessionId && <SessionSummary sessionId={summarySessionId} />}
      </Modal>

      {/* 作业提交情况Drawer */}
      <SubmissionStatusDrawer
        open={showAssignmentWindow}
        onClose={() => setShowAssignmentWindow(false)}
        loading={otherLesson ? otherLesson.loading : loadingSubmissions}
        refreshing={refreshingSubmissions}
        onRefresh={handleManualRefreshSubmissions}
        updatedAt={submissionsUpdatedAt}
        currentLesson={otherLesson ? otherLesson.keys[2] : settings.currentLesson}
        students={students}
        activities={otherLesson ? otherLesson.activities : activities}
        lessonProgress={otherLesson ? otherLesson.progress : lessonProgress}
        lessonId={otherLesson ? otherLesson.keys[2] : (selectedKeys && selectedKeys.length === 3 ? selectedKeys[2] : null)}
        classId={selectedClass}
        lessonPicker={(
          <Cascader
            size="small"
            style={{ width: 300 }}
            displayRender={renderLessonPath}
            options={options}
            value={otherLesson ? otherLesson.keys : selectedKeys}
            onChange={handleDrawerLessonChange}
            placeholder="选择课时"
            allowClear={false}
            expandTrigger="click"
            popupClassName="classroom-course-cascader-popup"
            aria-label="查看课时"
          />
        )}
        viewingOther={!!otherLesson}
        onBackToCurrent={selectedKeys?.length === 3 ? () => handleDrawerLessonChange(selectedKeys) : null}
      />

      <HelpQueueDrawer
        open={helpDrawerVisible}
        onClose={() => setHelpDrawerVisible(false)}
        classId={selectedClass}
        data={help.data}
        reload={help.reload}
        now={help.now}
        students={students}
        initialTab={helpDrawerTab}
      />

      {/* 登录请求抽屉 */}
      <Drawer
        title={
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>学生登录请求</span>
            <Badge count={loginRequests.length} style={{ backgroundColor: '#52c41a' }} />
          </div>
        }
        placement="right"
        width={400}
        open={loginRequestDrawerVisible}
        onClose={() => setLoginRequestDrawerVisible(false)}
        extra={
          loginRequests.length > 0 && (
            <Space>
              <Button
                type="primary"
                size="small"
                onClick={handleBulkApprove}
              >
                全部同意
              </Button>
              <Button
                danger
                size="small"
                onClick={handleBulkReject}
              >
                全部拒绝
              </Button>
            </Space>
          )
        }
      >
        {loadingLoginRequests && loginRequests.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <Text type="secondary">加载中...</Text>
          </div>
        ) : loginRequests.length === 0 ? (
          <Empty
            description="暂无登录请求"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <List
            dataSource={loginRequests}
            renderItem={(item) => {
              // 计算剩余时间
              const expiresAt = new Date(item.expiresAt);
              const now = new Date();
              const remainingMs = expiresAt - now;
              const remainingMin = Math.max(0, Math.floor(remainingMs / 60000));
              const remainingSec = Math.max(0, Math.floor((remainingMs % 60000) / 1000));

              return (
                <List.Item
                  style={{
                    padding: '16px',
                    marginBottom: '12px',
                    background: '#fafafa',
                    borderRadius: '8px',
                    border: '1px solid #f0f0f0'
                  }}
                >
                  <div style={{ width: '100%' }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: '8px'
                    }}>
                      <div>
                        <Text strong style={{ fontSize: '15px' }}>
                          {item.studentName}
                        </Text>
                        <Text type="secondary" style={{ marginLeft: '8px', fontSize: '12px' }}>
                          {item.username}
                        </Text>
                      </div>
                      <Tag color={item.requestType === 'ip_change' ? 'orange' :
                        (item.requestType === 'ip_and_device_conflict' ? 'purple' : 'red')}>
                        {item.requestType === 'ip_change' ? (
                          <><SwapOutlined /> IP变更</>
                        ) : item.requestType === 'ip_and_device_conflict' ? (
                          <><SwapOutlined /> IP+设备冲突</>
                        ) : (
                          <><LaptopOutlined /> 设备冲突</>
                        )}
                      </Tag>
                    </div>

                    {/* IP变更信息 - ip_change 或组合类型都显示 */}
                    {(item.requestType === 'ip_change' || item.requestType === 'ip_and_device_conflict') && (
                      <div style={{
                        background: '#fff7e6',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        marginBottom: '8px',
                        fontSize: '12px'
                      }}>
                        <div>原IP: <Text code>{item.oldIp || '未知'}</Text></div>
                        <div>新IP: <Text code>{item.newIp || '未知'}</Text></div>
                        {item.targetSeat && (
                          <div style={{ marginTop: 4, color: '#389e0d' }}>座位 → <Text strong>{item.targetSeat}</Text></div>
                        )}
                      </div>
                    )}

                    {/* 设备冲突信息 - device_conflict 或组合类型都显示 */}
                    {(item.requestType === 'device_conflict' || item.requestType === 'ip_and_device_conflict') && (
                      <div style={{
                        background: '#fff1f0',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        marginBottom: '8px',
                        fontSize: '12px',
                        color: '#cf1322'
                      }}>
                        该学生已在其他设备登录，同意将登出其他设备
                      </div>
                    )}

                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}>
                      <Text type="secondary" style={{ fontSize: '11px' }}>
                        剩余 {remainingMin}:{remainingSec.toString().padStart(2, '0')}
                      </Text>
                      <Space>
                        <Button
                          type="primary"
                          size="small"
                          onClick={() => handleApproveLoginRequest(item._id)}
                        >
                          同意
                        </Button>
                        <Button
                          danger
                          size="small"
                          onClick={() => handleRejectLoginRequest(item._id)}
                        >
                          拒绝
                        </Button>
                      </Space>
                    </div>
                  </div>
                </List.Item>
              );
            }}
          />
        )}
      </Drawer>
    </div>
  );
};

export default ClassroomManagement; 