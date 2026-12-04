import React, { useCallback, useEffect, useState } from 'react';
import { Button, Result, Spin } from 'antd';
import { spreadsheetActivityAPI } from '../../../../services/api';
import SpreadsheetEditor from '../../../Spreadsheet/LazySpreadsheetEditor';

/**
 * 课时中的在线表格活动。
 * - 学生点开这个活动时才取（或新建）自己的表格，进入课时不会给所有表格活动建草稿
 * - 保存后不重新加载表格：光标、滚动位置不变，保存后接着输入的内容也不会丢
 * - 保存失败时把错误交给编辑器，编辑器显示“保存失败”并保留“有未保存的更改”
 */
const SpreadsheetActivity = ({ lessonId, activity, onSaved, onDirtyChange }) => {
  const [submission, setSubmission] = useState(null); // 只在载入时设置，作为编辑器的初始数据
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const response = await spreadsheetActivityAPI.getOrCreateSubmission(lessonId, activity._id);
      if (!response.success || !response.data) throw new Error(response.message || '加载失败');
      setSubmission(response.data);
      setStatus(response.data.status);
    } catch (e) {
      console.error('获取表格提交记录失败:', e);
      setError(true);
    }
  }, [lessonId, activity._id]);

  useEffect(() => { load(); }, [load]);

  const handleSave = async (data) => {
    // 出错时抛给编辑器，由编辑器提示“保存失败”
    const response = await spreadsheetActivityAPI.updateSubmission(submission._id, { spreadsheetData: data, status: 'submitted' });
    if (response && response.success === false) throw new Error(response.message || '保存失败');
    setStatus('submitted');
    onSaved?.();
  };

  if (error) {
    return (
      <Result
        status="warning"
        title="表格加载失败"
        extra={<Button type="primary" onClick={load}>重新加载</Button>}
      />
    );
  }

  return (
    <div className="spreadsheet-activity">
      {submission ? (
        <SpreadsheetEditor
          data={submission.spreadsheetData}
          readOnly={status === 'graded'}
          onSave={handleSave}
          onDirtyChange={onDirtyChange}
          style={{ height: '100%' }}
        />
      ) : (
        <div className="lesson-loading-block"><Spin tip="加载表格中…"><div style={{ height: 80 }} /></Spin></div>
      )}
    </div>
  );
};

export default SpreadsheetActivity;
