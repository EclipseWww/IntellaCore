import React, { useCallback, useEffect, useState } from 'react';
import { Spin } from 'antd';
import { typingAPI } from '../../../../services/api';
import TypingPractice from '../../../Typing/TypingPractice';

/**
 * 课时中的打字活动：只取本活动自己的打字记录。
 * 考核模式（只允许完成一次）要等记录加载完再显示，避免先显示可以打字、随后又被锁住。
 */
const TypingActivity = ({ lessonId, activity, onComplete }) => {
  const settings = activity.typingSettings || {};
  const [record, setRecord] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const loadRecord = useCallback(async () => {
    try {
      const records = await typingAPI.getRecords({ lessonId, activityId: activity._id });
      setRecord(records?.[0] || null);
    } catch (error) {
      console.error('获取打字记录失败:', error);
    } finally {
      setLoaded(true);
    }
  }, [lessonId, activity._id]);

  useEffect(() => { loadRecord(); }, [loadRecord]);

  if (!loaded) return <div className="lesson-loading-block"><Spin tip="加载中…"><div style={{ height: 80 }} /></Spin></div>;

  return (
    <TypingPractice
      mode="lesson"
      textId={settings.text}
      targetSpeed={settings.targetSpeed}
      targetAccuracy={settings.targetAccuracy}
      timeLimit={settings.timeLimit ? settings.timeLimit * 60 : undefined}
      lessonId={lessonId}
      activityId={activity._id}
      existingRecord={record}
      disabled={!!(settings.allowOnce && record)}
      allowOnce={!!settings.allowOnce}
      onComplete={() => {
        // 稍等服务器写入后刷新本活动的记录和课时完成情况
        setTimeout(() => {
          loadRecord();
          onComplete?.();
        }, 1000);
      }}
    />
  );
};

export default TypingActivity;
