import React, { useEffect, useState } from 'react';
import { Button, Card, Empty, List, Space, Spin, Tag, Typography, message } from 'antd';
import { quizAPI } from '../../../../services/api';
import MarkdownRenderer from '../../../shared/MarkdownRenderer';

const { Title, Text } = Typography;

const quizIdOf = (activity) => {
  const quiz = activity?.quizSettings?.quiz;
  return quiz && typeof quiz === 'object' ? quiz._id : quiz;
};

// 规范化题目结构（与 Quiz.jsx 中一致）
const normalizeQuestions = (quizData) => (quizData.questions || []).map(q => {
  if (!q.questionId) return null;
  if (typeof q.questionId !== 'object') {
    return { _id: q._id, order: q.order, type: 'SINGLE_CHOICE', options: [], content: '此题目数据异常，请刷新页面或联系管理员' };
  }
  return { ...q.questionId, _id: q._id, order: q.order, type: q.questionId.type || 'SINGLE_CHOICE', options: q.questionId.options || [] };
}).filter(Boolean).sort((a, b) => a.order - b.order);

/** 教师模拟学生时的“讲题模式”：逐题显示题目，可以显示答案和解析 */
const QuizTeachPanel = ({ activity, onVideoLinkClick }) => {
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAnswers, setShowAnswers] = useState(false);

  const quizId = quizIdOf(activity);
  useEffect(() => {
    if (!quizId) {
      message.error('未配置测验');
      setLoading(false);
      return;
    }
    setLoading(true);
    quizAPI.quizzes.getById(quizId)
      .then(resp => setQuestions(normalizeQuestions(resp.data || resp)))
      .catch(() => message.error('加载测验详情失败'))
      .finally(() => setLoading(false));
  }, [quizId]);

  const q = questions[index];
  return (
    <Card className="quiz-teach-panel">
      <Space direction="vertical" style={{ width: '100%' }} size="large">
        <div className="quiz-teach-head">
          <Title level={4} style={{ margin: 0 }}>讲题模式</Title>
          <Space>
            <Button onClick={() => setIndex(i => Math.max(0, i - 1))} disabled={index === 0}>上一题</Button>
            <Button type="primary" onClick={() => setIndex(i => Math.min(questions.length - 1, i + 1))} disabled={index >= questions.length - 1}>下一题</Button>
            <Button type={showAnswers ? 'default' : 'primary'} onClick={() => setShowAnswers(!showAnswers)}>{showAnswers ? '关闭答案' : '显示答案'}</Button>
          </Space>
        </div>
        {loading ? <div style={{ textAlign: 'center', padding: 24 }}><Spin /></div>
          : !q ? <Empty description="暂无题目" />
            : (
              <>
                <div className="quiz-markdown-content">
                  <MarkdownRenderer content={q.content} hideCopyButton onVideoLinkClick={onVideoLinkClick} />
                </div>
                {q.type !== 'PSYCHOLOGICAL_SCALE' ? (
                  <List
                    dataSource={q.options || []}
                    renderItem={(opt, optIndex) => (
                      <List.Item key={opt._id} style={{ padding: '8px 12px' }}>
                        <Space style={{ width: '100%', alignItems: 'flex-start' }}>
                          <Text strong style={{ width: 20 }}>{String.fromCharCode(65 + optIndex)}.</Text>
                          <div className="quiz-markdown-content" style={{ flex: 1 }}>
                            <MarkdownRenderer content={opt.content} hideCopyButton onVideoLinkClick={onVideoLinkClick} />
                          </div>
                          {showAnswers && opt.isCorrect && <Tag color="success">正确</Tag>}
                        </Space>
                      </List.Item>
                    )}
                  />
                ) : <Text type="secondary">量表题</Text>}
                {showAnswers && q.explanation && (
                  <div className="quiz-teach-explanation">
                    <Text strong style={{ display: 'block', marginBottom: 8 }}>解析</Text>
                    <div className="quiz-markdown-content explanation">
                      <MarkdownRenderer content={q.explanation} hideCopyButton onVideoLinkClick={onVideoLinkClick} />
                    </div>
                  </div>
                )}
              </>
            )}
      </Space>
    </Card>
  );
};

export { quizIdOf };
export default QuizTeachPanel;
