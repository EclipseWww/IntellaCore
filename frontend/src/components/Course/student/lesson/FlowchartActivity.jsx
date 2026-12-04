import React, { useCallback, useEffect, useState } from 'react';
import { Spin } from 'antd';
import { flowchartAPI } from '../../../../services/api';
import MxGraphEditor from '../../../mxgraph/MxGraphEditor';

/** 课时中的流程图活动：打开时才取本活动的提交记录；编辑器在新窗口里自己保存，保存后刷新这里的数据 */
const FlowchartActivity = ({ lessonId, activity, instructions, onSaved }) => {
  const [submission, setSubmission] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await flowchartAPI.getSubmission(lessonId, activity._id);
      setSubmission(response.success ? response.submission || null : null);
    } catch (error) {
      console.error('获取流程图提交记录失败:', error);
    } finally {
      setLoaded(true);
    }
  }, [lessonId, activity._id]);

  useEffect(() => { load(); }, [load]);

  if (!loaded) return <div className="lesson-loading-block"><Spin tip="加载中…"><div style={{ height: 80 }} /></Spin></div>;

  return (
    <MxGraphEditor
      mode="edit"
      initialData={submission?.flowchartData}
      instructions={instructions}
      readOnly={submission?.status === 'graded'}
      lessonId={lessonId}
      activityId={activity._id}
      onSubmit={async () => {
        await load();
        onSaved?.();
      }}
    />
  );
};

export default FlowchartActivity;
