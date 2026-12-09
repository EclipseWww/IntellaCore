import React, { useMemo, useState } from 'react';
import { Card, Typography, Button, Progress, Segmented, Empty, Tooltip } from 'antd';
import { CheckOutlined, CloseOutlined, ClockCircleOutlined, RedoOutlined } from '@ant-design/icons';
import MarkdownRenderer from '../../shared/MarkdownRenderer';
import './QuizResult.css';
import { getResultQuestions } from './resultQuestions';

const { Text } = Typography;

const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const TYPE_LABELS = {
  SINGLE_CHOICE: '单选',
  MULTIPLE_CHOICE: '多选',
  TRUE_FALSE: '判断',
  PSYCHOLOGICAL_SCALE: '量表',
};

const formatTime = (time) => (time ? new Date(time).toLocaleString() : '');

// 量表选项标签
const getScaleOptions = (question) => {
  const level = question?.scaleLevel || (Array.isArray(question?.scaleLabels) ? question.scaleLabels.length : 5);
  if (Array.isArray(question?.scaleLabels) && question.scaleLabels.length === level) return question.scaleLabels;
  return Array.from({ length: level }, (_, i) => `${i + 1}`);
};

// 选中的全部选项 ID（多选题有多个，旧记录只有 selectedOption）
const selectedIdsOf = (answer) => (answer.selectedOptions?.length
  ? answer.selectedOptions.map(String)
  : (answer.selectedOption ? [String(answer.selectedOption)] : []));

