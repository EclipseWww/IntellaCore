import React, { useEffect, useRef, useState } from 'react';
import { Button, Empty, Modal, Spin, Tooltip } from 'antd';
import { DownloadOutlined, FileTextOutlined, FormOutlined } from '@ant-design/icons';
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import { docco } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import api from '../../../../services/api';
import AutoGradeFeedback from '../AutoGradeFeedback';
import { getAutoGrade, isManualGrade } from '../../../../utils/submissionGrading';
import { formatDateTime, isPythonFile } from './lessonHelpers';
import './SubmissionHistoryModal.css';

SyntaxHighlighter.registerLanguage('python', python);

const hasOfficeAutoGrade = submission => !!(getAutoGrade(submission, 'pptAutoGrade') || getAutoGrade(submission, 'excelAutoGrade'));
const plainScore = submission => submission.grade?.score ?? submission.aiGrade?.score;
// PPT、Excel 自动评分的结果由 AutoGradeFeedback 显示；教师人工评分后显示教师给的分数
const showPlainGrade = submission => !hasOfficeAutoGrade(submission) || isManualGrade(submission);

export const formatFileSize = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/** 提交的 Python 文件内容（每次提交分别加载，旧的提交也能看到代码） */
function usePythonCode(open, submissions) {
  const [codes, setCodes] = useState({}); // { [submissionId]: { loading, text, error } }
  const requestedRef = useRef(new Set());
  useEffect(() => {
    if (!open) return;
    submissions.filter(item => isPythonFile(item.content?.file) && !requestedRef.current.has(item._id)).forEach(item => {
      requestedRef.current.add(item._id);
      setCodes(prev => ({ ...prev, [item._id]: { loading: true } }));
      api.get(`/submissions/${item._id}/preview`, { responseType: 'text', transformResponse: data => data })
        .then(response => setCodes(prev => ({ ...prev, [item._id]: { text: response.data || '' } })))
        .catch(() => {
          requestedRef.current.delete(item._id);
          setCodes(prev => ({ ...prev, [item._id]: { error: true } }));
        });
    });
  }, [open, submissions]);
  return codes;
}

const PythonCode = ({ state, name }) => (
  <div className="submission-code">
    <div className="submission-code-head">{name || '代码'}</div>
    {!state || state.loading ? (
      <div className="submission-code-state"><Spin size="small" /> 加载中…</div>
    ) : state.error ? (
      <div className="submission-code-state">代码加载失败，可下载文件查看</div>
    ) : (
      <SyntaxHighlighter
        language="python"
        style={docco}
        showLineNumbers
        wrapLongLines
        customStyle={{ margin: 0, padding: '12px 16px', maxHeight: 280, overflow: 'auto', fontSize: 13, lineHeight: 1.6, backgroundColor: '#fff' }}
        lineNumberStyle={{ minWidth: '2.5em', paddingRight: '1em', color: '#aab4ae', userSelect: 'none' }}
      >
        {(state.text || '').replace(/\s+$/, '') || '# 空文件'}
      </SyntaxHighlighter>
    )}
  </div>
);

const FileChip = ({ file, onDownload }) => (
  <button type="button" className="submission-file" onClick={() => onDownload(file)} title={`下载 ${file.originalName}`}>
    <FileTextOutlined className="submission-file-icon" />
    <span className="submission-file-name">{file.originalName}</span>
    {file.size ? <span className="submission-file-size">{formatFileSize(file.size)}</span> : null}
    <DownloadOutlined className="submission-file-download" />
  </button>
);

/**
 * 作业的提交记录与评分结果（课时页和学生首页共用）。
 * heading：{ title, meta } 显示在记录上方（学生首页用来标明是哪个活动）；
 * onResubmit：PPT、Excel 自动评分后可以“修改后重新提交”；为空时不显示该按钮。
 */
const SubmissionHistoryModal = ({ open, onClose, submissions = [], onDownload, onResubmit, uploading, heading }) => {
  const codes = usePythonCode(open, submissions);
  const graded = submissions.some(item => plainScore(item) != null || hasOfficeAutoGrade(item));
  const many = submissions.length > 1;

  return (
    <Modal
      title={graded ? '作业得分详情' : '作业提交记录'}
      open={open}
      onCancel={onClose}
      width={820}
      className="assignment-feedback-modal"
      rootClassName="assignment-feedback-root"
      footer={null}
      styles={{ body: { maxHeight: '74vh', overflowY: 'auto', padding: '4px 0 0' } }}
    >
      {heading?.title && (
        <div className="submission-heading">
          <div className="submission-heading-title">{heading.title}</div>
          {heading.meta && <div className="submission-heading-meta">{heading.meta}</div>}
        </div>
      )}
      {submissions.length === 0 ? <Empty description="暂无提交记录" /> : (
        <div className="assignment-feedback-records">
          {submissions.map((submission, index) => {
            const file = submission.content?.file;
            const score = plainScore(submission);
            const byTeacher = submission.grade?.score != null;
            const feedback = submission.grade?.feedback || submission.aiGrade?.feedback;
            const feedbackByTeacher = !!submission.grade?.feedback;
            const suggestions = submission.aiGrade?.suggestions || [];
            return (
              <section key={submission._id} className="assignment-feedback-record" data-testid="submission-record">
                <div className="submission-record-head">
                  <div className="submission-record-main">
                    <div className="submission-record-time">
                      {many && <span className="submission-record-index">第 {submissions.length - index} 次</span>}
                      {formatDateTime(submission.submittedAt)} 提交
                    </div>
                    {file?.originalName && <FileChip file={file} onDownload={onDownload} />}
                  </div>
                  {score != null && showPlainGrade(submission) && (
                    <Tooltip title={byTeacher ? '' : 'AI 评分，老师可能还会调整'}>
                      <div className="submission-score">
                        <b>{score}</b><small>分</small>
                        {!byTeacher && <span className="submission-score-source">AI 评分</span>}
                      </div>
                    </Tooltip>
                  )}
                </div>

                {isPythonFile(file) && <PythonCode state={codes[submission._id]} name={file.originalName} />}

                <AutoGradeFeedback submission={submission} />
                {onResubmit && !isManualGrade(submission) && hasOfficeAutoGrade(submission) && (
                  <div className="submission-resubmit">
                    <Button type="primary" icon={<FormOutlined />} loading={uploading} disabled={uploading} onClick={onResubmit}>修改后重新提交</Button>
                  </div>
                )}

                {feedback && showPlainGrade(submission) && (
                  <div className="submission-feedback">
                    <div className="submission-feedback-label">{feedbackByTeacher ? '老师评语' : 'AI 评语'}</div>
                    <p>{feedback}</p>
                    {suggestions.length > 0 && (
                      <>
                        <div className="submission-feedback-label">改进建议</div>
                        <ol>{suggestions.map((item, i) => <li key={i}>{item}</li>)}</ol>
                      </>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </Modal>
  );
};

export default SubmissionHistoryModal;
