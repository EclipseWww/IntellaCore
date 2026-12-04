import React, { forwardRef, useRef, useState } from 'react';
import { Button, Progress, Tag, Typography, Upload, message } from 'antd';
import { CheckCircleOutlined, HistoryOutlined, InboxOutlined, LockOutlined } from '@ant-design/icons';
import { courseManagementAPI } from '../../../../services/api';
import { getAutoGrade, isManualGrade } from '../../../../utils/submissionGrading';
import SubmissionHistoryModal from './SubmissionHistoryModal';
import { formatDateTime, formatList, isAllowedFile } from './lessonHelpers';

const { Text } = Typography;

/** 最近一次提交的得分情况（标题栏和提交区共用） */
export function practiceSummary(submissions = []) {
  const latest = submissions[0] || null;
  const score = latest?.grade?.score ?? latest?.aiGrade?.score;
  return {
    latest,
    score: score ?? null,
    automatic: getAutoGrade(latest, 'pptAutoGrade') || getAutoGrade(latest, 'excelAutoGrade'),
    locked: isManualGrade(latest)
  };
}

/** 得分标签：已评分显示分数，PPT/Excel 自动评分未复核时显示暂计分 */
export const PracticeScoreTag = ({ submissions }) => {
  const { score, automatic } = practiceSummary(submissions);
  if (score != null) return <Tag color="green" className="practice-score-tag"><CheckCircleOutlined /> 得分：{score}/10</Tag>;
  if (automatic) return <Tag color="orange">暂计：{automatic.score}/10 · 待复核</Tag>;
  return null;
};

/**
 * 练习作业的提交区：放在活动说明下方，写明需要的文件格式，可以点选或拖入文件，显示上传进度和最近一次提交。
 */
const PracticeSubmission = forwardRef(({ activity, courseId, unitId, lessonId, submissions = [], onSubmitted, onDownload }, ref) => {
  const [uploading, setUploading] = useState(false);
  const [percent, setPercent] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const inputRef = useRef(null);
  const formats = activity.allowedFormats || [];
  const { latest, locked } = practiceSummary(submissions);

  const upload = async (file) => {
    if (uploading) return;
    if (locked) {
      message.warning('作业已由教师人工评分，不能重新提交覆盖');
      return;
    }
    if (!formats.length) {
      message.error('老师还没有设置允许提交的文件格式');
      return;
    }
    if (!isAllowedFile(file.name, formats)) {
      message.error(`请提交 ${formatList(formats)} 格式的文件，你选择的是“${file.name}”`);
      return;
    }
    const formData = new FormData();
    formData.append('file', file);
    setUploading(true);
    setPercent(0);
    try {
      const result = await courseManagementAPI.submitAssignment(courseId, unitId, lessonId, activity._id, formData, {
        onUploadProgress: event => { if (event.total) setPercent(Math.round((event.loaded / event.total) * 100)); }
      });
      if (result.autoGradeError) message.warning(result.autoGradeError);
      else if (result.submission?.grade?.score != null) message.success(`自动评阅完成：${result.submission.grade.score}/10 分`);
      else message.success(result.message || '作业提交成功');
      await onSubmitted?.(activity._id);
      if (result.submission?.pptAutoGrade?.score != null || result.submission?.excelAutoGrade?.score != null) setHistoryOpen(true);
    } catch (error) {
      message.error(error.response?.data?.message || '提交作业失败，请稍后重试');
    } finally {
      setUploading(false);
    }
  };

  const pickFile = () => inputRef.current?.click();

  return (
    <section className="practice-submission" ref={ref}>
      <div className="lesson-section-title">提交作业</div>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={formats.map(format => `.${String(format).toLowerCase()}`).join(',')}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) upload(file);
        }}
      />
      {locked ? (
        <div className="practice-locked"><LockOutlined /> 老师已经评分，不能再重新提交。</div>
      ) : (
        <Upload.Dragger
          className="practice-dragger"
          multiple={false}
          showUploadList={false}
          accept={formats.map(format => `.${String(format).toLowerCase()}`).join(',')}
          disabled={uploading}
          beforeUpload={file => { upload(file); return Upload.LIST_IGNORE; }}
        >
          <p className="ant-upload-drag-icon"><InboxOutlined /></p>
          <p className="ant-upload-text">{latest ? '点击或把文件拖到这里，重新提交' : '点击或把文件拖到这里提交作业'}</p>
          <p className="ant-upload-hint">
            {formats.length ? `请提交 ${formatList(formats)} 格式的文件` : '老师还没有设置允许提交的文件格式'}
            {latest && '，重新提交会覆盖上一次'}
          </p>
        </Upload.Dragger>
      )}
      {uploading && <Progress percent={percent} size="small" status="active" className="practice-progress" />}
      {latest && (
        <div className="practice-latest">
          <Text type="secondary">最近一次提交：{formatDateTime(latest.submittedAt)}</Text>
          {latest.content?.file?.originalName && <Text className="practice-latest-file" ellipsis>{latest.content.file.originalName}</Text>}
          <PracticeScoreTag submissions={submissions} />
          <Button icon={<HistoryOutlined />} onClick={() => setHistoryOpen(true)}>
            {practiceSummary(submissions).score != null || practiceSummary(submissions).automatic ? '查看评分结果' : '查看提交记录'}
          </Button>
        </div>
      )}
      <SubmissionHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        submissions={submissions}
        onDownload={file => onDownload(file, { assignment: true })}
        onResubmit={locked ? null : pickFile}
        uploading={uploading}
      />
    </section>
  );
});

export default PracticeSubmission;
