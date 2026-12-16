import React, { useEffect, useState } from 'react';
import { Layout, Button, Space } from 'antd';
import { LogoutOutlined, UserOutlined } from '@ant-design/icons';
import ScheduleStatus from '../components/Schedule/ScheduleStatus';
import LiquidGlassPill from '../components/shared/LiquidGlassPill';
import SkinPicker from '../components/shared/SkinPicker';
import { useSkinFeatures } from '../theme/skin';
import BrandMark from '../components/shared/BrandMark';


const { Header } = Layout;

// 页面是否已往下滚动（液态玻璃顶栏滚动后把下沿的模糊延伸下来）
const useScrolled = (enabled) => {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!enabled) return undefined;
    const update = () => setScrolled(window.scrollY > 4);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [enabled]);
  return enabled && scrolled;
};

// 教师工作台与管理员控制台共用的顶栏；管理员端不显示课表状态
// 液态玻璃皮肤下品牌、标题和账号显示为漂浮的液态玻璃药丸；“界面皮肤”按钮让教师选择自己的皮肤
const TeacherHeader = ({ title = '教师工作台', collapsed = false, showSchedule = true, fallbackName = '教师' }) => {

  const user = JSON.parse(localStorage.getItem('user'));
  const glass = useSkinFeatures().glassHeader;
  const scrolled = useScrolled(glass);

  const handleLogout = () => {
    localStorage.clear();
    window.location.href = '/login';
  };

  const account = <span className="teacher-account"><span className="teacher-avatar"><UserOutlined /></span> {user?.username || fallbackName}</span>;

  if (glass) {
    return (
      <Header className={`header teacher-header lg-header${scrolled ? ' lg-header-scrolled' : ''}`}>
        <div className="lg-header-side">
          <LiquidGlassPill key={collapsed ? 'brand-collapsed' : 'brand'} padding={collapsed ? '0 7px' : '0 16px 0 8px'}>
            <span className="lg-brand">
              <BrandMark className="teacher-brand-mark" variant="teacher" />
              {!collapsed && <span className="teacher-brand-name">信息科技</span>}
            </span>
          </LiquidGlassPill>
          <LiquidGlassPill key={title} className="lg-title-pill">
            <span className="teacher-module-title" aria-live="polite">{title}</span>
          </LiquidGlassPill>
        </div>
        <div className="lg-header-center">
          {showSchedule && <span className="lg-chip"><ScheduleStatus /></span>}
        </div>
        <SkinPicker glass />
        <LiquidGlassPill padding="0 4px 0 12px">
          <span className="lg-account">
            {account}
            <Button type="text" size="small" icon={<LogoutOutlined />} onClick={handleLogout}>退出登录</Button>
          </span>
        </LiquidGlassPill>
      </Header>
    );
  }

  return (
    <Header className={`header teacher-header${collapsed ? ' teacher-header-collapsed' : ''}`} style={{ '--teacher-nav-width': collapsed ? '80px' : '224px' }}>
      <div className="teacher-brand">
        <div className="teacher-brand-identity">
          <BrandMark className="teacher-brand-mark" variant="teacher" />
          <span className="teacher-brand-name">信息科技</span>
        </div>
        <span className="teacher-module-title" aria-live="polite">{title}</span>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center', padding: '0 16px' }}>
        {showSchedule && <ScheduleStatus />}
      </div>
      <Space>
        <SkinPicker />
        {account}
        <Button
          type="link"
          icon={<LogoutOutlined />}
          onClick={handleLogout}
        >
          退出登录
        </Button>
      </Space>
    </Header>
  );
};

export default TeacherHeader;