/** 量表题：单题显示评分点，矩阵题显示表格 */
const ScaleAnswer = ({ question, answer }) => {
  const labels = getScaleOptions(question);
  if (answer.matrixAnswers) {
    return (
      <div className="qr-scale-table-wrap">
        <table className="qr-scale-table">
          <thead>
            <tr>
              <th />
              {labels.map((label, i) => <th key={i}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {Object.entries(answer.matrixAnswers).map(([rowKey, idx]) => (
              <tr key={rowKey}>
                <td>{(question.matrixRows || []).find(x => String(x.id || '') === rowKey)?.content || rowKey}</td>
                {labels.map((_, i) => (
                  <td key={i}><span className={`qr-dot${Number(idx) === i ? ' is-on' : ''}`} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="qr-scale">
      {labels.map((label, i) => (
        <div key={i} className={`qr-scale-item${Number(answer.scaleValue) - 1 === i ? ' is-on' : ''}`}>
          <span className="qr-dot" />
          <span className="qr-scale-label">{label}</span>
        </div>
      ))}
    </div>
  );
};

/** 一道选择题/判断题的选项列表 */
const OptionList = ({ question, answer, showAnswers, answerLabel }) => {
  const selectedIds = selectedIdsOf(answer);
  return (
    <div className="qr-options">
      {(question.options || []).map((option, index) => {
        const isCorrect = showAnswers && option.isCorrect;
        const isSelected = selectedIds.includes(String(option._id));
        let state = '';
        if (isCorrect) state = 'is-correct';
        else if (isSelected) state = showAnswers ? 'is-wrong' : 'is-picked';
        return (
          <div key={option._id || index} className={`qr-option ${state}`}>
            <span className="qr-option-letter">{OPTION_LABELS[index]}</span>
            <div className="qr-option-body quiz-markdown-content">
              <MarkdownRenderer content={option.content} hideCopyButton />
            </div>
            <span className="qr-option-marks">
              {isSelected && (
                <span className="qr-mark is-picked">
                  {showAnswers && (isCorrect ? <CheckOutlined /> : <CloseOutlined />)}
                  {answerLabel}
                </span>
              )}
              {isCorrect && !isSelected && <span className="qr-mark is-answer"><CheckOutlined />正确答案</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const QuizResult = ({ submission, quiz, settings, canAttemptAgain, answerLabel = '你的答案' }) => {
  const [filter, setFilter] = useState('all');

  const submissionData = submission?.submission || submission || {};
  const { score, submitTime } = submissionData;
  const answers = useMemo(() => submissionData.answers || [], [submissionData.answers]);
  const questions = useMemo(
    () => getResultQuestions(quiz?.questions || [], answers, submission?.questions || []),
    [quiz?.questions, answers, submission?.questions]
  );

  if (!submission || !quiz) {
    return <Card loading />;
  }

  const quizSettings = quiz.settings || {};
  const showAnswers = settings?.showAnswerAfterSubmit ?? quizSettings.showAnswerAfterSubmit;
  const showScore = settings?.showScoreAfterSubmit ?? quizSettings.showScoreAfterSubmit;
  const isScaleTest = Boolean(quiz.isScaleTest);

  // 每道题：题目、答案、是否计对错
  const items = answers.map((answer, index) => {
    const question = questions.find(q => String(q.originalQuestionId) === String(answer.questionId));
    const graded = !isScaleTest && question?.type !== 'PSYCHOLOGICAL_SCALE';
    return { index, answer, question, graded, correct: graded && !!answer.isCorrect };
  });
  const gradedItems = items.filter(item => item.graded);
  const correctCount = gradedItems.filter(item => item.correct).length;
  const wrongCount = gradedItems.length - correctCount;
  const totalCount = submission.totalCount || gradedItems.length || quiz.questions?.length || 0;
  const accuracy = submission.accuracy ?? (totalCount > 0 ? (correctCount / totalCount) * 100 : 0);
  const showDetails = showAnswers || showScore;
  const showMarks = showScore && !isScaleTest;
  const visibleItems = filter === 'wrong' ? items.filter(item => item.graded && !item.correct) : items;

  const scrollTo = (index) => {
    if (filter === 'wrong' && items[index]?.correct) setFilter('all');
    setTimeout(() => document.getElementById(`qr-q-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  return (
    <div className="quiz-result">
      {/* 成绩概览 */}
      <div className="qr-summary">
        {showMarks ? (
          <>
            <Progress
              type="circle"
              size={104}
              percent={Math.round(accuracy)}
              status={accuracy >= 100 ? 'success' : 'normal'}
              format={p => <span className="qr-ring-text"><strong>{p}%</strong><small>正确率</small></span>}
            />
            <div className="qr-summary-main">
              <div className="qr-score"><span>得分</span><strong>{score}</strong></div>
              <div className="qr-stats">
                <span className="qr-stat is-correct"><CheckOutlined />答对 {correctCount}</span>
                <span className="qr-stat is-wrong"><CloseOutlined />答错 {wrongCount}</span>
                <span className="qr-stat"><ClockCircleOutlined />{formatTime(submitTime)}</span>
              </div>
            </div>
          </>
        ) : (
          <div className="qr-summary-main">
            <div className="qr-summary-title">{isScaleTest ? '问卷已提交' : '已提交'}</div>
            <div className="qr-stats">
              <span className="qr-stat"><ClockCircleOutlined />{formatTime(submitTime)}</span>
              <Text type="secondary">{isScaleTest ? '不计对错和分数' : '成绩暂未公布'}</Text>
            </div>
          </div>
        )}
        {canAttemptAgain && (
          <Button type="primary" icon={<RedoOutlined />} className="qr-retry" onClick={() => window.location.reload()}>
            再次作答
          </Button>
        )}
      </div>

      {/* 答题卡：点题号跳到该题 */}
      {showDetails && items.length > 0 && (
        <div className="qr-toolbar">
          <div className="qr-sheet">
            {items.map(item => (
              <Tooltip key={item.index} title={`第 ${item.index + 1} 题`} mouseEnterDelay={0.4}>
                <button
                  type="button"
                  className={`qr-sheet-cell${showMarks && item.graded ? (item.correct ? ' is-correct' : ' is-wrong') : ''}`}
                  onClick={() => scrollTo(item.index)}
                >
                  {item.index + 1}
                </button>
              </Tooltip>
            ))}
          </div>
          {showMarks && wrongCount > 0 && (
            <Segmented
              size="small"
              value={filter}
              onChange={setFilter}
              options={[{ label: '全部', value: 'all' }, { label: `只看错题 ${wrongCount}`, value: 'wrong' }]}
            />
          )}
        </div>
      )}

      {/* 每道题 */}
      {showDetails && (
        <div className="qr-list">
          {visibleItems.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有错题" />}
          {visibleItems.map(({ index, answer, question, graded, correct }) => (
            <section key={index} id={`qr-q-${index}`} className={`qr-question${showMarks && graded ? (correct ? ' is-correct' : ' is-wrong') : ''}`}>
              <header className="qr-question-head">
                <span className="qr-question-no">{index + 1}</span>
                {question && TYPE_LABELS[question.type] && <span className="qr-question-type">{TYPE_LABELS[question.type]}</span>}
                <span className="qr-question-status">
                  {!showMarks || !graded ? (
                    showScore && <span className="qr-badge">已记录</span>
                  ) : correct ? (
                    <span className="qr-badge is-correct"><CheckOutlined />答对</span>
                  ) : (
                    <span className="qr-badge is-wrong"><CloseOutlined />答错</span>
                  )}
                </span>
              </header>

              {!question ? (
                <Text type="secondary">题目信息不可用</Text>
              ) : (
                <>
                  <div className="qr-question-content quiz-markdown-content">
                    <MarkdownRenderer content={question.content} hideCopyButton />
                  </div>
                  {question.type === 'PSYCHOLOGICAL_SCALE'
                    ? <ScaleAnswer question={question} answer={answer} />
                    : <OptionList question={question} answer={answer} showAnswers={showAnswers && !isScaleTest} answerLabel={answerLabel} />}
                  {showAnswers && question.explanation && (
                    <div className="qr-explanation">
                      <div className="qr-explanation-title">解析</div>
                      <div className="quiz-markdown-content explanation">
                        <MarkdownRenderer content={question.explanation} hideCopyButton />
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuizResult;
