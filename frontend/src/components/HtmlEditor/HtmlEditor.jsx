import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Button, Space, message as antMessage, Tooltip, Select, Modal, Input, Tabs, List, Card, Tag, Spin, Drawer, Collapse, Typography } from 'antd';
import {
    SaveOutlined,
    CheckCircleOutlined,
    ExclamationCircleOutlined,
    PlayCircleOutlined,
    CopyOutlined,
    CodeOutlined,
    EyeOutlined,
    FileAddOutlined,
    DownloadOutlined,
    ArrowLeftOutlined,
    HomeOutlined,
    EditOutlined,
    CloudUploadOutlined,
    LinkOutlined,
    GlobalOutlined,

    UserOutlined,
    BookOutlined,
    PictureOutlined,
    UndoOutlined,
    RedoOutlined,
    AimOutlined
} from '@ant-design/icons';
import htmlProjectAPI from '../../services/htmlProjectAPI';
import { htmlTutorials } from './HtmlTutorials';
import { buildPreviewDoc } from './previewDoc';
import { mapElements, elementAt, INSPECTOR_SCRIPT } from './sourceMap';
import AssetPanel from './AssetPanel';
import useUndoHistory, { changedCaret } from './useUndoHistory';

// 预览地址栏显示网页的 <title>
const pageTitleOf = (code = '') => {
    const match = code.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    return match ? match[1].trim() : '';
};
import './HtmlEditor.css';

const { Option } = Select;
const { TabPane } = Tabs;
const { Panel } = Collapse;
const { Title: AntTitle, Paragraph, Text } = Typography;

/**
 * HtmlEditor - 在线HTML编辑器组件
 * 左侧代码编辑，右侧实时预览
 */
