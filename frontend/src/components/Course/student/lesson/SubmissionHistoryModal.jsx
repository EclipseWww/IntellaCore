import React, { useEffect, useRef, useState } from 'react';
import { Button, Empty, List, Modal, Space, Spin, Typography } from 'antd';
import { CheckCircleOutlined, FileTextOutlined, FormOutlined } from '@ant-design/icons';
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter';
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python';
import { docco } from 'react-syntax-highlighter/dist/esm/styles/hljs';
import api from '../../../../services/api';
import AutoGradeFeedback from '../AutoGradeFeedback';
import { getAutoGrade, isManualGrade } from '../../../../utils/submissionGrading';
import { formatDateTime, isPythonFile } from './lessonHelpers';

SyntaxHighlighter.registerLanguage('python', python);

const { Text, Paragraph } = Typography;

const hasOfficeAutoGrade = submission => !!(getAutoGrade(submission, 'pptAutoGrade') || getAutoGrade(submission, 'excelAutoGrade'));
const plainScore = submission => submission.grade?.score ?? submission.aiGrade?.score;
// PPT、Excel 自动评分的结果由 AutoGradeFeedback 显示；教师人工评分后显示教师给的分数
const showPlainGrade = submission => !hasOfficeAutoGrade(submission) || isManualGrade(submission);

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

const PythonCode = ({ state }) => {
  if (!state || state.loading) return <div className="submission-code-loading"><Spin size="small" /> 加载代码中…</div>;
  if (state.error) return <Text type="secondary">代码加载失败，可以点文件名下载查看。</Text>;
  return (
    <div className="submission-code">
      <SyntaxHighlighter
        language="python"
        style={docco}
        showLineNumbers
        wrapLongLines
        customStyle={{ margin: 0, padding: 16, maxHeight: 240, overflow: 'auto', fontSize: 14, lineHeight: 1.5, backgroundColor: '#fff' }}
        lineNumberStyle={{ minWidth: '3em', paddingRight: '1em', color: '#666', userSelect: 'none' }}
      >
        {state.text || '# 空文件'}
      </SyntaxHighlighter>
    </div>
  );
};

/**
 * 练习作业的提交记录与评分结果。
 * onResubmit：PPT、Excel 自动评分后可以“修改后重新提交”；为空时不显示该按钮。
 */
const SubmissionHistoryModal = ({ open, onClose, submissions = [], onDownload, onResubmit, uploading }) => {
  const codes = usePythonCode(open, submissions);
  const graded = submissions.some(item => plainScore(item) != null || hasOfficeAutoGrade(item));

  return (
    <Modal
      title={graded ? '作业得分详情' : '作业提交记录'}
      open={open}
      onCancel={onClose}
      width={900}
      className="assignment-feedback-modal"
      rootClassName="assignment-feedback-root"
      footer={null}
      styles={{ body: { maxHeight: '74vh', overflowY: 'auto', padding: '8px 0 0' } }}
    >
      {submissions.length === 0 ? <Empty description="暂无提交记录" /> : (
        <div className="assignment-feedback-records">
          {submissions.map(submission => {
            const file = submission.content?.file;
            const score = plainScore(submission);
            const feedback = submission.grade?.feedback || submission.aiGrade?.feedback;
            return (
              <section key={submission._id} className="assignment-feedback-record">
                <div className="submission-record-head">
                  <Space wrap size={[16, 8]}>
                    <span><Text type="secondary">提交时间：</Text>{formatDateTime(submission.submittedAt)}</span>
                    {file?.originalName && (
                      <Button type="link" size="small" icon={<FileTextOutlined />} className="submission-file-link" onClick={() => onDownload(file)} title={file.originalName}>
                        {file.originalName}
                      </Button>
                    )}
                  </Space>
                  {score != null && showPlainGrade(submission) && (
                    <Text strong className="submission-score"><CheckCircleOutlined /> 得分：{score} 分</Text>
                  )}
                </div>

                {isPythonFile(file) && <PythonCode state={codes[submission._id]} />}

                <AutoGradeFeedback submission={submission} />
                {onResubmit && !isManualGrade(submission) && hasOfficeAutoGrade(submission) && (
                  <div className="submission-resubmit">
                    <Button type="primary" icon={<FormOutlined />} loading={uploading} disabled={uploading} onClick={onResubmit}>修改后重新提交</Button>
                  </div>
                )}

                {feedback && showPlainGrade(submission) && (
                  <div className="submission-feedback">
                    <Text type="secondary" strong>评语：</Text>
                    <Paragraph style={{ margin: '8px 0' }}>{feedback}</Paragraph>
                    {submission.aiGrade?.suggestions?.length > 0 && (
                      <>
                        <Text type="secondary" strong>改进建议：</Text>
                        <List
                          size="small"
                          dataSource={submission.aiGrade.suggestions}
                          renderItem={(item, index) => <List.Item><Text type="secondary">{index + 1}. </Text>{item}</List.Item>}
                        />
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
