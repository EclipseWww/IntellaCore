import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Button, Spin, Alert, Tag, Tooltip, message } from 'antd';
import { SendOutlined, ExportOutlined } from '@ant-design/icons';
import HtmlEditor from '../../HtmlEditor';
import MarkdownRenderer from '../../shared/MarkdownRenderer';
import htmlProjectAPI from '../../../services/htmlProjectAPI';
import { getActivityInstructions } from '../../../utils/activityTypes';
import { isRevisionConflict, conflictLatest, askConflictResolution, handledError } from '../../HtmlEditor/saveConflict';

const DEFAULT_CODE = `<!DOCTYPE html>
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

const formatTime = value => (value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '');

/**
 * 课时中的 HTML 活动（学生端）
 * 左侧代码编辑，右侧上方实时预览，右侧下方显示教师的练习提示。
 * 网页随编辑自动保存到“我的网页”并关联到本活动，点击“提交作业”后教师可以批阅。
 */
const HtmlActivity = ({ lessonId, activity, submission, readOnlySubmit = false, onSubmitSuccess }) => {
    const activityId = activity._id;
    const assetActivity = useMemo(() => ({ lessonId, activityId }), [lessonId, activityId]);
    const [loading, setLoading] = useState(true);
    const [project, setProject] = useState(null);
    const [initialCode, setInitialCode] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const latestCode = useRef('');
    // 编辑基于的版本号，保存时交给服务器检查是否被别处改过
    const revisionRef = useRef(0);
    const projectRef = useRef(null);
    projectRef.current = project;
    // 载入最新版本时换 key，让编辑器重新加载代码
    const [editorKey, setEditorKey] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        htmlProjectAPI.getActivityProject(lessonId, activityId)
            .then(result => {
                if (cancelled) return;
                const existing = result?.data || null;
                const code = existing?.code || activity.htmlSettings?.starterCode || DEFAULT_CODE;
                setProject(existing);
                setInitialCode(code);
                latestCode.current = code;
                revisionRef.current = existing?.revision || 0;
            })
            .catch(error => {
                console.error('获取HTML活动网页失败:', error);
                if (cancelled) return;
                message.error('加载网页失败，请刷新页面重试');
                const code = activity.htmlSettings?.starterCode || DEFAULT_CODE;
                setInitialCode(code);
                latestCode.current = code;
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
        // 只在切换活动时重新加载；教师修改初始代码后学生刷新页面即可看到
    }, [lessonId, activityId]);

    // 自动保存和提交可能同时触发，依次执行，避免第一次保存时重复创建网页
    const saveChain = useRef(Promise.resolve());
    const save = useCallback((code) => {
        const run = async () => {
            let result;
            try {
                result = await htmlProjectAPI.saveActivityProject(lessonId, activityId, code, revisionRef.current);
            } catch (error) {
                if (!isRevisionConflict(error)) throw error;
                // 别的窗口或电脑上保存过：让学生选择覆盖还是载入最新版本
                const latest = conflictLatest(error);
                revisionRef.current = latest?.revision || 0;
                if (await askConflictResolution() === 'overwrite') return run();
                setProject(prev => ({ ...(prev || { _id: latest._id }), code: latest.code, revision: latest.revision }));
                setInitialCode(latest.code);
                latestCode.current = latest.code;
                setEditorKey(k => k + 1);
                throw handledError();
            }
            if (!result?.success) throw new Error(result?.message || '保存失败');
            revisionRef.current = result.data.revision || 0;
            setProject(result.data);
            if (result.unpublished) message.warning(result.message);
            return result.data;
        };
        const next = saveChain.current.catch(() => {}).then(run);
        saveChain.current = next;
        return next;
    }, [lessonId, activityId]);

    const handleSubmit = async () => {
        setSubmitting(true);
        try {
            // 先保存最新代码，再提交
            const saved = await save(latestCode.current);
            const result = await htmlProjectAPI.linkAssignment(saved._id, { lessonId, activityId });
            if (!result?.success) throw new Error(result?.message);
            setProject(result.data);
            message.success('作业提交成功！');
            onSubmitSuccess && onSubmitSuccess();
        } catch (error) {
            if (error.handled) {
                message.info('已载入最新版本，请检查后再提交');
                return;
            }
            console.error('提交HTML作业失败:', error);
            message.error(error.response?.data?.message || '提交失败，请稍后重试');
        } finally {
            setSubmitting(false);
        }
    };

    // 上传素材需要网页 ID：还没保存过就先保存一次
    const ensureProjectId = async () => projectRef.current?._id || (await save(latestCode.current))._id;

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 400 }}>
                <Spin tip="加载编辑器中..." />
            </div>
        );
    }

    // 活动说明统一保存在 content；旧数据在 htmlSettings.instructions
    const instructions = getActivityInstructions(activity);
    const submittedAt = submission?.submittedAt || project?.linkedAssignment?.submittedAt;
    const grade = submission?.grade;
    const submittedCode = project?.linkedAssignment?.submittedCode;
    const changedSinceSubmit = submittedCode != null && project?.code !== submittedCode;

    const sidePanel = (
        <div className="html-activity-hints">
            {submittedAt && (
                <Alert
                    type={changedSinceSubmit ? 'warning' : 'success'}
                    showIcon
                    style={{ marginBottom: 12 }}
                    message={
                        <span>
                            已提交于 {formatTime(submittedAt)}
                            {grade?.score != null && <Tag color="blue" style={{ marginLeft: 8 }}>得分 {grade.score}</Tag>}
                        </span>
                    }
                    description={
                        <>
                            {changedSinceSubmit && <div>提交后又修改过，老师看到的还是提交时的网页，改好后请点“重新提交”。</div>}
                            {grade?.feedback && <div>教师评语：{grade.feedback}</div>}
                        </>
                    }
                />
            )}
            {instructions
                ? <MarkdownRenderer content={instructions} />
                : <div style={{ color: '#999' }}>老师没有填写练习提示，按照课堂要求完成网页即可。</div>}
        </div>
    );

    const extraActions = (
        <>
            {project?._id && (
                <Tooltip title="在完整的网页编辑器中打开（可发布作品）">
                    <Button
                        icon={<ExportOutlined />}
                        onClick={() => window.open(`/student/html-editor/${project._id}`, '_blank')}
                    />
                </Tooltip>
            )}
            {!readOnlySubmit && (
                <Button
                    type="primary"
                    icon={<SendOutlined />}
                    loading={submitting}
                    onClick={handleSubmit}
                    style={{ background: '#52c41a', borderColor: '#52c41a' }}
                >
                    {submittedAt ? '重新提交' : '提交作业'}
                </Button>
            )}
        </>
    );

    return (
        <div style={{ height: 'calc(100vh - 70px)', minHeight: 520 }}>
            <HtmlEditor
                key={`${activityId}-${editorKey}`}
                projectId={project?._id}
                assetActivity={assetActivity}
                ensureProjectId={ensureProjectId}
                resetCode={activity.htmlSettings?.starterCode || undefined}
                initialCode={initialCode}
                title={activity.title || 'HTML 网页'}
                onChange={code => { latestCode.current = code; }}
                onSave={save}
                autoSave
                sidePanel={sidePanel}
                sidePanelTitle="练习提示"
                extraActions={extraActions}
                style={{ height: '100%' }}
            />
        </div>
    );
};

export default HtmlActivity;
