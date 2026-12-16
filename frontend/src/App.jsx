import React from 'react';
import { ConfigProvider, Layout } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import Router from './router';
import './App.css';
import './theme/liquidGlass.css';
import { antdThemeFor, getSkinState, useAntdTheme } from './theme/skin';
import { useSiteBranding } from './utils/siteBranding';

// 组件自带的文字（空表格、分页、日期选择等）显示中文
dayjs.locale('zh-cn');

const { Content } = Layout;

// message.success()、Modal.confirm() 等静态方法不在 ConfigProvider 里面，单独按当前皮肤套一层主题
ConfigProvider.config({
  holderRender: children => (
    <ConfigProvider locale={zhCN} theme={antdThemeFor(getSkinState())}>{children}</ConfigProvider>
  ),
});

function App() {
  // 读取界面皮肤，写到 <html data-skin> 和配色变量上；antd 的主色跟着配色走（原色时保持 antd 原来的蓝色）
  const theme = useAntdTheme();
  useSiteBranding(); // 读取网站名称和图标，设置浏览器标签页
  return (
    <ConfigProvider locale={zhCN} theme={theme}>
      <Layout className="layout">
        <Content>
          <Router />
        </Content>
      </Layout>
    </ConfigProvider>
  );
}

export default App;
