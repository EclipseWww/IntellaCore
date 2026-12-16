import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ConfigProvider,
  Form,
  Input,
  Button,
  message,
  Space,
  Modal,
  Select,
  Row,
  Col,
  Tag,
  Empty,
  Alert,
  Tooltip,
  Dropdown,
  Breadcrumb,
  Drawer,
  Tabs,
  Badge
} from 'antd';
import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  PlusOutlined,
  DownloadOutlined,
  DownOutlined,
  VideoCameraOutlined,
  SaveOutlined,
  StopOutlined,
  EditOutlined,
  PictureOutlined,
  MoreOutlined,
  CopyOutlined
} from '@ant-design/icons';
import { arrayMove } from '@dnd-kit/sortable';
import ExcelGradingSettings from './components/ExcelGradingSettings';
import OfficeGradingSettings from './components/OfficeGradingSettings';
import { courseManagementAPI, API_BASE_URL, typingAPI, quizAPI, lessonAPI, mediaAPI } from '../../services/api';
import { ACTIVITY_TYPES, LEGACY_ACTIVITY_TYPES, buildActivityFromForm, activityToFormValues, requiresFileSubmission, isReadingLike, SELF_INSTRUCTION_TYPES, getActivityDisplayColor, getActivityShortLabel, getActivityTypeLabel } from '../../utils/activityTypes';
import ActivityList, { addActivityMenu } from './components/lessonEdit/ActivityList';
import LessonInfoModal from './components/lessonEdit/LessonInfoModal';
import ActivityTypeSettings from './components/lessonEdit/ActivityTypeSettings';
import PracticeSubmissionSettings from './components/lessonEdit/PracticeSubmissionSettings';
import ActivityResourcesCard from './components/lessonEdit/ActivityResourcesCard';
import PublicMediaPanel from './components/lessonEdit/PublicMediaPanel';
import ImageResizeModal from './components/lessonEdit/ImageResizeModal';
import { activityKey, typeChangeWarning, newActivityDraft, duplicateActivity } from './components/lessonEdit/lessonEditHelpers';
import MarkdownEditor from '../../components/shared/MarkdownEditor';
import teacherTheme from '../../theme/teacherTheme';
import { useAntdTheme } from '../../theme/skin';
import { decodeHtmlBytes, showHtmlInWindow } from '../../utils/htmlResource';
import { buildLessonDesignHtml, printLessonDesign } from './components/lessonEdit/lessonDesignPdf';
import './LessonEdit.css';

// 活动说明在学生端的显示位置
const instructionPlacement = (type) => {
  if (type === 'html' || type === 'python') return '显示在学生编辑器右侧下方的“练习提示”中，支持Markdown格式';
  if (SELF_INSTRUCTION_TYPES.has(type)) return '显示在学生作答区域的说明中，支持Markdown格式';
  return '显示在活动上方，支持Markdown格式';
};

const EXPORT_MODES = [
  { key: 'full', label: '完整包（含媒体）' },
  { key: 'content', label: '内容包（不含媒体）' },
  { key: 'media', label: '媒体包（单独迁移）' },
  { type: 'divider' },
  { key: 'pdf', label: '教学设计（PDF）' }
];

const normalizeOfficeRuleScores = (rules = []) => {
  const uniformTen = rules.length > 0 && rules.every(rule => Number(rule.score ?? 1) === 10);
  return rules.map(rule => ({ ...rule, score: uniformTen ? 1 : Number(rule.score ?? 1) }));
};

const copyText = (text, successMsg) => {
  const textArea = document.createElement('textarea');
  textArea.value = text;
  document.body.appendChild(textArea);
  textArea.select();
  try {
    if (document.execCommand('copy')) message.success(successMsg);
    else message.error('复制失败');
  } catch (err) {
    message.error('复制失败');
  }
  document.body.removeChild(textArea);
};

// 活动类型下拉框：改类型会清除原类型已保存的设置时先确认
const TypeSelect = ({ value, onChange, savedActivity }) => {
  const handleChange = (next) => {
    const warning = typeChangeWarning(savedActivity, value, next);
    if (!warning) {
      onChange(next);
      return;
    }
    Modal.confirm({
      title: '确定要改活动类型吗？',
      content: warning,
      okText: '改类型',
      cancelText: '取消',
      onOk: () => onChange(next)
    });
  };
  return (
    <Select value={value} onChange={handleChange} placeholder="请选择活动类型" optionLabelProp="label">
      {/* 选项来自 utils/activityTypes.js：常用类型在前 */}
      {[...ACTIVITY_TYPES.filter(t => t.common), ...ACTIVITY_TYPES.filter(t => !t.common)].map(type => (
        <Select.Option key={type.value} value={type.value} label={type.label}>
          <Tooltip title={type.description} placement="right">
            <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
              <Tag color={type.color}>{type.label}</Tag>
              <span>{type.summary}</span>
            </div>
          </Tooltip>
        </Select.Option>
      ))}
      {/* 旧类型不能新建，只在当前活动就是该类型时显示，可改成其他类型 */}
      {LEGACY_ACTIVITY_TYPES.filter(type => type.value === savedActivity?.type).map(type => (
        <Select.Option key={type.value} value={type.value} label={type.label}>
          <Tag color={type.color}>{type.label}</Tag>
          <span>已停用，学生端按阅读显示</span>
        </Select.Option>
      ))}
    </Select>
  );
};

