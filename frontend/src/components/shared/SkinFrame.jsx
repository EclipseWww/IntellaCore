import React from 'react';
import { useSkinFeatures } from '../../theme/skin';

/**
 * 有 pageFrame 能力的皮肤（液态玻璃）下的页面外框：彩色背景 + 圆角半透明大卡片（variant="card"），
 * 或只铺彩色背景（variant="bare"，用于自带面板和固定高度的页面，如邮件、在线表格）。
 * 默认皮肤原样返回页面，不多包任何元素。
 */
const SkinFrame = ({ children, variant = 'card' }) => {
  if (!useSkinFeatures().pageFrame) return children;
  if (variant === 'bare') return <div className="lg-frame lg-frame-bare">{children}</div>;
  return (
    <div className="lg-frame">
      <div className="lg-frame-surface">{children}</div>
    </div>
  );
};

export default SkinFrame;
