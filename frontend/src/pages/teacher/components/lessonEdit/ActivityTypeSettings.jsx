import React, { useEffect, useRef, useState } from 'react';
import {
  Form,
  Input,
  Button,
  Space,
  Modal,
  Select,
  Checkbox,
  Row,
  Col,
  Tag,
  InputNumber,
  Alert,
  Card,
  Typography
} from 'antd';
import {
  PlusOutlined,
  MinusCircleOutlined,
  ExportOutlined,
  FormOutlined
} from '@ant-design/icons';
import MarkdownEditor from '../../../../components/shared/MarkdownEditor';
import AssetPanel from '../../../../components/HtmlEditor/AssetPanel';
import LazyCodeEditor from '../../../../components/Python/LazyCodeEditor';
import { SettingsSection, HowItWorks } from './SettingsSection';
import { renderBlanksForPreview, wrapAsBlank } from './lessonEditHelpers';
import { helpAPI } from '../../../../services/api';

const { Text } = Typography;

const BLANK_PAGE = '<!DOCTYPE html>\n<html>\n<head>\n    <meta charset="UTF-8">\n    <title>我的网页</title>\n</head>\n<body>\n\n</body>\n</html>\n';

// 代码输入框：语法高亮、Tab 缩进（CodeMirror，按需加载）
export const CodeField = ({ value, onChange, language = 'python', height = 220, label }) => (
  <div className="le-code-field" style={{ height }}>
    <LazyCodeEditor value={value || ''} onChange={onChange} language={language} fontSize={14} placeholderText={label} />
  </div>
);

const TypingSettings = ({ typingTexts }) => (
  <SettingsSection title="打字练习设置">
    <Form.Item
      name={['typingSettings', 'text']}
      label="练习文本"
      rules={[{ required: true, message: '请选择练习文本' }]}
    >
      <Select
        placeholder="请选择练习文本（可输入文字搜索）"
        showSearch
        options={typingTexts.map(text => ({
          value: text._id,
          label: text.content.length > 30 ? `${text.content.substring(0, 30)}…` : text.content,
          content: text.content
        }))}
        filterOption={(input, option) => (option?.content || '').includes(input.trim())}
      />
    </Form.Item>
    <Form.Item noStyle shouldUpdate={(prev, cur) => prev.typingSettings?.text !== cur.typingSettings?.text}>
      {({ getFieldValue }) => {
        const text = typingTexts.find(t => t._id === getFieldValue(['typingSettings', 'text']));
        if (!text) return null;
        return (
          <div className="le-text-preview">
            <div className="le-text-preview-meta">共 {text.content.length} 字</div>
            {text.content}
          </div>
        );
      }}
    </Form.Item>

    <Row gutter={16}>
      <Col span={8}>
        <Form.Item
          name={['typingSettings', 'targetSpeed']}
          label="目标速度（字/分钟）"
          rules={[{ required: true, message: '请设置目标速度' }]}
        >
          <InputNumber min={1} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col span={8}>
        <Form.Item
          name={['typingSettings', 'targetAccuracy']}
          label="目标准确率（%）"
          rules={[{ required: true, message: '请设置目标准确率' }]}
        >
          <InputNumber min={1} max={100} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
      <Col span={8}>
        <Form.Item
          name={['typingSettings', 'timeLimit']}
          label="时间限制（分钟）"
          rules={[{ required: true, message: '请设置时间限制' }]}
        >
          <InputNumber min={1} style={{ width: '100%' }} />
        </Form.Item>
      </Col>
    </Row>
    <Form.Item name={['typingSettings', 'allowOnce']} valuePropName="checked">
      <Checkbox>只允许完成一次（完成后不可再次练习）</Checkbox>
    </Form.Item>
  </SettingsSection>
);

const QUIZ_STATUS = {
  DRAFT: { color: 'default', label: '草稿，学生看不到' },
  PUBLISHED: { color: 'green', label: '已发布' },
  IN_PROGRESS: { color: 'blue', label: '进行中' },
  ENDED: { color: 'red', label: '已结束' }
};

