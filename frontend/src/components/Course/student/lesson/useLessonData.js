import { useCallback, useEffect, useRef, useState } from 'react';
import { courseManagementAPI, classAPI, lessonAPI } from '../../../../services/api';
import { activityListSignature, newlyAddedActivities, visibleActivities } from './lessonHelpers';

// 老师上课时会陆续发布活动、开关 AI：定时和切回窗口时重新检查
const POLL_INTERVAL = 60 * 1000;
const MIN_RECHECK_GAP = 15 * 1000;

const currentUser = () => {
  try { return JSON.parse(localStorage.getItem('user')) || null; } catch (e) { return null; }
};

/**
 * 课时数据：课时内容、学生能看到的活动、各活动完成情况、班级是否允许使用 AI。
 * onNewActivities(list)：老师新发布了活动时调用。
 */
export default function useLessonData(lessonId, { onNewActivities } = {}) {
  const [lesson, setLesson] = useState(null);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState({});
  const [allowAiUsage, setAllowAiUsage] = useState(false);
  const activitiesRef = useRef([]);
  const signatureRef = useRef('');
  const lastCheckRef = useRef(0);
  const onNewRef = useRef(onNewActivities);
  onNewRef.current = onNewActivities;

  const refreshProgress = useCallback(async () => {
    if (!lessonId) return;
    try {
      const response = await lessonAPI.getMyProgress(lessonId);
      if (response.success) setProgress(response.data.progress || {});
    } catch (error) {
      console.error('获取课时完成情况失败:', error);
    }
  }, [lessonId]);

  const refreshAiPermission = useCallback(async () => {
    const user = currentUser();
    if (!user?.id) return;
    try {
      const settings = await classAPI.getUserClassSettings(user.id);
      setAllowAiUsage(!!settings?.allowAiUsage);
    } catch (error) {
      console.error('获取班级设置失败:', error);
    }
  }, []);

  const applyLesson = useCallback((data, { notify }) => {
    const list = visibleActivities(data.activities || []);
    const signature = activityListSignature(list);
    if (notify && signature === signatureRef.current) return;
    const added = notify ? newlyAddedActivities(activitiesRef.current, list) : [];
    signatureRef.current = signature;
    activitiesRef.current = list;
    setLesson(data);
    setActivities(list);
    if (added.length) onNewRef.current?.(added);
  }, []);

  // 首次加载
  useEffect(() => {
    if (!lessonId) return undefined;
    let cancelled = false;
    setLoading(true);
    setLesson(null);
    setActivities([]);
    signatureRef.current = '';
    activitiesRef.current = [];
    lastCheckRef.current = Date.now();
    courseManagementAPI.getLesson(null, null, lessonId)
      .then(result => {
        if (cancelled) return;
        if (result.success) applyLesson(result.data, { notify: false });
      })
      .catch(error => console.error('获取课时详情失败:', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    refreshProgress();
    refreshAiPermission();
    return () => { cancelled = true; };
  }, [lessonId, applyLesson, refreshProgress, refreshAiPermission]);

  // 上课过程中重新检查：新发布的活动、AI 开关、完成情况（老师批改后的分数）
  const recheck = useCallback(async () => {
    if (!lessonId || Date.now() - lastCheckRef.current < MIN_RECHECK_GAP) return;
    lastCheckRef.current = Date.now();
    try {
      const result = await courseManagementAPI.getLesson(null, null, lessonId);
      if (result.success) applyLesson(result.data, { notify: true });
    } catch (error) {
      // 网络临时不通时下次再试，不打扰学生
    }
    refreshProgress();
    refreshAiPermission();
  }, [lessonId, applyLesson, refreshProgress, refreshAiPermission]);

  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) recheck(); }, POLL_INTERVAL);
    const onVisible = () => { if (!document.hidden) recheck(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [recheck]);

  return { lesson, activities, loading, progress, refreshProgress, allowAiUsage };
}
