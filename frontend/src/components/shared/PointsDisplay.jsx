import React, { useState, useEffect, useRef } from 'react';
import { Typography, Badge, Tooltip, Spin } from 'antd';
import { GiftOutlined } from '@ant-design/icons';
import { getPointBalance, subscribeToPointsChange } from '../../services/achievementService';
import { formatPoints } from '../../utils/points';
import { POINTS_MAYBE_CHANGED } from '../../services/api';

const { Text } = Typography;

const REFRESH_DELAY = 800;      // 写操作后稍等一下再查（连续操作只查一次）
const POLL_INTERVAL = 60 * 1000; // 老师评分、举手积分到账等后台变化：页面在前台时每分钟查一次

/**
 * 积分显示组件，显示学生当前积分
 * @param {Object} props
 * @param {string} [props.size='default'] - 尺寸：'small', 'default', 'large'
 * @param {boolean} [props.showIcon=true] - 是否显示图标
 * @param {Function} [props.onPointsChange] - 积分变化时的回调函数
 * @returns {JSX.Element}
 */
const PointsDisplay = ({ size = 'default', showIcon = true, onPointsChange = null }) => {
  const [points, setPoints] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const onChangeRef = useRef(onPointsChange);
  onChangeRef.current = onPointsChange;

  useEffect(() => {
    let alive = true;
    let timer = null;
    const apply = (value) => {
      if (!alive) return;
      setPoints(value);
      if (onChangeRef.current) onChangeRef.current(value);
    };

    const fetchPoints = async (first = false) => {
      try {
        const response = await getPointBalance();
        if (response.success) {
          apply(response.totalPoints);
          if (alive) setError(null);
        } else if (first && alive) {
          setError('获取积分失败');
        }
      } catch (err) {
        if (!first || !alive) return; // 刷新失败时保留原来的积分
        setError('获取积分失败');
        const userData = JSON.parse(localStorage.getItem('user') || '{}');
        apply(userData.totalPoints ? formatPoints(userData.totalPoints) : 0);
      } finally {
        if (first && alive) setLoading(false);
      }
    };

    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchPoints(), REFRESH_DELAY);
    };
    const onVisible = () => { if (!document.hidden) schedule(); };

    fetchPoints(true);
    const unsubscribe = subscribeToPointsChange(apply);
    window.addEventListener(POINTS_MAYBE_CHANGED, schedule);
    window.addEventListener('focus', schedule);
    document.addEventListener('visibilitychange', onVisible);
    const poll = setInterval(() => { if (!document.hidden) fetchPoints(); }, POLL_INTERVAL);

    return () => {
      alive = false;
      clearTimeout(timer);
      clearInterval(poll);
      unsubscribe();
      window.removeEventListener(POINTS_MAYBE_CHANGED, schedule);
      window.removeEventListener('focus', schedule);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // 字体大小映射
  const fontSizeMap = {
    small: 14,
    default: 16,
    large: 18
  };

  if (loading) {
    return <Spin size="small" />;
  }

  if (error && points === null) {
    return (
      <Tooltip title="获取积分失败">
        <Text type="danger">积分: --</Text>
      </Tooltip>
    );
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center' }}>
      {showIcon && (
        <GiftOutlined style={{ marginRight: 6, color: 'var(--lg-1890ff, #1890ff)' }} />
      )}
      <Badge
        count={Math.trunc(formatPoints(points))}
        showZero
        color="var(--lg-1890ff, #1890ff)"
        overflowCount={99999}
        style={{ fontWeight: 'bold', fontSize: fontSizeMap[size] }}
      />
    </div>
  );
};

export default PointsDisplay; 