const openQuizManagement = () => window.open('/teacher?tab=quiz-management', '_blank');

const QuizSettings = ({ handlePublishQuiz, handleQuizChange, loadingQuizDetails, quizDetails, quizzes }) => {
  const status = quizDetails && (QUIZ_STATUS[quizDetails.status] || { color: 'default', label: quizDetails.status });
  return (
    <SettingsSection title="测验设置">
      <Form.Item
        name={['quizSettings', 'quiz']}
        label="选择测验"
        rules={[{ required: true, message: '请选择测验' }]}
      >
        <Select
          placeholder="请选择测验"
          showSearch
          optionFilterProp="label"
          loading={loadingQuizDetails}
          onChange={handleQuizChange}
          options={quizzes.map(quiz => ({ value: quiz._id, label: quiz.title }))}
        />
      </Form.Item>

      {quizDetails && (
        <>
          <div className="le-quiz-status">
            <Space wrap>
              <Tag color={status.color}>{status.label}</Tag>
              {quizDetails.questions?.length > 0
                ? <Tag>{quizDetails.questions.length} 道题</Tag>
                : <Tag color="red">还没有添加题目</Tag>}
              <Button type="link" size="small" icon={<FormOutlined />} onClick={openQuizManagement}>
                去试卷管理编辑题目 <ExportOutlined />
              </Button>
            </Space>
            {quizDetails.status === 'DRAFT' && quizDetails.questions?.length > 0 && (
              <Button
                size="small"
                onClick={() => Modal.confirm({
                  title: '确认发布测验',
                  content: '发布后测验将对学生可见，确定要发布吗？',
                  onOk: () => handlePublishQuiz(quizDetails._id)
                })}
              >
                发布测验
              </Button>
            )}
            {quizDetails.status === 'PUBLISHED' && (
              <Button
                danger
                size="small"
                onClick={() => Modal.confirm({
                  title: '确认撤回测验',
                  content: '撤回后测验将变为草稿状态，不再对学生可见，确定要撤回吗？',
                  onOk: () => handlePublishQuiz(quizDetails._id)
                })}
              >
                撤回测验
              </Button>
            )}
          </div>

          <Form.Item label="时间限制" extra="0 表示不限时间">
            <Space>
              <Form.Item name={['quizSettings', 'timeLimit']} noStyle>
                <InputNumber min={0} style={{ width: 120 }} />
              </Form.Item>
              <span>分钟</span>
            </Space>
          </Form.Item>

          <Form.Item label="作答选项" style={{ marginBottom: 8 }}>
            <div className="le-check-grid">
              <Form.Item name={['quizSettings', 'randomizeQuestions']} valuePropName="checked" noStyle>
                <Checkbox>随机题目顺序</Checkbox>
              </Form.Item>
              <Form.Item name={['quizSettings', 'randomizeOptions']} valuePropName="checked" noStyle>
                <Checkbox>随机选项顺序</Checkbox>
              </Form.Item>
              <Form.Item name={['quizSettings', 'showAnswerAfterSubmit']} valuePropName="checked" noStyle>
                <Checkbox>提交后显示答案</Checkbox>
              </Form.Item>
              <Form.Item name={['quizSettings', 'showScoreAfterSubmit']} valuePropName="checked" noStyle>
                <Checkbox>提交后显示分数</Checkbox>
              </Form.Item>
              <Space size={8}>
                <Form.Item name={['quizSettings', 'allowMultipleAttempts']} valuePropName="checked" noStyle>
                  <Checkbox>允许多次作答</Checkbox>
                </Form.Item>
                <Form.Item
                  noStyle
                  shouldUpdate={(prev, cur) => prev.quizSettings?.allowMultipleAttempts !== cur.quizSettings?.allowMultipleAttempts}
                >
                  {({ getFieldValue }) => getFieldValue(['quizSettings', 'allowMultipleAttempts']) ? (
                    <Space size={4}>
                      <span>最多</span>
                      <Form.Item name={['quizSettings', 'maxAttempts']} noStyle>
                        <InputNumber min={1} size="small" style={{ width: 64 }} />
                      </Form.Item>
                      <span>次</span>
                    </Space>
                  ) : null}
                </Form.Item>
              </Space>
            </div>
          </Form.Item>
        </>
      )}
    </SettingsSection>
  );
};

