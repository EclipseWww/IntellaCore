import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Alert, message, Select, Space, Typography, Switch, Button, Cascader, Tag, Tooltip, Drawer, Badge, List, Empty, Modal } from 'antd';
import { classAPI, courseManagementAPI, lessonAPI, loginRequestAPI } from '../../services/api';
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
import { HandIcon } from '../Course/student/lesson/HelpButton';
import { RocketOutlined, EyeOutlined, EyeInvisibleOutlined, UserSwitchOutlined, SwapOutlined, LaptopOutlined, LinkOutlined } from '@ant-design/icons';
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

  // 当前课时各活动的完成情况（所有活动类型统一）：{ studentId: { activityId: { state, done, score, text, detail } } }
  const [lessonProgress, setLessonProgress] = useState({});
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [showAssignmentWindow, setShowAssignmentWindow] = useState(false);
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

  // 处理显示作业浮窗
  const handleToggleAssignmentWindow = () => {
    setShowAssignmentWindow(!showAssignmentWindow);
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

  return (
    <div style={{ margin: '16px 0' }}>
      {/* 顶部操作栏 */}
      <div className="classroom-toolbar" style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '12px',
        marginBottom: '16px',
        background: '#f5f5f5',
        padding: '12px',
        borderRadius: '8px',
        alignItems: 'center'
      }}>
        {/* 班级选择 */}
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Text strong style={{ marginRight: '8px', whiteSpace: 'nowrap' }}>班级：</Text>
          <Select
            style={{ width: 160 }}
            value={selectedClass}
            onChange={handleClassChange}
            placeholder="请选择班级"
            size="middle"
            popupMatchSelectWidth={false}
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
        </div>

        {/* 课程选择 */}
        {/* 基准宽 260、最多 420：右侧多出按钮（如登录请求）时先收窄选择框，不换行 */}
        <div style={{ display: 'flex', alignItems: 'center', flex: '1 1 260px', maxWidth: 420, minWidth: 0 }}>
          <Text strong style={{ marginRight: '8px', whiteSpace: 'nowrap' }}>课程：</Text>
          <Cascader
            style={{ flex: 1, minWidth: 0 }}
            displayRender={(labels, selected = []) => {
              const names = selected.map(opt => opt?.lesson?.title || (typeof opt?.label === 'string' ? opt.label : '')).filter(Boolean);
              if (names.length < 2) return names[0] || labels.join(' / ');
              // 课程/单元放在前面先省略，课时名不省略
              const last = names[names.length - 1];
              const lessonStatus = selected[selected.length - 1]?.lesson?.status || (selected.length === 3 ? currentLessonStatus : null);
              return (
                <span title={names.join(' / ')} style={{ display: 'flex', alignItems: 'center', minWidth: 0 }}>
                  <span style={{ flex: '0 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', color: '#8c8c8c' }}>{names.slice(0, -1).join(' / ')}</span>
                  <span style={{ flex: 'none', whiteSpace: 'pre' }}> / {last}</span>
                  {lessonStatus === 'draft' && <Tag color="orange" style={{ flex: 'none', marginLeft: 6, marginInlineEnd: 0 }}>草稿</Tag>}
                  {lessonStatus === 'archived' && <Tag style={{ flex: 'none', marginLeft: 6, marginInlineEnd: 0 }}>已归档</Tag>}
                </span>
              );
            }}
            options={options}
            value={selectedKeys}
            onChange={handleCascaderChange}
            placeholder="请选择课程/单元/课时"
            changeOnSelect={false}
            expandTrigger="click"
            size="middle"
            dropdownMenuColumnStyle={{
              minWidth: 180,
              maxHeight: 600
            }}
            popupClassName="classroom-course-cascader-popup"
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
        </div>

        {/* 班级设置开关 */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Tooltip title={!settings.currentLesson ? "请先选择课程" : "学生登录后自动跳转到课程页面"}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Switch
                size="default"
                checkedChildren="自动跳转"
                unCheckedChildren="手动跳转"
                checked={settings.autoRedirectToLesson}
                onChange={(checked) => updateClassSettings('autoRedirectToLesson', checked)}
                disabled={!settings.currentLesson}
              />
            </div>
          </Tooltip>

          <Tooltip title="允许学生从不同IP地址登录">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Switch
                size="default"
                checkedChildren="允许换IP"
                unCheckedChildren="禁止换IP"
                checked={settings.allowIpChange}
                onChange={(checked) => updateClassSettings('allowIpChange', checked)}
              />
            </div>
          </Tooltip>

          <Tooltip title="允许学生使用AI辅助功能">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Switch
                size="default"
                checkedChildren="允许AI"
                unCheckedChildren="禁止AI"
                checked={settings.allowAiUsage}
                onChange={(checked) => updateClassSettings('allowAiUsage', checked)}
              />
            </div>
          </Tooltip>

          <Tooltip title="学生在课时页举手求助，可派给附近已完成的同学">
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Switch
                size="default"
                checkedChildren="允许举手"
                unCheckedChildren="禁止举手"
                checked={!!help.data?.settings?.enabled}
                disabled={!help.data}
                onChange={help.setEnabled}
              />
            </div>
          </Tooltip>
        </div>

        {/* 分隔：自动推到右侧 */}
        <div style={{ flex: '1 1 auto' }} />

        {/* 操作按钮 */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <ClassroomTools
            classId={selectedClass}
            hasOnlineStudents={hasOnlineStudents}
            onSimulate={openStudentSimulation}
            onPick={openRandomPick}
            onGroup={() => setRandomGroupOpen(true)}
          />
          {(help.data?.settings?.enabled || help.data?.active?.length > 0) && (
            <Badge count={help.data?.active?.length || 0} offset={[-5, 5]}>
              <Button
                type="default"
                icon={<span className="anticon"><HandIcon size={15} /></span>}
                onClick={() => { setHelpDrawerTab('active'); setHelpDrawerVisible(true); }}
                size="middle"
              >
                举手
              </Button>
            </Badge>
          )}
          {help.data?.examSession && (() => {
            const links = help.data.examSession.links || [];
            const matched = links.filter(l => l.student).length;
            const unmatched = links.length - matched;
            return (
              <Badge count={unmatched} offset={[-5, 5]}>
                <Tooltip title={`考试系统账号关联：已关联 ${matched}/${links.length} 人`}>
                  <Button
                    type="default"
                    icon={<LinkOutlined />}
                    onClick={() => { setHelpDrawerTab('exam'); setHelpDrawerVisible(true); }}
                    size="middle"
                  >
                    考试关联 {matched}/{links.length}
                  </Button>
                </Tooltip>
              </Badge>
            );
          })()}
          {loginRequests.length > 0 && (
            <Tooltip title="登录请求">
              <Badge count={loginRequests.length} offset={[-5, 5]}>
                <Button
                  type="default"
                  icon={<UserSwitchOutlined />}
                  onClick={() => setLoginRequestDrawerVisible(true)}
                  size="middle"
                  aria-label="登录请求"
                />
              </Badge>
            </Tooltip>
          )}
          <Button
            type={settings.isInClass ? "danger" : "primary"}
            onClick={async () => {
              const newStatus = !settings.isInClass;
              const res = await updateClassSettings('isInClass', newStatus);
              // 上课时课表可能自动切换了课时，刷新显示
              if (newStatus) fetchClassSettings();
              else if (res?.endedSessionId) notifyClassEnded(res.endedSessionId);
            }}
          >
            {settings.isInClass ? '下课' : '上课'}
          </Button>
          <Button
            type="primary"
            onClick={handleToggleAssignmentWindow}
            icon={showAssignmentWindow ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          >
            {showAssignmentWindow ? '隐藏作业' : '显示作业'}
          </Button>
        </div>
      </div>

      {selectedKeys?.length === 3 && currentLessonStatus && currentLessonStatus !== 'published' && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={currentLessonStatus === 'archived'
            ? '当前所选课时处于“已归档”状态，学生在课程目录中看不到本课时，也无法参加本课时的测验。'
            : '当前所选课时仍为“草稿”状态，学生在课程目录中看不到本课时，也无法参加本课时的测验。'}
          action={
            <Button
              size="small"
              type="primary"
              loading={publishingLesson}
              onClick={handlePublishCurrentLesson}
            >
              立即发布课时
            </Button>
          }
        />
      )}

      {/* 活动发布状态区域 */}
      {loadingActivities ? (
        <div style={{
          padding: '12px',
          background: 'var(--lg-f0f7ff, #f0f7ff)',
          borderRadius: '8px',
          border: '1px solid #d6e8ff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '16px',
          height: '60px'
        }}>
          <Text type="secondary">活动加载中...</Text>
        </div>
      ) : activities.length > 0 ? (
        <div className="classroom-activities" style={{
          padding: '12px',
          background: 'var(--lg-f0f7ff, #f0f7ff)',
          borderRadius: '8px',
          border: '1px solid #d6e8ff',
          marginBottom: '16px'
        }}>
          <div style={{ marginBottom: '12px' }}>
            <Text strong>活动发布状态</Text>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            {activities.map(activity => (
              <div key={activity._id} className="classroom-activity-item" style={{
                display: 'flex',
                alignItems: 'center',
                padding: '8px 16px',
                background: '#fff',
                borderRadius: '4px',
                border: '1px solid #e8e8e8'
              }}>
                <Text strong style={{ marginRight: '12px', minWidth: '80px' }}>{activity.title}</Text>

                {/* 只有发布状态控制，对于所有活动都适用 */}
                {/* 只有发布状态控制，对于所有活动都适用 */}
                <div style={{ display: 'flex', alignItems: 'center', marginRight: '16px' }}>
                  <Switch
                    size="default"
                    checkedChildren="已发布"
                    unCheckedChildren="未发布"
                    checked={activity.isPublished}
                    onChange={(checked) => handleActivityPublishChange(activity, checked)}
                  />
                </div>

                {/* Python活动额外的控制：隐藏/显示测试用例 */}
                {activity.type === 'python' && (
                  <div style={{ display: 'flex', alignItems: 'center', marginRight: '16px' }}>
                    <Text type="secondary" style={{ marginRight: '8px', fontSize: '12px' }}>测试点:</Text>
                    <Switch
                      size="small"
                      checkedChildren="显示"
                      unCheckedChildren="隐藏"
                      // 如果所有测试用例都是隐藏的，或者大部分是隐藏的，则显示为隐藏状态
                      // 这里我们检查第一个测试用例的状态作为代表，或者如果没有测试用例默认为显示
                      checked={!activity.pythonSettings?.testCases?.some(tc => tc.isHidden)}
                      onChange={(checked) => handlePythonTestCaseVisibility(activity, checked)}
                    />
                  </div>
                )}

                {/* Quiz活动额外的控制：测验发布状态 (Draft vs Published) */}
                {activity.type === 'quiz' && activity.quizSettings?.quiz && (
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <Text type="secondary" style={{ marginRight: '8px', fontSize: '12px' }}>测验状态:</Text>
                    <Switch
                      size="small"
                      checkedChildren="已发布"
                      unCheckedChildren="草稿"
                      // 只有当 quiz 对象存在且状态为 PUBLISHED 时才为 true
                      checked={activity.quizSettings.quiz.status === 'PUBLISHED'}
                      onChange={(checked) => handleQuizPublishStatus(activity, checked)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{
          padding: '12px',
          background: 'var(--lg-f0f7ff, #f0f7ff)',
          borderRadius: '8px',
          border: '1px solid #d6e8ff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '16px',
          height: '60px'
        }}>
          <Text type="secondary">请选择课时查看活动</Text>
        </div>
      )}

      {/* 座位图 */}
      <SeatingChart
        students={students.map(student => {
          // 本课时需要学生完成的活动，以及该学生已完成的数量（所有活动类型统一由完成情况接口提供）
          const trackedActivities = activities.filter(isTrackedActivity);
          const studentProgress = lessonProgress[student._id] || {};
          const actualSubmittedCount = trackedActivities.filter(activity => studentProgress[activity._id]?.done).length;
          const totalActivities = trackedActivities.length;

          return {
            ...student,
            submissionStats: {
              submitted: actualSubmittedCount,
              total: totalActivities
            }
          };
        })}
        onUpdateSeat={(updatedStudents) => {
          setStudents(updatedStudents);
        }}
        stats={students.length > 0 ? {
          total: students.length,
          online: students.filter(s => s.isOnlineToday).length,
          absent: students.filter(s => !s.isOnlineToday).length,
          withSeat: students.filter(s => s.hasSeat).length,
          withoutSeat: students.filter(s => !s.hasSeat).length
        } : null}
        classId={selectedClass}
        helpBySeat={helpBySeat(help.data)}
        highlightStudentId={pickHighlightId}
        groupBySeat={groupBySeat}
        extraActions={(
          <Tooltip title={gameOpen
            ? `已提前开放，${inTz(settings.gameOpenUntil).format('HH:mm')} 自动关闭。点击立即关闭`
            : (settings.isInClass ? '不必等学生登录满 35 分钟，现在就让本班可以进入游戏中心（到下课自动关闭）' : '上课后才能提前开放')}>
            <Button size="small" block icon={<RocketOutlined />} type={gameOpen ? 'primary' : 'default'} ghost={gameOpen}
              disabled={!settings.isInClass && !gameOpen} onClick={toggleGameOpen}>
              {gameOpen ? '游戏已开放（点击关闭）' : '提前开放游戏'}
            </Button>
          </Tooltip>
        )}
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
        loading={loadingSubmissions}
        refreshing={refreshingSubmissions}
        onRefresh={handleManualRefreshSubmissions}
        updatedAt={submissionsUpdatedAt}
        currentLesson={settings.currentLesson}
        students={students}
        activities={activities}
        lessonProgress={lessonProgress}
        lessonId={selectedKeys && selectedKeys.length === 3 ? selectedKeys[2] : null}
        classId={selectedClass}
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