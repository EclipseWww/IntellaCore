import React, { useCallback, useEffect, useState } from 'react';
import { Button } from 'antd';
import CourseAIHelper from '../CourseAIHelper';

/** AI 图标（渐变色，SVG 绘制） */
export const AIIcon = ({ style }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" width="24" height="20" viewBox="0 0 13.5 14.4" style={style} aria-hidden="true">
    <defs>
      <linearGradient x1="0.9" y1="-0.04" x2="0.24" y2="0.93" id="lesson_ai_icon_gradient">
        <stop offset="0.6%" stopColor="#FF768D" />
        <stop offset="67.7%" stopColor="#2D6AE2" />
        <stop offset="100%" stopColor="#78ABF5" />
      </linearGradient>
    </defs>
    <path
      d="M0.562939,5.79672L0,6.67106L0.498614,7.68384Q4.43568,7.64845,6.40421,7.63077Q5.87699,8.45156,4.82261,10.0931L5.29349,11.1148L6.36982,11.1148Q7.45928,9.42212,8.00398,8.57582Q8.92542,10.5172,10.7683,14.4L11.8277,14.4L12.3792,13.5484L9.59079,7.59611L12.9485,7.56694Q13.3162,7.00327,13.5,6.72144Q13.3382,6.37966,13.0147,5.69608L9.86061,5.73569L12.8984,1.00212L12.4135,0L11.3691,0L8.26666,4.77933L6.75,1.59439L5.70514,1.59439L5.14402,2.45869L6.69809,5.76079L0.562939,5.79672Z"
      fillRule="evenodd"
      fill="url(#lesson_ai_icon_gradient)"
    />
  </svg>
);

// 在这些地方选中文字不弹出“询问AI助手”：AI 面板自己、代码编辑器（选中代码很常见，弹出按钮会挡住代码）、输入框
const IGNORE_SELECTION_IN = '.ai-helper-panel, .cm-editor, textarea, input, [contenteditable="true"]';

const selectionInsideIgnored = (selection) => {
  const node = selection.anchorNode;
  const element = node?.nodeType === 1 ? node : node?.parentElement;
  return !!element?.closest?.(IGNORE_SELECTION_IN);
};

/**
 * 课时页的 AI 助手：右下角按钮、对话面板、划词提问。
 * - 班级不允许使用 AI，或当前是测验、打字考核时，整个助手都不显示
 * - 对话面板第一次打开时才加载（不打开就不请求聊天记录）
 */
const AiAssistant = ({ enabled, courseId, unitId, lessonId, activityId, lessonTitle, lessonDescription }) => {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [selection, setSelection] = useState(null); // { text, x, y }
  const [question, setQuestion] = useState('');

  useEffect(() => {
    if (!enabled) {
      setOpen(false);
      setSelection(null);
    }
  }, [enabled]);

  const handleMouseUp = useCallback(() => {
    // 推到事件循环末尾，等浏览器更新好选区
    setTimeout(() => {
      const current = window.getSelection();
      const text = current?.toString().trim();
      if (!text || !current.rangeCount || selectionInsideIgnored(current)) {
        setSelection(null);
        return;
      }
      try {
        const rect = current.getRangeAt(0).getBoundingClientRect();
        setSelection({ text, x: rect.left + rect.width / 2 + window.pageXOffset, y: rect.bottom + window.pageYOffset });
      } catch (error) {
        setSelection(null);
      }
    }, 0);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    document.addEventListener('mouseup', handleMouseUp);
    return () => document.removeEventListener('mouseup', handleMouseUp);
  }, [enabled, handleMouseUp]);

  // 不能用 AI 时隐藏，但不卸载对话面板：从测验回到其它活动时，刚才的对话还在
  if (!enabled && !mounted) return null;

  const openPanel = () => {
    setMounted(true);
    setOpen(true);
  };

  return (
    <>
      <div className="floating-ai-helper" style={enabled ? undefined : { display: 'none' }}>
        <Button
          shape="circle"
          size="large"
          onClick={() => (open ? setOpen(false) : openPanel())}
          className={open ? 'active' : ''}
          icon={<AIIcon style={{ fontSize: 20 }} />}
          title="AI 学习助手"
        />
        <div className={`ai-helper-panel ${open ? 'show' : ''}`}>
          {mounted && (
            <CourseAIHelper
              courseId={courseId}
              chapterId={lessonId}
              courseUnitId={unitId}
              lessonId={lessonId}
              activityId={activityId}
              courseName={lessonTitle}
              courseDescription={lessonDescription || ''}
              selectedText={selection?.text || ''}
              selectedQuestion={question}
            />
          )}
        </div>
      </div>
      {enabled && selection && (
        <Button
          className="ai-selection-popup"
          style={{ left: selection.x, top: selection.y }}
          // 按下时不让浏览器清掉选区
          onMouseDown={event => event.preventDefault()}
          onMouseUp={event => event.stopPropagation()}
          onClick={() => {
            // 先清空再填入：同一段文字再次提问时也能重新填到输入框
            const text = `关于这段内容：“${selection.text}”，请解释一下`;
            setQuestion('');
            setTimeout(() => setQuestion(text), 0);
            setSelection(null);
            openPanel();
          }}
        >
          <AIIcon style={{ fontSize: 16 }} />
          <span>询问AI助手</span>
        </Button>
      )}
    </>
  );
};

export default AiAssistant;