const FlowchartSettings = () => (
  <SettingsSection title="流程图设置">
    <Form.Item
      name={['flowchartSettings', 'allowedNodeTypes']}
      label="允许的节点类型"
      extra="不选择则允许所有类型"
    >
      <Select
        mode="multiple"
        placeholder="选择允许使用的节点类型（可多选）"
        allowClear
        options={[
          { value: 'start', label: '开始' },
          { value: 'end', label: '结束' },
          { value: 'process', label: '处理' },
          { value: 'decision', label: '判断' },
          { value: 'data', label: '数据' },
          { value: 'connector', label: '连接器' }
        ]}
      />
    </Form.Item>
    <HowItWorks items={[
      '学生在学习页面看到流程图编辑器，可以拖拽节点、连接节点来绘制流程图',
      '提交后教师可以在课堂管理中查看和评分'
    ]} />
  </SettingsSection>
);

const SpreadsheetSettings = ({ spreadsheets }) => (
  <SettingsSection title="在线表格设置">
    <Row gutter={16}>
      <Col span={12}>
        <Form.Item
          name={['spreadsheetSettings', 'spreadsheetId']}
          label="模板表格（可选）"
          extra="选择模板后，学生基于该模板开始"
        >
          <Select
            placeholder="请选择模板表格"
            allowClear
            showSearch
            optionFilterProp="label"
            options={spreadsheets.map(ss => ({ value: ss._id, label: ss.name }))}
          />
        </Form.Item>
      </Col>
      <Col span={12}>
        <Form.Item label="时间限制" extra="0 表示不限时间">
          <Space>
            <Form.Item name={['spreadsheetSettings', 'timeLimit']} noStyle>
              <InputNumber min={0} style={{ width: 120 }} />
            </Form.Item>
            <span>分钟</span>
          </Space>
        </Form.Item>
      </Col>
    </Row>
  </SettingsSection>
);

const HtmlSettings = ({ lessonId, savedActivity, markDirty }) => {
  const form = Form.useFormInstance();
  // 公共素材按活动保存：活动保存为 HTML 网页类型后才能上传
  const assetActivity = lessonId && savedActivity?._id && savedActivity.type === 'html'
    ? { lessonId, activityId: savedActivity._id }
    : null;
  return (
    <SettingsSection title="HTML网页设置">
      <Form.Item
        label={
          <Space>
            <span>初始代码（可选）</span>
            <Form.Item noStyle shouldUpdate={(prev, cur) => !!prev.htmlSettings?.starterCode !== !!cur.htmlSettings?.starterCode}>
              {({ getFieldValue }) => getFieldValue(['htmlSettings', 'starterCode']) ? null : (
                <Button
                  size="small"
                  type="link"
                  onClick={() => { form.setFields([{ name: ['htmlSettings', 'starterCode'], value: BLANK_PAGE, touched: true }]); markDirty?.(); }}
                >
                  填入空白网页模板
                </Button>
              )}
            </Form.Item>
          </Space>
        }
        extra="学生第一次打开活动时编辑器里的代码；留空则使用默认的空白网页"
      >
        <Form.Item name={['htmlSettings', 'starterCode']} noStyle>
          <CodeField language="html" height={240} label="HTML 初始代码" />
        </Form.Item>
      </Form.Item>

      <Form.Item label="公共素材（可选）" extra="给学生准备的图片、视频、音频，显示在每个学生的素材库中">
        {assetActivity ? (
          <div className="le-asset-box">
            <AssetPanel activity={assetActivity} manageActivity />
          </div>
        ) : (
          <Alert type="warning" showIcon message="请先保存活动，保存后可在这里上传公共素材" />
        )}
      </Form.Item>

      <HowItWorks items={[
        '学生在课时页面中直接编写网页：左侧是代码编辑器，右侧上方是实时预览，右侧下方是练习提示',
        '学生的代码会自动保存，点击“提交作业”后可在作业批阅中查看和评分',
        '批阅时看到的是学生提交时的网页；学生之后修改需要重新提交',
        '公共素材计入每个学生的素材额度；删除后学生不能再使用，已提交的作业仍能显示'
      ]} />
    </SettingsSection>
  );
};