const HtmlEditor = ({
    initialCode = '',
    onChange,
    onSave,
    readOnly = false,
    loading = false,
    style = {},
    title = 'HTML 编辑器',
    // 导航相关 props
    onBack,
    onHome,
    onTitleChange,
    onTitleSave,
    editingTitle = false,
    setEditingTitle,
    // 发布和作业相关
    onPublish,
    isPublished = false,
    // 已发布时按钮上的文字（如“已发布 · 本班可见”）
    publishedText,
    onLinkAssignment,
    linkedAssignment,
    onReturnToLesson,
    // 课时中的 HTML 活动：右侧下方显示练习提示，工具栏右侧可放额外按钮（如提交作业）
    sidePanel,
    sidePanelTitle = '练习提示',
    extraActions,
    // 停止输入几秒后自动保存（不弹“保存成功”）
    autoSave = false,
    // 网页 ID：预览时用来找素材；课时活动里还没保存过时为空，上传素材前用 ensureProjectId 先保存
    projectId,
    ensureProjectId,
    // 课时中的 HTML 活动 { lessonId, activityId }：素材库中显示老师提供的公共素材
    assetActivity,
    // “重置代码”恢复成的代码：课时活动传入教师设置的初始代码；不传时用空白网页模板
    resetCode
}) => {
    const [code, setCode] = useState(initialCode || getDefaultTemplate());
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [previewKey, setPreviewKey] = useState(0);
    const [splitRatio, setSplitRatio] = useState(50);
    const [isDragging, setIsDragging] = useState(false);
    const [previewRatio, setPreviewRatio] = useState(60);
    const [isDraggingRow, setIsDraggingRow] = useState(false);
    const rightColumnRef = useRef(null);

    const [showTemplateModal, setShowTemplateModal] = useState(false);
    const [showTutorial, setShowTutorial] = useState(false);
    const [showAssets, setShowAssets] = useState(false);
    const canUseAssets = !!(projectId || ensureProjectId);

    // 链接插入相关状态
    const [showLinkModal, setShowLinkModal] = useState(false);
    const [linkModalTab, setLinkModalTab] = useState('my');
    const [myProjects, setMyProjects] = useState([]);
    const [publishedProjects, setPublishedProjects] = useState([]);
    const [projectsLoading, setProjectsLoading] = useState(false);

    const iframeRef = useRef(null);
    const containerRef = useRef(null);
    const textareaRef = useRef(null);
    // 撤销 / 重做：浏览器自带的撤销在程序改动代码（Tab、插入标签、模板）后会失效，由编辑器自己记录
    const history = useUndoHistory();

    /** 程序改动代码（插入、缩进、模板等）：先记入撤销记录，再更新代码，caret 为改动后的光标位置 */
    const applyEdit = (newCode, caret = null, focus = true) => {
        history.record(code, 'edit');
        setCode(newCode);
        setHasUnsavedChanges(true);
        if (caret != null) {
            setTimeout(() => {
                const textarea = textareaRef.current;
                if (!textarea) return;
                if (focus) textarea.focus();
                textarea.selectionStart = textarea.selectionEnd = caret;
            }, 0);
        }
    };
    const lineNumbersRef = useRef(null);

    // 默认HTML模板 - 简单空白页面
    function getDefaultTemplate() {
        return `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>我的网页</title>
</head>
<body>
    <h1>Hello World</h1>
    <p>这是我的第一个网页！</p>
</body>
</html>`;
    }

    // 快速插入标签列表 - 显示名称和标签
    const quickTags = [
        { label: 'h1', tag: '<h1>标题</h1>' },
        { label: 'h2', tag: '<h2>标题</h2>' },
        { label: 'p', tag: '<p>段落文字</p>' },
        { label: 'a', tag: '<a href="#">链接</a>' },
        { label: 'img', tag: '<img src="" alt="">' },
        { label: 'ul', tag: '<ul>\n    <li>列表项</li>\n</ul>' },
        { label: 'li', tag: '<li>列表项</li>' },
        { label: 'button', tag: '<button>按钮</button>' },
        { label: 'div', tag: '<div>内容</div>' },
        { label: 'span', tag: '<span>文字</span>' },
        { label: 'b', tag: '<b>加粗</b>' },
        { label: 'i', tag: '<i>斜体</i>' },
        { label: 'br', tag: '<br>' },
        { label: 'hr', tag: '<hr>' },
    ];

    // 插入标签到光标位置
    const insertTag = (tag) => {
        if (textareaRef.current) {
            const textarea = textareaRef.current;
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            // 光标放到插入内容之后
            applyEdit(code.substring(0, start) + tag + code.substring(end), start + tag.length);
        }
    };

    // 预设模板 - 适合初中生初学者的简单模板
    const templates = {
        blank: {
            name: '空白页面',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>我的网页</title>
</head>
<body>
    <h1>Hello World</h1>
    <p>这是我的第一个网页！</p>
</body>
</html>`
        },
        intro: {
            name: '自我介绍',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>自我介绍</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', sans-serif;
            background-color: #f0f8ff;
            padding: 20px;
        }
        h1 { color: #333; }
        p { color: #666; }
        img { width: 100px; border-radius: 50%; }
    </style>
</head>
<body>
    <h1>你好，我是小明</h1>
    <p>我今年14岁，是一名初中生。</p>
    <p>我的爱好是：</p>
    <ul>
        <li>玩游戏</li>
        <li>看书</li>
        <li>踢足球</li>
    </ul>
</body>
</html>`
        },
        colorful: {
            name: '彩色文字',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>彩色文字</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', sans-serif;
            text-align: center;
            padding: 50px;
        }
        .red { color: red; }
        .blue { color: blue; }
        .green { color: green; }
        .big { font-size: 30px; }
    </style>
</head>
<body>
    <h1>彩色文字</h1>
    <p class="red big">这是红色的大字</p>
    <p class="blue">这是蓝色的字</p>
    <p class="green">这是绿色的字</p>
</body>
</html>`
        },
        button: {
            name: '按钮样式',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>按钮样式</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', sans-serif;
            text-align: center;
            padding: 50px;
        }
        button {
            background-color: #4CAF50;
            color: white;
            padding: 15px 30px;
            font-size: 18px;
            border: none;
            border-radius: 10px;
            cursor: pointer;
            margin: 10px;
        }
        button:hover {
            background-color: #45a049;
        }
        .blue { background-color: #2196F3; }
        .blue:hover { background-color: #1976D2; }
        .red { background-color: #f44336; }
        .red:hover { background-color: #d32f2f; }
    </style>
</head>
<body>
    <h1>漂亮的按钮</h1>
    <button>绿色按钮</button>
    <button class="blue">蓝色按钮</button>
    <button class="red">红色按钮</button>
</body>
</html>`
        },
        image: {
            name: '图片展示',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>图片展示</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', sans-serif;
            text-align: center;
            padding: 20px;
            background-color: #fafafa;
        }
        img {
            width: 300px;
            border-radius: 10px;
            box-shadow: 0 4px 8px rgba(0,0,0,0.2);
        }
    </style>
</head>
<body>
    <h1>我的照片</h1>
    <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='200'%3E%3Crect width='300' height='200' fill='%23667eea'/%3E%3C/svg%3E" alt="示例图片">
    <p>这是一张示例图片</p>
    <p>你可以把src换成真实的图片地址哦！</p>
</body>
</html>`
        },
        link: {
            name: '超链接',
            code: `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>超链接</title>
    <style>
        body {
            font-family: 'Microsoft YaHei', sans-serif;
            padding: 30px;
        }
        a {
            color: #1890ff;
            text-decoration: none;
        }
        a:hover {
            text-decoration: underline;
        }
    </style>
</head>
<body>
    <h1>超链接示例</h1>
    <p>点击下面的链接可以跳转到其他网站：</p>
    <ul>
        <li><a href="https://www.baidu.com" target="_blank">百度</a></li>
        <li><a href="https://www.bilibili.com" target="_blank">哔哩哔哩</a></li>
    </ul>
    <p>提示：target="_blank" 表示在新窗口打开</p>
</body>
</html>`
        }
    };

    // 更新代码
    const handleCodeChange = (e) => {
        const newCode = e.target.value;
        // 连续打字在撤销记录中合并为一步
        history.record(code, 'typing');
        setCode(newCode);
        setHasUnsavedChanges(true);
    };

    // 撤销 / 重做：恢复代码并把光标放到改动处
    const restoreFromHistory = (target) => {
        if (target == null) return;
        const caret = changedCaret(code, target);
        setCode(target);
        setHasUnsavedChanges(true);
        setTimeout(() => {
            const textarea = textareaRef.current;
            if (!textarea) return;
            textarea.focus();
            textarea.selectionStart = textarea.selectionEnd = caret;
        }, 0);
    };
    const handleUndo = () => { if (!readOnly) restoreFromHistory(history.undo(code)); };
    const handleRedo = () => { if (!readOnly) restoreFromHistory(history.redo(code)); };

    // 右键菜单或浏览器菜单里的“撤销 / 重做”也走编辑器自己的记录
    const historyHandlersRef = useRef({});
    historyHandlersRef.current = { handleUndo, handleRedo };
    useEffect(() => {
        const textarea = textareaRef.current;
        if (!textarea) return undefined;
        const onBeforeInput = (e) => {
            if (e.inputType === 'historyUndo') { e.preventDefault(); historyHandlersRef.current.handleUndo(); }
            if (e.inputType === 'historyRedo') { e.preventDefault(); historyHandlersRef.current.handleRedo(); }
        };
        textarea.addEventListener('beforeinput', onBeforeInput);
        return () => textarea.removeEventListener('beforeinput', onBeforeInput);
    }, [loading]);

    // 代码变化（输入、插入标签、应用模板等）都通知外部
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    useEffect(() => {
        if (onChangeRef.current) onChangeRef.current(code);
    }, [code]);

    // 刷新预览
    const refreshPreview = useCallback(() => {
        setPreviewKey(prev => prev + 1);
    }, []);

    // 自动刷新预览
    useEffect(() => {
        if (autoRefresh) {
            const timer = setTimeout(() => {
                refreshPreview();
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [code, autoRefresh, refreshPreview]);

    // iframe 内容现在通过 srcdoc 属性设置，不需要 useEffect

    // 外部传入新的代码（如网页加载完成）时更新编辑器。
    // 有未保存的修改时不覆盖：保存后外部会传回刚保存的代码，此时学生可能已经又输入了新内容
    const hasUnsavedRef = useRef(hasUnsavedChanges);
    hasUnsavedRef.current = hasUnsavedChanges;
    useEffect(() => {
        if (!initialCode || hasUnsavedRef.current) return;
        setCode(current => {
            if (current === initialCode) return current;
            history.reset();
            return initialCode;
        });
    }, [initialCode, history.reset]);

    // 保存；silent 用于自动保存，成功时不提示
    const codeRef = useRef(code);
    codeRef.current = code;
    const savingRef = useRef(false);
    const handleSave = useCallback(async (silent = false) => {
        if (!onSave || savingRef.current) return;
        const saving = codeRef.current;
        savingRef.current = true;
        setIsSaving(true);
        try {
            await onSave(saving);
            // 保存期间又改了代码，仍然算未保存
            if (codeRef.current === saving) setHasUnsavedChanges(false);
            if (!silent) antMessage.success('保存成功');
        } catch (error) {
            // 保存冲突等已由外部弹窗处理的错误不再提示
            if (error?.handled) return;
            console.error('HtmlEditor: Save error:', error);
            antMessage.error(silent ? '自动保存失败，请点击保存重试' : '保存失败');
        } finally {
            savingRef.current = false;
            setIsSaving(false);
        }
    }, [onSave]);

    // 自动保存：停止输入 3 秒后保存
    useEffect(() => {
        if (!autoSave || readOnly || !hasUnsavedChanges) return undefined;
        const timer = setTimeout(() => handleSave(true), 3000);
        return () => clearTimeout(timer);
    }, [autoSave, readOnly, hasUnsavedChanges, code, handleSave]);

    // 有未保存的修改时，关闭或刷新页面前提醒
    useEffect(() => {
        if (!onSave || !hasUnsavedChanges) return undefined;
        const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [onSave, hasUnsavedChanges]);

    // 复制代码
    const handleCopy = () => {
        navigator.clipboard.writeText(code).then(() => {
            antMessage.success('代码已复制到剪贴板');
        }).catch(() => {
            antMessage.error('复制失败');
        });
    };

    // 下载HTML文件
    const handleDownload = () => {
        const blob = new Blob([code], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'index.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        antMessage.success('文件已下载');
    };

    // 拖拽分隔条
    const handleMouseDown = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    // 右侧预览与练习提示之间的分隔条
    useEffect(() => {
        if (!isDraggingRow) return undefined;
        const handleMouseMove = (e) => {
            if (!rightColumnRef.current) return;
            const rect = rightColumnRef.current.getBoundingClientRect();
            const ratio = ((e.clientY - rect.top) / rect.height) * 100;
            setPreviewRatio(Math.max(20, Math.min(85, ratio)));
        };
        const handleMouseUp = () => setIsDraggingRow(false);
        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);
        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDraggingRow]);

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!isDragging || !containerRef.current) return;
            const container = containerRef.current;
            const rect = container.getBoundingClientRect();
            const newRatio = ((e.clientX - rect.left) / rect.width) * 100;
            setSplitRatio(Math.max(20, Math.min(80, newRatio)));
        };

        const handleMouseUp = () => {
            setIsDragging(false);
        };

        if (isDragging) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
        }

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDragging]);

    // 监听 iframe 消息 (链接跳转)
    useEffect(() => {
        const handleMessage = (event) => {
            if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
            if (event.data && event.data.type === 'OPEN_LINK' && event.data.url) {
                // 只打开 http/https 链接，避免 javascript: 等链接在本站执行
                try {
                    const url = new URL(event.data.url, window.location.origin);
                    if (url.protocol === 'http:' || url.protocol === 'https:') window.open(url.href, '_blank', 'noopener');
                } catch (e) { /* 无效链接忽略 */ }
            }
        };

        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    /* ---------- 检查元素：代码和预览中的元素互相对应 ---------- */
    // 预览用的代码在每个开始标签上加了序号（只在预览里，不改学生的代码）
    const sourceMap = useMemo(() => mapElements(code), [code]);
    const fallbackAssetBase = assetActivity ? htmlProjectAPI.activityAssetBaseUrl(assetActivity.lessonId, assetActivity.activityId) : undefined;
    const previewDoc = useMemo(
        () => buildPreviewDoc(sourceMap.instrumented, projectId, fallbackAssetBase, INSPECTOR_SCRIPT),
        [sourceMap, projectId, fallbackAssetBase]
    );
    // 检查模式：在预览中点元素，代码中选中对应的代码
    const [inspecting, setInspecting] = useState(false);
    // 代码中选中的元素：{ name, visible }
    const [inspectInfo, setInspectInfo] = useState(null);
    const inspectStateRef = useRef({});
    inspectStateRef.current = { sourceMap, inspecting, code };

    const postToPreview = (msg) => {
        const win = iframeRef.current && iframeRef.current.contentWindow;
        if (win) win.postMessage(msg, '*');
    };

    /** 按代码中的选区在预览里标出对应元素：选中了内容时总是标出；检查模式下光标所在的元素也标出 */
    const highlightFromSelection = (scroll = true) => {
        const textarea = textareaRef.current;
        if (!textarea) return;
        const { selectionStart, selectionEnd } = textarea;
        const { sourceMap: map, inspecting: on, code: current } = inspectStateRef.current;
        const id = selectionStart === selectionEnd && !on ? -1 : elementAt(map.elements, selectionStart, selectionEnd, current);
        postToPreview({ type: 'IC_HIGHLIGHT', id, scroll });
        setInspectInfo(prev => {
            if (id < 0) return null;
            const name = map.elements[id].name;
            return prev && prev.id === id && prev.name === name ? prev : { id, name, visible: true };
        });
    };

    /** 在代码中选中第 id 个元素（从开始标签到结束标签），并滚动到那里 */
    const selectElementCode = (id) => {
        const { sourceMap: map, code: current } = inspectStateRef.current;
        const element = map.elements[id];
        const textarea = textareaRef.current;
        if (!element || !textarea) return;
        textarea.focus({ preventScroll: true });
        textarea.setSelectionRange(element.start, element.end);
        const line = current.slice(0, element.start).split('\n').length - 1;
        const lineHeight = parseFloat(window.getComputedStyle(textarea).lineHeight) || 22;
        const paddingTop = parseFloat(window.getComputedStyle(textarea).paddingTop) || 0;
        textarea.scrollTop = Math.max(0, paddingTop + line * lineHeight - textarea.clientHeight / 3);
        textarea.scrollLeft = 0;
        setInspectInfo({ id, name: element.name, visible: true });
    };

    useEffect(() => {
        const handleMessage = (event) => {
            if (!iframeRef.current || event.source !== iframeRef.current.contentWindow || !event.data) return;
            const { type, id } = event.data;
            if (type === 'IC_PICK' && Number.isInteger(id)) selectElementCode(id);
            if (type === 'IC_EXIT') setInspecting(false);
            if (type === 'IC_INFO') setInspectInfo(prev => (prev && prev.id === id ? { ...prev, visible: !!event.data.visible } : prev));
        };
        window.addEventListener('message', handleMessage);
        return () => window.removeEventListener('message', handleMessage);
    }, []);

    // 检查模式下按 Esc 退出（在预览中点元素不会把焦点移进预览，按键在编辑器页面上）
    useEffect(() => {
        if (!inspecting) return undefined;
        const onKey = (e) => { if (e.key === 'Escape') setInspecting(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [inspecting]);

    useEffect(() => {
        postToPreview({ type: 'IC_INSPECT', on: inspecting });
        highlightFromSelection(false);
    }, [inspecting]);

    // 预览重新载入后（改了代码、刷新）恢复检查模式和标出的元素
    const handlePreviewLoad = () => {
        postToPreview({ type: 'IC_INSPECT', on: inspectStateRef.current.inspecting });
        highlightFromSelection(false);
    };

    // 应用模板
    const applyTemplate = (templateKey) => {
        if (templates[templateKey]) {
            applyEdit(templates[templateKey].code);
            setShowTemplateModal(false);
            antMessage.success(`已应用模板: ${templates[templateKey].name}`);
        }
    };

    // 处理Tab键
    const handleKeyDown = (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            const textarea = e.target;
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            applyEdit(code.substring(0, start) + '    ' + code.substring(end), start + 4, false);
            return;
        }

        // 撤销 Ctrl+Z；重做 Ctrl+Y 或 Ctrl+Shift+Z（输入法选字时不处理）
        const ctrl = e.ctrlKey || e.metaKey;
        const key = (e.key || '').toLowerCase();
        if (ctrl && !e.altKey && !e.nativeEvent.isComposing && (key === 'z' || key === 'y')) {
            e.preventDefault();
            if (key === 'z' && !e.shiftKey) handleUndo();
            else handleRedo();
            return;
        }

        // Ctrl+S 保存
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
            e.preventDefault();
            handleSave();
        }
    };

    // 同步行号滚动
    const handleScroll = (e) => {
        if (lineNumbersRef.current) {
            lineNumbersRef.current.scrollTop = e.target.scrollTop;
        }
    };

    // 打开链接插入弹窗
    const handleOpenLinkModal = () => {
        setShowLinkModal(true);
        fetchProjectsForLink('my');
    };

    // 获取用于插入的网页列表
    const fetchProjectsForLink = async (type) => {
        setProjectsLoading(true);
        setLinkModalTab(type);
        try {
            if (type === 'my') {
                const response = await htmlProjectAPI.getProjects();
                setMyProjects(response.data || []);
            } else {
                const response = await htmlProjectAPI.getPublishedProjects(1, 100); // 获取较多条目
                setPublishedProjects(response.data || []);
            }
        } catch (error) {
            antMessage.error('获取项目列表失败');
        } finally {
            setProjectsLoading(false);
        }
    };

    // 插入项目链接
    const insertProjectLink = (project) => {
        const linkUrl = `/student/html-gallery/${project._id || project.id}`; // 确保ID字段正确
        const linkTag = `<a href="${linkUrl}" target="_blank">${project.name || '网页'}</a>`;

        insertTag(linkTag);
        setShowLinkModal(false);
        antMessage.success('链接已插入');
    };

    if (loading) {
        return (
            <div className="html-editor-loading">
                <div className="loading-spinner"></div>
                <p>加载编辑器中...</p>
            </div>
        );
    }

    return (
        <div
            className="html-editor-container"
            style={style}
            ref={containerRef}
        >
            {/* 顶部工具栏 */}
            <div className="html-editor-toolbar">
                <div className="toolbar-left">
                    {onBack && (
                        <Tooltip title="返回列表">
                            <Button
                                icon={<ArrowLeftOutlined />}
                                onClick={onBack}
                                className="nav-btn"
                            />
                        </Tooltip>
                    )}
                    {linkedAssignment && onReturnToLesson && (
                        <Tooltip title="返回课程">
                            <Button
                                icon={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
                                onClick={onReturnToLesson}
                                className="nav-btn"
                                style={{ color: '#52c41a', borderColor: '#b7eb8f', background: '#f6ffed', marginRight: 8 }}
                            >
                                返回课程
                            </Button>
                        </Tooltip>
                    )}
                    {editingTitle && setEditingTitle ? (
                        <Space className="title-edit-space">
                            <Input
                                value={title}
                                onChange={(e) => onTitleChange && onTitleChange(e.target.value)}
                                style={{ width: 150 }}
                                onPressEnter={() => { onTitleSave && onTitleSave(); setEditingTitle(false); }}
                                autoFocus
                                size="small"
                            />
                            <Button type="primary" size="small" onClick={() => { onTitleSave && onTitleSave(); setEditingTitle(false); }}>确定</Button>
                            <Button size="small" onClick={() => setEditingTitle(false)}>取消</Button>
                        </Space>
                    ) : (
                        <span
                            className="editor-title"
                            onClick={() => setEditingTitle && setEditingTitle(true)}
                            style={{ cursor: setEditingTitle ? 'pointer' : 'default' }}
                        >
                            <CodeOutlined /> {title || '未命名网页'}
                            {setEditingTitle && <EditOutlined className="title-edit-icon" />}
                        </span>
                    )}
                </div>
                <div className="toolbar-center">
                    <Space>
                        <Tooltip title="选择模板">
                            <Button
                                icon={<FileAddOutlined />}
                                onClick={() => setShowTemplateModal(true)}
                                disabled={readOnly}
                            >
                                模板
                            </Button>
                        </Tooltip>
                        <Tooltip title="手动刷新预览">
                            <Button
                                icon={<PlayCircleOutlined />}
                                onClick={refreshPreview}
                            >
                                刷新
                            </Button>
                        </Tooltip>
                        <Tooltip title="复制代码">
                            <Button
                                icon={<CopyOutlined />}
                                onClick={handleCopy}
                            />
                        </Tooltip>
                        <Tooltip title="互动教程">
                            <Button
                                type="primary"
                                icon={<BookOutlined />}
                                onClick={() => setShowTutorial(true)}
                                style={{
                                    background: 'linear-gradient(45deg, #FF6B6B, #FF8E53)',
                                    borderColor: 'transparent',
                                    fontWeight: 'bold',
                                    boxShadow: '0 2px 4px rgba(255, 107, 107, 0.3)'
                                }}
                            >
                                互动教程
                            </Button>
                        </Tooltip>
                        <Tooltip title="下载 HTML 文件">
                            <Button
                                icon={<DownloadOutlined />}
                                onClick={handleDownload}
                            />
                        </Tooltip>
                        <div style={{ width: 1, height: 24, background: '#f0f0f0', margin: '0 8px' }} />
                        <Tooltip title="插入网页链接">
                            <Button
                                icon={<LinkOutlined />}
                                onClick={handleOpenLinkModal}
                            >
                                插入链接
                            </Button>
                        </Tooltip>
                        {canUseAssets && (
                            <Tooltip title="上传图片、视频、音频，在网页中使用">
                                <Button
                                    icon={<PictureOutlined />}
                                    onClick={() => setShowAssets(true)}
                                >
                                    素材
                                </Button>
                            </Tooltip>
                        )}
                    </Space>
                </div>
                <div className="toolbar-right">
                    <Space>
                        {!readOnly && onSave && (
                            <>
                                <Button
                                    type="primary"
                                    icon={<SaveOutlined />}
                                    onClick={() => handleSave()}
                                    loading={isSaving}
                                >
                                    保存
                                </Button>
                                {hasUnsavedChanges ? (
                                    <span className="save-status unsaved">
                                        <ExclamationCircleOutlined /> 未保存
                                    </span>
                                ) : (
                                    <span className="save-status saved">
                                        <CheckCircleOutlined /> 已保存
                                    </span>
                                )}
                            </>
                        )}
                        {extraActions}
                        {onLinkAssignment && (
                            <Tooltip title="关联作业">
                                <Button icon={<LinkOutlined />} onClick={onLinkAssignment}>
                                    提交作业
                                </Button>
                            </Tooltip>
                        )}
                        {onPublish && (
                            <Tooltip title={isPublished ? '点击修改可见范围或取消发布' : '发布后其他同学可以在作品展示中看到'}>
                                <Button
                                    icon={<CloudUploadOutlined />}
                                    onClick={onPublish}
                                    type={isPublished ? 'default' : 'primary'}
                                    ghost={isPublished}
                                >
                                    {isPublished ? (publishedText || '已发布') : '发布'}
                                </Button>
                            </Tooltip>
                        )}
                        {onHome && (
                            <Tooltip title="返回首页">
                                <Button icon={<HomeOutlined />} onClick={onHome}>
                                    首页
                                </Button>
                            </Tooltip>
                        )}
                    </Space>
                </div>
            </div>

            {/* 编辑器主体 */}
            <div className="html-editor-main">
                {/* 左侧代码编辑区 */}
                <div className="editor-panel code-panel"
                    style={{ flex: `0 0 ${splitRatio}%` }}
                >
                    {/* 合并的工具栏 - 包含标题和快捷标签 */}
                    <div className="code-panel-header">
                        <span className="panel-title"><CodeOutlined /> 代码</span>
                        {!readOnly && (
                            <span className="history-btns">
                                <Tooltip title="撤销（Ctrl+Z）">
                                    <button type="button" className="history-btn" onClick={handleUndo} disabled={!history.canUndo} aria-label="撤销">
                                        <UndoOutlined />
                                    </button>
                                </Tooltip>
                                <Tooltip title="重做（Ctrl+Y）">
                                    <button type="button" className="history-btn" onClick={handleRedo} disabled={!history.canRedo} aria-label="重做">
                                        <RedoOutlined />
                                    </button>
                                </Tooltip>
                            </span>
                        )}
                        <div className="quick-tags-inline">
                            {quickTags.map((item, index) => (
                                <button
                                    key={index}
                                    className="quick-tag-btn"
                                    onClick={() => insertTag(item.tag)}
                                    title={item.tag}
                                >
                                    &lt;{item.label}&gt;
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="html-code-editor-wrapper">
                        <div className="html-line-numbers" ref={lineNumbersRef}>
                            {code.split('\n').map((_, index) => (
                                <div key={index} className="html-line-number">
                                    {index + 1}
                                </div>
                            ))}
                        </div>
                        <textarea
                            ref={textareaRef}
                            className="html-code-textarea"
                            value={code}
                            onChange={handleCodeChange}
                            onKeyDown={handleKeyDown}
                            onScroll={handleScroll}
                            onSelect={() => highlightFromSelection()}
                            readOnly={readOnly}
                            spellCheck={false}
                            placeholder="在此输入 HTML 代码..."
                        />
                    </div>
                </div>

                {/* 分隔条 */}
                <div
                    className={`editor-divider ${isDragging ? 'dragging' : ''}`}
                    onMouseDown={handleMouseDown}
                >
                    <div className="divider-handle"></div>
                </div>

                {/* 右侧：上方预览；有练习提示时下方显示提示 */}
                <div
                    className={`editor-panel preview-panel ${sidePanel ? 'with-side-panel' : ''}`}
                    ref={rightColumnRef}
                >
                    <div
                        className="preview-section"
                        style={sidePanel ? { height: `${previewRatio}%` } : { flex: 1 }}
                    >
                        {/* 浏览器窗口样式的标题栏：三个圆点、地址栏（显示网页标题）、刷新按钮 */}
                        <div className="browser-titlebar">
                            <span className="browser-dots" aria-hidden="true">
                                <i className="dot-close" /><i className="dot-min" /><i className="dot-max" />
                            </span>
                            <div className="browser-address" title="实时预览：修改代码后自动刷新">
                                <EyeOutlined />
                                <span className="browser-address-text">
                                    {inspecting && !inspectInfo ? '点击预览中的元素，查看它的代码（按 Esc 退出）' : (pageTitleOf(code) || '实时预览')}
                                </span>
                                {inspectInfo && (
                                    <span className={`inspect-badge ${inspectInfo.visible ? '' : 'hidden-el'}`}>
                                        &lt;{inspectInfo.name}&gt;{inspectInfo.visible ? '' : ' 在网页中看不到'}
                                    </span>
                                )}
                            </div>
                            <Tooltip title={inspecting ? '退出检查（Esc）' : '检查元素：点击预览中的元素，代码中选中对应的代码；在代码中选中内容，预览中标出对应的元素'}>
                                <button
                                    type="button"
                                    className={`browser-refresh inspect-toggle ${inspecting ? 'active' : ''}`}
                                    aria-label="检查元素"
                                    aria-pressed={inspecting}
                                    onClick={() => setInspecting(on => !on)}
                                >
                                    <AimOutlined />
                                </button>
                            </Tooltip>
                            <Tooltip title="刷新预览">
                                <button type="button" className="browser-refresh" onClick={refreshPreview}>
                                    <PlayCircleOutlined />
                                </button>
                            </Tooltip>
                        </div>
                        <div className="preview-wrapper">
                            <iframe
                                ref={iframeRef}
                                key={previewKey}
                                title="HTML Preview"
                                className="preview-iframe"
                                srcDoc={previewDoc}
                                onLoad={handlePreviewLoad}
                                sandbox="allow-scripts allow-modals allow-forms allow-popups" // 新窗口链接由父窗口打开
                            />
                            {(isDragging || isDraggingRow) && <div className="preview-drag-shield" />}
                        </div>
                    </div>
                    {sidePanel && (
                        <>
                            <div
                                className={`editor-row-divider ${isDraggingRow ? 'dragging' : ''}`}
                                onMouseDown={(e) => { e.preventDefault(); setIsDraggingRow(true); }}
                            >
                                <div className="divider-handle"></div>
                            </div>
                            <div className="side-panel-section">
                                <div className="panel-header">
                                    <BookOutlined /> {sidePanelTitle}
                                </div>
                                <div className="side-panel-body">
                                    {sidePanel}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* 模板选择弹窗 */}
            <Modal
                title="选择模板"
                open={showTemplateModal}
                onCancel={() => setShowTemplateModal(false)}
                footer={null}
                width={600}
            >
                <div className="template-grid">
                    {Object.entries(templates).map(([key, template]) => (
                        <div
                            key={key}
                            className="template-item"
                            onClick={() => applyTemplate(key)}
                        >
                            <div className="template-icon">{template.name.charAt(0)}</div>
                            <div className="template-name">{template.name}</div>
                        </div>
                    ))}
                </div>
            </Modal>

            {/* 插入链接弹窗 */}
            <Modal
                title="插入网页链接"
                open={showLinkModal}
                onCancel={() => setShowLinkModal(false)}
                footer={null}
                width={600}
                className="link-insert-modal"
            >
                <Tabs
                    activeKey={linkModalTab}
                    onChange={(key) => fetchProjectsForLink(key)}
                    items={[
                        {
                            key: 'my',
                            label: <span><UserOutlined />我的作品</span>,
                            children: (
                                <Spin spinning={projectsLoading}>
                                    {myProjects.length === 0 ? (
                                        <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                                            暂无作品
                                        </div>
                                    ) : (
                                        <List
                                            dataSource={myProjects}
                                            renderItem={item => (
                                                <List.Item
                                                    className="project-list-item"
                                                    onClick={() => insertProjectLink(item)}
                                                    style={{ cursor: 'pointer', padding: '10px', borderBottom: '1px solid #f0f0f0' }}
                                                >
                                                    <div style={{ width: '100%' }}>
                                                        <div style={{ fontWeight: 500 }}>{item.name || '未命名网页'}</div>
                                                        <div style={{ fontSize: '12px', color: '#999' }}>
                                                            更新于: {new Date(item.updatedAt).toLocaleDateString()}
                                                            {item.isPublished && <Tag color="green" style={{ marginLeft: 8 }}>已发布</Tag>}
                                                        </div>
                                                    </div>
                                                </List.Item>
                                            )}
                                            style={{ maxHeight: '400px', overflowY: 'auto' }}
                                        />
                                    )}
                                </Spin>
                            )
                        },
                        {
                            key: 'published',
                            label: <span><GlobalOutlined />作品画廊</span>,
                            children: (
                                <Spin spinning={projectsLoading}>
                                    {publishedProjects.length === 0 ? (
                                        <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
                                            暂无已发布作品
                                        </div>
                                    ) : (
                                        <List
                                            dataSource={publishedProjects}
                                            renderItem={item => (
                                                <List.Item
                                                    className="project-list-item"
                                                    onClick={() => insertProjectLink(item)}
                                                    style={{ cursor: 'pointer', padding: '10px', borderBottom: '1px solid #f0f0f0' }}
                                                >
                                                    <div style={{ width: '100%' }}>
                                                        <div style={{ fontWeight: 500 }}>{item.name || '未命名网页'}</div>
                                                        <div style={{ fontSize: '12px', color: '#999' }}>
                                                            作者: {item.creatorName || '未知'} |
                                                            浏览: {item.viewCount || 0}
                                                        </div>
                                                    </div>
                                                </List.Item>
                                            )}
                                            style={{ maxHeight: '400px', overflowY: 'auto' }}
                                        />
                                    )}
                                </Spin>
                            )
                        }
                    ]}
                />
            </Modal>

            {/* 素材抽屉：不遮挡编辑器，可以一边看素材一边写代码 */}
            {canUseAssets && (
                <Drawer
                    title={<Space><PictureOutlined /><span>网页素材</span></Space>}
                    placement="right"
                    width={380}
                    mask={false}
                    onClose={() => setShowAssets(false)}
                    open={showAssets}
                >
                    <AssetPanel
                        projectId={projectId}
                        ensureProjectId={ensureProjectId}
                        activity={assetActivity}
                        readOnly={readOnly}
                        onInsert={insertTag}
                        onChanged={refreshPreview}
                    />
                </Drawer>
            )}

            {/* 教程抽屉 */}
            <Drawer
                title={
                    <Space>
                        <BookOutlined />
                        <span>HTML 互动教程</span>
                    </Space>
                }
                placement="right"
                width={480}
                onClose={() => setShowTutorial(false)}
                open={showTutorial}
                mask={false} // 允许同时操作编辑器
                extra={
                    <Button
                        size="small"
                        disabled={readOnly}
                        // 直接替换全部代码（课时活动中为老师设置的初始代码，否则为空白网页模板）；误点可以撤销
                        onClick={() => applyEdit(resetCode || getDefaultTemplate())}
                    >
                        重置代码
                    </Button>
                }
            >
                <Tabs defaultActiveKey="html">
                    {htmlTutorials.map(category => (
                        <TabPane tab={category.title} key={category.key}>
                            <Collapse accordion defaultActiveKey={['0']}>
                                {category.children.map((item, index) => (
                                    <Panel header={item.title} key={index}>
                                        <div className="tutorial-content">
                                            <div
                                                dangerouslySetInnerHTML={{ __html: item.content }}
                                                style={{ marginBottom: '12px', lineHeight: '1.6', color: '#555' }}
                                            />

                                            <div className="tutorial-code-block" style={{
                                                position: 'relative',
                                                background: '#f6f8fa',
                                                border: '1px solid #d0d7de',
                                                borderRadius: '6px',
                                                padding: '12px',
                                                marginBottom: '12px'
                                            }}>
                                                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'Consolas, monospace', fontSize: '13px' }}>
                                                    {item.code}
                                                </pre>
                                            </div>

                                            <Space>
                                                <Button
                                                    type="primary"
                                                    size="small"
                                                    icon={<CodeOutlined />}
                                                    onClick={() => insertTag(item.code)}
                                                >
                                                    插入代码
                                                </Button>
                                                <Button
                                                    size="small"
                                                    icon={<CopyOutlined />}
                                                    onClick={() => {
                                                        navigator.clipboard.writeText(item.code);
                                                        antMessage.success('代码已复制');
                                                    }}
                                                >
                                                    复制
                                                </Button>
                                            </Space>
                                        </div>
                                    </Panel>
                                ))}
                            </Collapse>
                        </TabPane>
                    ))}
                </Tabs>
                <div style={{ marginTop: 20, padding: '10px', background: '#e6f7ff', borderRadius: 4, fontSize: 13 }}>
                    <p style={{ marginBottom: 5 }}><b>学习提示：</b></p>
                    <ul style={{ paddingLeft: 20, margin: 0 }}>
                        <li>点击"插入代码"会将代码添加到当前光标位置。</li>
                        <li>你可以尝试修改代码中的文字和数值。</li>
                        <li>随时点击"刷新"按钮查看最新效果。</li>
                    </ul>
                </div>
            </Drawer>
        </div>
    );
};

export default HtmlEditor;
