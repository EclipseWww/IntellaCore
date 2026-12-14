import React from 'react';
import { ConfigProvider, Layout } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import Router from './router';
import './App.css';
import './theme/liquidGlass.css';
import { getSkin, isGlassSkin, useSkin } from './theme/skin';
import { useSiteBranding } from './utils/siteBranding';

// 组件自带的文字（空表格、分页、日期选择等）显示中文
dayjs.locale('zh-cn');

const { Content } = Layout;

// 液态玻璃皮肤统一用绿色主色（与教师端一致），默认皮肤保持 antd 原来的蓝色
const GLASS_THEME = { token: { colorPrimary: '#2f7a62', colorInfo: '#2f7a62', colorInfoBg: '#eef6f2', colorInfoBorder: '#cfe3d8', colorLink: '#2f7a62' } };

// message.success()、Modal.confirm() 等静态方法不在 ConfigProvider 里面，单独按当前皮肤套一层主题
ConfigProvider.config({
  holderRender: children => (
    <ConfigProvider locale={zhCN} theme={isGlassSkin(getSkin()) ? GLASS_THEME : undefined}>{children}</ConfigProvider>
  ),
});

function App() {
  const skin = useSkin(); // 读取界面皮肤，写到 <html data-skin> 上，各页面的 CSS 按它切换
  useSiteBranding(); // 读取网站名称和图标，设置浏览器标签页
  return (
    <ConfigProvider locale={zhCN} theme={isGlassSkin(skin) ? GLASS_THEME : undefined}>
      <Layout className="layout">
        <Content>
          <Router />
        </Content>
      </Layout>
    </ConfigProvider>
  );
}

export default App;