const FillBlankSettings = () => {
  const editorRef = useRef(null);
  return (
    <SettingsSection
      title="填空设置"
      description={
        <>
          在需要挖空的位置写 <Text code>{'{{blank:正确答案}}'}</Text>，或者先选中答案文字，再点“把选中文字变成填空”。右侧预览中带下划线的就是空。
          <br />
          示例：<Text code>{'HTTP协议的默认端口号是{{blank:80}}。'}</Text>
        </>
      }
      extra={
        <Button size="small" icon={<PlusOutlined />} onClick={() => editorRef.current?.wrapSelection(wrapAsBlank)}>
          把选中文字变成填空
        </Button>
      }
    >
      <Form.Item
        name={['fillBlankSettings', 'content']}
        label="填空内容"
        rules={[{ required: true, message: '请输入填空内容' }]}
      >
        <MarkdownEditor
          ref={editorRef}
          placeholder="请输入带有填空标记的内容..."
          minHeight={220}
          maxHeight={520}
          previewTransform={renderBlanksForPreview}
        />
      </Form.Item>

      <Form.Item
        name={['fillBlankSettings', 'showCorrectAfterSubmit']}
        valuePropName="checked"
        initialValue={true}
      >
        <Checkbox>提交后显示正确答案</Checkbox>
      </Form.Item>

      <HowItWorks items={[
        '学生看到带有输入框的文本，需要填写空白处',
        '提交后系统自动对比答案并计算得分',
        '支持文本填空和 Markdown 表格填空'
      ]} />
    </SettingsSection>
  );
};

const PythonSettings = () => (
  <SettingsSection title="Python编程设置">
    <Form.Item
      name={['pythonSettings', 'starterCode']}
      label="初始代码"
      extra="学生开始编程时看到的代码模板"
    >
      <CodeField language="python" height={220} label="Python 初始代码" />
    </Form.Item>

    <Form.Item
      name={['pythonSettings', 'maxAttempts']}
      label="最多提交次数"
      extra="0 表示不限；有测试点时每次提交都会在服务器重新评测"
    >
      <InputNumber min={0} max={100} precision={0} style={{ width: 160 }} />
    </Form.Item>

    <div className="le-subtitle">测试点（自动评测）</div>
    <Form.List name={['pythonSettings', 'testCases']}>
      {(fields, { add, remove }) => (
        <>
          {fields.map(({ key, name, ...restField }, index) => (
            <Card
              key={key}
              size="small"
              title={`测试点 ${index + 1}`}
              className="le-test-case"
              extra={
                <Button type="text" danger size="small" icon={<MinusCircleOutlined />} onClick={() => remove(name)}>
                  删除
                </Button>
              }
            >
              <Row gutter={16}>
                <Col span={12}>
                  <Form.Item
                    {...restField}
                    name={[name, 'input']}
                    label="输入数据"
                    extra="每行对应一次 input() 的返回值；输入用完后 input() 返回空字符串"
                  >
                    <Input.TextArea rows={3} placeholder={'例如：\n5\n10'} className="le-mono" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    {...restField}
                    name={[name, 'expectedOutput']}
                    label="预期输出"
                    rules={[{ required: true, message: '请输入预期输出' }]}
                  >
                    <Input.TextArea rows={3} placeholder="程序应输出的结果" className="le-mono" />
                  </Form.Item>
                </Col>
              </Row>
              <Form.Item {...restField} name={[name, 'isHidden']} valuePropName="checked" style={{ marginBottom: 0 }}>
                <Checkbox>隐藏测试点（学生看不到具体输入输出）</Checkbox>
              </Form.Item>
            </Card>
          ))}
          <Button
            type="dashed"
            onClick={() => add({ input: '', expectedOutput: '', isHidden: false })}
            block
            icon={<PlusOutlined />}
          >
            添加测试点
          </Button>
        </>
      )}
    </Form.List>

    <HowItWorks items={[
      '学生在浏览器中直接编写和运行 Python 代码，无需安装 Python',
      '代码中使用 turtle 库时会自动打开绘图窗口',
      '错误消息以中文显示，便于学生理解',
      '添加测试点后，学生可点击“测评”按钮自动评测代码'
    ]} />
  </SettingsSection>
);

