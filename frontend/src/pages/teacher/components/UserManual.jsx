import React from 'react';
import './UserManual.css';
import { Tabs, Typography, Card, Grid, Steps, Divider, List, Alert, Tag, Row, Col, Timeline } from 'antd';
import {
    RocketOutlined,
    DesktopOutlined,
    BookOutlined,
    FormOutlined,
    EditOutlined,
    FileTextOutlined,
    BarChartOutlined,
    TeamOutlined,
    RobotOutlined,
    ShoppingOutlined,
    LayoutOutlined,
    CheckCircleFilled

} from '@ant-design/icons';

const { Title, Paragraph, Text } = Typography;
const { TabPane } = Tabs;

const UserManual = () => {
    const screens = Grid.useBreakpoint();
    return (
        <div className="teacher-manual">
            <header className="teacher-manual-header">
            <Title level={2}>平台使用手册</Title>
            <Paragraph>
                欢迎使用教师工作台。本手册将帮助您快速上手平台的各项功能，提高教学效率。
            </Paragraph>

            </header>
            <div className="teacher-manual-body">
                <Tabs defaultActiveKey="quick-start" tabPosition={screens.md ? 'left' : 'top'}>
                    {/* 1. 快速开始 */}
                    <TabPane
                        tab={<span><RocketOutlined /> 快速开始</span>}
                        key="quick-start"
                    >
                        <Title level={3}>快速开始指南</Title>
                        <Paragraph>
                            教师工作台是您的教学指挥中心。以下是您每天开始工作时的建议流程：
                        </Paragraph>
                        <Steps
                            direction="vertical"
                            current={-1}
                            items={[
                                {
                                    title: '选择班级',
                                    description: '进入"上课"模块，在左上角选择当前授课的班级。',
                                },
                                {
                                    title: '设定课程内容',
                                    description: '使用级联选择器（课程-单元-课时）加载今天的教学内容。',
                                },
                                {
                                    title: '管理学生状态',
                                    description: '处理"登录请求"，查看学生在线状态，开始授课。',
                                },
                                {
                                    title: '课后跟进',
                                    description: '使用"作业批阅"和"学习统计"查看学生掌握情况。',
                                },
                            ]}
                        />
                    </TabPane>

                    {/* 2. 上课模块 */}
                    <TabPane
                        tab={<span><DesktopOutlined /> 上课管理</span>}
                        key="classroom"
                    >
                        <Title level={3}>上课管理 (Classroom)</Title>
                        <Paragraph>
                            "上课"是您使用频率最高的模块，集成了课堂实时的所有核心功能。
                        </Paragraph>

                        <Divider orientation="left">实时状态监控 (Real-time Status)</Divider>
                        <Paragraph>
                            系统并通过高频心跳包 (Heartbeat) 维护学生的在线状态：
                        </Paragraph>
                        <ul>
                            <li><Tag color="green">Online</Tag> <strong>活跃</strong>：Session 有效且 60秒内 有活动信号。</li>
                            <li><Tag color="cyan">Idle</Tag> <strong>挂机</strong>：Session 有效但超过 5分钟 无操作。</li>
                            <li><Tag color="default">Offline</Tag> <strong>离线</strong>：Session 过期或主动登出。</li>
                        </ul>
                        <Paragraph>
                            <Text type="secondary">注：状态延迟通常小于 30秒。</Text>
                        </Paragraph>

                        <Divider orientation="left">课堂控制开关 (Classroom Control)</Divider>
                        <List
                            itemLayout="horizontal"
                            dataSource={[
                                {
                                    title: '允许 IP 变更 (Allow IP Change)',
                                    desc: '开启后，对于一般性的 IP 变动请求，系统将自动放行，不再弹出人工审批窗口。（仅推荐在网络环境不稳定时开启）'
                                },
                                {
                                    title: '上课模式 (In-Class Mode)',
                                    desc: '强制锁定。开启后，学生端首页将自动重定向至当前选中的课时，且禁止访问其他非课程页面（如游戏中心）。'
                                },
                                {
                                    title: '允许 AI 辅助 (Allow AI)',
                                    desc: '全局开关。关闭后，学生在作业界面将无法调用 AI 助手进行提示或代码生成。'
                                }
                            ]}
                            renderItem={item => (
                                <List.Item>
                                    <List.Item.Meta
                                        title={<Text strong>{item.title}</Text>}
                                        description={item.desc}
                                    />
                                </List.Item>
                            )}
                        />

                        <Divider orientation="left">常用操作流程</Divider>
                        <Title level={5}>如何开始一节课？</Title>
                        <ol>
                            <li>点击左侧菜单的 <strong>上课</strong>。</li>
                            <li>在页面左上角选择当前班级。</li>
                            <li>在上方选择本节课的 <strong>课程</strong>、<strong>单元</strong> 和 <strong>课时</strong>。</li>
                            <li>等待学生登录，处理右侧弹出的 <strong>登录请求</strong>。</li>
                        </ol>

                        <Divider orientation="left">登录请求处理机理</Divider>
                        <Paragraph>
                            系统对登录安全有严格的校验逻辑，具体处理规则如下：
                        </Paragraph>
                        <ul>
                            <li><strong>IP 变更 (IP Change)</strong>：监测到学生尝试从新 IP 登录。批准后，系统会更新该生的<strong>登录历史记录</strong>，将最新记录的 IP 指向新地址。</li>
                            <li><strong>设备冲突 (Device Conflict)</strong>：监测到帐号在另一台设备活跃 (Session 有效)。批准后，系统会<strong>强制清除旧设备的 Session</strong>，立即使其下线，从而允许新设备登录。</li>
                        </ul>
                        <Paragraph>
                            <Text type="secondary">注：若遇到"组合冲突"（同时变更 IP 和设备），系统会同时执行上述两个操作。</Text>
                        </Paragraph>

                        <Alert
                            message="小技巧"
                            description="选择课时后，若该课时包含打字或测验活动，系统会自动开始尝试获取学生的实时提交记录。"
                            type="info"
                            showIcon
                            style={{ marginTop: 16 }}
                        />
                    </TabPane>

                    {/* 3. 课程管理 */}
                    <TabPane
                        tab={<span><BookOutlined /> 课程管理</span>}
                        key="course"
                    >
                        <Title level={3}>课程管理 (Course Management)</Title>
                        <Paragraph>
                            课程系统采用三级结构：<Text strong>课程 (Course) &gt; 单元 (Unit) &gt; 课时 (Lesson)</Text>。
                            教师可在此构建包含多种交互形式的数字化教材。
                        </Paragraph>

                        <Divider orientation="left">1. 教师端配置 (Teacher Configuration)</Divider>
                        <Paragraph>
                            在 <Text code>LessonEdit.jsx</Text> 编辑器中，支持以下核心功能：
                        </Paragraph>
                        <Row gutter={[16, 16]}>
                            <Col span={12}>
                                <Card size="small" title="活动类型 (Activity Types)" className="feature-card">
                                    <ul style={{ paddingLeft: 20, margin: 0 }}>
                                        <li><Tag color="blue">阅读</Tag> Markdown 图文混排，可插入图片和视频。</li>
                                        <li><Tag color="purple">练习</Tag> 学生按要求提交文件，可设置文件格式、AI 提示词与 PPT / Excel 自动评分。</li>
                                        <li><Tag color="green">测验</Tag> 嵌入式随堂测验，支持即时反馈。</li>
                                        <li><Tag color="cyan">打字练习</Tag> 自定义目标速度与准确率。</li>
                                        <li><Tag color="gold">Python编程</Tag> 在线编程环境，内置自动评测 (Test Cases)。</li>
                                        <li><Tag color="volcano">HTML网页</Tag> 左侧写代码，右侧实时预览和练习提示。</li>
                                        <li><Tag color="magenta">流程图</Tag>、<Tag color="lime">在线表格</Tag>、<Tag color="geekblue">填空</Tag>。</li>
                                        <li>每种活动都在“活动说明”中填写要求，学生端统一显示。</li>
                                    </ul>
                                </Card>
                            </Col>
                            <Col span={12}>
                                <Card size="small" title="高级设置 (Advanced Settings)" className="feature-card">
                                    <ul style={{ paddingLeft: 20, margin: 0 }}>
                                        <li><strong>作业提交 (Submission)</strong>: 练习活动要求学生上传文件；可填写 AI 提示词和参考答案用于 AI 评阅。</li>
                                        <li><strong>参考答案 (Reference)</strong>: 可为编程题预置参考代码，仅在教师端可见。</li>
                                        <li><strong>学习资源</strong>: 每个活动可上传 PDF、ZIP 等课件供学生下载；正文中的图片、视频在“媒体库”中管理。</li>
                                        <li><strong>课时导出</strong>: 支持将整个课时及其资源打包导出 (.zip)，便于迁移。</li>
                                    </ul>
                                </Card>
                            </Col>
                        </Row>

                        <Divider orientation="left">2. 学生端体验 (Student Experience)</Divider>
                        <Paragraph>
                            学生通过 <Text code>LessonDetail.jsx</Text> 进行沉浸式学习，界面包含：
                        </Paragraph>
                        <ul>
                            <li><strong>侧边导航栏</strong>：固定在屏幕左侧，显示带编号的活动列表、总进度（已完成 x/y）和每个活动的完成情况；老师新发布的活动会自动出现。
                                <ul>
                                    <li><CheckCircleFilled style={{ color: '#52c41a' }} /> <strong>已完成/已提交</strong></li>
                                    <li><div style={{ display: 'inline-block', width: 12, height: 12, border: '1px solid #fa8c16', borderRadius: '50%', background: 'linear-gradient(90deg, #fa8c16 50%, transparent 50%)' }} /> <strong>进行中</strong>（已保存草稿，未提交）</li>
                                    <li><div style={{ display: 'inline-block', width: 12, height: 12, border: '1px solid #bfbfbf', borderRadius: '50%' }} /> <strong>待完成</strong></li>
                                </ul>
                            </li>
                            <li><strong>AI 学习助手</strong>：班级开启 AI 时显示在右下角，支持划词提问，会参考当前活动的说明回答。测验和打字考核中不显示。系统会限制 AI 仅提供思路而非直接代码。</li>
                            <li><strong>提交历史 (History)</strong>：学生可随时查看之前的代码版本、评测结果及教师反馈。</li>
                        </ul>

                        <Alert
                            message="权限控制与安全"
                            description={
                                <ul>
                                    <li><strong>访问白名单 (Access Control)</strong>: 课程仅对"已授权"班级的学生开放。</li>
                                    <li><strong>防作弊 (Anti-Cheat)</strong>: 切换页面或离开编辑器时，系统会自动记录日志；Python 编程题禁止直接复制外部代码（Paste Detection）。</li>
                                    <li><strong>深度导出 (Deep Export)</strong>: 导出的 .zip 包自动递归抓取所有依赖资源（图片/题库/附件），确保离线/跨服迁移时内容完整。</li>
                                </ul>
                            }
                            type="warning"
                            showIcon
                            style={{ marginTop: 16 }}
                        />
                    </TabPane>

                    {/* 4. 测验模块 */}
                    <TabPane
                        tab={<span><FormOutlined /> 测验模块</span>}
                        key="quiz"
                    >
                        <Title level={3}>测验模块 (Quiz Module)</Title>
                        <Paragraph>
                            创建和发布交互式测验，支持单选、多选、判断和心理量表题。
                        </Paragraph>
                        <Paragraph>
                            <strong>关键特性：</strong> 题目支持 Markdown 渲染（包含代码块和图片）。发布测验后，即时生效。
                        </Paragraph>
                        <Divider orientation="left">出题与发布规则</Divider>
                        <Paragraph>
                            测验系统包含严格的状态流转与数据保护机制：
                        </Paragraph>
                        <ul>
                            <li><strong>状态锁定 (State Lock)</strong>：测验一旦发布 (<Text code>Published</Text>)，将<strong>锁定</strong>所有题目引用。若需修改题目或调整顺序，必须先撤回发布 (Revert to Draft)。</li>
                            <li><strong>题目安全 (Soft Delete)</strong>：从题库删除题目不会影响已发布的试卷。系统执行"软删除"，确保历史成绩数据的完整性。</li>
                            <li><strong>修改记录</strong>：选中题目后，编辑区上方显示创建人和最后修改人；“修改记录”标签页列出每次创建、修改、删除、还原的操作人、时间、版本号，可对比修改前后的内容。</li>
                            <li><strong>类型隔离</strong>：心理量表 (Scale) 是特殊的测验类型，只能包含量表题，不可与普通知识题混排。</li>
                        </ul>

                        <Divider orientation="left">AI 智能辅助</Divider>
                        <Paragraph>
                            在题库中点击"AI 导入"，粘贴纯文本（如 Word 文档内容），AI 会自动识别：
                        </Paragraph>
                        <ul>
                            <li><strong>题型识别</strong>：自动区分单选、判断或量表题。</li>
                            <li><strong>自动解析</strong>：提取正确答案和解析说明。</li>
                            <li><strong>Markdown</strong>：保留题目中的代码块和公式格式。</li>
                        </ul>
                    </TabPane>

                    {/* 5. 打字模块 */}
                    <TabPane
                        tab={<span><EditOutlined /> 打字模块</span>}
                        key="typing"
                    >
                        <Title level={3}>打字模块 (Typing Module)</Title>
                        <Paragraph>
                            管理打字练习文章。系统会自动计算学生的速度 (WPM) 和准确率。
                        </Paragraph>
                        <Paragraph>
                            <strong>计分规则：</strong> 此模块的成绩会计入"平时表现"积分系统。
                        </Paragraph>
                        <ul>
                            <li><strong>文本管理</strong>：上传或录入供学生练习的文章，支持中英文。</li>
                            <li><strong>打字记录</strong>：查看学生的打字速度 (WPM) 和准确率。支持按班级筛选排名。</li>
                        </ul>
                    </TabPane>

                    {/* 6. 作业批阅 */}
                    <TabPane
                        tab={<span><FileTextOutlined /> 作业批阅</span>}
                        key="assignment"
                    >
                        <Title level={3}>作业批阅 (Assignment Review)</Title>
                        <Paragraph>
                            集中处理各类作业提交。支持 AI 辅助批改。
                        </Paragraph>
                        <Paragraph>
                            <strong>作业类型支持：</strong> Python 代码、流程图设计、HTML 网页、电子表格任务。
                        </Paragraph>

                        <Divider orientation="left">特殊作业类型 (Specialized Types)</Divider>
                        <Paragraph>
                            不同类型的作业有特定的处理逻辑：
                        </Paragraph>
                        <ul>
                            <li><strong>Python 编程</strong>：
                                <ul>
                                    <li><strong>实时评测</strong>：提交时立即运行测试用例（Test Cases）。</li>
                                    <li><strong>沙箱环境</strong>：代码在隔离容器中通过 `pythonController` 执行，禁止网络访问。</li>
                                </ul>
                            </li>
                            <li><strong>HTML 网页制作</strong>：
                                <ul>
                                    <li><strong>作品发布</strong>：学生可消耗 <Text type="danger">500 积分</Text> 将作品发布到公共画廊（限发布 2 个），发布时选择本班可见、本年级可见或所有人可见，之后可随时修改范围。教师发布无限制，也可选择范围。</li>
                                    <li><strong>素材</strong>：学生点编辑器工具栏的“素材”上传图片、视频、音频，网页里直接写素材名引用（如 <code>&lt;img src="cat.png"&gt;</code>）。图片不超过 5MB、视频（mp4、webm）不超过 30MB、音频不超过 10MB，每个网页最多 50 个、共 100MB；不接受 SVG。</li>
                                    <li><strong>检查元素</strong>：在代码中选中内容，预览中标出对应的元素；点预览标题栏的瞄准镜按钮后，点预览中的元素即可在代码中选中它的代码，按 Esc 退出。</li>
                                    <li><strong>公共素材</strong>：在课时编辑中 HTML 网页活动的设置里上传，显示在该活动每个学生的素材库中（标“老师提供”），计入学生的素材额度；每个活动最多 25 个、共 50MB。活动需先保存。</li>
                                    <li><strong>格式限制</strong>：每个作品是一个网页文件，样式和脚本写在页面内，或引用允许的外部 CDN。</li>
                                </ul>
                            </li>
                            <li><strong>流程图 (Flowchart)</strong>：
                                <ul>
                                    <li><strong>奖励机制</strong>：首次提交奖励 <Text type="success">50 积分</Text>。</li>
                                    <li><strong>兼容性</strong>：系统解析 JSON (ReactFlow) 和 XML (mxGraph) 两种格式。</li>
                                </ul>
                            </li>
                            <li><strong>电子表格 (Spreadsheet)</strong>：
                                <ul>
                                    <li><strong>存储格式</strong>：LuckySheet JSON 格式。仅支持人工评分，不支持公式自动校验。</li>
                                </ul>
                            </li>
                        </ul>

                        <Divider orientation="left">技术原理：AI 自动与辅助批改</Divider>
                        <Paragraph>
                            系统根据作业类型采用不同的批改策略：
                        </Paragraph>
                        <ul>
                            <li><strong>Python/编程自动评测 (Instant Auto-grade)</strong>：
                                <ul>
                                    <li><strong>触发时机</strong>：学生点击"提交"瞬间，前端运行测试用例。</li>
                                    <li><strong>计分逻辑</strong>：系统直接将自动评测得分写入数据库，状态标记为"已提交（自动评测）"。教师可随时覆盖此分数。</li>
                                </ul>
                            </li>
                            <li><strong>主观题 AI 预评 (AI Suggestion)</strong>：
                                <ul>
                                    <li><strong>触发时机</strong>：作业提交后，后台 AI 服务异步分析内容。</li>
                                    <li><strong>生效机制</strong>：AI 给出的分数仅作为<strong>建议 (aiGrade)</strong>。当教师未进行人工评分时，系统计算总成绩时会兜底使用 AI 分数；一旦教师评分，则完全以教师评分为准。</li>
                                </ul>
                            </li>
                        </ul>

                        <Divider orientation="left">分数与积分同步</Divider>
                        <Paragraph>
                            作业评分直接关联学生的激励体系。
                            <br />
                            <strong>同步公式：</strong> <Text code>Points = Score × 10</Text>
                            <br />
                            <Text type="secondary">例如：作业得 8.5 分，学生积分商店账户将自动增加 85 积分。重新评分会自动多退少补。</Text>
                        </Paragraph>
                    </TabPane>

                    {/* 7. 学习统计 */}
                    <TabPane
                        tab={<span><BarChartOutlined /> 学习统计</span>}
                        key="stats"
                    >
                        <Title level={3}>学习统计与算法说明</Title>
                        <Paragraph>
                            本模块展示基于严格算法计算的学情数据。以下是核心指标的计算逻辑：
                        </Paragraph>

                        <Divider orientation="left">1. 平日成绩 (Daily Performance) 计算模型</Divider>
                        <Paragraph>
                            平日成绩是一个<strong>累加积分</strong>系统，而非简单的平均分。它鼓励持续参与。
                            <br />
                            <strong>积分公式：</strong> <Text code>Total = Σ Max(ActivityScore, 10)</Text>
                        </Paragraph>
                        <ul>
                            <li><strong>活动积分制</strong>：每个独立的教学活动（如一篇打字练习、一个测验）满分均为 <strong>10分</strong>。</li>
                            <li><strong>取最高分</strong>：对于允许多次提交的活动，系统自动抓取该生在统计周期内的<strong>最高得分</strong>计入总分。</li>
                            <li><strong>组件包括</strong>：打字 (Typing), 测验 (Quiz), 作业 (Assignment), 流程图 (Flowchart), Python, 填空 (FillBlank), 表格 (Spreadsheet)。</li>
                        </ul>

                        <Divider orientation="left">2. 相对评价等级 (Relative Grading Curve)</Divider>
                        <Paragraph>
                            系统采用<strong>正态分布 (Standard Deviation)</strong> 算法对班级平日成绩进行评级，确保排名的科学性。
                        </Paragraph>
                        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid #f0f0f0', textAlign: 'left' }}>
                                    <th style={{ padding: '8px' }}>等级 (Grade)</th>
                                    <th style={{ padding: '8px' }}>判定标准 (Criteria)</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td style={{ padding: '8px' }}><strong>A+</strong></td><td style={{ padding: '8px' }}>&ge; 平均分 + 1.5倍标准差</td></tr>
                                <tr><td style={{ padding: '8px' }}><strong>A</strong></td><td style={{ padding: '8px' }}>&ge; 平均分 + 1.0倍标准差</td></tr>
                                <tr><td style={{ padding: '8px' }}><strong>B+</strong></td><td style={{ padding: '8px' }}>&ge; 平均分 + 0.5倍标准差</td></tr>
                                <tr><td style={{ padding: '8px' }}><strong>B</strong></td><td style={{ padding: '8px' }}>&ge; 平均分</td></tr>
                                <tr><td style={{ padding: '8px' }}><strong>C/D/F</strong></td><td style={{ padding: '8px' }}>&lt; 平均分 (按 -0.5, -1.0, -1.5 倍标准差递减)</td></tr>
                            </tbody>
                        </table>
                        <Alert
                            message="小班保护机制 (Small Class Fallback)"
                            description="若班级人数过少（N < 2，无法计算方差）或标准差为0，系统将自动回退到绝对分数标准：A (≥80), B (≥70), C (≥60)。"
                            type="info"
                            showIcon
                        />

                        <Divider orientation="left">3. 考试成绩导出 (Exam Score Export)</Divider>
                        <Paragraph>
                            <Text strong>功能定位：</Text> 此功能用于期末或阶段性考核。它将分散在各个课时中的活动（作业、测验、打字）成绩聚合，结合该生平时的"表现积分"等级，计算出最终的加权总成绩，并导出为 Excel 报表。
                        </Paragraph>

                        <Alert
                            message="操作流程 (Workflow)"
                            description={
                                <Steps
                                    current={1}
                                    size="small"
                                    style={{ marginTop: 12, marginBottom: 12 }}
                                    items={[
                                        {
                                            title: '选择范围 (Scope)',
                                            description: '指定计算分数的班级与课程。',
                                        },
                                        {
                                            title: '配置权重 (Weighting)',
                                            description: '设定平时分占比(Daily) 与 各课时/活动占比。',
                                        },
                                        {
                                            title: '计算与导出 (Export)',
                                            description: '系统自动拉取所有数据，生成 Excel。',
                                        },
                                    ]}
                                />
                            }
                            type="info"
                        />

                        <Paragraph>
                            <strong>3.1 核心算分机制 (Technical Mechanics):</strong>
                        </Paragraph>
                        <Paragraph>
                            当您点击"导出"时，前端组件 (<Text code>ExamConfiguration.jsx</Text>) 会执行以下逻辑：
                        </Paragraph>
                        <ol>
                            <li><strong>等级数字化 (Grade Mapping)</strong>: 首先调用 <Text code>analyticsController</Text> 获取学生的平时表现等级 (A+/A/B...)，并按如下标准映射为基础分：</li>
                        </ol>

                        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '13px', textAlign: 'center' }}>
                            <thead>
                                <tr style={{ background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
                                    <th style={{ padding: '8px' }}>等级</th>
                                    <th style={{ padding: '8px' }}>折算分 (Score)</th>
                                    <th style={{ padding: '8px' }}>等级</th>
                                    <th style={{ padding: '8px' }}>折算分</th>
                                    <th style={{ padding: '8px' }}>等级</th>
                                    <th style={{ padding: '8px' }}>折算分</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td><Tag color="green">A+</Tag></td><td><strong>100</strong></td>
                                    <td><Tag color="cyan">B+</Tag></td><td><strong>85</strong></td>
                                    <td><Tag color="orange">C+</Tag></td><td><strong>75</strong></td>
                                </tr>
                                <tr>
                                    <td><Tag color="green">A</Tag></td><td><strong>90</strong></td>
                                    <td><Tag color="cyan">B</Tag></td><td><strong>80</strong></td>
                                    <td><Tag color="orange">C</Tag></td><td><strong>70</strong></td>
                                </tr>
                                <tr>
                                    <td><Tag color="green">A-</Tag></td><td><strong>88</strong></td>
                                    <td><Tag color="cyan">B-</Tag></td><td><strong>78</strong></td>
                                    <td><Tag color="orange">C-</Tag></td><td><strong>68</strong></td>
                                </tr>
                                <tr>
                                    <td colSpan={2}></td>
                                    <td colSpan={2}></td>
                                    <td><Tag color="red">D/F</Tag></td><td><strong>60/40</strong></td>
                                </tr>
                            </tbody>
                        </table>

                        <ol start="2">
                            <li><strong>权重聚合 (Weighted Aggregation)</strong>: 系统遍历您选择的每一个课时 (Lesson) 和活动 (Activity)，提取该学生的最高得分记录。</li>
                            <li><strong>最终合成 (Final Formula)</strong>:</li>
                        </ol>

                        <Alert
                            message="Calculation Logic"
                            description={
                                <div>
                                    <Text code style={{ fontSize: '14px', display: 'block', marginBottom: '8px' }}>
                                        FinalScore = (Map(Grade) × DailyWeight%) + Σ(ActivityScore × ActivityWeight%)
                                    </Text>
                                    <ul style={{ margin: 0, paddingLeft: '20px' }}>
                                        <li><strong>Map(Grade)</strong>: 上表中的折算分（如 A → 90）。</li>
                                        <li><strong>ActivityScore</strong>: 学生的实际卷面得分 (0-100)。</li>
                                        <li><strong>Weight%</strong>: 您在第二步"配置权重"界面手动输入的百分比。</li>
                                    </ul>
                                </div>
                            }
                            type="info"
                            showIcon
                        />
                        <Paragraph style={{ marginTop: 12 }}>
                            <Text type="secondary">注：Excel 文件生成完全在浏览器端 (<Text code>SheetJS</Text>) 完成，数据来源于后端 <Text code>examController.calculateGrades</Text> 接口返回的包含完整得分详情的 JSON 对象。</Text>
                        </Paragraph>
                    </TabPane>


                    {/* 8. 班级管理 */}
                    <TabPane
                        tab={<span><TeamOutlined /> 班级管理</span>}
                        key="class"
                    >
                        <Title level={3}>班级管理 (Class Management)</Title>
                        <Paragraph>
                            <Text strong>批量导入逻辑：</Text> 系统根据 Excel 中的 <Text code>grade</Text> (年级) 和 <Text code>class</Text> (班级号) 自动分组。
                            若对应的班级不存在，系统会自动为您创建新班级。
                        </Paragraph>
                        <Alert
                            message="Excel 模板要求"
                            description={
                                <ul>
                                    <li><strong>必要列名</strong>：username (学号), name (姓名), password (密码, 至少6位), grade (年份, 如 2024), class (班号)</li>
                                    <li><strong>格式校验</strong>：Grade 必须为 4 位数字年份。</li>
                                </ul>
                            }
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />

                        <Divider orientation="left">关键操作风险提示</Divider>
                        <Alert
                            message="删除学生是不可逆操作"
                            description="点击'删除学生'后，系统将执行级联删除：该学生的所有作业提交、测验成绩、打字记录以及账号本身都将被永久清除，且无法恢复。"
                            type="error"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />

                        <Paragraph>
                            <strong>其他功能：</strong>
                        </Paragraph>
                        <ul>
                            <li><strong>清空座位</strong>：一键清除全班学生的座位绑定，用于新学期重新排座。</li>
                            <li><strong>在线状态</strong>：
                                <ul>
                                    <li><Tag color="green">Online</Tag>：当前 Session 有效且未过期。</li>
                                    <li><Tag color="red">Absent</Tag>：今日未登录或 Session 已过期。</li>
                                </ul>
                            </li>
                        </ul>

                        <Divider orientation="left">社团课与选修课（教学班）</Divider>
                        <Paragraph>
                            行政班是学生账号所属的班级；社团课、选修课的学生可以来自不同的行政班和年级，在系统里叫“教学班”。
                            在班级管理左侧“社团 / 选修”一栏点击“新建”，填写名称（学期、面向年级、人数上限可选），再点“添加成员”：
                            可以选择行政班后勾选学生、按姓名或学号跨班搜索，或从 Excel 复制一列学号粘贴进来。
                            系统里没有行政班的学生（例如平时不在本机房上信息课的其他年级学生），可以在“新建学生账号”中按“学号 姓名”每行一名直接新建（学生上课时免密码登录，不需要设密码），
                            这些学生只属于教学班，在登录页选择该教学班登录；教学班老师可以在成员名单中“改姓名”。
                        </Paragraph>
                        <ul>
                            <li><strong>上课、排课、课程与作业</strong>：与行政班相同，在上课管理、课表、课程管理的班级列表中选择该教学班即可；作业批阅、测验分析、班级错题等页面也可以按教学班筛选。</li>
                            <li><strong>学生登录</strong>：登录页会自动选中本机房正在上课的班级（机房布局中登记了这台电脑的 IP 时），只有一个班在上课时也会自动选中；学生直接点名字登录。</li>
                            <li><strong>座位与 IP 分开</strong>：学生在教学班的座位号、绑定的电脑与行政班互不影响；换电脑的审批发给所选班级的老师。</li>
                            <li><strong>接着上社团课</strong>：教学班开始上课时，正在其他班级登录着的成员会被要求重新登录，登录页自动选好该教学班；在原来那台电脑上登录不需要审批，换了电脑按正常流程审批。行政班里不是成员的学生不受影响，可以继续提交作业。</li>
                            <li><strong>积分与商店</strong>：仍按学生的行政班管理；没有行政班的学生按其所在的教学班。</li>
                            <li><strong>删除与归档</strong>：删除或归档教学班只移除该班和成员名单（归档后可恢复），学生账号以及作业、测验、积分等记录都保留在行政班。</li>
                            <li><strong>多位老师共同执教</strong>：创建教学班的老师是负责教师，可以点“共同执教”添加其他老师。共同执教的老师在自己的班级列表里也能看到这个班，可以上课、排课（各自在自己的课表里安排）、管理成员和座位、审批登录、批阅作业、查看学习统计与 AI 对话；修改名称、归档、删除和设置共同执教只能由负责教师操作。添加时可勾选“同时共享课程”，把本班使用的、由负责教师创建的课程也共享给这些老师。</li>
                        </ul>

                        <Divider orientation="left">多位老师共同维护课程</Divider>
                        <Paragraph>
                            在“我的课程”中，课程创建者可以点“协作教师”添加其他老师。协作教师在自己的课程列表里看到这门课程（标有“协作”），
                            可以编辑课程信息、单元、课时、活动和课程中用到的测验，安排课表，查看并批阅学生的提交；删除课程和设置协作教师只能由创建者操作。
                        </Paragraph>
                        <ul>
                            <li><strong>可访问班级互不影响</strong>：每位老师在课程设置中只看到、只修改自己任教的班级；其他老师班级的访问权保持不变。</li>
                            <li><strong>同时编辑不会互相覆盖</strong>：两位老师同时打开同一课时，先保存的一方保存成功；另一方保存时会提示“某某老师刚刚修改了这个课时”，刷新后看到最新内容再修改。</li>
                            <li><strong>测验</strong>：课程里用到的测验，协作教师也可以修改题目；删除测验仍只能由测验创建者操作。</li>
                        </ul>
                    </TabPane>

                    {/* 9. 机房管理 */}
                    <TabPane
                        tab={<span><LayoutOutlined /> 机房管理</span>}
                        key="classroom-layout"
                    >
                        <Title level={3}>机房管理 (Classroom Layout)</Title>
                        <Paragraph>
                            配置机房的物理布局（行/列）和每个座位上电脑的 IP，用于上课页面的座位表显示和学生换电脑后自动调整座位。机房全校共用，所有老师都可以查看和修改。
                        </Paragraph>
                        <ul>
                            <li><strong>新建机房</strong>：输入机房名称（如"第一机房"）和行列数（如 6行 x 8列），名称全校不能重复。座位号为“列字母 + 行号”，如 B3 是第 3 行第 2 列。</li>
                            <li><strong>选择机房</strong>：在上课页座位图下方为班级选择使用的机房；全校只有一个机房时，没选机房的班级也使用它。还有班级在用的机房不能删除。</li>
                            <li><strong>登记电脑（没有 IP 表时）</strong>：在机房列表点“登记电脑”→“开启登记”，把登记页地址推送到学生电脑（或在学生电脑浏览器打开 /room-register 输入登记码）。每台电脑上显示本机 IP 和已有记录，点它所在的座位后确认，直接为已确认。登记码 2 小时内有效，不要告诉学生。</li>
                            <li><strong>导入 IP 表</strong>：在机房管理点“座位与电脑”→“导入 IP 表”，从 Excel 复制 IP 和座位号两列粘贴，一次填好（直接为已确认）。也可以在座位上逐个填写或修改 IP。</li>
                            <li><strong>没有 IP 表时自动记录</strong>：学生第一次登录选座位时，系统记下他用的电脑（橙色“待确认”，座位下方注明哪个班的谁）。检查后逐个确认或点“全部确认”，也可以直接改 IP。</li>
                            <li><strong>座位跟着绑定的电脑走</strong>：学生登录绑定一台电脑，换电脑要老师同意。电脑确认后，学生的座位就是他绑定的电脑的座位：保存“座位与电脑”时按各班学生最后绑定的电脑更新座位图；学生每次登录（包括换电脑经老师同意后）都安排到所用电脑的座位，座位上原来的同学座位被清空。待确认或没有记录的电脑不自动安排。</li>
                            <li><strong>老师调座位</strong>：在上课页座位图上把学生调到别的座位，绑定也改为那个座位的电脑，学生到新座位直接登录，回原来的电脑需要老师同意。</li>
                            <li><strong>不选座位</strong>：座位不够、多批学生轮流使用时，在上课页座位图关闭“学生登录后选座位”，还没有座位的学生登录后直接进入，不进选座页；学生自己不能跳过。</li>
                        </ul>
                    </TabPane>

                    {/* 10. 积分商店 */}
                    <TabPane
                        tab={<span><ShoppingOutlined /> 积分商店</span>}
                        key="point-shop"
                    >
                        <Title level={3}>积分商店 (Point Shop)</Title>
                        <Paragraph>
                            通过积分奖励机制激励学生学习。学生通过完成作业、打字练习等获得积分，并可在此消耗积分兑换奖励。
                        </Paragraph>

                        <Divider orientation="left">积分运行机制</Divider>
                        <Alert
                            message="重要：商品可见性规则"
                            description="学生只能看到【本班班主任】发布的商品。请确保您的账号已正确关联到对应班级。"
                            type="warning"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />

                        <Tabs defaultActiveKey="1">
                            <Tabs.TabPane tab="商品管理与兑换" key="1">
                                <Paragraph>
                                    <strong>自动交付类型：</strong>
                                </Paragraph>
                                <ul>
                                    <li><strong>网络时间 (Network Time)</strong>：学生兑换并使用后，系统会自动解禁其上网权限（默认60分钟）。</li>
                                    <li><strong>游戏时间 (Game Time)</strong>：兑换后自动增加"游戏中心"的剩余时长，立即生效。</li>
                                    <li><strong>无限库存</strong>：设置库存为 <Text code>-1</Text> 即代表无限量供应。</li>
                                </ul>
                            </Tabs.TabPane>
                            <Tabs.TabPane tab="众筹活动 (Crowdfunding)" key="2">
                                <Paragraph>
                                    全班共同参与的集体目标（如"全班看电影"）。
                                </Paragraph>
                                <ul>
                                    <li><strong>扣分机制</strong>：学生点击"贡献"时，积分会<strong>立即扣除</strong>，而非等目标达成后再扣。</li>
                                    <li><strong>目标达成</strong>：当总贡献分 &ge; 目标分时，状态变为"待完成"，教师需手动点击"完成"以确认奖励履行。</li>
                                </ul>
                            </Tabs.TabPane>
                            <Tabs.TabPane tab="积分管理" key="3">
                                <Paragraph>
                                    管理员可手动干预积分。
                                </Paragraph>
                                <ul>
                                    <li><strong>奖惩操作</strong>：在"班级管理"或此处可手动增减学生积分（"奖励"或"违纪扣分"）。</li>
                                    <li><strong>流水记录</strong>：所有系统的积分变动（作业、兑换、众筹）均有不可篡改的流水日志。</li>
                                </ul>
                            </Tabs.TabPane>
                        </Tabs>
                    </TabPane>

                    {/* 11. AI & 智能特性 */}
                    <TabPane
                        tab={<span><RobotOutlined /> AI & 智能特性</span>}
                        key="ai-features"
                    >
                        <Title level={3}>AI & 智能特性 (AI & Smart Features)</Title>
                        <Paragraph>
                            平台集成了基于 RAG (检索增强生成) 的 AI 助手，服务于备课与辅导场景。
                        </Paragraph>

                        <Divider orientation="left">1. 学生 AI 助教 (Student Assistant)</Divider>
                        <ul>
                            <li><strong>上下文记忆</strong>：AI 仅保留最近 <strong>3轮 (6条)</strong> 对话记录，确保回答聚焦当前问题。</li>
                            <li><strong>防作弊指令 (System Prompt)</strong>：系统预置提示词明确禁止 AI 直接提供完整代码，仅允许提供思路引导或伪代码。</li>
                            <li><strong>教师监管</strong>：所有学生与 AI 的对话默认为 <Tag color="warning">Pending</Tag> 状态，教师可在后台实时审查。</li>
                        </ul>

                        <Divider orientation="left">2. 智能备课 (AI Prep with RAG)</Divider>
                        <Paragraph>
                            利用 RAG 技术结合本地知识库辅助教学设计。
                        </Paragraph>
                        <ul>
                            <li><strong>教案生成</strong>：检索 Top-5 相关文档片段 (Threshold 0.3)，生成结构化教案。</li>
                            <li><strong>智能出题</strong>：检索 Top-10 相关片段 (Threshold 0.2)，输出 JSON 格式的习题集。</li>
                            <li><strong>输出限制</strong>：单次生成最大支持 <strong>4096 Tokens</strong>。</li>
                        </ul>

                        <Divider orientation="left">3. 通讯安全 (Communication Safety)</Divider>
                        <Alert
                            message="代码防抄袭机制 (Anti-Plagiarism)"
                            description="为防止学生抄袭，系统在私聊 (Direct) 和群聊 (Group) 中强制拦截 Python 代码分享。"
                            type="info"
                            showIcon
                        />
                        <div className="teacher-manual-rules">
                            <strong>拦截规则</strong>：
                            <ul>
                                <li>检测到 <Text code>.py</Text> 文件上传。</li>
                                <li>检测到 <Text code>def / class / import</Text> 等高频代码关键字组合。</li>
                            </ul>
                        </div>
                    </TabPane>
                    {/* 12. 自主练习 & 防作弊 */}
                    <TabPane
                        tab={<span><FormOutlined /> 自主练习</span>}
                        key="free-practice"
                    >
                        <Title level={3}>自主练习 (Self-Directed Practice)</Title>
                        <Paragraph>
                            包括打字练习和自由刷题，旨在鼓励学生利用课余时间提升技能。为防止滥用，系统设有严格的积分与反作弊限制。
                        </Paragraph>

                        <Divider orientation="left">1. 打字练习 (Typing)</Divider>
                        <ul>
                            <li><strong>积分公式</strong>：<Text code>Points = Min(100, (Speed / TargetSpeed) * 100)</Text></li>
                            <li><strong>每日上限</strong>：每人每日最多获得 <strong>500 积分</strong>。达到上限后继续练习不再加分。</li>
                            <li><strong>有效性门槛</strong>：准确率低于 <strong>50%</strong> 的记录将被系统判定为无效提交，不予记录也不加分。</li>
                        </ul>

                        <Divider orientation="left">2. 自由刷题 (Quiz Practice)</Divider>
                        <ul>
                            <li><strong>安全机制</strong>：题目下发时自动剔除答案字段，防止前端抓包作弊。</li>
                            <li><strong>每日上限</strong>：与打字练习独立，每日最多获得 <strong>500 积分</strong>。</li>
                            <li><strong>配置管理</strong>：教师可按班级设定题目类型、难度范围及每日单题分值（默认 5分/题）。</li>
                        </ul>

                        <Divider orientation="left">3. 教师监管</Divider>
                        <Paragraph>
                            教师有权<strong>删除</strong>任何异常的练习记录。删除记录时，系统会自动<strong>追回 (Deduct)</strong> 该记录产生的积分，并通知学生。
                        </Paragraph>
                    </TabPane>
                    {/* 13. 系统维护 & 备份 */}
                    <TabPane
                        tab={<span><LayoutOutlined /> 系统维护</span>}
                        key="system-maintenance"
                    >
                        <Title level={3}>系统维护 (System Maintenance)</Title>
                        <Paragraph>
                            提供数据备份、日志审计及系统状态监控功能，确保平台稳定运行。
                        </Paragraph>

                        <Divider orientation="left">1. 数据备份 (Backup & Restore)</Divider>
                        <Alert
                            message="高风险操作警告"
                            description="在使用【导入备份】功能时，系统将清空当前所有数据库记录并替换为备份文件中的数据。此操作不可撤销，请谨慎使用。"
                            type="error"
                            showIcon
                        />
                        <ul>
                            <li><strong>导出备份</strong>：生成包含所有数据库记录 (JSON) 及 <Text code>uploads/resources</Text> 资源的 ZIP 包。可选包含学生作业文件 (Assignments)。</li>
                            <li><strong>导入恢复</strong>：上传 ZIP 包还原数据。系统会自动处理数据库重置与文件恢复。</li>
                            <li><strong>后台执行</strong>：备份生成是在后台异步进行的，无需让页面一直加载等待。</li>
                        </ul>

                        <Divider orientation="left">2. 日志审计 (System Logs)</Divider>
                        <Paragraph>
                            系统按天生成日志文件，分为 <Text code>combined</Text> (所有日志) 和 <Text code>error</Text> (错误日志)。
                        </Paragraph>
                        <ul>
                            <li><strong>实时监控</strong>：支持查看最近 100 条实时日志，用于排查突发问题。</li>
                            <li><strong>空间管理</strong>：支持按文件下载或清空旧日志以释放磁盘空间。</li>
                        </ul>

                        <Divider orientation="left">3. 资源监控 (Resource Monitor)</Divider>
                        <Paragraph>
                            监控 <Text code>uploads</Text> 目录的磁盘占用情况，并按课程/班级统计文件分布，帮助教师清理不再需要的作业存档。
                        </Paragraph>
                    </TabPane>
                    {/* 14. 更新日志 */}
                    <TabPane
                        tab={<span><FileTextOutlined /> 更新日志</span>}
                        key="changelog"
                    >
                        <Title level={3}>更新日志 (Changelog)</Title>
                        <Paragraph>
                            以下是平台各版本的更新内容及发布日期。当前版本：<Tag color="blue">v1.17.0</Tag>
                        </Paragraph>

                        <div style={{ marginTop: 24 }}>
                            <Timeline>
                                <Timeline.Item color="green">
                                    <strong>v1.17.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>新增电脑登记页，用于没有 IP 表的机房：在“机房管理”点“登记电脑”→“开启登记”，得到 6 位登记码和登记页地址（2 小时内有效，可延长或提前结束）。用教室管理软件把地址推送到所有学生电脑，或在学生电脑浏览器里打开 /room-register 再输入登记码，不需要登录。</li>
                                        <li>登记页显示这台电脑的 IP 和登记情况：已有待确认记录时显示记录的座位和来源（如“2024级3班 张三选座”），位置对就直接确认，不对就点正确的座位再确认；还没有记录时点它所在的座位确认。确认后直接为已确认，绑定这台电脑的学生座位随之更新。座位已确认为另一台电脑、或这台电脑登记在其他机房时，会提示是否替换。</li>
                                        <li>登记页不显示其他电脑的 IP；登记码错误次数过多时暂停 10 分钟。“登记电脑”窗口实时显示已确认和待确认的数量，机房列表显示“登记中”。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.16.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>座位与登录绑定的电脑统一为一条规则：学生绑定的电脑（换电脑要老师同意）是唯一依据，座位跟着绑定走——绑定的电脑在机房里已确认时，学生的座位就是这台电脑的座位。</li>
                                        <li>老师在上课页座位图上把学生调到别的座位，绑定也改为那个座位的电脑：学生到新座位直接登录，不用再审批；回原来的电脑反而需要老师同意。原来调座位只改座位号，学生去新座位还要再审批一次。还没有登录记录的学生，以老师安排的座位为准。</li>
                                        <li>保存机房的“座位与电脑”（如导入 IP 表）后，按各班学生最后绑定的电脑更新座位图，不清空任何座位：座位与绑定电脑一致的不变，不一致的移到绑定电脑的座位，保存时提示更新了多少名学生；同班多人绑定同一台电脑时以最近登录的为准，绑定的电脑不在表里的学生座位不动。</li>
                                        <li>老师调座位不再改动机房的待确认记录，自动记录只来自学生第一次选座。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.15.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>机房“座位与电脑”新增“导入 IP 表”：从 Excel 选中 IP 和座位号两列复制粘贴（如“172.30.147.71  A1”），一次填好整个机房，导入的记录直接为已确认；超出机房排数列数、IP 或座位重复的行会列出来并忽略。关闭窗口时有未保存的修改会提醒。</li>
                                        <li>去掉“由原有座位生成”和“从 A1 起按行依次填写”：核对发现原有座位号和学生登录的电脑大多对不上，由原有数据生成的记录不可靠；升级后也不再自动生成。之前生成的待确认记录导入 IP 表后会被替换，也可以“全部清空”。</li>
                                        <li>每条自动记录在座位下方注明来源，如“2024级3班 张三选座”“老师在2024级3班调整了张三的座位”，鼠标移上去可看完整说明和时间。</li>
                                        <li>座位图按学生实际坐的电脑显示：学生每次登录成功，只要这台电脑在机房里已确认，就安排到这台电脑的座位（座位上原来的同班同学座位被清空）。上课时学生登录后，座位图自动对应到实际位置，不用老师再手动调整。</li>
                                        <li>上课页座位图下方、“提前开放游戏”按钮下面新增“学生登录后选座位”开关（默认开启）：关闭后，还没有座位的学生登录时不进入选座页，适合座位不够、多批学生轮流使用的选拔等场合；这个开关只有老师能设置，学生自己打开选座页选座会被拒绝。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.14.2 (2026-12-08)</strong>
                                    <ul>
                                        <li>机房管理“座位与电脑”的座位网格改为与上课页座位图相同的方向（老师视角）：讲台在下方，第 1 排靠近讲台，A 列在最右边。原来 A1 显示在左上角，与座位图方向相反。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.14.1 (2026-12-08)</strong>
                                    <ul>
                                        <li>座位与电脑的对应改为“自动记录、老师确认”：学生第一次登录选座位时，系统记下他用的电脑，状态为“待确认”；上课时老师在座位图上把在线学生调到正确的座位，记录也一起改正（不在线的学生只调座位，不改记录）。学生不需要做任何额外操作。</li>
                                        <li>机房管理的“座位与电脑”用座位网格显示每个座位的电脑 IP：橙色为待确认，绿色为已确认，鼠标移到座位号上可看到来源（学生选座、老师调整座位、原有座位、老师填写）和时间。可以逐个确认、修改、清空，或点“全部确认”。老师直接填写的电脑 IP 直接为已确认。</li>
                                        <li>只有已确认的记录才会用于自动调座位（同意换 IP、还没有座位的学生登录、班级允许换 IP 时换了电脑），学生点错座位不会把别的同学挤掉；已确认的座位和电脑不会再被自动记录改动。学生选座时如果选了已确认属于另一台电脑的座位，会提示“请选择你现在坐的位置”。</li>
                                        <li>原有数据迁移：升级后自动为每个机房生成一次待确认记录——把各班学生现有的座位和他们登录用的电脑汇总，同一座位在多个班里记录一致的优先；记录不一致时在说明里注明（如“这台电脑在其他座位还有 1 条记录”），老师检查后确认即可。之后也可以在“座位与电脑”里点“由原有座位生成”补充空座位。上课页座位图里的“按现有座位登记电脑 IP”按钮已去掉。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.14.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>机房改为全校共用：所有老师看到同一份机房列表，都可以新建和修改；机房名称全校不能重复，原来不同老师建的同名机房自动改名为“名称（老师姓名）”，可以让各班改用同一个机房后删掉多余的。还有班级在用的机房不能删除。全校只有一个机房时，没选机房的班级也使用它。</li>
                                        <li>机房可以登记每个座位上电脑的 IP：在“机房管理”点“电脑 IP”，逐个填写，或填起始 IP 后从 A1 起按行依次填写。学生第一次自己选座位时，也会自动登记他用的那台电脑（已登记的电脑和座位不会被覆盖）。上课页座位图新增“按现有座位登记电脑 IP”，把本班学生现在的座位和登录用的电脑对应起来，一次登记好。</li>
                                        <li>学生换电脑后座位自动调整：老师在“登录请求”里同意换 IP（单个同意或全部同意）后，学生被移到新电脑所在的座位，座位上原来的同学座位被清空；审批列表里会提前显示“同意后座位调到某座位”。两位同学互换电脑时，两人都同意后各自到对方的座位上。电脑没有登记时仍和原来一样，需要老师手动调整座位。</li>
                                        <li>学生还没有座位时，如果这台电脑已登记，登录后直接安排到这个座位，不用再进选座页；班级开着“允许更换 IP”时，学生换了电脑登录，座位也跟着调整。登录页“按这台电脑自动选择正在上课的班级”也随电脑 IP 登记开始起作用。原有的座位和 IP 绑定都保持不变。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.4 (2026-12-08)</strong>
                                    <ul>
                                        <li>液态玻璃皮肤按 Apple 的设计规范调整：玻璃只用于顶栏、侧栏菜单、工具栏和小按钮这类漂浮在内容上方的导航和控件；登录卡片、登录页弹窗、选座页座位图、课程详情页标题区改为不透明的白色面板，不再是大面积毛玻璃，文字更清楚，旧电脑上也更流畅。</li>
                                        <li>登录页“请求登录”弹窗（换电脑或账号在别处登录时出现）适配液态玻璃皮肤：紫色按钮改为绿色，等待审批提示改为浅绿色，IP 变更和设备冲突说明改为柔和的浅色底。</li>
                                        <li>按液态玻璃设计规范复查全部玻璃样式：内容区里的卡片（学生首页、课程详情、课时资源、教师工作台页面、积分商店等）由半透明改为不透明白色，避免玻璃叠玻璃；内容面板更不透明，文字更清楚；登录页 Logo 底板改为白色；课时编辑页标题栏和教师顶栏的时间标签去掉模糊；上课页灰色工具栏和浅蓝色“活动发布状态”区改为浅绿灰色；浏览器不支持模糊或系统开启“降低透明度”时，玻璃面板自动变为接近不透明的白色。</li>
                                        <li>上课页“课程”选择框宽度收回到合适大小（约 420 像素，窗口窄时自动缩小），课时名仍完整显示，课程和单元名过长时省略。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.3 (2026-12-08)</strong>
                                    <ul>
                                        <li>上课页的“课程”选择框加宽，随工具栏宽度变宽；课时名始终完整显示，课程名和单元名太长时用灰色省略，鼠标移上去显示完整路径。</li>
                                        <li>液态玻璃皮肤下的“作业得分详情”弹窗（学生课时页和学生首页）：不透明白色面板，圆角和绿色阴影，标题栏带一点浅绿色；分数、自动评阅标签、按钮统一为绿色。弹窗背后只压暗、不模糊，评阅内容保持清晰易读。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.2 (2026-12-08)</strong>
                                    <ul>
                                        <li>液态玻璃皮肤的登录页更素净：去掉彩色光斑，只保留顶部一层淡绿色的光和右下角一点暖色；紫色 Logo 换成与登录按钮、学生顶栏一致的绿色，放在一块小玻璃底板上。默认皮肤的登录页不变。</li>
                                        <li>选座页支持液态玻璃皮肤：座位图放在半透明玻璃卡片上，座位是圆角玻璃方块，选中的座位为绿色，已被占用的座位为浅橙色。</li>
                                        <li>液态玻璃皮肤覆盖其余页面：课程管理、单元、课时编辑、积分商店、学生与班级统计、每日分数、电子表格、HTML 作品库与编辑器、考试成绩导出、系统日志、学生游戏和积分商店等页面放在彩色背景上的半透明玻璃卡片里；邮箱、消息、聊天记录审核和电子表格编辑页保留原布局，只换背景。课时编辑页左侧活动列表和右侧编辑区为玻璃面板。</li>
                                        <li>液态玻璃皮肤下考试成绩导出页的步骤条、按钮由蓝色改为绿色，提示框（如邮箱格式说明）改为浅绿色，不再是灰色；整体彩色背景调淡一些。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.1 (2026-12-08)</strong>
                                    <ul>
                                        <li>界面皮肤改为每位教师自己设置：点顶栏的“界面皮肤”，在“默认”和“液态玻璃”之间选择，选择后立即保存并切换。管理员“系统设置”中的全校皮肤设置已去掉，升级后所有人先恢复默认，需要的老师自己再选一次。</li>
                                        <li>学生使用本次登录所在班级负责教师的皮肤：行政班按该班教师的设置，社团课等教学班按负责教师的设置，共同执教的教师不影响。登录页选好班级（或自动选好正在上课的班）后立即换成该班的皮肤；老师改了皮肤后，学生下次登录或刷新页面后生效。</li>
                                        <li>液态玻璃皮肤扩展到登录页、学生顶栏、学生首页、课程详情、学生课时页和管理员控制台。登录页是半透明玻璃登录卡片，“欢迎回来”是有折射效果的玻璃按钮；学生首页和课时页左侧是漂浮的玻璃菜单，右侧是半透明白色大卡片；学生顶栏由蓝色渐变换成浅色玻璃条。按钮、链接、选中项统一为绿色。</li>
                                        <li>学生页面去掉 emoji 符号（Win7 上显示不正常）：登录页座位确认弹窗、学生退出登录时的教师验证弹窗。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>教师工作台新增“液态玻璃”皮肤：彩色渐变背景，左侧菜单和内容区是半透明的玻璃板；顶栏的“信息科技”、当前页面标题和账号显示为漂浮的玻璃按钮，有真实的折射效果，页面向下滚动时内容在顶栏下方变模糊。默认仍是原来的白色外观。</li>
                                        <li>管理员在“系统设置 → 教师工作台皮肤”中选择皮肤，所有教师共用，选择后立即保存，教师刷新页面后生效；学生页面和管理员控制台不受影响。折射效果需要 Chrome 或 Edge，其它浏览器只有普通的模糊效果；较旧的电脑上可能变慢，可随时切回默认皮肤。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.12.1 (2026-12-04)</strong>
                                    <ul>
                                        <li>管理员控制台改版：外观与教师工作台一致（相同的顶栏、左侧菜单和绿色配色），原来挤在一排的标签页改为左侧菜单分组：概览、账号管理（学生、教师）、教学组织（班级、课程总览、课表设置）、系统设置、数据与存储（备份与恢复、存储与清理、归档管理）、运维（脚本运行、系统日志）。窗口较窄时菜单自动收起，刷新页面或浏览器前进后退时停留在当前页面。</li>
                                        <li>新增“概览”首页：显示学生（含近 7 天登录人数）、教师、班级、课程数量和上传文件占用，点击可进入对应页面；“需要关注”中提示最近一次备份是多久以前（超过 7 天或从未备份时提醒）、有几个班级没有分配任课教师、AI 模型是否已配置；“常用操作”可直接新增学生或教师、批量导入学生、新建班级、进入备份与恢复、运行维护脚本和查看系统日志。</li>
                                        <li>原“系统管理”拆为“系统设置”（AI 模型、教师可上传的学习资源类型、学生退出密码）、“备份与恢复”和“存储与清理”三个页面；系统日志直接在控制台内查看，不用再跳到单独的页面。班级管理的“任课教师”一列可筛选出未分配教师的班级。各页面的功能和操作方式不变。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.12.0 (2026-12-04)</strong>
                                    <ul>
                                        <li>学生课时页改版：左侧活动列表固定在屏幕左边，阅读内容很长时也不会滚走；每个活动前有编号，老师说“做第 3 个”学生一眼就能找到；列表顶部显示“已完成 3/6”；每个活动下方显示类型和完成情况（如“已提交”“8分”“62字/分”），“进行中”用半个橙色圆标出，不再和“待完成”一样；每种活动用不同的图标，窗口较窄、列表收起时也能分清类型，图标右上角的小圆点表示完成情况。</li>
                                        <li>课时标题对所有活动都只占一行，学习目标放到右上角“学习目标”按钮里，活动内容不再被挤到半屏以下；切换活动时自动回到页面顶部；每个活动末尾有“下一个”按钮，靠内容区右边，宽屏上右侧不再留一大片空白；阅读内容限制了行宽，宽屏上也容易读。左侧活动列表展开时顶部的分隔线与活动标题下的线对齐，收起时返回按钮下的线与课时标题下的线对齐，第一个活动图标与右侧活动标题图标对齐。</li>
                                        <li>老师上课时发布新活动、开关 AI 助手，学生不用刷新：页面每分钟和切回窗口时自动检查，有新活动会提示“老师发布了新活动”。老师还没发布任何活动时，页面显示提示，不再一片空白。</li>
                                        <li>练习作业：活动说明下方新增“提交作业”区域，写明需要的文件格式，可以点选或直接把文件拖进来，上传时显示进度，并显示最近一次提交和得分；标题栏的“提交作业”按钮会直接滚到这里。格式不对时提示需要哪种格式和你选的文件名。</li>
                                        <li>学习资源：点资源卡片时，图片、视频、网页、PDF、Word 直接在页面里打开（之前图片要下载、PDF 和 Word 只能下载），其它文件下载；下载时显示进度，同一个文件不会因为连点重复下载。</li>
                                        <li>修复一个课时里有两个打字活动时，“只允许完成一次”的考核被误锁（先做练习再做考核，考核显示已完成且输入框里是练习的字）或被误放开的问题；服务器也会检查，考核做过后不能再提交。</li>
                                        <li>在线表格：修复保存失败时也提示“保存成功”的问题；保存后不再整个表格重新加载，光标和滚动位置不变，保存后接着输入的内容也不会丢；打开表格即显示“有未保存的更改”的问题已修复；有没保存的修改时切换活动、返回首页或关闭网页会提醒。修复学生只是进入课时，教师“作业提交情况”就显示全班表格活动“进行中”的问题，现在学生点开表格活动才会建立记录；每个学生每个表格活动只保留一条记录。</li>
                                        <li>填空：填写后自动保存草稿（停止输入 2 秒后，切换到别的活动时立即保存），填了一半去做别的活动，回来答案还在。</li>
                                        <li>AI 助手：现在知道学生正在做哪个活动，会参考该活动的说明回答（之前只知道课时标题）；测验和打字考核中不显示 AI 助手和划词提问；在 Python 编辑器中选中代码不再弹出“询问AI助手”挡住代码；对话面板第一次打开时才加载。</li>
                                        <li>修复“上次打开的活动”按序号记录，老师调整活动顺序或发布、取消发布活动后，学生刷新会打开别的活动或显示空白的问题；作业提交使用课时实际所属的课程和单元，从首页“继续学习”进入时不会再提示“未找到对应活动”；提交记录中较早的 Python 文件也能看到代码（之前一直显示“加载中”）。</li>
                                        <li>系统管理新增脚本“清理重复的表格草稿并同步唯一索引”：删除旧版课时页多建出的空表格草稿（学生保存过的记录全部保留），并为表格提交建立“每个学生每个活动一条”的唯一索引。升级后请管理员运行一次。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.11.1 (2026-12-04)</strong>
                                    <ul>
                                        <li>学习资源可以上传 HTML 网页（.html / .htm），适合放互动小程序、范例网页。学生点资源卡片直接打开网页，也可以下载；老师在课时编辑页的学习资源列表中可点“预览”，看到的和学生一样。网页中的脚本可以正常运行，但放在隔离的沙箱里，读不到本站的登录信息；GBK 编码的老网页也能正常显示中文。网页需是单个文件，里面的图片请写成网址或内嵌。</li>
                                        <li>管理员可以在“系统管理 → 教师可上传的学习资源类型”中设置教师能上传哪些文件（如加上 .sb3、去掉 .avi），保存后立即生效，也可一键恢复默认；已上传的资源不受影响。.exe、.bat、.js 等可执行程序和脚本为了学生电脑的安全始终不能上传。</li>
                                        <li>上传学习资源时，文件选择框只列出管理员允许的类型；选了不支持的文件会直接提示允许哪些类型，不再只显示“文件上传失败”。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.11.0 (2026-12-04)</strong>
                                    <ul>
                                        <li>课时编辑页改版：顶部显示“课程 / 单元”和课时标题；课时描述、学习目标移到“课时信息”弹窗中；左侧只放活动列表，固定在屏幕上，活动多时列表自己滚动；右侧活动标题栏固定在顶部，长页面滚到底部也能直接点“保存”。整页改用教师工作台的绿色主题，设置项不再一层套一层卡片。</li>
                                        <li>不再悄悄丢掉修改：活动有未保存的修改时，标题旁和活动列表中会标出“未保存”；切换活动、添加或复制活动、返回课程列表时会询问“保存 / 不保存 / 取消”；关闭或刷新网页前浏览器会提醒。修复改了活动内容后再点自动批阅得分点的开关或上传学习资源，修改被冲掉的问题；修复改了课时标题后点保存活动，课时标题被改回去的问题。“保存课时信息”和“保存活动”合成一个“保存”按钮，课时信息和当前活动一起保存，也可以按 Ctrl+S（Mac 上 ⌘+S）。</li>
                                        <li>活动列表：每个活动前显示序号；标题太长时显示省略号，鼠标停留可看完整标题；拖动左侧把手即可调整顺序（上下箭头在鼠标移上去时出现），调整后只保存一次，不再每次弹出提示；测验还没发布、没选测验或旧类型的活动旁显示提示图标。</li>
                                        <li>添加活动先选类型（每种类型附一句说明），新活动插在当前活动后面，光标自动放到标题里；新活动点“保存”后才写入课时，不想要了可在“⋯”菜单中放弃。“⋯”菜单新增“复制活动”（自动批阅文件和网页公共素材不会复制），“删除活动”也移到这里，不再紧挨着保存按钮。</li>
                                        <li>改活动类型时，如果原类型已保存过设置（如测验、打字文本、提交格式），会先提醒改类型保存后原来的设置会被清除。“视频”“讨论”等旧类型的活动会在类型下方提示，并可一键改为阅读。</li>
                                        <li>“公开媒体”改名为“媒体库”，从活动的标签页移到页面顶部，打开后在右侧抽屉中管理本课时的图片和视频；“URL”“MD”按钮改为“复制地址”“复制插入代码”。“活动资源”改名为“学习资源（学生可下载）”并说明学生在哪里看到，只保留一个上传按钮，上传时显示“正在上传”；类型显示为 DOCX、ZIP 等扩展名，时间统一为“年-月-日 时:分”，删除前会确认。</li>
                                        <li>内容与设置分成两个标签页：“阅读内容 / 练习要求 / 活动说明”标签里的编辑框加高到几乎占满一屏，写长内容不用再点全屏；测验、打字、提交与批阅、学习资源等设置放在另一个标签里，页面不再拉得很长；阅读、练习默认打开内容标签，其他类型默认打开设置标签；保存时如果某个标签里有没填好的项，会自动切过去并在标签上标红点。</li>
                                        <li>各类型设置：填空新增“把选中文字变成填空”按钮，右侧预览把空显示为带下划线的答案；Python 初始代码、参考答案和 HTML 初始代码改用带语法高亮、Tab 缩进的代码编辑框，HTML 可一键填入空白网页模板；测验的选项改为一组复选框，并可直接打开试卷管理编辑题目；打字练习选好文本后显示全文和字数，搜索可匹配全文；各类型底部的“学生端怎么显示”说明默认收起。</li>
                                        <li>修复点“活动标题”文字时光标跳到课时标题输入框的问题。全站组件自带的文字改为中文（如空表格显示“暂无数据”，不再显示英文 No data）。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.10.1 (2026-12-03)</strong>
                                    <ul>
                                        <li>HTML 活动支持教师上传公共素材：课时编辑中 HTML 网页活动的设置里新增“公共素材”，可上传图片、视频、音频（类型和单个大小限制与学生相同，每个活动最多 25 个、共 50MB）。素材直接显示在该活动每个学生的素材库中，标有“老师提供”，学生可以插入、复制素材名，但不能删除；学生还没保存过网页时也能看到并在预览中使用。公共素材计入每个学生的素材额度（每个网页 50 个、100MB），学生上传的素材不会和老师的素材重名。教师删除公共素材后学生不能再使用，已提交的作业仍能显示。新建的活动需要先保存才能上传。</li>
                                        <li>HTML 编辑器新增“检查元素”，帮助学生找到网页元素对应的代码：在代码中选中一段内容，右侧预览会用蓝框标出对应的元素，并显示标签名和大小（元素不在可视范围时自动滚动过去）；点预览标题栏的瞄准镜按钮进入检查模式，鼠标移到预览中的元素上会标出它，点一下就在代码中选中这个元素从开始标签到结束标签的全部代码并滚动到那里，此时点击不会触发网页里的按钮和链接，再点按钮或按 Esc 退出。选中 head、title、script 等网页中看不到的元素时会提示“在网页中看不到”。课时 HTML 活动和“我的网页”编辑器中都可以使用。</li>
                                        <li>修复检查元素时，在代码中拖选标签时多选到前后的空格或换行，预览中标出的是外层元素而不是选中的元素。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.10.0 (2026-12-02)</strong>
                                    <ul>
                                        <li>HTML 网页可以使用自己上传的素材：编辑器工具栏新增“素材”按钮，可上传图片（png、jpg、gif、webp，单个不超过 5MB）、视频（mp4、webm，不超过 30MB）和音频（mp3、m4a、wav、ogg，不超过 10MB），可拖入或一次选多个文件。上传后在代码里直接写素材名即可使用，例如 <code>&lt;img src="cat.png"&gt;</code>，点“插入”会把图片、视频、音频标签放到光标处。每个网页最多 50 个素材、共 100MB；文件名中的空格和特殊符号会自动去掉，重名时自动加编号。课时 HTML 活动和“我的网页”都可以使用，作品画廊、教师作品管理和作业批阅中也能正常显示素材。</li>
                                        <li>素材安全：按文件内容判断类型（改扩展名无效），不接受 SVG、网页等可能带脚本的文件，也不接受浏览器放不了的 MOV、AVI 等视频格式。提交过作业的网页删除素材时，文件仍保留，教师批阅看到的提交版本不会缺图。删除网页时一起删除它的素材。</li>
                                        <li>防止网页被覆盖：同一个网页在两个窗口或两台电脑上同时编辑时，后保存的一方会收到提示，可以选择“载入最新版本”或“用这里的覆盖”，不会再悄悄覆盖掉另一边的修改。</li>
                                        <li>HTML 作品发布时可选择可见范围：本班可见（同一行政班）、本年级可见（同一入学年份）或所有人可见。作品展示、打开作品和插入作品链接都按查看者的班级、年级过滤，教师和管理员能看到全部作品；以前发布的作品按所有人可见处理。发布后点“已发布 · 本班可见”这样的按钮可以修改范围（不再扣积分）或取消发布。没有行政班的学生只能选所有人可见。教师在作业批阅中发布学生作品时也可以选择范围，“学生网页作品管理”中新增“可见范围”一列，可直接修改。</li>
                                        <li>题库题目新增修改记录：编辑题目时上方显示创建人、最后修改人和时间，新增“修改记录”标签页，按时间列出谁创建、修改、删除、还原了这道题，以及当时选择的更新方式和版本号；点“查看修改内容”可以对比题目内容、选项（含正确答案）、解析、标签等修改前后的内容。“另存为新题目”时原题和新题互相关联，可以点开对应题目。题目列表中每道题下方显示最后修改人和时间。修改记录从本次更新开始保存，之前的修改没有记录。</li>
                                        <li>修复网页素材上传后图片、视频显示不出来（素材地址返回“请先登录”）的问题；未登录时作品展示列表也可以正常打开（只显示所有人可见的作品）。</li>
                                        <li>上课页“作业提交情况”按得分率给分数上色（80% 以上绿色、60%–79% 蓝色、40%–59% 橙色、40% 以下红色；10 分制换算成百分比，测验按正确率），鼠标移到抽屉标题旁的“i”图标上可查看颜色说明；已提交未评分为紫色，进行中和未完成为灰色。打字按平均速度是否达到活动设置的目标速度上色（未设置时 30 字/分）：达标绿色，达到目标的 2/3 橙色，更低红色，悬停可看到目标速度和是否达标。颜色说明从表格上方移到标题旁“i”图标的悬停提示中。之前统一完成情况后所有分数都是同一种颜色。</li>
                                        <li>后端接口的登录检查统一由各接口自己负责：去掉两组挂在 /api 根路径上、会让之后所有接口都要求登录的写法。所有需要登录的接口仍然要求登录；不需要登录的接口不会再被误拦，每个请求少做重复的登录检查（少查两次数据库），访问不存在的接口地址返回“不存在”而不是“请先登录”。新增自动检查：除登记的公开接口外，每个接口都必须要求登录。</li>
                                        <li>修复 HTML 编辑器撤销不管用：按 Tab 缩进、点快捷标签、插入素材或套用模板后，浏览器自带的撤销记录会被清空，Ctrl+Z 撤销不了。现在编辑器自己记录撤销步骤：Ctrl+Z 撤销，Ctrl+Y 或 Ctrl+Shift+Z 重做，右键菜单的“撤销”也可用；代码标题旁新增撤销、重做按钮。连续打字停顿不到 1 秒的算一步，插入、缩进、套用模板、重置代码各算一步，最多保留 200 步，撤销后光标回到改动处。同时修复“我的网页”保存的瞬间正在输入的内容可能被冲掉的问题。</li>
                                        <li>课时 HTML 活动中，互动教程里的“重置代码”改为恢复成老师在活动中设置的初始代码；老师没有设置时恢复为空白网页模板。点击后直接重置，不再弹出确认框（误点可以撤销）。</li>
                                        <li>网页预览中的页内跳转链接（如 <code>&lt;a href="#top"&gt;</code>）改为在预览里滚动到对应位置，不再跳出当前网页。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.9.0 (2026-12-01)</strong>
                                    <ul>
                                        <li>活动类型精简：“视频”“讨论”不再新建，按阅读处理。现在可新建的类型：阅读、练习、打字练习、Python编程、测验、填空、流程图、在线表格、HTML网页；阅读和练习仍是两个独立类型，在下拉框最前面。</li>
                                        <li>活动说明统一：每种活动都在编辑页上方的“活动说明”中填写要求（支持 Markdown），不再分散在各类型设置里。学生端：测验、打字、在线表格的说明显示在活动上方（在线表格的说明之前学生看不到），流程图、填空在作答区域内显示，Python 和 HTML 显示在编辑器右下方的“练习提示”中。</li>
                                        <li>AI 提示词单独保存：练习的“AI提示词”不再与活动描述共用一个字段，学生端也不再收到这段内容；作业批阅页“活动设置”中的“活动描述”改名为“AI提示词”。</li>
                                        <li>HTML 网页编辑器改为浅色主题，与页面整体风格一致，长时间看代码不刺眼；代码、预览、练习提示三块分开显示，预览做成浏览器窗口样式（地址栏显示网页标题）；HTML 和 Python 活动的课时标题缩为一行，不再显示活动标题栏（编辑器工具栏已显示活动名称），编辑器占满页面高度；练习提示中列表缩进变小。互动教程中的“重置代码”改为替换全部代码并先确认（之前会把模板插入到光标处，多点几次出现多份模板）。</li>
                                        <li>Python 编程活动与 HTML 活动布局一致：左侧代码，右侧上方控制台，右侧下方是练习提示、提交状态和评测结果；去掉了 Python 编辑器中的 emoji。</li>
                                        <li>完成情况统一：课堂“作业提交情况”、座位图上的完成数、学生课时页的“已完成 / 待完成”都由同一个接口统计，所有活动类型规则一致。修复：HTML 活动不显示在提交情况中；座位图把只打开过的流程图、表格算作完成，并把不需要完成的“讨论”活动计入总数。流程图、表格以“已提交”为完成，只打开过显示为“进行中”。</li>
                                        <li>填空的成绩（自动评分 + 教师加分，满分 10 分）计入平时成绩、班级成绩和考试成绩导出；没有标准答案的填空按教师加分计分，课堂“作业提交情况”中也会显示。</li>
                                        <li>管理员后台“脚本”新增“统一课时活动”：把旧数据转换为新的结构（视频、讨论 → 阅读，各类型说明 → 活动说明，活动描述 → AI提示词）。运行前后学生看到的内容不变，可重复运行。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.8.3 (2026-12-01)</strong>
                                    <ul>
                                        <li>修复课时中 HTML 网页活动的说明保存后丢失、学生看不到的问题。HTML 活动的说明（在“活动说明”中填写）显示为学生编辑器右下方的练习提示；还可以设置“初始代码”作为学生第一次打开时的网页。</li>
                                        <li>学生在课时页面中直接做 HTML 活动，不再跳转到新窗口：左侧是代码编辑器，右侧上方是实时预览，右侧下方是老师的练习提示（中间分隔条可拖动调整大小）。代码停止输入几秒后自动保存，点“提交作业”即可提交。提交时会保存当时的网页，教师批阅看到的是提交的版本；学生之后修改需要点“重新提交”，批阅页会标出“提交后有修改”。得分和评语显示在练习提示上方。</li>
                                                                                <li>修复网页编辑器和作品展示的预览不显示写在 &lt;head&gt; 中的样式（&lt;style&gt;）的问题，现在预览效果与实际网页一致。</li>
                                        <li>安全加固：作品中的链接只能打开 http / https 网址；提交 HTML 作业时课程和单元以课时为准；作业批阅只列出已提交的网页。教师查看、删除、发布或取消发布学生的网页，只限自己任教班级的学生或自己创建 / 协作的课程，不能再操作其他老师学生的作品。</li>
                                        <li>安全加固：学生端课时数据中不再包含填空题的标准答案和流程图的参考答案，判分和公布答案都由服务器完成；填空题提交后刷新页面，对错标记和正确答案仍会显示（之前刷新后消失）。</li>
                                        <li>“讨论”活动类型停止新建：它一直没有发帖和回复功能，实际只显示文字，与“阅读”相同。已有的讨论活动照常显示，编辑时可以改成“阅读”。</li>
                                        <li>网页编辑器的模板和互动教程去掉了 emoji（学生电脑上显示不正常），示例图片改为内嵌图片，不再依赖已无法访问的外部占位图网站。</li>
                                        <li>修复课时编辑中切换活动时，上一个活动的部分设置（如说明）残留到当前活动并被一起保存的问题。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.8.2 (2026-11-28)</strong>
                                    <ul>
                                        <li>修复社团 / 选修“添加成员”中按姓名或学号搜不到学生的问题：输入后自动搜索（不用再按回车），并且总是在全部行政班和没有行政班的学生中搜索，不再只在之前选过的行政班里找；选择行政班则列出该班全部学生。搜不到时会说明原因。</li>
                                        <li>权限加固：修改课程内容（单元、课时、活动、活动详情与发布、PPT / Excel 自动评分设置、课时媒体与资源）现在只有课程创建者、协作教师和管理员可以操作，其他老师不能再通过接口修改别人的课程。</li>
                                        <li>删除活动时先保存课时，成功后才删除该活动的资源文件；保存失败（例如其他老师刚修改过这个课时）时文件不会被误删，其他活动仍在使用的文件也会保留。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.8.1 (2026-11-27)</strong>
                                    <ul>
                                        <li>学生登录页的班级排序调整：正在上课的班级仍排在最前；其余行政班按年级（新到旧）排在前面，社团 / 选修放在最后。</li>
                                        <li>社团 / 选修课可以直接新建学生账号：“添加成员”新增“新建学生账号”，按“学号 姓名”每行一名粘贴（可从 Excel 复制两列，学生上课时免密码登录，不需要设密码），适用于系统里没有行政班的学生；学号已有账号的学生直接加入本班，姓名不变。这些学生在登录页选择所在教学班登录，可以正常上课、学习课程、做测验与自由练习、使用积分商店；教学班老师可在成员名单中修改其姓名。跨班搜索也能搜到没有行政班的学生。</li>
                                        <li>登录页优化：班级正在上课时，密码框不再一律锁住——学号输入框里填的是本班学生时免密码，填的不是本班学生（如教师工号）时密码框自动解锁，不用先选一个没在上课的班级。</li>
                                        <li>学生密码改为可选：学生只在上课时免密码登录，密码实际不使用。教师添加学生、批量导入（Excel 的 password 列可留空，模板已更新）、管理员新增学生时都可以不填密码；填写时仍需至少 6 位。教师和管理员账号仍必须设置密码。</li>
                                        <li>修复教师在班级管理中修改学生信息时，新密码未加密保存的问题。</li>
                                        <li>社团 / 选修课支持多位老师共同执教：负责教师在教学班中点“共同执教”添加老师，共同执教的老师可以上课、排课、管理成员和座位、审批登录、批阅作业与查看统计；修改名称、归档、删除和设置共同执教仍只能由负责教师操作。可同时把本班使用的课程共享给这些老师。</li>
                                        <li>课程支持协作教师：课程创建者在“我的课程”中点“协作教师”添加老师，协作教师可以编辑课程、单元、课时、活动与课程中的测验，安排课表，查看并批阅提交；删除课程只能由创建者操作。保存课程时只改动自己任教班级的访问权，不影响其他老师的班级；两位老师同时编辑同一课时时，后保存的一方会收到提醒，不会悄悄覆盖对方的修改。删除教师账号时自动从共同执教和课程协作中移除。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.8.0 (2026-11-26)</strong>
                                    <ul>
                                        <li>新增社团课与选修课（教学班）：班级管理左侧新增“社团 / 选修”一栏，可新建教学班（名称、学期、面向年级、人数上限），从各行政班勾选、跨班搜索或粘贴学号添加成员，修改成员在本班的座位、清除绑定 IP，学期结束后归档或恢复。删除或归档教学班不会删除学生账号和学习记录。</li>
                                        <li>教学班可以像行政班一样上课、排课、自动上课、发布课程和作业、点名与导出花名册；上课页、作业批阅、测验分析、班级错题、自由练习记录与排行、打字与流程图记录、学习统计、AI 对话审核等页面都可以按教学班查看其成员。</li>
                                        <li>学生登录页：根据电脑 IP 自动选中本机房正在上课的班级（只有一个班在上课时也自动选中），正在上课的班级排在最前，社团 / 选修单独分组；登录时选择的班级决定本次登录的上课状态、课时跳转、AI 与游戏开关、自由练习设置。学生页头显示所在的社团 / 选修。</li>
                                        <li>IP 绑定、座位号按班级分开：行政班和各教学班分别绑定电脑、分别选座；换电脑的登录审批发给所选班级的老师。</li>
                                        <li>教学班开始上课时（手动或按课表自动），正在其他班级登录的成员会被要求重新登录，登录页自动选好该教学班；在原来那台电脑上登录不需要审批（到本节下课为止），换了电脑按正常流程审批。行政班开始上课时，只让已下课的教学班的学生回来，不打断仍在进行的社团课。</li>
                                        <li>修复学生可以给同班其他同学选座位的问题。升级后首次启动会自动调整班级索引，原有班级数据不变。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.7.1 (2026-11-25)</strong>
                                    <ul>
                                        <li>安全加固：登录接口新增失败次数限制（同一账号连续输错约 20 次后需等待 10 分钟，不影响教室内多名学生同时登录）；增加基础安全响应头；请求体大小上限由 500MB 调整为 100MB（文件上传不受影响，可用环境变量 JSON_BODY_LIMIT 调整）。</li>
                                        <li>新增可选环境变量 CORS_STRICT=true，开启后严格按 ALLOWED_ORIGINS 校验跨域来源；默认行为保持不变。数据库查询调试日志改为需设置 MONGOOSE_DEBUG=true 才输出，避免学生数据写入日志。</li>
                                        <li>修复权限漏洞：课程单元与课时的新建、修改、删除、排序，活动发布与活动详情（含参考答案、Python 测试用例）编辑，课时媒体与资源的上传删除，现在仅教师和管理员可操作；“创建示例课程”接口改为仅管理员可用。</li>
                                        <li>修复学生可通过提交编号预览其他同学作业文件与 Excel 内容的问题，现在仅提交者本人与教师可查看；媒体与资源接口拒绝包含“..”等越级路径的请求，防止读写或删除上传目录以外的文件。</li>
                                        <li>修复邮件附件下载可通过特殊文件名读取服务器上任意文件（包括配置密钥）的严重漏洞；建议已部署的学校升级后更换 JWT_SECRET 等密钥。</li>
                                        <li>AI 评阅接口改为仅教师/管理员可发起，防止学生反复触发重评刷积分；表格作业“全部提交”列表改为仅教师可查看，学生无法再看到同学的答案。</li>
                                        <li>表格作业被教师批改后，学生端不再能通过接口继续修改或自行标记为“已批改”，与页面上的只读状态保持一致。</li>
                                        <li>修复学生可凭消息编号查看其他同学 AI 对话内容的问题；修复教师审核 AI 对话后审核记录中审核人姓名始终为空的问题。</li>
                                        <li>接口返回的用户信息不再包含密码哈希；服务器内部错误（5xx）不再向浏览器返回数据库与文件路径等技术细节，提示文字保持不变，排查时可设置 EXPOSE_ERROR_DETAILS=true；教师下载学生作业文件时与其他接口一样校验登录会话。</li>
                                        <li>修复 AI 服务 API Key 可被学生通过设置接口读取的严重问题：AI 服务配置（地址、密钥、模型）现在仅管理员可查看和修改，管理员后台使用方式不变；建议升级后在 AI 服务商处更换一次 API Key。</li>
                                        <li>流程图批改、提交列表、统计与删除，题目分析（含正确答案），打字练习的文本管理与教师端成绩统计，机房布局的新建、修改与删除，网页作业的全班作品列表（含未发布代码），现在仅教师和管理员可操作，防止学生给自己打分或获取题库答案。</li>
                                        <li>修复打字成绩管理中“导出”按钮始终失败的问题：现在可按当前筛选条件导出 Excel，包含班级、学生、练习文本、速度、准确率、达标状态与练习时间。</li>
                                        <li>修复学生可在 AI 对话或邮件中写入恶意 HTML、在教师打开审核页面或邮件时执行脚本的问题：聊天消息与邮件正文在显示前会清除脚本与事件属性，粗体、表格、代码块、图片等正常格式不受影响。</li>
                                        <li>修复重启或停止 Docker 容器时后端无法正常退出、需等待超时被强制结束的问题；为 AI 对话消息、按班级查询学生、自由练习记录补充数据库索引，数据量大时审核与统计页面加载更快。</li>
                                        <li>数据备份（导出、导入、下载、删除）与服务器日志接口改为仅管理员可用，与页面上只在管理员后台提供这些功能保持一致；备份中含全部账号数据，导入会覆盖整个数据库。</li>
                                        <li>学生登录规则保持不变：仅班级处于上课时间学生才可登录，其他时间无论密码是否正确都不能登录；现在非上课时间被拒绝时不再返回学生姓名、上次登录 IP 等信息。</li>
                                        <li>安全与依赖更新：拒绝请求内容中的数据库查询操作符，防止未登录时冒用其他学生发起登录请求；邮件、课程、题目、用户搜索把输入按普通文字匹配，恶意输入不再能卡住服务器；Excel 解析库升级到修复了漏洞的 SheetJS 0.20.3（随代码内置，构建不依赖外网），后端依赖的严重与高危漏洞由 22 个降至 3 个（剩余的待 AI 接口库升级时处理）；JWT_SECRET 为示例值或过短时启动日志给出提醒；日志不再记录网址中的登录令牌。后端镜像改用 Debian 12 精简版并且不再安装开发依赖，体积更小、拉取更快。</li>
                                        <li>时间统一为北京时间：每天的自动备份由实际北京时间上午 11 点（上课时间）改为凌晨 3 点；服务器日志时间、按天切分的日志文件、“今天”的统计范围、测验记录导出表格中的提交时间均改为北京时间（此前比北京时间晚 8 小时）。启动日志中“未找到 .env”的提示改为说明配置来自 Docker Compose。清理未使用的数据库连接文件、重复的配置加载与前端未使用的开发依赖。</li>
                                        <li>安全加固：学生无法再通过伪造 X-Forwarded-For 等请求头冒充其他 IP 来绕过登录次数限制与 IP 绑定（后端只采信 Nginx 设置的 X-Real-IP）；教师或管理员账号被停用后，已登录的页面立即失效；游戏票据不能再被当作登录令牌使用；登录失效时不再向浏览器返回内部原因，AI 对话中登录过期会自动回到登录页；接口文档 /api-docs 默认关闭（开发时设置 ENABLE_API_DOCS=true 开启）；严格跨域模式下 ALLOWED_ORIGINS 的 * 通配符不再能被相似域名绕过。学生播放视频、下载与上传文件不受影响。</li>
                                        <li>前端镜像构建由已停止维护的 Node 16 升级到 Node 22，与后端及自动检查一致；GitHub Actions 新增运行前端测试。仓库中的 Docker Compose 文件为各容器的屏幕输出设置上限（每个容器最多约 100MB），已部署服务器可按部署文档选择性同步，不改也可正常运行。</li>
                                        <li>“游戏中心设置”从积分商店移到“游戏管理”页，可在同一页按班级开关游戏中心（支持全部开启/关闭）；班级关闭游戏中心后，该班学生在积分商店中也看不到老师发布的游戏商品，无法查看或兑换。</li>
                                        <li>后端日志统一：服务端输出全部写入日志文件（管理员后台可查看），带时间与级别，密码、令牌等字段自动脱敏，超长内容自动截断；修复日志中附带的数字、文字参数被丢弃的问题；令牌过期等正常鉴权失败只记一行原因，不再输出整段错误堆栈。排查问题时可设置环境变量 LOG_LEVEL=debug 查看更详细的日志。修复 docker logs 中日志行的时间与级别显示错乱的问题。</li>
                                        <li>页面加载提速：表格编辑器与 Python 代码编辑器改为用到时才下载，学生打开课时页需下载的脚本由约 5.4 MB 降至约 1.6 MB，教师批改页由约 7.2 MB 降至约 3.3 MB；网页服务器开启 gzip 压缩，传输量再降至约 1/3；移除 30 个从未使用的前端依赖，镜像构建更快。课程、课程单元、测验补充数据库索引（MongoDB 5 可用，升级后启动时自动创建）。</li>
                                        <li>移除从未启用的“超级密码找回教师账号”残留代码；环境变量 MASTER_PASSWORD 不再需要，新部署可不设置，已部署服务器原有配置保留也不影响运行。教师密码请由管理员在后台重置。</li>
                                        <li>清理调试脚本与重复依赖声明，数据迁移脚本移入 backend/src/scripts；新增 GitHub Actions 自动运行后端测试与前端构建。</li>
                                        <li>Python 编程活动改为服务器评分：提交后由服务器在隔离环境中运行全部测试点（含隐藏测试点）并计算分数，学生无法再通过浏览器篡改分数或查看隐藏测试点的内容；自动评分现在计入积分，修复教师改分或清除评分时积分计算错误的问题。服务器判题需要 Node.js 22.13 及以上（Docker 镜像已升级）；判题不可用时提交自动转为等待教师评分。</li>
                                        <li>修复 Python 测评的多个错误：多行输入的隐藏测试点一律判错、含中文的预期输出无法匹配、运行超过 0.1 秒的程序输出被截断、使用 global、在函数里调用 input()、三引号字符串的正确代码运行失败或判错。</li>
                                        <li>Python 代码改在后台线程运行，死循环不再卡住页面，“停止”按钮随时有效；大量 print 不再拖慢页面；出错时在编辑器中高亮出错行，并提示中文标点等常见原因。</li>
                                        <li>Python 编辑器升级：支持撤销/重做、多行缩进、括号补全、Ctrl+Enter 运行、Ctrl+S 保存；新增“预设输入”（一次填好多行输入再运行）和“重置代码”。</li>
                                        <li>Python 活动的评测结果逐行对比输出差异（如空格、大小写、标点不一致）、提交历史（可查看并恢复以前的代码）、可选的最多提交次数；代码自动备份在本机并定时保存到服务器。</li>
                                        <li>教师已评分的 Python 作业锁定，学生不能再提交覆盖分数，提交后继续修改也不会让作业从批改列表消失；教师批阅页新增班级统计（各测试点通过率、常见错误）和学生提交历史。</li>
                                        <li>修复测验设置为“不显示答案、显示分数”时，学生提交后结果页每道题都显示“回答错误”的问题：现在会正确显示每题对错，正确答案与解析仍按设置隐藏。</li>
                                        <li>上课页“作业提交情况”改为打开时自动刷新，开着时每 20 秒自动刷新一次（页面切到后台时暂停），并新增“刷新”按钮和最近更新时间，学生陆续交作业后不用再切换课时才能看到。</li>
                                        <li>学生端“测验练习”新增“错题本”：自由练习和课程测验里答错的选择题自动收录，显示答错次数、来源和上次的选择；可一键“错题重练”（每次最多 10 道最近答错的题，不计积分、不进练习排行榜），重练答对即标为已掌握，以后再答错会重新回到未掌握。测验设置为不显示分数的不收录；未公布答案的测验题只显示题目，不显示答案也不能重练。老师关闭班级自由练习时，错题重练一并关闭。</li>
                                        <li>修复管理员后台点击学生或教师的“删除”无反应的问题，删除后列表与顶部统计同步刷新；修复教师预览 .py 作业文件时总是弹出“获取课程信息失败”的问题；修复学生“练习记录”只能看到第一页的问题；修复自由练习回顾中题目解析始终显示“暂无解析”的问题。</li>
                                        <li>代码整理：拆分作业批阅、课时编辑、管理员后台、上课管理四个大页面，把其中的弹窗、抽屉、标签页等拆成独立组件，并删除从未使用的旧代码，页面样式与操作方式不变。</li>
                                        <li>教师端“测验”菜单新增“班级错题”：汇总本班在课程测验和自由练习中答错的选择题，按错误率排序，显示答错人数、最常选的错误选项；展开可看各选项被选人次、解析和仍未掌握的学生名单，可按最近 7 天 / 30 天 / 全部、课程测验 / 自由练习筛选。</li>
                                        <li>自由练习按错题本加强抽题：学生错题本中有未掌握的题时，约一半题目从这些题的知识点标签中抽取（仍限定在老师设置的标签范围内），练习页会显示“本次加强”的知识点；没有错题时与原来一样随机抽题。错题重练的结果页、练习记录和回顾改为显示“本次掌握 X 题”，不再显示“+0 积分”。</li>
                                        <li>班级管理：班级名称旁新增“编辑”按钮，可修改年级与班号（学生和作业等数据不变，不能与已有班级重复）；修复点击删除班级后报错、无法删除的问题。</li>
                                        <li>管理员后台：修复“刷新数据”、新建/编辑用户、导入学生或备份后，学生列表被换成混杂的前 10 个用户、分页总数出错的问题；修复按年级、班级筛选或搜索学生时显示的是上一次筛选结果的问题；教师管理的搜索框改为搜索教师（此前实际筛选的是学生列表），教师列表改为独立分页。</li>
                                        <li>上课页“作业提交情况”中各活动的提交记录改为同时获取，一节课活动较多时打开更快；清理上课页与作业批阅页中输出整班数据的调试日志；课时活动类型的名称、颜色与说明集中到一处配置，活动列表、详情标题、类型下拉框与学生端课时页统一使用（“在线表格”在下拉框中的标签颜色与活动列表统一为黄绿色）。</li>
                                        <li>扫雷优化：新增原版的“快速翻开”——在已翻开的数字上单击、双击、左右键同时按或按中键，周围旗数等于数字时一次翻开其余格子，旗数不对时周围格子闪烁提醒，旗插错会踩雷；按住鼠标可预览将翻开的格子，移开再松手即取消（与原版一样松手才翻开）。第一下必定翻开一片；结束后不再弹窗遮挡棋盘，踩雷时标出踩中的雷和插错的旗，过关时自动插满旗；雷数可显示负数提醒多插了旗；修复输赢表情被“惊讶”表情覆盖的问题；笑脸、旗子、地雷等图标改为程序绘制，不使用 emoji，Win7 学生机上显示清晰。新增初级/中级/高级最快纪录（保存到服务器，游戏中心显示“我的进度”）、格子大小随窗口自动调整（高级难度也能完整显示）、触屏长按插旗与“插旗模式”按钮，以及玩法说明。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.7.0 (2026-11-24)</strong>
                                    <ul>
                                        <li>新增课表与自动上课：管理员设置节次、上课日、提前上课分钟数与判定比例；教师排每周固定课表与临时调课，上课前自动开课并切到下一课时，课表不必选课程，自动跟随该班最近上的课程。</li>
                                        <li>课表支持拖拽排课、移动/互换、拖到删除区删除；本周视图拖动即临时调课，实际上课班级与原定不同时可一键设为每周固定。</li>
                                        <li>下课后按学生登录与课时活动完成情况自动判定“上了本课 / 到课未上新课 / 没上”并生成考勤，支持进度统计、课节与考勤记录及导出平日成绩花名册。</li>
                                        <li>教师端顶部显示当前时间、正在上的课与下一节自动上课的班级；上课页开课时自动切换班级与课时；新增“提前开放游戏”（下课自动关闭）；课表说明改为“规则”按钮弹出；整理左侧菜单分组。</li>
                                        <li>游戏中心新增华容道、二进制挑战、连连看、机器人编程；游戏仅能通过短期游戏票打开，禁止直接访问与嵌入，剩余时长改为服务器端扣减；网页作品发布前检测是否复制游戏代码；新增热度榜与累计游玩时长统计。</li>
                                        <li>新增游戏管理：查看各游戏时长与玩家数，按班级开关游戏；游戏进度保存到服务器，换设备进度仍在，游戏中心显示“我的进度”。</li>
                                        <li>修复课时编辑页点击“返回课程列表”回到教师首页的问题，现在返回课程管理并自动展开所属课程。</li>
                                        <li>修复学生端积分明细、商城兑换后余额等处仍出现超过两位小数积分的问题，积分统一保留两位小数显示；管理员后台“脚本运行”新增“修正积分小数尾数”，可一次性修正历史数据。</li>
                                        <li>修复测验开启“选项乱序”后判断题的“正确/错误”也被打乱的问题，判断题现在固定 A 为正确、B 为错误（进行中的答题也会按此显示）；同时修复判断题未作答时结果页误标“错误”为你的选择、教师题目分析把判断题选项按对错标成“正确/错误”的问题。</li>
                                        <li>修复多选题只记录第一个勾选项的问题：测验与自由练习现在保存全部勾选的选项，必须全部选对才算正确；结果页、练习回顾会标出所有选中项，教师端选项统计按每个选项分别计数。同时修复换设备或清除缓存后恢复答题进度时，心理量表题显示的选项错位一格的问题。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.6.1 (2026-10-31)</strong>
                                    <ul>
                                        <li>修复前端开发启动脚本的平台兼容问题，macOS、Windows 和 Linux 均可使用 npm start 启动，无需新增依赖。</li>
                                        <li>修复从 iPad 等其他设备访问时，开发热更新连接地址固定为 localhost 的问题，改为自动使用浏览器当前访问的地址。</li>
                                        <li>补充 Tailscale 私网开发访问说明，支持通过本机环境配置限定监听地址，个人配置不影响其他开发者；Docker 生产构建与部署流程保持不变。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.6.0 (2026-10-23)</strong>
                                    <ul>
                                        <li>完善管理员首次设置流程，使用数据库账号及加密密码进行认证，由管理员创建教师并组织班级、学生管理。</li>
                                        <li>学生退出密码改为管理员在“系统管理 → AI 模型设置下方”配置，允许空密码和短密码；退出时由后端验证，网络异常或验证失败时保留当前登录状态。</li>
                                        <li>新增知识库教学助手的管理员开关，可根据教学需要控制功能入口。</li>
                                        <li>完善页面不存在和页面异常时的提示，提供返回及重试入口，改善异常情况下的访问体验。</li>
                                        <li>整理源码发布结构，将个人镜像配置与公开示例分离，清理固定凭据及遗留空文件，并补充安全说明和公办学校教学使用许可。</li>
                                        <li>统一部署与开发文档，提供 npm 源码部署和 Docker 部署两种方式，补充 Windows 开机自启、版本更新、备份回退及常见故障处理流程。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.5.3 (2026-10-16)</strong>
                                    <ul>
                                        <li>统一教师工作台的松绿色主题、导航与表格样式，顶部图标改用同色 SVG；当前模块名称随菜单切换，并与侧边栏边界对齐。</li>
                                        <li>教师端主体改为连续白色工作区，移除外围留白、圆角和重复标题，简化课程列表与学习统计筛选栏的嵌套边框，修正侧边栏折叠按钮的宽度对齐。</li>
                                        <li>优化平台手册布局，取消最大宽度限制与多余卡片，压缩目录间距，小屏幕使用横向目录；统一浅色提示背景，修复试卷分析无测验时被显示为错误及空状态重复提示的问题。</li>
                                        <li>修复学生遇到 IP 变更、设备在线冲突或两者同时发生时，因日志引用未定义 IP 变量而无法发送登录请求的问题。</li>
                                        <li>教师打字记录改为后端分页，支持调整每页条数、筛选后回到首页及删除末页记录后自动回退；翻页不重复加载统计，统计改由数据库汇总，并保留课堂页获取完整活动记录的行为。</li>
                                        <li>完善 PPT 动画自动评阅，同一对象的进入、退出等动画分别判分，缺少某类动画或声音设置错误不会影响其他动画的得分。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.5.2 (2026-10-12)</strong>
                                    <ul>
                                        <li>课时新增完整包、内容包和媒体包三种导出方式，大视频可与内容分开迁移；内容包与媒体包导入顺序不限，系统自动关联媒体并更新 Markdown 引用。</li>
                                        <li>导出自动收集跨课时引用的公开媒体，兼容旧课时包和原服务器完整链接；媒体按文件哈希校验与去重，导入后及课时编辑页提示缺失媒体数量和大小。</li>
                                        <li>课时资源包支持 8 MB 分片上传，单包最大 2 GB，中断后重新选择同一文件可继续；重复完成请求避免重复创建课时。</li>
                                        <li>修复 Node 16 Docker 环境下文件清理预览及清理任务因缺少 structuredClone 而报错的问题。</li>
                                        <li>登录页默认直接显示，仅在后台明确检测到未初始化时跳转设置页；缓存已初始化状态并合并并发检查，优化居中加载卡片并延后显示，减少闪屏。</li>
                                        <li>修复已有教师账号的数据库在网页初始化时因用户名索引重复声明而失败的问题，保留原有用户名唯一约束。</li>
                                        <li>新增网页初始化向导，首次使用可直接创建管理员账号；关闭公开注册，教师由管理员创建，学生由教师或管理员批量导入，密码最少 6 位。</li>
                                        <li>优化磁盘统计缓存与后台扫描，文件清理改为后台任务并显示处理状态，减少大量文件导致的请求超时。</li>
                                        <li>完善登录审批、题库、课时、文件下载及积分商店的权限校验，修复学生提前获取测验答案和重复答案提交的问题。</li>
                                        <li>完善测验次数限制、重复提交处理和积分结算恢复；积分兑换及众筹增加库存、余额和失败恢复保护，兼容现有单机 MongoDB 部署。</li>
                                        <li>自由测验正确率达到 60% 才奖励积分，低于 60% 不加积分并显示原因；按实际题数计算正确率，保留每日 500 分上限。</li>
                                        <li>优化页面按需加载、日志敏感信息隐藏及邮件路由，完善 PPT 自动评阅与作业格式校验，补充回归测试和运维说明。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="green">
                                    <strong>v1.5.1 (2026-10-10)</strong>
                                    <ul>
                                        <li>优化教师作业批阅加载速度，提交列表只加载成绩摘要，选中学生后按需加载评阅详情并缓存；Excel 预览在打开预览页签时加载。</li>
                                        <li>完善 Excel 公式重算，支持 IF、比较运算和常用逻辑函数，取消 Excel 人工复核状态；无法计算的公式显示明确的未通过原因。</li>
                                        <li>新增条件格式判分，修复同一排序列因单格与范围写法不同而误判的问题，支持等价的条件格式区域拆分和颜色编码。</li>
                                        <li>优化 PPT、Excel 学生端得分详情，展示操作要求、当前结果和修改建议，隐藏技术字段；未通过项优先显示，已通过项默认折叠，单项分值统一折算到满分 10 分。</li>
                                        <li>Excel 批阅默认开启“仅看错题”，便于快速定位需要修改的内容。</li>
                                        <li>修复积分累加产生过长小数的问题，积分余额与流水统一保留两位小数，兼容已有浮点尾差；学生顶部积分仅显示整数部分，实际余额仍保留小数。</li>
                                    </ul>
                                </Timeline.Item>


                                <Timeline.Item color="green">
                                    <strong>v1.5.0 (2026-10-09)</strong>
                                    <ul>
                                        <li>新增 Excel 自动评阅，可通过原稿与参考答案自动分析得分点，检查函数、计算结果、格式、图表及工作表操作，并按区域完成比例给分。</li>
                                        <li>完善 PPT 自动评阅，支持动画、切换、背景、母版图片、音视频等考点；尺寸独立计分，移除位置与幻灯片顺序得分点，修复同一音视频重复生成得分点的问题。</li>
                                        <li>统一 PPT 与 Excel 的题目设置和批阅界面，支持批量重新评阅已批阅作业，显示批阅进度，并修复班级筛选重置及评阅记录显示问题。</li>
                                        <li>教师启用自动评阅后，学生上传作业即可获得评阅反馈；自动评分作业可在课时详情重新提交，教师人工评分后不可覆盖提交。</li>
                                        <li>作业成绩统一按 10 分显示并支持小数；重新评阅按新旧成绩差额调整积分，避免重复累计。</li>
                                        <li>优化学生首页与课时详情的得分展示，统一得分详情样式，将未通过项优先展示，并简化提交历史弹窗。</li>
                                    </ul>
                                </Timeline.Item>


                                <Timeline.Item color="green">
                                    <strong>v1.4.1 (2026-09-28)</strong>
                                    <ul>
                                        <li>积分商店新增“游戏中心设置”，支持按班级独立开启或关闭游戏中心的可见性，提供批量管理能力。</li>
                                        <li>作业批阅模块新增全局分数排序功能，支持按升序/降序排列学生列表。</li>
                                        <li>作业批阅模块新增 PPT 和 Excel 作业的批量下载功能，并自动按“年级-班级-学号-姓名”规范化重命名。</li>
                                        <li>课时编辑器新增作业提交格式校验，防止不兼容的专用解析格式混选。</li>
                                    </ul>
                                </Timeline.Item>
                                
                                <Timeline.Item color="blue">
                                    <strong>v1.4.0 (2026-09-17)</strong>
                                    <ul>
                                        <li>添加负时长数据修复脚本。</li>
                                        <li>更新多个核心组件和控制器。</li>
                                    </ul>
                                </Timeline.Item>
                                
                                <Timeline.Item color="blue">
                                    <strong>v1.3.8 (2026-09-09)</strong>
                                    <ul>
                                        <li>新增班级归档系统，支持已毕业学生数据归档。</li>
                                        <li>修复 Express 路由（/archived 等）加载顺序冲突问题。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.3.7 (2026-01-22)</strong>
                                    <ul>
                                        <li>新增 <Text code>PythonReview</Text> 组件，提供 Python 代码打分功能。</li>
                                        <li>上线动态机房排座系统，支持物理网格布局、自动绑定学生及座位积分操作。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="gray">
                                    <strong>v1.3.6 (2025-10-28)</strong>
                                    <ul>
                                        <li>增加全局视频预览功能。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="gray">
                                    <strong>v1.3.5 (2025-10-11)</strong>
                                    <ul>
                                        <li>优化大模型 Prompt 提示词。</li>
                                        <li>新增内部消息系统。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.3.0 (2025-09-15)</strong>
                                    <ul>
                                        <li>新增 <Text code>AdminDashboard</Text> 控制台，包含操作日志记录和资源审核。</li>
                                        <li>重构心理量表模块逻辑。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="gray">
                                    <strong>v1.2.5 (2025-05-20)</strong>
                                    <ul>
                                        <li>小恐龙游戏支持离线模式。</li>
                                        <li>优化测验结果显示：隐藏答案时展示所有选项，优化代码块边框样式。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.2.4 (2025-04-27)</strong>
                                    <ul>
                                        <li>完善学生删除功能：同步清理其历史测验和打字记录。</li>
                                        <li>修复后台 API 路径并添加日志记录机制。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.2.3 (2025-04-08)</strong>
                                    <ul>
                                        <li>学生登录时增加确认座位流程。</li>
                                        <li>教师可在批改作业时直接修改参考答案。</li>
                                        <li>课时编辑支持直接修改测验设置。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.2.2 (2025-04-07)</strong>
                                    <ul>
                                        <li>优化座位图界面布局和响应式设计。</li>
                                        <li>游戏中心更新：增加推箱子和太空打字。</li>
                                        <li>测验界面 UI 优化，合并多次尝试选项。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.2.0 (2025-04-01)</strong>
                                    <ul>
                                        <li>打字练习增加最低 50% 准确率拦截。</li>
                                        <li>删除控制台调试输出，防止测验抓包泄露答案。</li>
                                        <li>清理未使用的数据模型，更新备份系统机制。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="gray">
                                    <strong>v1.1.5 (2025-03-31)</strong>
                                    <ul>
                                        <li>添加俄罗斯方块游戏。</li>
                                        <li>修复积分商店商品卡片排版。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.1.4 (2025-03-26 ~ 30)</strong>
                                    <ul>
                                        <li>上线积分商店系统及打字练习自动积分。</li>
                                        <li>添加学习统计及成绩展示看板。</li>
                                        <li>教师登录凭证延长至 12 小时有效。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="gray">
                                    <strong>v1.1.3 (2025-03-12 ~ 25)</strong>
                                    <ul>
                                        <li>增加 Swagger API 文档集成。</li>
                                        <li>优化 HTML 全屏预览。</li>
                                        <li>优化座位图格子尺寸及作业提交统计显示。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.1.0 (2025-03-04 ~ 06)</strong>
                                    <ul>
                                        <li>增加状态监控页面和文件自动清理机制。</li>
                                        <li>提供全套 Docker 部署支持和文档。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.0.5 (2025-02-26 ~ 28)</strong>
                                    <ul>
                                        <li>添加班级上课模式。</li>
                                        <li>题库管理强化：支持 AI 自动解析、知识点标签。</li>
                                        <li>新增 AI RAG 备课和知识库问答辅助功能。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.0.1 (2025-02-20 ~ 25)</strong>
                                    <ul>
                                        <li>实现基于 IP 地址的座位自动绑定。</li>
                                        <li>优化作业历史显示，增加 Python 语法高亮和代码下载。</li>
                                    </ul>
                                </Timeline.Item>

                                <Timeline.Item color="blue">
                                    <strong>v1.0.0 (2025-02-11 ~ 19)</strong>
                                    <ul>
                                        <li>初始项目框架提交。</li>
                                        <li>建立基础的课程、单元管理功能及 AI 助手面板组件。</li>
                                    </ul>
                                </Timeline.Item>
                            </Timeline>
                        </div>
                    </TabPane>
                </Tabs>
            </div>
        </div >
    );
};

export default UserManual;