const LessonEdit = () => {
  const { courseId, unitId, lessonId } = useParams();
  const navigate = useNavigate();
  const [lessonForm] = Form.useForm();
  const [activityForm] = Form.useForm();
  const antdTheme = useAntdTheme(teacherTheme); // 教师端主题，有配色时主色跟着配色走
  const [lesson, setLesson] = useState(null);
  const [course, setCourse] = useState(null);
  const [unit, setUnit] = useState(null);
  const [activities, setActivities] = useState([]);
  const storageKey = `selectedActivityIndex-${lessonId}`;
  const [selectedActivityIndex, setSelectedActivityIndex] = useState(() => parseInt(localStorage.getItem(storageKey), 10) || 0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  // 加 1 时用已保存的数据重新填写活动表单（保存、删除后）
  const [formResetToken, setFormResetToken] = useState(0);
  const [lessonInfoOpen, setLessonInfoOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [typingTexts, setTypingTexts] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [spreadsheets, setSpreadsheets] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [missingMedia, setMissingMedia] = useState([]);
  const [publicMedias, setPublicMedias] = useState([]);
  const [loadingMedias, setLoadingMedias] = useState(false);
  const [quizDetails, setQuizDetails] = useState(null);
  const [loadingQuizDetails, setLoadingQuizDetails] = useState(false);
  const [regeneratingPptRules, setRegeneratingPptRules] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // 图片调整（媒体库上传图片）
  const [imageResizeModalVisible, setImageResizeModalVisible] = useState(false);
  const [imageToResize, setImageToResize] = useState(null);
  const [previewImage, setPreviewImage] = useState('');
  const [imageScale, setImageScale] = useState(100);
  const [imageWidth, setImageWidth] = useState(0);
  const [imageHeight, setImageHeight] = useState(0);
  const [originalImageSize, setOriginalImageSize] = useState({ width: 0, height: 0 });
  const canvasRef = useRef(null);

  // 课时内容版本：多位老师共同维护课程时，保存时带上，避免覆盖别人刚保存的修改
  const lessonVersionRef = useRef(undefined);
  // 异步流程（保存后接着切换活动等）中读取最新的值
  const activitiesRef = useRef(activities);
  activitiesRef.current = activities;
  const selectedIndexRef = useRef(selectedActivityIndex);
  selectedIndexRef.current = selectedActivityIndex;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const savingRef = useRef(false);
  const draftSeq = useRef(0);

  const currentActivity = activities[selectedActivityIndex];
  const currentKey = activityKey(currentActivity);
  const isDraft = !!currentActivity?._draft;
  const unsaved = dirty || isDraft;
  const watchedTitle = Form.useWatch('title', activityForm);
  const watchedType = Form.useWatch('type', activityForm);
  // 活动内容和活动设置分两个标签页：内容编辑框可以很高，设置不会堆在编辑框下面把页面拉长
  const [editorTab, setEditorTab] = useState('content');
  const [tabErrors, setTabErrors] = useState({});

  const selectIndex = (index) => {
    selectedIndexRef.current = index;
    setSelectedActivityIndex(index);
    localStorage.setItem(storageKey, String(index));
  };

  const markDirty = () => {
    if (dirtyRef.current) return;
    dirtyRef.current = true;
    setDirty(true);
  };

  const clearDirty = () => {
    dirtyRef.current = false;
    setDirty(false);
  };

  const hasUnsaved = () => dirtyRef.current || !!activitiesRef.current[selectedIndexRef.current]?._draft;

  useEffect(() => {
    let active = true;
    lessonAPI.mediaStatus(lessonId).then(result => { if (active) setMissingMedia(result.missing); }).catch(console.error);
    return () => { active = false; };
  }, [lessonId]);

  useEffect(() => {
    fetchLessonDetails();
    loadTypingTexts();
    loadQuizzes();
    loadSpreadsheets();
  }, [courseId, unitId, lessonId]);

  useEffect(() => {
    if (mediaOpen) loadPublicMedias();
  }, [mediaOpen]);

  // 切换活动、保存或删除后，用已保存的数据填写活动表单。
  // 只看当前活动是哪一个，不看活动列表本身：上传资源、改批阅得分点等更新列表时不会冲掉正在编辑的内容。
  useEffect(() => {
    const activity = activitiesRef.current[selectedIndexRef.current];
    activityForm.resetFields();
    clearDirty();
    if (!activity) {
      setQuizDetails(null);
      return undefined;
    }
    const formValues = activityToFormValues(activity);
    activityForm.setFieldsValue(formValues);
    // 阅读、练习先看内容；其他类型主要是设置，先看设置
    setEditorTab(isReadingLike(activity.type) ? 'content' : 'settings');
    setTabErrors({});
    if (activity.type === 'quiz' && formValues.quizSettings?.quiz) handleQuizChange(formValues.quizSettings.quiz);
    else setQuizDetails(null);
    if (!activity._draft) return undefined;
    // 新建的活动：光标放到标题里，方便直接改名
    const timer = setTimeout(() => {
      const input = document.getElementById('activity_title');
      input?.focus();
      input?.select();
    }, 50);
    return () => clearTimeout(timer);
  }, [currentKey, formResetToken]);

  // 有未保存的修改时，关闭或刷新页面前提醒
  useEffect(() => {
    if (!unsaved) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  // Ctrl+S（Mac 上 ⌘+S）保存
  const saveAllRef = useRef(null);
  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveAllRef.current?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /** 载入课时。selectIndex 指定要选中的活动，否则尽量保持选中原来的活动。返回新的活动列表 */
  const fetchLessonDetails = async ({ selectIndex: wanted } = {}) => {
    try {
      const response = await courseManagementAPI.getLesson(courseId, unitId, lessonId);
      if (!response.success) {
        message.error('获取课时详情失败');
        return null;
      }
      const lessonData = response.data;
      setLesson(lessonData);
      lessonVersionRef.current = lessonData.contentVersion;
      setCourse(lessonData.course);
      setUnit(lessonData.unit);

      const list = (lessonData.activities || []).map(activity => {
        const normalized = { ...activity };
        for (const key of ['pptGradingSettings', 'excelGradingSettings']) {
          if (activity[key]) normalized[key] = { ...activity[key], rules: normalizeOfficeRuleScores(activity[key].rules || []) };
        }
        return normalized;
      });

      let index = wanted;
      if (index === undefined) {
        const currentId = activitiesRef.current[selectedIndexRef.current]?._id;
        const found = currentId ? list.findIndex(a => a._id === currentId) : -1;
        index = found !== -1 ? found : selectedIndexRef.current;
      }
      index = Math.max(0, Math.min(index, list.length - 1));
      activitiesRef.current = list;
      setActivities(list);
      selectIndex(index);

      lessonForm.setFieldsValue({
        title: lessonData.title,
        description: lessonData.description,
        objectives: lessonData.objectives || []
      });
      return list;
    } catch (error) {
      console.error('获取课时详情失败:', error);
      message.error('获取课时详情失败');
      return null;
    }
  };

  // 保存课时（所有修改课时内容的地方都通过这里）
  const saveLesson = async (data) => {
    try {
      const saved = await courseManagementAPI.updateLesson(courseId, unitId, lessonId, {
        ...data,
        contentVersion: lessonVersionRef.current
      });
      if (saved && saved.contentVersion !== undefined) lessonVersionRef.current = saved.contentVersion;
      return saved;
    } catch (error) {
      if (error.response?.status === 409 && error.response.data?.code === 'LESSON_CHANGED') {
        error.lessonConflict = true;
        Modal.confirm({
          title: '这个课时刚被其他老师修改过',
          content: `${error.response.data.message}。刷新后会载入最新内容，你这次没有保存成功的修改需要重新操作。`,
          okText: '刷新',
          cancelText: '暂不刷新',
          onOk: async () => {
            await fetchLessonDetails();
            setFormResetToken(token => token + 1);
          }
        });
      }
      throw error;
    }
  };

  /** 只保存活动列表（排序、删除、复制），课时信息用已保存的 */
  const saveActivityList = (list) => saveLesson({
    title: lesson?.title,
    description: lesson?.description,
    objectives: lesson?.objectives || [],
    activities: list
  });

  /** 保存：课时信息和当前活动一起保存。成功时返回新的活动列表，失败返回 false */
  const saveAll = async () => {
    if (savingRef.current) return false;
    let info;
    try {
      info = await lessonForm.validateFields();
    } catch (error) {
      setLessonInfoOpen(true);
      message.error('请填写课时标题');
      return false;
    }
    const list = activitiesRef.current;
    const index = selectedIndexRef.current;
    const current = list[index];
    let next = list;
    if (current && hasUnsaved()) {
      let values;
      try {
        values = await activityForm.validateFields();
      } catch (error) {
        const errors = (error.errorFields || []).flatMap(field => field.errors);
        message.error(errors.length ? `请先完善：${[...new Set(errors)].join('、')}` : '请检查必填项');
        // 切到有错误的标签页（标题、类型在标签页上方）
        const fieldTab = name => (name[0] === 'content' ? 'content' : ['title', 'type'].includes(name[0]) ? null : 'settings');
        const errorTabs = {};
        (error.errorFields || []).forEach(field => { const tab = fieldTab(field.name); if (tab) errorTabs[tab] = true; });
        setTabErrors(errorTabs);
        const first = error.errorFields?.[0];
        if (first) {
          const tab = fieldTab(first.name);
          if (tab) setEditorTab(tab);
          setTimeout(() => activityForm.scrollToField(first.name, { block: 'center' }), 50);
        }
        return false;
      }
      // 各类型只保存自己用到的设置，说明统一保存在 content（见 utils/activityTypes.js）
      next = list.map((activity, i) => (i === index ? buildActivityFromForm(values, activity) : activity));
    }

    savingRef.current = true;
    setSaving(true);
    try {
      await saveLesson({ ...info, activities: next });
      clearDirty();
      setTabErrors({});
      const fresh = await fetchLessonDetails({ selectIndex: index });
      setFormResetToken(token => token + 1);
      message.success('已保存');
      return fresh || false;
    } catch (error) {
      if (!error.lessonConflict) {
        console.error('保存失败:', error);
        message.error('保存失败：' + (error.response?.data?.message || error.message));
      }
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  saveAllRef.current = saveAll;

  /** 有未保存的修改时问老师：保存 / 不保存 / 取消 */
  const askUnsaved = () => new Promise(resolve => {
    const modal = Modal.confirm({
      title: '当前活动有未保存的修改',
      content: '要先保存吗？选择“不保存”，这些修改会丢失。',
      okText: '保存',
      cancelText: '取消',
      onOk: () => resolve('save'),
      onCancel: () => resolve('cancel'),
      footer: (_, { OkBtn, CancelBtn }) => (
        <>
          <Button danger onClick={() => { modal.destroy(); resolve('discard'); }}>不保存</Button>
          <CancelBtn />
          <OkBtn />
        </>
      )
    });
  });

  /** 放弃修改：新建的活动直接去掉。返回新的活动列表 */
  const discardChanges = () => {
    const list = activitiesRef.current;
    const index = selectedIndexRef.current;
    clearDirty();
    if (!list[index]?._draft) {
      setFormResetToken(token => token + 1);
      return list;
    }
    const next = list.filter((_, i) => i !== index);
    activitiesRef.current = next;
    setActivities(next);
    selectIndex(Math.max(0, index - 1));
    return next;
  };

  /** 先处理未保存的修改再执行 action(最新的活动列表) */
  const runGuarded = async (action) => {
    if (!hasUnsaved()) return action(activitiesRef.current);
    const choice = await askUnsaved();
    if (choice === 'cancel') return undefined;
    if (choice === 'save') {
      const fresh = await saveAll();
      return fresh ? action(fresh) : undefined;
    }
    return action(discardChanges());
  };

  const handleActivitySelect = (index) => {
    if (index === selectedIndexRef.current) return;
    const key = activityKey(activitiesRef.current[index]);
    runGuarded(list => {
      const target = list.findIndex(a => activityKey(a) === key);
      if (target !== -1) selectIndex(target);
    });
  };

  // 添加活动：先选类型，插在当前活动后面；保存后才写入课时
  const handleAddActivity = (type) => {
    runGuarded(list => {
      const draft = newActivityDraft(type, `draft-${++draftSeq.current}`);
      const at = list.length ? Math.min(selectedIndexRef.current + 1, list.length) : 0;
      const next = [...list.slice(0, at), draft, ...list.slice(at)];
      activitiesRef.current = next;
      setActivities(next);
      selectIndex(at);
    });
  };

  const handleDuplicateActivity = () => {
    runGuarded(async list => {
      const index = selectedIndexRef.current;
      const source = list[index];
      if (!source || source._draft) return;
      const { _key, ...copy } = duplicateActivity(source);
      const next = [...list.slice(0, index + 1), copy, ...list.slice(index + 1)];
      try {
        await saveActivityList(next);
        await fetchLessonDetails({ selectIndex: index + 1 });
        const notCopied = source.pptGradingSettings || source.excelGradingSettings || source.type === 'html';
        message.success(notCopied ? '已复制活动（自动批阅文件、网页公共素材不会复制，需要重新上传）' : '已复制活动');
      } catch (error) {
        if (!error.lessonConflict) message.error('复制活动失败');
      }
    });
  };

  const handleDeleteActivity = () => {
    const index = selectedIndexRef.current;
    const activity = activitiesRef.current[index];
    if (!activity) return;
    if (activity._draft) {
      discardChanges();
      return;
    }
    const hasResources = activity.resources && activity.resources.length > 0;
    Modal.confirm({
      title: `删除活动“${activity.title}”？`,
      content: hasResources
        ? `该活动包含 ${activity.resources.length} 个学习资源，会一起删除。删除后不能恢复。`
        : '删除后不能恢复。',
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        try {
          const newActivities = activitiesRef.current.filter((_, i) => i !== index);
          // 先保存课时（删除活动）。保存失败（如其他老师刚修改过这个课时）时不删除任何文件
          await saveActivityList(newActivities);

          // 保存成功后再删除该活动的资源文件；其他活动仍在使用的文件保留
          if (hasResources) {
            const fileOf = r => String(r?.path || '').split('/').pop();
            const stillUsed = new Set(newActivities.flatMap(a => (a.resources || []).map(fileOf)));
            for (const resource of activity.resources) {
              const filename = fileOf(resource);
              if (!filename || stillUsed.has(filename)) continue;
              try {
                await courseManagementAPI.deleteResource(courseId, unitId, lessonId, filename);
              } catch (error) {
                console.error(`删除资源失败: ${filename}`, error);
              }
            }
          }
          clearDirty();
          await fetchLessonDetails({ selectIndex: Math.min(index, newActivities.length - 1) });
          setFormResetToken(token => token + 1);
          message.success('活动已删除');
        } catch (error) {
          if (error.lessonConflict) return;
          console.error('删除活动失败:', error);
          message.error('删除活动失败');
        }
      }
    });
  };

  // 调整顺序：拖动或上下箭头。正在编辑的内容不受影响
  const handleMoveActivity = async (from, to) => {
    const list = activitiesRef.current;
    if (from === to || to < 0 || to >= list.length || list.some(a => a._draft)) return;
    const selectedKey = activityKey(list[selectedIndexRef.current]);
    const next = arrayMove(list, from, to);
    activitiesRef.current = next;
    setActivities(next);
    selectIndex(next.findIndex(a => activityKey(a) === selectedKey));
    try {
      // 当前活动未保存的修改不在列表里，保存顺序不会带上它们，编辑框中的内容保留
      await saveActivityList(next);
    } catch (error) {
      if (error.lessonConflict) return;
      console.error('调整活动顺序失败:', error);
      message.error('调整活动顺序失败');
      fetchLessonDetails();
    }
  };

  const handleUpload = async (file) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('activityIndex', selectedIndexRef.current);
    try {
      const response = await courseManagementAPI.uploadActivityResource(courseId, unitId, lessonId, formData);
      message.success(`已上传“${file.name}”`);
      await fetchLessonDetails();
      return response;
    } catch (error) {
      message.error(error.response?.data?.message || '文件上传失败', 6);
      return false;
    }
  };

  const getCurrentActivity = () => activitiesRef.current[selectedIndexRef.current] || {};

  const updateCurrentPptSettings = settings => {
    const index = selectedIndexRef.current;
    setActivities(previous => previous.map((a, i) => (i === index ? { ...a, pptGradingSettings: settings } : a)));
  };

  const handlePptGradingUpload = async (file, fileRole) => {
    const activity = getCurrentActivity();
    if (!activity?._id) {
      message.warning('请先保存活动，再上传PPT批阅文件');
      return false;
    }
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileRole', fileRole);
    try {
      const response = await lessonAPI.uploadPptGradingFile(lessonId, activity._id, formData);
      if (response.success) {
        updateCurrentPptSettings(response.data);
        message.success(response.message || '上传成功');
      }
      return response;
    } catch (error) {
      message.error(error.response?.data?.message || '上传失败');
      return false;
    }
  };

  const handlePptRuleChange = (index, patch) => {
    const settings = getCurrentActivity().pptGradingSettings || {};
    const rules = [...(settings.rules || [])];
    rules[index] = { ...rules[index], ...patch };
    updateCurrentPptSettings({ ...settings, rules });
  };

  const handleSavePptGradingSettings = async () => {
    const activity = getCurrentActivity();
    if (!activity?._id) {
      message.warning('请先保存活动');
      return;
    }
    const settings = activity.pptGradingSettings || {};
    try {
      const response = await lessonAPI.updatePptGradingSettings(lessonId, activity._id, {
        enabled: settings.enabled !== false,
        rules: settings.rules || []
      });
      if (response.success) {
        updateCurrentPptSettings(response.data);
        message.success('PPT批阅配置已保存');
      }
    } catch (error) {
      message.error(error.response?.data?.message || '保存失败');
    }
  };

  const handleRegeneratePptRules = async () => {
    const activity = getCurrentActivity();
    if (!activity?._id) {
      message.warning('请先保存活动');
      return;
    }
    if (!activity.pptGradingSettings?.referenceFile?.path) {
      message.warning('请先上传参考答案PPT');
      return;
    }
    try {
      setRegeneratingPptRules(true);
      const response = await lessonAPI.regeneratePptGradingRules(lessonId, activity._id);
      if (response.success) {
        updateCurrentPptSettings(response.data);
        message.success('得分点已重新解析');
      }
    } catch (error) {
      message.error(error.response?.data?.message || '重新解析失败');
    } finally {
      setRegeneratingPptRules(false);
    }
  };

  const downloadBlob = (data, type, filename) => {
    const url = window.URL.createObjectURL(new Blob([data], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  const handleDownloadPptGradingFile = async fileRole => {
    const activity = getCurrentActivity();
    if (!activity?._id) {
      message.warning('请先保存活动');
      return;
    }
    const settings = activity.pptGradingSettings || {};
    const fileInfo = fileRole === 'original' ? settings.originalFile : settings.referenceFile;
    if (!fileInfo?.path) {
      message.warning(fileRole === 'original' ? '尚未上传原始PPT' : '尚未上传参考答案PPT');
      return;
    }
    try {
      const response = await lessonAPI.downloadPptGradingFile(lessonId, activity._id, fileRole);
      downloadBlob(
        response.data,
        response.headers['content-type'] || 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        fileInfo.originalName || fileInfo.filename || `${fileRole}.pptx`
      );
    } catch (error) {
      message.error(error.response?.data?.message || '下载失败');
    }
  };

  const updatePptRulesBatch = (indexes, patch) => {
    const settings = getCurrentActivity().pptGradingSettings || {};
    const indexSet = new Set(indexes);
    const rules = (settings.rules || []).map((rule, index) => (indexSet.has(index) ? { ...rule, ...patch } : rule));
    updateCurrentPptSettings({ ...settings, rules });
  };

  const getPptRuleTypeLabel = type => {
    if (type?.startsWith('animation')) return '动画';
    if (type?.startsWith('media')) return '音视频';
    if (type?.startsWith('transition')) return '切换';
    if (type?.startsWith('background')) return '背景';
    const labelMap = {
      criteriaGroup: '整步要求',
      textContent: '文字',
      textProperty: '文字格式',
      tableProperty: '表格',
      slideLayout: '版式',
      objectDeleted: '删除对象',
      objectOrder: '叠放顺序',
      objectProperty: '对象属性',
      showProperty: '放映',
      textShape: '文字',
      picture: '图片',
      hyperlink: '超链接',
      masterPicture: '母版',
      masterPictureSize: '母版尺寸',
      slideCount: '页数',
      showSettings: '放映'
    };
    return labelMap[type] || type;
  };

  const togglePptRuleGroup = (group, enabled) => {
    updatePptRulesBatch(group.items.map(item => item.index), { enabled });
  };

  const togglePptRuleTypeInGroup = (group, typeLabel) => {
    const typeItems = group.items.filter(item => getPptRuleTypeLabel(item.type) === typeLabel);
    const hasEnabled = typeItems.some(item => item.enabled !== false);
    updatePptRulesBatch(typeItems.map(item => item.index), { enabled: !hasEnabled });
  };

  const getPptRuleGroupKey = rule => {
    if (rule.slideNumber) return `slide-${rule.slideNumber}`;
    if (rule.type === 'masterPicture' || rule.type === 'masterPictureSize') return 'master';
    if (rule.type === 'showSettings' || rule.type === 'showProperty') return 'show';
    if (rule.type === 'slideCount') return 'global';
    return 'other';
  };

  const getPptRuleGroupTitle = (key, rules) => {
    if (key.startsWith('slide-')) return `第 ${rules[0]?.slideNumber} 张幻灯片`;
    if (key === 'master') return '幻灯片母版';
    if (key === 'show') return '放映设置';
    if (key === 'global') return '整体要求';
    return '其他要求';
  };

  const groupPptRules = (rules = []) => {
    const groupMap = new Map();
    rules.forEach((rule, index) => {
      const key = getPptRuleGroupKey(rule);
      if (!groupMap.has(key)) groupMap.set(key, []);
      groupMap.get(key).push({ ...rule, index, key: rule.id || `${key}-${index}` });
    });
    return Array.from(groupMap.entries()).map(([key, items]) => {
      const enabledItems = items.filter(item => item.enabled !== false);
      return {
        key,
        title: getPptRuleGroupTitle(key, items),
        items,
        enabledCount: enabledItems.length,
        totalCount: items.length,
        score: enabledItems.reduce((sum, item) => sum + (Number(item.score) || 0), 0),
        types: Array.from(new Set(items.map(item => getPptRuleTypeLabel(item.type)))).filter(Boolean)
      };
    });
  };

  const handleDeleteResource = async (record) => {
    try {
      const filename = record.path.split('/').pop();
      await courseManagementAPI.deleteResource(courseId, unitId, lessonId, filename);
      message.success('资源已删除');
      await fetchLessonDetails();
    } catch (error) {
      console.error('删除资源失败:', error);
      message.error('删除资源失败: ' + (error.response?.data?.message || error.message));
    }
  };

  const handleDownloadResource = async (record) => {
    try {
      if (!record.path) {
        message.error('资源路径无效');
        return;
      }
      const cleanPath = record.path.replace('resources/', '');
      const response = await fetch(`${API_BASE_URL}/api/download/resource/${cleanPath}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!response.ok) throw new Error('下载失败');
      const blob = await response.blob();
      downloadBlob(blob, blob.type, record.originalName || record.filename);
    } catch (error) {
      console.error('下载资源失败:', error);
      message.error('下载资源失败: ' + (error.response?.data?.message || error.message));
    }
  };

  // 在新窗口的沙箱中打开 HTML 资源，和学生看到的一样；窗口要在点击时同步打开，否则会被拦截
  const handlePreviewHtmlResource = async (record) => {
    const win = window.open('', '_blank');
    if (!win) {
      message.error('新窗口被浏览器拦截了，请允许本站弹出窗口');
      return;
    }
    try {
      const cleanPath = record.path.replace('resources/', '');
      const response = await fetch(`${API_BASE_URL}/api/download/resource/${cleanPath}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!response.ok) throw new Error('获取网页内容失败');
      showHtmlInWindow(win, decodeHtmlBytes(await response.arrayBuffer()), record.title || record.originalName || record.filename);
    } catch (error) {
      win.close();
      message.error('打开网页失败');
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const loadTypingTexts = async () => {
    try {
      setTypingTexts(await typingAPI.getTexts());
    } catch (error) {
      console.error('加载打字文本失败:', error);
    }
  };

  const loadQuizzes = async () => {
    try {
      const response = await quizAPI.quizzes.getList();
      setQuizzes(response.data || []);
    } catch (error) {
      console.error('加载测验列表失败:', error);
      message.error('加载测验列表失败');
    }
  };

  const loadSpreadsheets = async () => {
    try {
      const { getSpreadsheets } = await import('../../services/spreadsheetAPI');
      const response = await getSpreadsheets();
      if (response) setSpreadsheets(response.data || []);
    } catch (error) {
      console.error('加载表格列表失败:', error);
    }
  };

  // 导出教学设计 PDF（已保存的内容）：排版后打开打印对话框，选“另存为 PDF”
  const handleExportDesign = async () => {
    let teacherName = '';
    try { teacherName = JSON.parse(localStorage.getItem('user'))?.name || ''; } catch (e) { /* 没有登录信息时不写教师 */ }
    const html = buildLessonDesignHtml({
      lesson,
      course,
      unit,
      activities: activitiesRef.current,
      teacherName,
      baseHref: `${window.location.origin}/`,
      lists: { quizzes, typingTexts, spreadsheets }
    });
    if (hasUnsaved()) message.info('未保存的修改不包含在内');
    try {
      await printLessonDesign(html);
    } catch (error) {
      console.error('导出教学设计失败:', error);
      message.error('导出失败');
    }
  };

  // 导出课时（导出的是已保存的内容）
  const handleExportLesson = async (mode = 'full') => {
    if (mode === 'pdf') {
      handleExportDesign();
      return;
    }
    setExporting(true);
    message.loading({ content: '正在导出课时...', key: 'exportLesson', duration: 0 });
    try {
      const response = await fetch(`${API_BASE_URL}/api/lessons/${lessonId}/export?mode=${mode}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const blob = await response.blob();
      downloadBlob(blob, blob.type, `lesson_${lesson?.title || lessonId}_${mode}.zip`);
      message.success({ content: hasUnsaved() ? '课时已导出（未保存的修改不包含在内）' : '课时导出成功', key: 'exportLesson' });
    } catch (error) {
      console.error('导出课时失败:', error);
      message.error({ content: `导出课时失败: ${error.message}`, key: 'exportLesson' });
    } finally {
      setExporting(false);
    }
  };

  const goBack = () => runGuarded(() => navigate(`/teacher?tab=course&course=${courseId}`));

  const saveLessonInfo = async () => {
    if (await saveAll()) setLessonInfoOpen(false);
  };

  const handleLessonStatusChange = async (nextStatus) => {
    if (!lesson || (lesson.status || 'draft') === nextStatus || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await courseManagementAPI.updateLessonStatus(courseId, unitId, lessonId, nextStatus);
      setLesson(prev => (prev ? { ...prev, status: nextStatus } : prev));
      const label = nextStatus === 'published' ? '已发布' : nextStatus === 'archived' ? '已归档' : '已设为草稿';
      message.success(`课时${label}`);
    } catch (error) {
      console.error('更新课时状态失败:', error);
      message.error(error.response?.data?.message || '更新课时状态失败');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const cancelLessonInfo = () => {
    lessonForm.setFieldsValue({
      title: lesson?.title,
      description: lesson?.description,
      objectives: lesson?.objectives || []
    });
    setLessonInfoOpen(false);
  };

  // 媒体库（本课时的公开图片和视频）
  const loadPublicMedias = async () => {
    if (!courseId || !unitId || !lessonId) return;
    try {
      setLoadingMedias(true);
      const response = await mediaAPI.getLessonMedias(courseId, unitId, lessonId);
      if (response.success) setPublicMedias(response.data || []);
      else message.error('加载媒体库失败');
    } catch (error) {
      console.error('加载媒体库失败:', error);
      message.error('加载媒体库失败: ' + (error.response?.data?.message || error.message));
    } finally {
      setLoadingMedias(false);
    }
  };

  const handleDeletePublicMedia = async (media) => {
    const kind = media.mediaType === 'video' ? '视频' : '图片';
    try {
      const response = await mediaAPI.deleteMedia(courseId, unitId, lessonId, media.filename);
      if (response.success) {
        message.success(`${kind}已删除`);
        loadPublicMedias();
      } else {
        message.error(`删除${kind}失败`);
      }
    } catch (error) {
      console.error(`删除${kind}失败:`, error);
      message.error(`删除${kind}失败: ` + (error.response?.data?.message || error.message));
    }
  };

  const copyMediaUrlToClipboard = (media) => copyText(media.path, '地址已复制');

  // 视频用链接形式，学生端点击弹出视频播放框
  const copyMarkdownMediaCode = (media) => copyText(
    media.mediaType === 'video' ? `[点击播放视频](${media.path})` : `![${media.filename}](${media.path})`,
    '插入代码已复制，粘贴到编辑器中即可'
  );

  const getMediaPreview = (record) => (record.mediaType === 'video' ? (
    <div className="le-media-thumb le-media-thumb-video">
      <VideoCameraOutlined />
    </div>
  ) : (
    <div className="le-media-thumb">
      <img src={record.path} alt={record.filename} />
    </div>
  ));

  // 媒体库上传图片前先调整尺寸
  const handleImageBeforeUpload = (file) => {
    if (!file.type.startsWith('image/')) {
      message.error('请选择图片文件');
      return false;
    }
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const img = new Image();
      img.src = reader.result;
      img.onload = () => {
        setOriginalImageSize({ width: img.width, height: img.height });
        setImageWidth(img.width);
        setImageHeight(img.height);
        setPreviewImage(reader.result);
        setImageToResize(file);
        setImageScale(100);
        setImageResizeModalVisible(true);
      };
    };
    return false;
  };

  const handleResizedImageUpload = async () => {
    if (!imageToResize || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    canvas.width = imageWidth;
    canvas.height = imageHeight;
    const img = new Image();
    img.src = previewImage;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, imageWidth, imageHeight);
    canvas.toBlob(async (blob) => {
      const resizedFile = new File([blob], imageToResize.name, { type: imageToResize.type, lastModified: Date.now() });
      const formData = new FormData();
      formData.append('media', resizedFile);
      try {
        setLoadingMedias(true);
        const response = await mediaAPI.uploadMedia(courseId, unitId, lessonId, formData);
        if (response.success) {
          message.success('图片上传成功');
          loadPublicMedias();
        } else {
          message.error('图片上传失败');
        }
      } catch (error) {
        console.error('图片上传失败:', error);
        message.error('图片上传失败: ' + (error.response?.data?.message || error.message));
      } finally {
        setLoadingMedias(false);
        setImageResizeModalVisible(false);
        setImageToResize(null);
      }
    }, imageToResize.type);
  };

  const handleScaleChange = (value) => {
    setImageScale(value);
    setImageWidth(Math.round(originalImageSize.width * (value / 100)));
    setImageHeight(Math.round(originalImageSize.height * (value / 100)));
  };

  const handleWidthChange = (value) => {
    setImageWidth(value);
    setImageHeight(Math.round(value * (originalImageSize.height / originalImageSize.width)));
    setImageScale((value / originalImageSize.width) * 100);
  };

  const handleHeightChange = (value) => {
    setImageHeight(value);
    setImageWidth(Math.round(value * (originalImageSize.width / originalImageSize.height)));
    setImageScale((value / originalImageSize.height) * 100);
  };

  // 发布 / 撤回测验
  const handlePublishQuiz = async (quizIdOrObj) => {
    const quizId = typeof quizIdOrObj === 'object' ? quizIdOrObj?._id : quizIdOrObj;
    if (!quizId) return;
    try {
      await quizAPI.quizzes.publish(quizId);
      message.success('测验状态已更新');
      handleQuizChange(quizId);
      loadQuizzes();
    } catch (error) {
      console.error('发布测验失败:', error);
      message.error('发布测验失败');
    }
  };

  const handleQuizChange = async (quizIdOrObj) => {
    const quizId = typeof quizIdOrObj === 'object' ? quizIdOrObj?._id : quizIdOrObj;
    if (!quizId) {
      setQuizDetails(null);
      return;
    }
    try {
      setLoadingQuizDetails(true);
      const response = await quizAPI.quizzes.getById(quizId);
      if (response.data && response.data._id) setQuizDetails(response.data);
    } catch (error) {
      console.error('获取测验详情失败:', error);
      message.error('获取测验详情失败');
    } finally {
      setLoadingQuizDetails(false);
    }
  };

  const changeToReading = () => {
    activityForm.setFieldsValue({ type: 'reading' });
    markDirty();
  };

  const moreMenu = {
    items: [
      { key: 'duplicate', icon: <CopyOutlined />, label: '复制活动', disabled: isDraft },
      { type: 'divider' },
      { key: 'delete', icon: <DeleteOutlined />, label: isDraft ? '放弃这个新活动' : '删除活动', danger: true }
    ],
    onClick: ({ key }) => {
      if (key === 'duplicate') handleDuplicateActivity();
      if (key === 'delete') handleDeleteActivity();
    }
  };

  // 标签页名称随类型变化；表单还没填好时用已保存的类型
  const tabType = watchedType || currentActivity?.type;
  const resourceCount = currentActivity?.resources?.length || 0;
  const contentTabLabel = tabType === 'practice' ? '练习要求' : isReadingLike(tabType) ? '阅读内容' : '活动说明';
  const settingsTabLabel = tabType === 'practice'
    ? '提交与批阅'
    : isReadingLike(tabType)
      ? `学习资源${resourceCount ? `（${resourceCount}）` : ''}`
      : `${getActivityTypeLabel(tabType)}设置`;

  const missingSize = (missingMedia.reduce((sum, item) => sum + item.size, 0) / 1024 / 1024).toFixed(1);

  return (
    <ConfigProvider theme={antdTheme}>
      <div className="lesson-edit-page">
        <header className="le-header">
          <div className="le-header-left">
            <Tooltip title="返回课程列表">
              <Button icon={<ArrowLeftOutlined />} onClick={goBack} aria-label="返回课程列表" />
            </Tooltip>
            <div className="le-header-titles">
              <Breadcrumb
                className="le-breadcrumb"
                items={[{ title: course?.title || '课程' }, { title: unit?.title || '单元' }]}
              />
              <h1 className="le-page-title">{lesson?.title || '课时'}</h1>
            </div>
          </div>
          <Space wrap>
            {lesson && (
              <Dropdown
                menu={{
                  items: [
                    { key: 'published', label: '发布（学生可见）', icon: <CheckCircleOutlined />, disabled: lesson.status === 'published' },
                    { key: 'draft', label: '草稿', icon: <EditOutlined />, disabled: (lesson.status || 'draft') === 'draft' },
                    { key: 'archived', label: '归档', icon: <StopOutlined />, disabled: lesson.status === 'archived' }
                  ],
                  onClick: ({ key }) => handleLessonStatusChange(key)
                }}
                disabled={updatingStatus}
                trigger={['click']}
              >
                <Button
                  loading={updatingStatus}
                  icon={lesson.status === 'published'
                    ? <CheckCircleOutlined style={{ color: '#52c41a' }} />
                    : lesson.status === 'archived'
                      ? <StopOutlined style={{ color: '#faad14' }} />
                      : <EditOutlined style={{ color: '#fa8c16' }} />}
                >
                  {lesson.status === 'published' ? '课时已发布' : lesson.status === 'archived' ? '课时已归档' : '课时：草稿'} <DownOutlined />
                </Button>
              </Dropdown>
            )}
            <Button icon={<EditOutlined />} onClick={() => setLessonInfoOpen(true)}>课时信息</Button>
            <Button icon={<PictureOutlined />} onClick={() => setMediaOpen(true)}>媒体库</Button>
            <Dropdown
              menu={{ items: EXPORT_MODES, onClick: ({ key }) => handleExportLesson(key) }}
              disabled={exporting || !lesson}
              trigger={['click']}
            >
              <Button icon={<DownloadOutlined />} loading={exporting}>
                导出课时 <DownOutlined />
              </Button>
            </Dropdown>
          </Space>
        </header>

        {lesson && lesson.status !== 'published' && (
          <Alert
            type="warning"
            showIcon
            className="le-missing-alert"
            message={lesson.status === 'archived'
              ? '本课时当前处于“已归档”状态，学生在课程目录中看不到本课时，也无法参加其中的测验。'
              : '本课时当前仍为“草稿”状态，学生在课程目录中看不到本课时，也无法参加其中的测验。'}
            action={
              <Button
                size="small"
                type="primary"
                loading={updatingStatus}
                onClick={() => handleLessonStatusChange('published')}
              >
                发布课时
              </Button>
            }
          />
        )}

        {missingMedia.length > 0 && (
          <Alert
            type="warning"
            showIcon
            className="le-missing-alert"
            message={`缺少 ${missingMedia.length} 个媒体文件，共 ${missingSize} MB`}
            description="在课程列表本单元的「导入课时」入口导入对应媒体包，系统会自动恢复引用，无需修改正文。"
            action={<Button size="small" onClick={goBack}>去导入媒体包</Button>}
          />
        )}

        <div className="le-body">
          <aside className="le-aside">
            <ActivityList
              activities={activities}
              selectedIndex={selectedActivityIndex}
              dirty={dirty}
              quizzes={quizzes}
              onSelect={handleActivitySelect}
              onAdd={handleAddActivity}
              onMove={handleMoveActivity}
            />
          </aside>

          <main className="le-main">
            {currentActivity ? (
              <div className="le-editor">
                <div className="le-editor-head">
                  <div className="le-editor-heading">
                    <Tag color={getActivityDisplayColor(currentActivity)}>{getActivityShortLabel(currentActivity)}</Tag>
                    <span className="le-editor-title">{watchedTitle || currentActivity.title || '未命名活动'}</span>
                    {isDraft && <Tag color="gold">新建，未保存</Tag>}
                    {!isDraft && dirty && <Tag color="orange">未保存</Tag>}
                  </div>
                  <Space>
                    <Tooltip title="Ctrl+S">
                      <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={saveAll}>保存</Button>
                    </Tooltip>
                    <Dropdown menu={moreMenu} trigger={['click']} placement="bottomRight">
                      <Button icon={<MoreOutlined />} aria-label="更多操作" />
                    </Dropdown>
                  </Space>
                </div>

                <div className="le-editor-body">
                  <Form
                    form={activityForm}
                    name="activity"
                    layout="vertical"
                    onValuesChange={changed => {
                      markDirty();
                      // 改了类型，转到设置页看新类型的设置
                      if ('type' in changed) setEditorTab(isReadingLike(changed.type) ? 'content' : 'settings');
                    }}
                    initialValues={{
                      type: 'reading',
                      requireSubmission: false,
                      allowedFormats: [],
                      typingSettings: { targetSpeed: 60, targetAccuracy: 95, timeLimit: 5, allowOnce: false },
                      quizSettings: { quiz: undefined }
                    }}
                  >
                    <Row gutter={16}>
                      <Col span={16}>
                        <Form.Item
                          name="title"
                          label="活动标题"
                          rules={[{ required: true, message: '请输入活动标题' }]}
                        >
                          <Input placeholder="请输入活动标题" />
                        </Form.Item>
                      </Col>
                      <Col span={8}>
                        <Form.Item
                          name="type"
                          label="活动类型"
                          rules={[{ required: true, message: '请选择活动类型' }]}
                        >
                          <TypeSelect savedActivity={currentActivity} />
                        </Form.Item>
                      </Col>
                    </Row>

                    <Form.Item noStyle shouldUpdate={(prev, cur) => prev.type !== cur.type}>
                      {({ getFieldValue }) => {
                        const type = getFieldValue('type');
                        if (!LEGACY_ACTIVITY_TYPES.some(t => t.value === type)) return null;
                        return (
                          <Alert
                            type="warning"
                            showIcon
                            className="le-legacy-alert"
                            message={`“${getActivityTypeLabel(type)}”类型已停用，学生端按阅读显示，建议改为“阅读”。`}
                            action={<Button size="small" onClick={changeToReading}>改为阅读</Button>}
                          />
                        );
                      }}
                    </Form.Item>

                    <Tabs
                      className="le-editor-tabs"
                      activeKey={editorTab}
                      onChange={setEditorTab}
                      items={[
                        {
                          key: 'content',
                          forceRender: true,
                          label: <Badge dot={!!tabErrors.content} offset={[6, 0]}>{contentTabLabel}</Badge>,
                          children: (
                            <>
                      {/* 活动说明：所有类型统一，学生端显示位置见编辑框下方的提示 */}
                      <Form.Item noStyle shouldUpdate={(prev, cur) => prev.type !== cur.type}>
                        {({ getFieldValue }) => {
                          const type = getFieldValue('type');
                          const reading = isReadingLike(type);
                          return (
                            <Form.Item
                              name="content"
                              extra={reading ? '显示给学生，支持Markdown，可插入图片和视频' : `选填，${instructionPlacement(type)}`}
                            >
                              <MarkdownEditor
                                placeholder={reading ? '请输入活动内容...' : '请输入活动说明（选填），支持Markdown格式'}
                                height="max(420px, calc(100vh - 180px))"
                              />
                            </Form.Item>
                          );
                        }}
                      </Form.Item>
                            </>
                          )
                        },
                        {
                          key: 'settings',
                          forceRender: true,
                          label: <Badge dot={!!tabErrors.settings} offset={[6, 0]}>{settingsTabLabel}</Badge>,
                          children: (
                            <>
                      <ActivityTypeSettings
                        handlePublishQuiz={handlePublishQuiz}
                        handleQuizChange={handleQuizChange}
                        loadingQuizDetails={loadingQuizDetails}
                        quizDetails={quizDetails}
                        quizzes={quizzes}
                        spreadsheets={spreadsheets}
                        typingTexts={typingTexts}
                        lessonId={lessonId}
                        savedActivity={currentActivity}
                        markDirty={markDirty}
                      />

                      {/* 练习：文件提交与自动评分设置 */}
                      <PracticeSubmissionSettings />
                      <Form.Item
                        noStyle
                        shouldUpdate={(prevValues, currentValues) =>
                          prevValues.type !== currentValues.type ||
                          prevValues.allowedFormats !== currentValues.allowedFormats
                        }
                      >
                        {({ getFieldValue }) => {
                          const fileSubmission = requiresFileSubmission({ type: getFieldValue('type') });
                          const allowedFormats = getFieldValue('allowedFormats') || [];
                          if (fileSubmission && allowedFormats.some(format => ['XLS', 'XLSX'].includes(format))) {
                            return (
                              <ExcelGradingSettings
                                lessonId={lessonId}
                                activity={currentActivity}
                                onChange={settings => {
                                  const index = selectedIndexRef.current;
                                  setActivities(previous => previous.map((a, i) => (i === index ? { ...a, excelGradingSettings: settings } : a)));
                                }}
                              />
                            );
                          }
                          if (!fileSubmission || !allowedFormats.some(format => ['PPT', 'PPTX'].includes(format))) return null;
                          const pptSettings = currentActivity.pptGradingSettings || {};
                          return (
                            <OfficeGradingSettings
                              settings={pptSettings}
                              groups={groupPptRules(pptSettings.rules || [])}
                              accept=".pptx"
                              busy={regeneratingPptRules}
                              onUpload={handlePptGradingUpload}
                              onDownload={handleDownloadPptGradingFile}
                              onEnabledChange={enabled => updateCurrentPptSettings({ ...pptSettings, enabled })}
                              onRegenerate={handleRegeneratePptRules}
                              onSave={handleSavePptGradingSettings}
                              onRuleChange={handlePptRuleChange}
                              onRulesChange={rules => updateCurrentPptSettings({ ...pptSettings, rules })}
                              onGroupChange={togglePptRuleGroup}
                              onTypeChange={togglePptRuleTypeInGroup}
                              getTypeLabel={getPptRuleTypeLabel}
                            />
                          );
                        }}
                      </Form.Item>

                      <ActivityResourcesCard
                        activity={currentActivity}
                        isDraft={isDraft}
                        formatFileSize={formatFileSize}
                        handleDeleteResource={handleDeleteResource}
                        handleDownloadResource={handleDownloadResource}
                        handleUpload={handleUpload}
                        handlePreviewHtmlResource={handlePreviewHtmlResource}
                      />
                            </>
                          )
                        }
                      ]}
                    />
                  </Form>
                </div>
              </div>
            ) : (
              <div className="le-editor le-editor-empty">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={lesson ? '这个课时还没有活动，先选择要添加的活动类型' : '正在加载…'}
                >
                  {lesson && (
                    <Dropdown menu={addActivityMenu(handleAddActivity)} trigger={['click']}>
                      <Button type="primary" icon={<PlusOutlined />}>添加第一个活动 <DownOutlined /></Button>
                    </Dropdown>
                  )}
                </Empty>
              </div>
            )}
          </main>
        </div>

        <LessonInfoModal
          open={lessonInfoOpen}
          form={lessonForm}
          saving={saving}
          onSave={saveLessonInfo}
          onCancel={cancelLessonInfo}
        />

        <Drawer
          title="媒体库"
          width={760}
          open={mediaOpen}
          onClose={() => setMediaOpen(false)}
        >
          <PublicMediaPanel
            copyMarkdownMediaCode={copyMarkdownMediaCode}
            copyMediaUrlToClipboard={copyMediaUrlToClipboard}
            courseId={courseId}
            formatFileSize={formatFileSize}
            getMediaPreview={getMediaPreview}
            handleDeletePublicMedia={handleDeletePublicMedia}
            handleImageBeforeUpload={handleImageBeforeUpload}
            lessonId={lessonId}
            loadPublicMedias={loadPublicMedias}
            loadingMedias={loadingMedias}
            publicMedias={publicMedias}
            setLoadingMedias={setLoadingMedias}
            unitId={unitId}
          />
        </Drawer>

        <ImageResizeModal
          canvasRef={canvasRef}
          handleHeightChange={handleHeightChange}
          handleResizedImageUpload={handleResizedImageUpload}
          handleScaleChange={handleScaleChange}
          handleWidthChange={handleWidthChange}
          imageHeight={imageHeight}
          imageResizeModalVisible={imageResizeModalVisible}
          imageScale={imageScale}
          imageWidth={imageWidth}
          originalImageSize={originalImageSize}
          previewImage={previewImage}
          setImageResizeModalVisible={setImageResizeModalVisible}
        />
      </div>
    </ConfigProvider>
  );
};

export default LessonEdit;