// 考试系统练习：选择考试系统里的试卷（考试系统教师端连接平台后同步过来）
const ExamsysSettings = () => {
  const form = Form.useFormInstance();
  const [papers, setPapers] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    helpAPI.examPapers()
      .then(res => { if (alive) setPapers(res?.papers || []); })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  const current = form.getFieldValue(['examsysSettings', 'paperKey']);
  const options = papers.map(p => ({ value: p.key, label: p.title }));
  if (current && !papers.some(p => p.key === current)) {
    options.unshift({ value: current, label: form.getFieldValue(['examsysSettings', 'paperTitle']) || current });
  }
  return (
    <SettingsSection title="考试系统练习设置">
      <Form.Item
        name={['examsysSettings', 'paperKey']}
        label="试卷"
        rules={[{ required: true, message: '请选择试卷' }]}
        extra={!loading && !papers.length ? '考试系统教师端连接平台后，这里会列出试卷' : undefined}
      >
        <Select
          placeholder="选择考试系统中的试卷"
          loading={loading}
          showSearch
          optionFilterProp="label"
          options={options}
          onChange={(value, option) => form.setFieldValue(['examsysSettings', 'paperTitle'], option?.label || '')}
        />
      </Form.Item>
      <Form.Item name={['examsysSettings', 'paperTitle']} hidden><Input /></Form.Item>
      <HowItWorks items={[
        '老师在考试系统中开始这张试卷后，学生才能在课时页点“打开考试系统”，自动登录',
        '交卷成绩计入平日成绩：操作题单独一项，选择判断题按测验算，打字题按打字算，每项最高 10 分',
        '积分与测验一致：每个题型按最好一次的得分率给分，成绩提高时补发差额'
      ]} />
    </SettingsSection>
  );
};

// 课时编辑：按活动类型显示的设置项。活动说明统一在上方的“活动说明”中填写（保存在 content），这里只放各类型自己的设置。
// 新增活动类型时：在 utils/activityTypes.js 中加类型和保存规则，在这里加设置组件。
const SETTINGS_PANELS = {
  typing: TypingSettings,
  quiz: QuizSettings,
  flowchart: FlowchartSettings,
  spreadsheet: SpreadsheetSettings,
  html: HtmlSettings,
  fillblank: FillBlankSettings,
  python: PythonSettings,
  examsys: ExamsysSettings,
};

const ActivityTypeSettings = (props) => (
  <Form.Item
    noStyle
    shouldUpdate={(prevValues, currentValues) =>
      prevValues.type !== currentValues.type
    }
  >
    {({ getFieldValue }) => {
      const Panel = SETTINGS_PANELS[getFieldValue('type')];
      return Panel ? <Panel {...props} /> : null;
    }}
  </Form.Item>
);

export default ActivityTypeSettings;
