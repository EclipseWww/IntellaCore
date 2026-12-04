import React from 'react';
import { ConfigProvider, Layout } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import Router from './router';
import './App.css';

// 组件自带的文字（空表格、分页、日期选择等）显示中文
dayjs.locale('zh-cn');

const { Content } = Layout;

function App() {
  return (
    <ConfigProvider locale={zhCN}>
      <Layout className="layout">
        <Content>
          <Router />
        </Content>
      </Layout>
    </ConfigProvider>
  );
}

export default App;
