import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Col, Empty, Result, Row, Space, Spin, Tag, Typography } from 'antd';
import { ArrowLeftOutlined, AppstoreOutlined } from '@ant-design/icons';
import AiToolFrame from '../../components/AiTool/AiToolFrame';
import { aiToolAPI } from '../../services/api';

const { Title, Text, Paragraph } = Typography;

// 学生端：老师发布给本班的 AI 工具
const AiTools = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [tools, setTools] = useState([]);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [current, setCurrent] = useState(null); // { _id, title, html, remaining }
  const [opening, setOpening] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await aiToolAPI.list();
      setTools(res.data?.tools || []);
      setAiEnabled(res.data?.aiEnabled !== false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = async (tool) => {
    setOpening(true);
    try {
      const res = await aiToolAPI.get(tool._id);
      setCurrent(res.data);
    } catch {
      setError(true);
    } finally {
      setOpening(false);
    }
  };

  // 成功一次扣一次（与服务器的每日次数一致）
  const handleCall = ({ ok }) => {
    if (ok) setCurrent(prev => (prev && typeof prev.remaining === 'number' ? { ...prev, remaining: Math.max(0, prev.remaining - 1) } : prev));
  };

  if (current) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 112px)' }}>
        <Space style={{ marginBottom: 12 }} align="center">
          <Button icon={<ArrowLeftOutlined />} onClick={() => setCurrent(null)} />
          <Title level={4} style={{ margin: 0 }}>{current.title}</Title>
          {!aiEnabled && <Tag>AI 未开启</Tag>}
          {aiEnabled && typeof current.remaining === 'number' && <Tag>今天还可用 {current.remaining} 次</Tag>}
        </Space>
        <div style={{ flex: 1, minHeight: 0, border: '1px solid #f0f0f0', borderRadius: 8, overflow: 'hidden', background: '#fff' }}>
          <AiToolFrame toolId={current._id} html={current.html} title={current.title} onCall={handleCall} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <Space align="center" style={{ marginBottom: 16 }}>
        <Title level={2} style={{ margin: 0 }}>AI 工具</Title>
        {!aiEnabled && <Tag>AI 未开启</Tag>}
      </Space>
      <Spin spinning={loading || opening}>
        {error ? (
          <Result status="warning" title="加载失败" extra={<Button onClick={load}>重试</Button>} />
        ) : tools.length === 0 && !loading ? (
          <Empty description="暂无 AI 工具" />
        ) : (
          <Row gutter={[16, 16]}>
            {tools.map(tool => (
              <Col key={tool._id} xs={24} sm={12} lg={8} xl={6}>
                <Card hoverable onClick={() => open(tool)} styles={{ body: { padding: 16 } }}>
                  <Space align="start">
                    <AppstoreOutlined style={{ fontSize: 22, color: 'var(--ant-color-primary, #1677ff)', marginTop: 2 }} />
                    <div style={{ minWidth: 0 }}>
                      <Text strong>{tool.title}</Text>
                      {tool.description && (
                        <Paragraph type="secondary" ellipsis={{ rows: 2 }} style={{ margin: '4px 0 0', fontSize: 13 }}>{tool.description}</Paragraph>
                      )}
                    </div>
                  </Space>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Spin>
    </div>
  );
};

export default AiTools;
