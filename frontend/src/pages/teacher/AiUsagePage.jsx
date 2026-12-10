import React, { useEffect, useState } from 'react';
import { Card } from 'antd';
import AiUsagePanel from '../../components/AiUsage/AiUsagePanel';
import { classAPI } from '../../services/api';

// 教师端：任教班级学生的 AI 用量
const AiUsagePage = () => {
  const [classes, setClasses] = useState([]);
  useEffect(() => {
    classAPI.getTeacherClasses().then(res => setClasses(res.data || [])).catch(() => setClasses([]));
  }, []);
  return (
    <Card>
      <AiUsagePanel classes={classes} />
    </Card>
  );
};

export default AiUsagePage;
