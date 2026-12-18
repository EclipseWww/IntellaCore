import React from 'react';
import './UserManual.css';
import { Tabs, Typography, Card, Grid, Steps, Divider, List, Alert, Tag, Row, Col, Timeline, Table } from 'antd';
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
    CheckCircleFilled,
    CommentOutlined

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

                        <Divider orientation="left">上课页布局</Divider>
                        <Paragraph>上课页顶部是一块控制面板：左边三行，右边一栏。</Paragraph>
                        <ul>
                            <li><strong>第一行</strong>：选班级和课时；后面是 <strong>通知</strong>（上课时出现，见“课堂通知”）和待处理事项（<strong>举手</strong>、<strong>考试关联</strong>、<strong>登录请求</strong>，有事时才出现，带人数）。</li>
                            <li><strong>第二行“学生”</strong>：本班学生的权限，五个一样宽的按钮，点一下切换。实心浅绿、右侧写“开启”的是开，虚线空心、写“关闭”的是关（窗口较窄时不显示文字，看底色和虚线），鼠标停在上面显示说明。</li>
                            <li><strong>第三行“活动”</strong>：本课时的活动，“3/5”是已发布数。点活动名称发布或收回，实心带圆点的是已发布，虚线空心的是未发布；“活动 3/5”下面的“全部发布”一次发布所有未发布的活动。Python 活动右侧的眼睛图标切换测试点显示或隐藏；测验活动右侧显示“草稿”时学生还不能作答，点它发布测验（发布后显示对勾，再点转回草稿）。课时本身是草稿或已归档时，最前面显示橙色提示，点“发布课时”即可。</li>
                            <li><strong>右边一栏</strong>：<strong>上课</strong> / <strong>下课</strong>（上课后左边显示“上课中”）；<strong>提交情况</strong>（打开作业提交情况；抽屉标题旁的下拉框可以切换到本班其他课时查看，不影响学生当前的课时，“回到本节课”切回来；每次打开都从当前课时开始）；下面是课堂工具：模拟学生、抽问、分组、计时。</li>
                        </ul>
                        <List
                            itemLayout="horizontal"
                            dataSource={[
                                { title: 'AI', desc: '打开后学生可以在作业界面使用 AI 助手提示或生成代码；关闭后服务器拒绝本班学生的 AI 请求。' },
                                { title: '举手', desc: '打开后上课时学生可以在课时页举手求助（见“举手求助”）；关闭时进行中的求助一起结束。' },
                                { title: '直达课时', desc: '打开后学生登录直接进入当前课时，不停在首页。先选好课时才能打开。' },
                                { title: '换电脑', desc: '打开后学生换一台电脑（IP 变化）登录时自动放行；关闭时需要老师在“登录请求”里同意。' },
                                { title: '游戏', desc: '上课后可以提前开放游戏中心，不必等学生登录满 35 分钟，到下课自动关闭。' }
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
                            <li>点右上角 <strong>上课</strong>，在“活动”一行发布本节课要用的活动。</li>
                            <li>等待学生登录，有 <strong>登录请求</strong> 时点开处理。</li>
                        </ol>

                        <Divider orientation="left">课堂小结</Divider>
                        <Paragraph>
                            点“下课”后提示里点 <strong>查看小结</strong>；以后在 <strong>课表</strong> 点这节课，切到“小结”标签页也能看。
                        </Paragraph>
                        <ul>
                            <li><strong>出勤</strong>：出勤、迟到、缺勤、请假人数（没有考勤记录的学生按出勤算）。</li>
                            <li><strong>活动完成</strong>：本节课时每个需要完成的活动“已完成 x/y”，点开看未完成名单。完成情况是<strong>截至现在</strong>的累计：课后补交的也算完成，所以过几天再看人数可能变多。没有指定课时时显示“未指定课时”。</li>
                            <li><strong>举手</strong>：这节课上课时间内的举手次数、解决数和最常问的 3 个知识点。</li>
                            <li><strong>积分</strong>：这节课时间内发放的积分和获得积分的人数，不含购物和众筹支出。</li>
                        </ul>

                        <Divider orientation="left">随机抽问</Divider>
                        <Paragraph>
                            上课页工具栏点 <strong>抽问</strong>，点“抽一个”随机抽一名学生，大字显示姓名和座位号，座位图上同时描边标出。
                        </Paragraph>
                        <ul>
                            <li>只抽今天在线的学生；没有在线学生时按钮不可用。</li>
                            <li>同一个班当天抽过的不再抽，刷新页面也记得；都抽过后点“重新开始”，第二天自动重新开始。</li>
                            <li>抽中后可点 <strong>+1</strong> 或 <strong>+2</strong> 加积分（每次抽中只能加一次），原因记为“课堂抽问”，计入课堂小结的积分。</li>
                        </ul>

                        <Divider orientation="left">随机分组</Divider>
                        <Paragraph>
                            上课页工具栏点 <strong>分组</strong>，选按组数或按每组人数（2–20），方式选随机或按座位相邻，点“分组”。结果大字显示，可“重新分组”或“复制”。
                        </Paragraph>
                        <ul>
                            <li>只分今天在线的学生，各组人数最多差 1。</li>
                            <li>分组后座位图右上角显示组号；“清除分组”去掉。</li>
                            <li>同一个班当天保留结果，刷新不丢，第二天自动清空。</li>
                        </ul>

                        <Divider orientation="left">课堂计时</Divider>
                        <Paragraph>
                            上课页工具栏点 <strong>计时</strong>，选 1、3、5、10、15 分钟，或自定义 1–90 分钟，大字显示剩余时间。可“暂停”“+1 分钟”“重置”。
                        </Paragraph>
                        <ul>
                            <li>关掉弹窗后继续计时，按钮上显示剩余时间（最后 60 秒变橙色），点按钮重新打开。</li>
                            <li>到时响提示音并显示“时间到”。</li>
                            <li>每个班单独计时，刷新页面不丢；切到别的班时，原来班级的计时到点不会提醒。</li>
                            <li>窗口宽度小于 1366 时，“模拟学生”“抽问”“分组”“计时”只显示图标，鼠标悬停看名称。</li>
                        </ul>

                        <Divider orientation="left">课堂通知</Divider>
                        <Paragraph>
                            上课时第一行出现 <strong>通知</strong> 按钮，点开输入内容（最多 200 字，可点常用语填入），点“发送”。本班学生无论在哪个页面，都会弹出“课堂通知”，必须点“知道了”才能继续操作；游戏全屏时也会弹出。
                        </Paragraph>
                        <ul>
                            <li>学生通常在 3–20 秒内收到（开着举手时更快）。</li>
                            <li>发出的通知列在输入框下面，显示“已读 12/40”（点了“知道了”的人数 / 全班人数）；点“撤回”后学生不再看到，已弹出的也会关掉。</li>
                            <li>学生顶栏有铃铛图标和条数，点开回看本节课的所有通知。下课后（或到了本节课下课时间）不再显示。</li>
                        </ul>

                        <Divider orientation="left">举手求助 (Help Queue)</Divider>
                        <Paragraph>
                            学生在电脑上举手，系统先派给附近已经做到的同学，没有合适的同学时交给老师。开启方法、派单和积分规则、老师操作和课后追踪见左侧 <strong>举手求助</strong>。
                        </Paragraph>

                        <Divider orientation="left">考试系统联动 (itexamsys)</Divider>
                        <ul>
                            <li><strong>连接</strong>：每个机房一把密钥，管理员在“系统设置 → 考试系统联动”为机房生成（只显示一次），在这个机房的考试系统教师端“设置 → 教学平台联动”填入平台地址和密钥，点“测试连接”；填一次即可，哪位老师在这个机房上课都能联动。正在上课的班级就是老师在平台上点了“上课”的班级：全校只有一个班在上课时直接用这个班；多个班同时上课时，先找在座位表里选了这个机房的班，没有时找没选机房的班（多个时等考生登录后按姓名确定），都选了其他机房时考生姓名对上一半以上才用，否则考试系统显示“未确定班级”（鼠标移到“平台”按钮上可看原因，在座位表里选本机房即可）。不填就是独立运行，不影响考试。</li>
                            <li><strong>账号关联</strong>：考试系统按姓名对上本班学生，重名或姓名对不上时按学生登录平台的电脑 IP；仍对不上的，在上课页“考试关联”或考试系统教师端“平台联动”里手动关联，以后记住。学生页面顶部显示“考试已关联”及得分。</li>
                            <li><strong>举手</strong>：考试系统学生端（全屏答题和操作题悬浮窗）显示“举手求助”（试卷要允许评分；不允许评分的试卷不显示举手求助和演示视频，试卷设置里也不能勾选演示视频），表格、演示操作题要先选需要帮助的知识点（可多选，最多 3 个；评分时没做对的排在前面、标橙色），补充说明可不填；都不是时选“其他问题（找老师）”再写清楚，只给老师。派单、协助、确认和网页上一样，卡片显示在屏幕右上角；考试系统评分达到“考试系统完成线”（默认满分的 80%）的同学算做完了，可以派单帮别人。</li>
                            <li><strong>按知识点派单</strong>：选了知识点的求助，优先派给附近在这次练习里已经做对这个知识点的同学（即使整卷还没到完成线）。</li>
                            <li><strong>掌握情况</strong>（“教学 → 掌握情况”）：按试卷列出每个评分点的通过率（低的在前），以及每位学生已掌握几个、未掌握哪些评分点、求助过哪些问题。评过分就记录，得过分的评分点算已掌握。学生首页的“已掌握”按知识点显示（考试系统按评分点的检查类型归并，如“合并单元格 A2:E2”“合并单元格 A3:E3”都算“合并单元格”），同一知识点的评分点在一次评分里全部得分才算掌握；选择判断题和打字题不算知识点。</li>
                            <li><strong>考试系统练习</strong>（课时活动类型）：编辑课时时选“考试系统练习”，再选考试系统里的试卷（考试系统教师端连接平台后会同步试卷列表）。老师在考试系统中开始这张试卷后，学生在课时页点“打开考试系统”，考试系统学生端自动用平台账号登录（名单模式按姓名对上考号；名单里没有或重名时提示手动登录）；没开始时按钮不能点。学生端安装包会注册 itexam:// 协议，浏览器第一次打开时会询问是否允许。</li>
                            <li><strong>成绩计入</strong>：考试系统练习交卷后，成绩记到对应的课时活动（从平台打开的按打开的活动；手动登录的按本班正在上的课时；下课后 20 分钟内交的卷仍记到刚下课的这节课），课时页显示最好成绩。按项计分，每项最高 10 分（平日成绩）、100 积分：每道操作题各一项（算进“操作题”），选择判断题合计一项（算进测验），每道打字题各一项（算进打字）。例如两道操作题最多 20 分、200 积分。每项取最好一次的得分率，积分在成绩提高时补发差额，同样的成绩不重复给。评分预览不计入：只评分没交卷时，课时页和上课页“考试关联”显示“已评分，未交卷”和评分成绩，交卷后显示“已交卷”。学生课时页同时显示计入的平日成绩和每道题折算的平日成绩；交了卷但成绩没同步到这个活动时显示“成绩未同步，请告诉老师”，老师按下面的“补登成绩”处理。</li>
                            <li><strong>补登成绩</strong>：联动失败、成绩没有计入时，在上课页“作业提交情况”里点该学生考试系统练习的格子（或在作业评阅的考试系统练习明细里点“补登”“修改”）。表格按试卷列出每道操作题、打字题和选择判断题，在“考试系统得分”里填学生在考试系统里这一题的得分（满分已按试卷带出；试卷还没人交过卷时，用下方按钮添加题目并填满分，不清楚满分时填 10，得分就是平日成绩），右侧直接显示折算的平日成绩（满分 10）和积分（满分 100）。例如操作题第 1 题 24/30 分折合 8 分平日成绩、80 积分。只填需要补的题，空着的不登，“作业提交情况”里的得分率仍按整张卷算（每题取最好一次，没有成绩的题算 0 分）；考试系统里交过卷但没计入的学生，可点“带入考试系统成绩”一键填好。补登和交卷成绩每项取较高的一次，修改或“撤销补登”时多发的积分扣回。</li>
                        </ul>

                        <Divider orientation="left">登录请求处理机理</Divider>
                        <Paragraph>
                            系统对登录安全有严格的校验逻辑，具体处理规则如下：
                        </Paragraph>
                        <ul>
                            <li><strong>IP 变更 (IP Change)</strong>：监测到学生尝试从新 IP 登录。批准后，系统会更新该生的<strong>登录历史记录</strong>，将最新记录的 IP 指向新地址。</li>
                            <li><strong>设备冲突 (Device Conflict)</strong>：监测到帐号在另一台设备活跃 (Session 有效)；在原来登录的同一台电脑（IP 相同）上重新登录不算冲突，直接登录。批准后，系统会<strong>强制清除旧设备的 Session</strong>，立即使其下线，从而允许新设备登录。</li>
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

                    {/* 举手求助 */}
                    <TabPane
                        tab={<span><CommentOutlined /> 举手求助</span>}
                        key="help"
                    >
                        <Title level={3}>举手求助 (Help Queue)</Title>
                        <Paragraph>
                            学生遇到问题时在电脑上举手，不用喊老师。系统像打车派单一样，先把求助派给座位附近、已经做到这一步的同学；附近没有合适的同学时，交给老师。同学帮好后由求助的同学确认，帮忙的同学获得积分。每一步都有记录，课后可以追踪。
                        </Paragraph>

                        <Divider orientation="left">一、开启和设置</Divider>
                        <ul>
                            <li><strong>开启</strong>：上课时在上课页“学生”一行打开 <strong>举手</strong>（每个班单独开启，默认关闭）。只有处于“上课”状态的班级可以举手；关闭举手或下课时，还没结束的求助自动关闭。</li>
                            <li><strong>设置在哪里改</strong>：左侧 <strong>举手 → 设置</strong> 列出任教的所有班，不上课时也能改，“应用到其他班”把一个班的参数复制给其他班；上课时也可以在求助列表右上角的齿轮里改。</li>
                            <li><strong>哪些活动可以举手</strong>：在“可举手的活动”里按班选择，默认是练习、Python 和考试系统练习，还可以选电子表格、流程图、网页、填空、可以重做的测验。阅读、视频、讨论、打字和只能做一次的测验不能举手。考试系统练习在考试系统里举手（见“上课管理 → 考试系统联动”）。</li>
                        </ul>
                        <Table
                            size="small"
                            pagination={false}
                            rowKey="name"
                            style={{ maxWidth: 900, marginBottom: 16 }}
                            columns={[
                                { title: '参数', dataIndex: 'name', width: 140 },
                                { title: '默认', dataIndex: 'def', width: 110 },
                                { title: '作用', dataIndex: 'desc' }
                            ]}
                            dataSource={[
                                { name: '派给同学', def: '开', desc: '关闭后所有求助只给老师。' },
                                { name: '基础积分', def: '50（0–500）', desc: '帮好一次的基础积分，实际积分会按情况上浮（见“积分规则”）。设为 0 不发积分。' },
                                { name: '距离', def: '2（0–20）', desc: '只派给离求助者这个直线距离以内的同学，0 为不限。相邻座位为 1，斜对角约 1.4；设为 2 时包含斜对角，不包含斜后方隔一个（约 2.2）。' },
                                { name: '等待接单秒数', def: '15（5–60）', desc: '派单卡片的倒计时，超时没接就换下一位。' },
                                { name: '最高倍数', def: '2（1–5）', desc: '动态积分最多是基础积分的几倍。' },
                                { name: '每节课举手次数', def: '3（0–20）', desc: '超过后照常可以举手，但只给老师、不派给同学，0 为不限。' },
                                { name: '考试系统完成线', def: '80%（1–100）', desc: '考试系统练习得分率达到多少算“做完了”，可以被派去帮别人。' }
                            ]}
                        />

                        <Divider orientation="left">二、一次求助的完整流程</Divider>
                        <Steps
                            direction="vertical"
                            size="small"
                            current={-1}
                            items={[
                                { title: '学生举手', description: '在课时页右下角点“举手”。表格、演示文稿类活动先选需要帮助的知识点（最多 3 个，补充说明可不填）；其他活动选一个常见问题或写一句问题（最多 50 字）。都不是时选“其他问题（找老师）”并写清楚，这类求助只给老师。' },
                                { title: '系统派单', description: '按排队顺序，给每条求助挑一位附近合适的同学（规则见“派单规则”），对方在网站任何页面顶部弹出“求助请求”卡片，显示积分和倒计时。没接、点“暂不接单”或超时，就换下一位。找不到合适的同学时，求助留在老师的列表里，之后有同学做完了会继续派。' },
                                { title: '同学接单', description: '对方点“接单”，积分锁定。这时求助的同学才看到是谁来帮忙。' },
                                { title: '当面协助', description: '帮忙的同学走到求助者座位旁。卡片提示“请对方指出卡在哪一步，讲清思路，由对方自己操作”，避免替人做。' },
                                { title: '结束', description: '帮忙的同学回到座位点“完成协助”，马上可以接下一单。求助的同学在自己电脑上点“已解决”；没帮好点“未解决”，系统换一位同学（这位同学不再派这单）。点了“完成协助”后 2 分钟没确认，或者下课时，按已解决处理。' },
                                { title: '积分结算', description: '解决后积分为“待发放”。求助的同学在举手之后提交了这个活动、而且分数比举手时高，才发给帮忙的同学；下课 10 分钟后还没达到的作废（规则见“积分规则”）。' }
                            ]}
                        />

                        <Divider orientation="left">三、学生看到什么</Divider>
                        <Table
                            size="small"
                            pagination={false}
                            rowKey="stage"
                            style={{ maxWidth: 900, marginBottom: 16 }}
                            columns={[
                                { title: '阶段', dataIndex: 'stage', width: 150 },
                                { title: '求助的同学', dataIndex: 'asker' },
                                { title: '被派单 / 帮忙的同学', dataIndex: 'helper' }
                            ]}
                            dataSource={[
                                { stage: '正在派单', asker: '“正在找合适的同学帮助你”（同学接单前不显示派给了谁）', helper: '顶部弹出“求助请求”：求助者座位姓名、活动、所选知识点、+积分、倒计时，“接单”“暂不接单”' },
                                { stage: '没有派给同学', asker: '“第 N 位 · 正在等待教师协助”', helper: '—' },
                                { stage: '同学已接单', asker: '“B3 王同学 已确认，请等待”，任何页面都有“已解决”“未解决”', helper: '“协助中 · A2 张同学”，只有“完成协助”一个按钮' },
                                { stage: '点了完成协助', asker: '“B3 王同学 已完成协助，请确认”', helper: '卡片消失，可以接下一单' },
                                { stage: '老师接手辅导', asker: '“老师已确认，请等待”', helper: '派单或协助卡片消失' }
                            ]}
                        />
                        <ul>
                            <li>派给同学的卡片只显示所选知识点；学生自己写的问题和备注只有老师看得到，避免借举手给同学传话、点名找人。</li>
                            <li>帮忙的同学卡片上没有“转交他人”：人离开座位时，按钮可能被旁边的同学点到。“完成协助”被别人点了，只是让帮忙的同学提前可以接新单，解决没有仍由求助的同学决定。</li>
                            <li>考试系统里的举手卡片显示在屏幕右上角，内容和按钮与网页一样。</li>
                        </ul>

                        <Divider orientation="left">四、派单规则</Divider>
                        <ul>
                            <li><strong>谁会收到派单</strong>：本班名单里、有座位、网页在前台而且窗口正在使用的同学（切到 Excel、PPT 时不算），不在课时的测验或打字考核中，自己没有正在进行的求助、协助或派单。拒绝过或超时没接这一单的同学不再派这一单；超时没接的同学 1 分钟内不再收到任何派单。</li>
                            <li><strong>按什么顺序挑同学</strong>（三档，前一档有人就不看后一档，每一档都只找“距离”以内的，近的优先）：
                                <ol>
                                    <li>在这个活动里已经做到的同学：已完成这个活动，或在这次练习里做对了求助所选的知识点（评分点）；做对了所选知识点的更优先。</li>
                                    <li>本学期平日成绩 A+、A 的同学。</li>
                                    <li>在考试系统练习记录里掌握了所选知识点的同学。掌握的同学到后期会很多，但不一定认真做了当前的练习，所以放最后。</li>
                                </ol>
                            </li>
                            <li><strong>距离怎么算</strong>：按座位之间的直线距离。以 C3 为例，距离 2 以内的是 C1、C2、C4、C5、A3、B3、D3、E3（前后左右 2 个座位以内）和 B2、B4、D2、D4（斜对角）；B1、D5 这样斜后方隔一个的（约 2.2）不在范围内。座位来自座位表，没有座位的同学不会被派单（距离设为 0 除外）。</li>
                            <li><strong>排队顺序</strong>：等了 3 分钟以上的先处理；其余的，本节课还没得到过帮助的同学排在得到过帮助的同学前面，再按举手先后。派单和老师的列表用同一个顺序。</li>
                            <li><strong>只给老师、不派给同学的情况</strong>：选了“其他问题（找老师）”；超过每节课举手次数（列表标“超次数”，学生不知道）；测验的求助；班级关闭了“派给同学”。</li>
                        </ul>

                        <Divider orientation="left">五、积分规则</Divider>
                        <ul>
                            <li><strong>动态积分</strong>：在基础积分上，这一单每被拒绝或超时一次加 10%，每多等 1 分钟加 10%，举手的人比空闲的同学多时再加 20%，最高为“最高倍数”，按 5 分取整。例：基础 50 分，被拒绝 1 次、已经等了 2 分钟，派单时为 50 × 1.3 = 65 分。派单卡片上显示这次的积分，接单时锁定。</li>
                            <li><strong>什么时候发</strong>：解决后为“待发放”。求助的同学在举手之后提交（或重新提交）了这个活动才发：举手前没有得分（没提交过或还没评分）的，举手后提交就算；举手前已有得分的，新的得分要更高，新提交还没评分时等评分，到期仍未评分按提交算。考试系统练习要举手后评分、而且分数比举手时高。</li>
                            <li><strong>什么时候作废</strong>：下课 10 分钟后仍未达到上面的条件；或这个活动没有提交记录（不计积分）。作废原因在“今天”记录、统计页和流转记录里都能看到。</li>
                            <li><strong>老师撤销</strong>：在求助列表“今天”里点“撤销”，待发放的作废，已发放的扣回。</li>
                            <li>积分只发给帮忙的同学；求助的同学和老师辅导都没有积分。</li>
                        </ul>

                        <Divider orientation="left">六、防止滥用</Divider>
                        <ul>
                            <li><strong>每节课举手次数</strong>：默认 3 次，还没人来就撤销的不算；超过后只给老师，学生看不到剩余次数，避免用举手叫朋友过来。</li>
                            <li><strong>撤销冷却</strong>：本节课第一次撤销不受影响（可能是写错了），可以马上再举手，再举手时提醒学生耐心等待。第二次起撤销后要等一会儿才能再举手，依次为 1、2、5 分钟，之后每次 10 分钟。还没人来就点“已解决”也算撤销。网页和考试系统都一样。</li>
                            <li><strong>禁用举手</strong>：有学生乱发求助时，在求助列表点“取消”，填分钟数（最多 45）后点“取消并禁用”；同一位学生本节课第 3 次被老师取消起，自动禁用 10 分钟。</li>
                            <li><strong>防止刷分</strong>：积分要求助的同学举手后提交、而且分数提高才发；先做完再举手、一直不提交的都不发。接单前不显示派给了谁，学生没法指定朋友。</li>
                        </ul>

                        <Divider orientation="left">七、老师在课上怎么处理</Divider>
                        <Paragraph>
                            工具栏的 <strong>举手</strong> 按钮显示人数，点开是求助列表；座位图上举手的座位按状态描边并标出排队顺序：
                            <Tag color="red" style={{ marginLeft: 4 }}>等老师</Tag><Tag color="orange">派单中</Tag><Tag color="blue">同学帮忙</Tag><Tag color="green">老师辅导</Tag>，座位上方的标签写着排队序号和现在的情况，如“1 · 等老师”“2 · 派给 C2”（正在问 C2 的同学愿不愿意帮）“3 · C2 帮忙”（C2 的同学正在帮）。点举手的座位，弹出的学生卡片最上面就是这条求助（状态、等了多久、问题），可以直接“接手辅导”“完成”“取消”，不用打开求助列表。最需要你马上处理的一条（“等老师”里等得最久的）会自动在座位上方弹出，处理完自动换下一条；点右上角的 × 收起，这一条不再自动弹出；打开任意学生卡片时先收起。
                        </Paragraph>
                        <ul>
                            <li><strong>接手辅导</strong>：由你去辅导，派给同学或同学正在帮的单会收回（悬停可看收回谁的单），不再派给同学。</li>
                            <li><strong>完成</strong>：结束求助；同学正在帮的，按同学帮忙解决结算积分。</li>
                            <li><strong>取消</strong>：用于乱发求助、在排队时大声喊叫等情况，可以同时禁用举手几分钟。</li>
                            <li><strong>流转</strong>：查看这条求助到目前为止的每一步（见“课后追踪”）。</li>
                            <li><strong>等待时间颜色</strong>：没人处理的求助，等待 3 分钟起显示橙色、5 分钟起红色，优先处理；鼠标移到姓名上可以看到本节课已得到帮助几次。</li>
                            <li><strong>标签与共性问题</strong>：系统按关键词给求助打标签（如“自动填充”“列宽行高”“缩进”“语法错误”），选了知识点的用第一个知识点，不需要联网或 AI。点标签可以修改，同一活动同样标签的求助一起改，以后相似的描述自动用老师的标签，并作为常见问题显示给学生。同一活动同一标签有 3 人以上时，列表顶部提示，可以集中讲解后点“全部完成”。</li>
                            <li><strong>整理标签</strong>：列表右上角“整理标签”按活动、标签分组列出今天的求助，改成同一个名字就合并，点“应用”保存。点“AI 生成”时才用系统配置的大模型起名、合并意思相同的组，确认后才生效；AI 不可用时仍可手动改。</li>
                            <li><strong>今天</strong>：列表的“今天”标签页是本班今天已结束的求助。同一位学生重复举手、结果相同的记录合成一条并标出次数，顶部列出今天举手 5 次及以上的学生。</li>
                        </ul>
                        <Alert
                            message="建议用法"
                            description="课前在“举手 → 设置”调好参数；课上先看列表顶部的共性问题，集中讲解后“全部完成”；红色、橙色的求助优先“接手辅导”；同学帮忙的不用管，结束后系统自动结算积分。"
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />

                        <Divider orientation="left">八、课后追踪</Divider>
                        <ul>
                            <li><strong>流转记录</strong>：求助列表每条求助的“流转”，像审批流程一样按时间列出从举手到积分发放的每一步：谁（求助者、帮忙的同学、老师或系统）、几点几分几秒、做了什么（举手、派单给谁及依据和积分、接单 / 暂不接单 / 超时、完成协助、已解决 / 未解决、老师“接手辅导”“完成”“取消”及禁用分钟数、下课关闭、积分待发放 / 发放 / 作废原因 / 撤销），以及和上一步隔了多久。v1.20.8 以前的记录按已有的时间推算，没有派单时间和操作的老师。</li>
                            <li><strong>按学生查记录</strong>：左侧 <strong>举手</strong> 打开统计，学生表格点“查看”，列出这位学生一段时间内举手的和派给他的求助；“全部求助记录”列出全班的（最多 300 条），都可以点“流转”。</li>
                            <li><strong>统计</strong>：按班级和时间段（今天、7 天、30 天、本学期）查看举手次数、同学解决和老师辅导的占比、派单接受率、等待和协助时长的中位数、发放积分、超次数，每天举手次数和积分分布，常见问题、积分作废原因，以及每位学生的举手、帮助同学、获得积分、暂不接单和超时次数。</li>
                            <li><strong>座位图</strong>（举手 → 座位图）：在机房座位图上画出派单路径，箭头从帮忙的同学指向求助的同学，次数越多线越粗：蓝色是帮好了，灰色实线是接单后没帮好，灰色虚线是拒绝或超时；可按派单依据筛选。桌子底色越暖举手越多，左边蓝条越长帮人越多。点座位只突出与他有关的路径，并用虚线框标出“距离”范围内的座位；右侧“半径试算”拖动距离，看范围内外的接单率，下面按距离（1、1.4、2……）统计派单结果，用来调整“距离”。</li>
                            <li><strong>课堂小结</strong>：下课后的小结里有这节课的举手次数、解决数和最常问的 3 个知识点。</li>
                        </ul>

                        <Divider orientation="left">九、常见问题</Divider>
                        <ul>
                            <li><strong>附近有做完的同学，为什么没派给他？</strong>他的网页可能不在前台（切到了 Excel、PPT 或别的窗口）、正在做测验或打字考核、正在帮别人、刚超时没接（1 分钟内不派），或者已经拒绝过这一单；也可能座位表里没有他的座位，或者超出了“距离”。</li>
                            <li><strong>为什么帮了忙却没拿到积分？</strong>打开这条求助的“流转”，最后一步会写原因，常见的是“对方举手后没有提交”“对方举手后分数没有提高”或“这个活动不计积分”。</li>
                            <li><strong>求助的同学一直不点“已解决”怎么办？</strong>帮忙的同学点“完成协助”后 2 分钟自动按已解决处理，不会被卡住；也可以在列表里点“完成”。</li>
                            <li><strong>学生用举手叫朋友、或者反复举手怎么办？</strong>派单只看座位和完成情况，学生不能指定人，接单前也看不到是谁；超次数的只给老师；反复撤销有冷却；必要时“取消并禁用”。</li>
                            <li><strong>“距离”设多少合适？</strong>一般 2（含斜对角）。同学走动多、接单率低时调小；附近经常没人可派时调大。可以先在座位图的“半径试算”里看看效果。</li>
                            <li><strong>下课了还有没结束的求助？</strong>下课时自动关闭。帮忙的同学已点“完成协助”的按已解决处理，积分照常结算（求助的同学下课 10 分钟内提交都算）；还在等待或同学还在帮、没点“完成协助”的直接关闭，不发积分。</li>
                        </ul>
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
                                        <li><Tag color="orange">考试系统练习</Tag> 学生一键打开考试系统完成一张试卷，交卷成绩计入平日成绩和积分。</li>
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
                                        <li><strong>导出教学设计</strong>: 点“导出课时 → 教学设计（PDF）”，在打印对话框中选“另存为 PDF”，得到 A4 排版的教学设计，可直接上交。内容依次为课时说明、学习目标（为空时不生成）、教学流程（各活动的类型和要点）和每个活动的说明，填空题标出答案，Python 列出初始代码和测试用例；视频在纸上显示为“视频”标记。导出的是已保存的内容。</li>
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
                                    <li><strong>素材</strong>：学生点编辑器工具栏的“素材”上传图片、视频、音频，网页里直接写素材名引用（如 <code>&lt;img src="cat.png"&gt;</code>）。图片不超过 5MB、视频（mp4、webm）不超过 30MB、音频不超过 10MB，每个网页最多 50 个、共 100MB；不接受 SVG。删除的素材如果提交的作业还在用，会保留到不再使用时再删除。</li>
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
                            在顶部选择年级、班级和学期。页面上方是班级平均分、合格人数、打字平均速度和等级分布；下面的“学生成绩”表每行一个学生，列出平日成绩和等级、各类活动的得分与项数（只显示班里有成绩的类别）和打字速度，可按任一列排序，点“导出”下载 CSV。点某个学生进入详情：上面是平日成绩（与学生“我的成绩”相同，另显示标准差和排名，可切换上一位/下一位），下面的“学习表现”是本学期全部打字练习（速度、准确率、达标次数）、测验和作业提交的统计，包括自由练习和多次提交，不计入平日成绩。
                        </Paragraph>
                        <Paragraph>
                            以下是核心指标的计算逻辑：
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
                            <li><strong>组件包括</strong>：打字 (Typing), 测验 (Quiz), 作业 (Assignment), 流程图 (Flowchart), Python, 填空 (FillBlank), 表格 (Spreadsheet), 操作题（考试系统练习，每道操作题一项；选择判断题合计算进测验，每道打字题算进打字）。</li>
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
                            可以编辑课程信息、单元、课时、活动和课程中用到的测验，安排课表，查看并批阅自己班级学生的提交；删除课程和设置协作教师只能由创建者操作。
                        </Paragraph>
                        <ul>
                            <li><strong>可访问班级互不影响</strong>：每位老师在课程设置中只看到、只修改自己任教的班级；其他老师班级的访问权保持不变。</li>
                            <li><strong>批阅只看自己的班级</strong>：作业批阅、待批改数量和测验提交记录只包括自己任教班级（含共同执教的教学班）的学生，看不到其他老师班级的提交。</li>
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
                            <li><strong>新建机房</strong>：输入机房名称（如"第一机房"）和行列数（如 6行 x 8列），名称全校不能重复。座位号为“列字母 + 行号”，如 B3 是 B 列第 3 排。</li>
                            <li><strong>选择机房</strong>：在上课页座位图右侧的“座位设置”里为班级选择使用的机房；全校只有一个机房时，没选机房的班级也使用它。还有班级在用的机房不能删除。</li>
                            <li><strong>登记电脑（没有 IP 表时）</strong>：在机房列表点“登记电脑”→“开启登记”，把登记页地址推送到学生电脑（或在学生电脑浏览器打开 /room-register 输入登记码）。每台电脑上显示本机 IP、已有记录和各班绑定这台电脑的学生座位（默认选中人数最多的座位），核对后点它所在的座位确认，直接为已确认。也可以不到学生电脑前：打开登记页的电脑会出现在“登记电脑”窗口的“待确认的电脑”列表里，在教师机上核对座位后逐台确认，或“全部按推断确认”推断可靠的电脑。没开登记时，列表里也有按学生绑定推断出来的电脑。登记码 2 小时内有效，不要告诉学生。</li>
                            <li><strong>导入 IP 表</strong>：在机房管理点“座位与电脑”→“导入 IP 表”，从 Excel 复制 IP 和座位号两列粘贴，一次填好（直接为已确认）。也可以在座位上逐个填写或修改 IP。</li>
                            <li><strong>没有 IP 表时自动记录</strong>：学生第一次登录选座位时，系统记下他用的电脑（橙色“待确认”，座位下方注明哪个班的谁）。检查后逐个确认或点“全部确认”，也可以直接改 IP。</li>
                            <li><strong>座位跟着绑定的电脑走</strong>：学生登录绑定一台电脑，换电脑要老师同意。电脑确认后，学生的座位就是他绑定的电脑的座位：保存“座位与电脑”时按各班学生最后绑定的电脑更新座位图；学生每次登录（包括换电脑经老师同意后）都安排到所用电脑的座位，座位上原来的同学座位被清空。学生用机房外或没有登记的电脑登录、而原座位已登记了另一台电脑时，座位被清空，学生显示在座位图旁“未分配座位”的学生里，回到原来的电脑登录后回到原座位。原座位还没登记电脑时座位不变。</li>
                            <li><strong>老师调座位</strong>：在上课页座位图上点学生，点“换座位”输入新座位号，把学生调到别的座位，绑定也改为那个座位的电脑，学生到新座位直接登录，回原来的电脑需要老师同意。</li>
                            <li><strong>不选座位</strong>：座位不够、多批学生轮流使用时，在上课页座位图的“座位设置”里关闭“登录后选座位”，还没有座位的学生登录后直接进入，不进选座页；学生自己不能跳过。这台电脑登记在别的机房、或没有可选的座位（都已登记了其他电脑或有同班同学）时，也不进选座页。选座页上已登记了其他电脑的座位显示为不可选。</li>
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
                            <li><strong>使用限制</strong>：班级未开启“允许 AI 辅助”时服务器拒绝提问；每个学生同时只能问一个问题，每分钟最多 6 个，每个问题不超过 1000 字。</li>
                            <li><strong>AI 设置与排查</strong>：管理员在“系统设置 → AI 模型设置”填写 Base URL、模型名称和 API Key，保存后立即生效。点“测试”用表单中的值（未保存也可）发一个很短的请求，显示“可用”和耗时，或失败原因（鼠标移上去看服务商返回的状态码和原文）。常见原因：“额度已用完或账户欠费”需到服务商充值或开通付费；“服务繁忙”是服务商限流（同时提问的学生太多或账户的每分钟限额太低），可稍后再试或在服务商处提高限额；“API Key 无效”“模型名称或 Base URL 不正确”需检查填写。学生提问失败时，对话框里也会显示原因。</li>
                        </ul>

                        <Divider orientation="left">2. AI 工具 (AI Tools)</Divider>
                        <Paragraph>
                            把一个单文件 HTML 网页（如“网页美化工坊”）上传为 AI 工具，发布给任教的班级，学生在“工具 → AI 工具”中使用。网页调用大模型时由平台代为请求，使用管理员配置的模型，网页里不需要写 API Key。
                        </Paragraph>
                        <ul>
                            <li><strong>上传</strong>：教师端“AI → AI 工具 → 上传”，选择 HTML 文件（不超过 2 MB），填写名称、发布班级、每人每天次数（默认 20）和单次最多输出（默认 4096 tokens，改写整个网页需要较多）。可随时停用、替换文件；点“打开”可以自己先试用（老师不受次数限制）。</li>
                            <li><strong>网页怎样调用 AI</strong>：用 <Text code>await IntellaAI.chat(messages, {'{ onChunk }'})</Text>；或保留原来 OpenAI 兼容的写法 <Text code>fetch('…/chat/completions')</Text>，平台会自动接管，地址、模型和 Key 都被忽略。原来要求填写 API Key 的网页，把默认值改成任意文字即可，不要保留真实的 Key：网页会发到学生电脑上，学生能看到；保存时发现 Key 会提醒。</li>
                            <li><strong>运行环境</strong>：网页在隔离的框架中运行，读不到学生的登录信息；本地存储关闭后不保留；可以选择文件、下载、弹窗。学生电脑可能上不了外网，CSS、JS 请写在文件里，不要用 CDN；不要用 emoji（Win7 显示不正常）。</li>
                            <li><strong>限制</strong>：班级未开启“允许 AI 辅助”时不能使用；每人每天次数用完后当天不能再用（失败的调用不计）；每人同时只能有一个请求，每分钟最多 10 次。工具列表显示今天和累计调用次数、使用人数。</li>
                            <li>完整的接入标准（原因代码、返回格式）见项目文档 <Text code>docs/AI_TOOL_STANDARD.md</Text>。</li>
                        </ul>
                        <Paragraph>
                            <strong>AI 用量</strong>：教师端“AI → AI 用量”按学生列出所选时间内 AI 助手和 AI 工具的调用次数和 token（输入 + 输出），可按班级筛选（班级里没用过 AI 的学生也列出）、按列排序、导出 CSV；点学生查看每次调用的时间、功能、token 和问题开头。管理员在“运维 → AI 用量”查看全校，另外包括教师的 AI 评阅、解析题目和 AI 备课。token 数用服务商返回的值；服务商不返回时按字数估算，数字前标“~”。失败的调用只计次数，不计 token。
                        </Paragraph>

                        <Divider orientation="left">3. 智能备课 (AI Prep with RAG)</Divider>
                        <Paragraph>
                            利用 RAG 技术结合本地知识库辅助教学设计。
                        </Paragraph>
                        <ul>
                            <li><strong>教案生成</strong>：检索 Top-5 相关文档片段 (Threshold 0.3)，生成结构化教案。</li>
                            <li><strong>智能出题</strong>：检索 Top-10 相关片段 (Threshold 0.2)，输出 JSON 格式的习题集。</li>
                            <li><strong>输出限制</strong>：单次生成最大支持 <strong>4096 Tokens</strong>。</li>
                        </ul>

                        <Divider orientation="left">4. 通讯安全 (Communication Safety)</Divider>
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
                            <li><strong>导出备份</strong>：生成包含所有数据库记录 (JSON) 及课时资源、微课视频、批阅文件、HTML 活动公共素材的 ZIP 包，班级名单、举手记录、考试系统关联等全部数据都在内。“包含作业文件”决定是否带上学生提交的文件和学生网页素材，导入时同样按此选项。内容相同的文件在备份包里只存一份，导入时自动还原到各处。</li>
                            <li><strong>导入恢复</strong>：上传 ZIP 包还原数据。导入前先显示备份时间、版本和各项数据条数与当前的对比，确认后才覆盖；系统会自动处理数据库重置与文件恢复。</li>
                            <li><strong>后台执行</strong>：备份生成是在后台异步进行的，无需让页面一直加载等待。</li>
                            <li><strong>自动备份</strong>：每天凌晨 3 点自动备份，平时不含学生作业文件，每周日做一次含作业文件的完整备份；保留最近 5 份，并始终保留最近一份完整备份。自动备份与服务器在同一块硬盘上，请定期勾选“包含作业文件”生成备份并下载到别处保存。</li>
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
                        <ul>
                            <li><strong>整理存储</strong>：先显示可释放的空间再确认。内容完全相同的文件（如多个课时用的同一个微课视频、作业文件）在服务器上只保留一份，各处仍可正常打开、删除其中一处不影响其他处；重新上传 PPT/Excel 参考答案或原始文件后留下的、没有课时再用的旧文件一并删除。</li>
                        </ul>
                    </TabPane>
                    {/* 14. 更新日志 */}
                    <TabPane
                        tab={<span><FileTextOutlined /> 更新日志</span>}
                        key="changelog"
                    >
                        <Title level={3}>更新日志 (Changelog)</Title>
                        <Paragraph>
                            以下是平台各版本的更新内容及发布日期。当前版本：<Tag color="blue">v1.28.2</Tag>
                        </Paragraph>

                        <div style={{ marginTop: 24 }}>
                            <Timeline>
                                <Timeline.Item color="green">
                                    <strong>v1.28.2 (2026-12-18)</strong>
                                    <ul>
                                        <li>修复界面皮肤统计选不了班级：早期建的班级没有归档状态字段，之前统计时被漏掉，现在除已归档的班级外都会统计和列出。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.28.1 (2026-12-18)</strong>
                                    <ul>
                                        <li>课表里标着“课表外”的课（不在课表上、在上课页手动上的课，比如测试时点了上课）可以删除：点这节课，点“删除”并确认，考勤和判定记录一并删除，不再计入上课进度。正在上的课要先下课；课表上的课不能删除，仍用“标记未上”或“取消本次”。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.28.0 (2026-12-18)</strong>
                                    <ul>
                                        <li>新增课堂通知：上课时上课页第一行有“通知”按钮，输入内容（或点常用语）发送给本班学生。学生在任何页面都会弹出“课堂通知”，必须点“知道了”；顶栏的铃铛可以回看本节课的通知，下课后不再显示。老师能看到每条通知的已读人数，可以撤回。</li>
                                        <li>学生端少了一个定时请求：课堂通知和顶栏积分随举手状态的查询一起返回，顶栏积分不再单独每分钟查一次，到账也更快（3–20 秒）。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.27.0 (2026-12-16)</strong>
                                    <ul>
                                        <li>界面皮肤分为“外观”和“配色”：点顶栏的“界面皮肤”（学生在“界面外观”页），上面选外观，下面选配色（默认、青竹、晴空、星紫、樱粉、暖橙、石墨），点“自定义颜色”可用取色器选任意主色，拖动时整页（包括按钮）实时预览。配色对所有外观都生效，换外观时配色不变。按钮、链接、开关、选中的菜单和液态玻璃的彩色背景都随配色变化；颜色太浅时自动调深，保证文字看得清。“默认”是外观自带的颜色（液态玻璃为青竹，极简和以前一样）。</li>
                                        <li>新增三个外观：Material（按主色分层的色调背景、浮起的白色卡片、胶囊导航和色调按钮、大圆角，默认紫色）、Fluent（类似 Windows 11：随配色变化的柔和彩色背景、半透明内容层、输入框底边、主色按钮，默认蓝色）、像素（方块风格：格子背景、直角粗边框、硬阴影，按钮按下会下沉，固定为草绿配泥土棕，不能换配色；之前选的配色保留，换回其他外观时照常使用）。Material 和 Fluent 可以用所有配色。课时页的标题、表格、引用、代码块和视频按钮在各外观下样式不同。液态玻璃下学生课时页等页面的按钮、选中菜单也跟着配色（之前是蓝色）。学生顶栏在这些外观下和页面背景同色，往下滚动时页面内容从顶栏下面经过，不会和标题叠在一起。</li>
                                        <li>再新增两个外观：黏土（粉彩背景，面板和按钮像捏出来的黏土一样鼓起来、大圆角，选中的菜单和主按钮是渐变胶囊，默认紫色配珊瑚橙，可以用所有配色）、水墨（宣纸底色和淡墨远山，标题用宋体、引用用楷体，表格是三线表，选中的菜单前有朱砂小方印，固定为黛色配朱砂）。</li>
                                        <li>学生有了“界面外观”页：从左侧菜单“其他 → 界面外观”打开（学生顶栏不再放皮肤按钮）。左边选外观和配色（大预览图，每个配色标明“使用中”“已拥有”或“200 积分”），右边是按钮、开关、输入框、表格、引用等的预览，选了马上能看到效果。教师、管理员仍在顶栏弹出框里选。</li>
                                        <li>教师工作台新增“积分与游戏 → 界面皮肤统计”：在读行政班学生正在用哪些外观和配色、多少人换过、多少人花积分买过配色、一共花了多少积分、买得最多的配色，以及各班对比，可以只看一个班。</li>
                                        <li>学生换配色要花积分：点一个没用过的配色先预览，点“200 积分”确认后扣积分并保存，点“取消”或离开页面恢复原样；积分不够时不扣分。买过的配色以后换回来不再扣分，“默认”配色和切换外观都免费；教师、管理员免费。积分记录里显示为“更换界面配色”，不计入课堂发放的积分。</li>
                                        <li>学生可以自己设计皮肤：“界面外观”页最后一张卡片“自己设计”，花 1000 积分解锁一次，以后随时修改不再扣积分（教师、管理员免费，在顶栏“界面皮肤 → 设计我的皮肤”）。可以从樱花、笔记本、科技蓝、方块、森林等模板开始，在“调参数”里用取色器和滑块改主色、辅助色、文字颜色、背景（纯色、渐变、光斑、圆点、方格、斜纹）、面板圆角和透明度、边框、阴影（柔和、悬浮、硬投影、鼓起、发光）、控件圆角、按钮形状和样式、按下效果、疏密、顶栏和菜单样式、字体（黑体、宋体、楷体、仿宋、圆体）、文字大小、标题粗细和字距、小标题装饰、表格和引用样式；也可以在“写代码”里用 CSS 变量的写法写，写错的行会标出来并提示正确写法，“代码教程”从零讲起，例子点“试试”就能看到效果。设计时整页实时预览，解锁前也能先试；面板调成半透明或彩色时，首页的统计块、日期分组、筛选按钮、已掌握的知识点标签，课时页的考试系统块、测验的答题记录和结果（成绩概览、答题卡、题目、选项、解析，对错仍是绿色和红色）、上传区、资源卡片、填空表格，课程详情的单元列表，以及顶栏的积分姓名框都跟着面板颜色变，不会是一块块白底；浮在上面的 AI 助手面板、弹窗仍是不透明的。积分记录里显示为“解锁自定义皮肤”，界面皮肤统计里能看到解锁人数。</li>
                                        <li>修复装了还原卡的学生机打完字提示提交失败：这些电脑开机后打开的是缓存里的旧版页面，旧页面不会先领计时令牌，打完提交一定失败。现在旧页面打开打字活动时，原文处直接显示“页面版本过旧，请按 F5 刷新后再打字”，学生打字前就知道要刷新；万一照着这句打完提交，也会提示按 F5 刷新。刷新后的页面照常打字。</li>
                                        <li>学生测验的答题页（课时页里的测验和自由练习）按页面实际宽度排版：放得下时右边是计时、题号和上一题/下一题，放不下时这一块移到题目下面占满一行；题号格子不再被挤小，题号不会溢出格子。</li>
                                        <li>上课页座位图重新整理：座位改为白底细边的简洁样式：上面左边座位号、右边本学期平日成绩的等级，中间姓名，下面左边组号、右边完成数，底边色条表示本课时已发布的活动的完成情况（红：没交，橙：交了一部分，绿：全交了），左右对称；不在线的座位变灰；举手的座位上方标签改为“序号 · 情况”，如“1 · 等老师”“2 · 派给 C2”“3 · C2 帮忙”（原来的“2 ← C2”不好懂），不再挡住座位号。点座位弹出学生卡片：第一行是姓名、座位号、在线状态，平日成绩和等级靠右；举手的学生卡片最上面是这条求助，可以直接接手辅导、完成或取消，不用打开举手列表；“等老师”里等得最久的一条自动在座位上方弹出，处理完换下一条，点 × 收起；下面是本课时每个活动的完成情况（和“提交情况”一样：打字显示速度、测验显示正确率、作业显示分数，颜色也相同，悬停看详情；没做的显示“未完成”），最下面可以换座位、调积分（直接在卡片里输入新座位，或选加 / 扣、填分数和原因，不再弹出窗口）、让学生下线（下线要再确认一次，原来座位角上的小圆点一点就下线，容易误点）。右侧一栏放颜色说明（一行）和“未在线”“未分配座位”名单（点名字同样弹出卡片）；选择教室、登录后选座位、清空班级座位收进“座位设置”，下面是“全班下线”。去掉连点讲台 10 次清空全班座位的隐藏操作。座位图跟着皮肤走，自己设计的皮肤下座位底色随面板变化。</li>
                                        <li>打开网站时的启动画面使用这台电脑上次的皮肤和配色，不再先闪一下绿色。</li>
                                        <li>网站图标跟着配色变：教师顶栏左上角、登录页和浏览器标签页上的图标改为当前配色的渐变（原色时和以前一样）。管理员上传了自定义网站图标时仍用上传的图标。</li>
                                        <li>更多地方跟着配色变：课时页的视频“播放”按钮（液态玻璃下图标为渐变）、学生顶栏（极简皮肤的蓝色渐变）、登录页按钮和输入框、等待审批提示、HTML 编辑器、帮助中心、考试系统活动、作业评分的分数、随机点名和分组的结果、互助统计的柱状图、AI 出题和题库的边框等。图表的系列色、班级颜色、互助路径、成绩等级、文件类型图标等表示含义的颜色保持不变。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.26.0 (2026-12-16)</strong>
                                    <ul>
                                        <li>上课页“提交情况”抽屉新增课时下拉框：在抽屉里就能切换到这个班的其他课时，查看各活动的提交情况，不改变学生正在上的课时；看其他课时时点“回到本节课”切回来，每次打开抽屉从当前课时开始。自动刷新、手动刷新和考试系统练习补登都按抽屉里选的课时进行。“每 20 秒自动刷新 · 更新于”改为放在“刷新”按钮的提示里。没选课时也可以打开抽屉。</li>
                                        <li>修正考试系统练习补登后“作业提交情况”的得分率：只补登了部分题时按整张卷算，不再只按填了的题算（例如满分 100 的卷只补登第 1 题 43/50，以前显示 86%，现在显示 43%）；每题取交卷和补登中最好的一次合起来算，学生课时页和作业评阅里的最好成绩同样按此计算。以前只补了部分题的，在补登里点一次“保存”即可更正。</li>
                                        <li>下课后 20 分钟内在考试系统交的卷，成绩照样同步到刚下课的这节课（计入平日成绩和积分），以前下课后交的卷会丢失，只能补登；超过 20 分钟仍不同步。下课后只同步交卷成绩，举手等不再处理。</li>
                                        <li>修正学生页顶栏“界面皮肤”按钮偏上，现在与左边的积分、姓名栏上下居中对齐。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.25.0 (2026-12-16)</strong>
                                    <ul>
                                        <li>上课页顶部改为一块控制面板，不再挤在一排、随窗口宽度乱换行，宽屏时也不会中间空出一大块：左边三行都靠左排列——第一行选班级和课时，后面是举手、登录请求等待处理事项；第二行“学生”是 AI、举手、直达课时（原“自动跳转”）、换电脑（原“允许换 IP”）、游戏（原座位图旁的“提前开放游戏”）五个一样宽的按钮，实心写“开启”是开、虚线写“关闭”是关，不再出现“禁止举手”这类容易看错的文字；第三行是活动发布。右边固定一栏放醒目的“上课 / 下课”（上课后显示“上课中”）、“提交情况”（原“显示作业”）和模拟学生、抽问、分组、计时四个工具。</li>
                                        <li>活动发布改为一排紧凑的标签：点名称发布或收回，显示“已发布 3/5”，新增“全部发布”（在“活动 3/5”下面）；Python 测试点改为眼睛图标，测验是草稿时标出“草稿”，点一下发布。课时是草稿或已归档时不再显示整行黄色提示，改为活动前面的“课时是草稿 · 发布课时”。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.24.0 (2026-12-15)</strong>
                                    <ul>
                                        <li>安全修复：升级上传组件，修复构造异常上传请求可导致服务中断的问题。</li>
                                        <li>文件过大、数据不完整等上传错误改为中文提示。</li>
                                        <li>修复邮件和群发邮件的中文附件名乱码。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.23.0 (2026-12-15)</strong>
                                    <ul>
                                        <li>新增“课堂计时”：上课页工具栏点“计时”，选 1/3/5/10/15 分钟或自定义，大字倒计时，可暂停、加 1 分钟、重置；关掉弹窗继续计时，到时响提示音，刷新不丢。</li>
                                        <li>工具栏的“模拟学生”“抽问”“分组”“计时”合为一组，窗口较窄时只显示图标。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.22.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>新增“课堂随机分组”：上课页工具栏点“分组”，把今天在线的学生按组数或每组人数分组（随机或按座位相邻，各组人数最多差 1），结果大字显示，可重新分组、复制；座位图上显示组号，可清除。同一个班当天保留结果，刷新不丢。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.21.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>新增“课堂随机抽问”：上课页工具栏点“抽问”，从今天在线的学生里随机抽一人，大字显示姓名和座位号，座位图上描边标出；同一个班当天不重复抽（刷新不丢，可“重新开始”，第二天自动重新开始）。抽中后可加 1 或 2 积分，原因记为“课堂抽问”，计入课堂小结。加积分接口同时加强校验：老师只能给自己任教（含共同执教、教学班）班级的学生加积分。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.10 (2026-12-16)</strong>
                                    <ul>
                                        <li>学生课时页里的视频链接改为“播放”按钮：圆形播放图标加标题，不再和普通超链接混在一起，液态玻璃皮肤下也一眼能看出来。</li>
                                        <li>宽屏下课时页的阅读、练习活动改为居中一栏：标题、资源、说明和提交区同宽，右侧不再空出一大片；播放按钮变小、不再拆行，行距更均匀。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.9 (2026-12-16)</strong>
                                    <ul>
                                        <li>PPT 和 Excel 自动批阅的得分点可以逐项勾选和编辑：展开得分点，每个细项前有“计分”勾选框，参考答案里多做的操作取消勾选即可，不计分但仍保留，随时可以勾回来；细项全部取消时得分点自动关闭，勾回任意一项自动打开，得分点的“要求”旁显示“已选 n/m 项”。数值、文字、是 / 否类的要求可以“编辑”；底纹、边框、颜色这类组合要求按字段逐项修改（如前景色、图案）；多个单元格要求相同的得分点（如一片区域的底纹）可以在得分点上一次改全部。Excel 函数计算里一个单元格的公式和结果一起勾选。改完点“保存批阅配置”生效；“重新解析得分点”会按参考答案重新生成，之前的勾选和编辑不保留。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.8 (2026-12-16)</strong>
                                    <ul>
                                        <li>求助列表的“我来”改名为“接手辅导”，悬停显示会收回哪位同学的单。</li>
                                        <li>使用手册新增“举手求助”一栏，详细说明开启和设置、一次求助的完整流程、学生看到什么、派单和积分规则、防止滥用、老师操作、课后追踪和常见问题。</li>
                                        <li>举手求助新增“流转记录”：求助列表里每条求助点“流转”，按时间列出从举手到积分发放的每一步，谁、什么时候、做了什么，以及和上一步隔了多久（举手、派单给谁、接单 / 暂不接单 / 超时、完成协助、已解决 / 未解决、老师“接手辅导”“完成”“取消”、下课关闭、积分待发放 / 发放 / 作废 / 撤销），方便课后追踪。统计页的学生表格新增“查看”，列出这位学生一段时间内举手的和派给他的求助；“全部求助记录”列出全班的。以前的记录按已有的时间推算。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.7 (2026-12-15)</strong>
                                    <ul>
                                        <li>举手求助：派给同学后、同学接单前，求助的同学只看到“正在找合适的同学帮助你”，不显示派给了谁，同学接单后才显示名字；没有派给同学、在老师列表里排队时显示“第 N 位 · 正在等待教师协助”（网页和考试系统都一样）。</li>
                                        <li>帮忙的同学卡片去掉“转交他人”，只留“完成协助”，避免离开座位帮忙时被别人点掉正在帮的单；“完成协助”只是让自己马上可以接下一单，解决没有仍由求助的同学确认。没帮好请对方点“未解决”换一位同学。同学接单后，求助的同学在任何页面都能看到“已解决”“未解决”卡片。</li>
                                        <li>派单“距离”改按座位之间的直线距离计算：相邻为 1，斜对角约 1.4，设为 2 时包含斜对角的同学，不再包含斜后方隔一个的同学。“举手 → 座位图”的范围和按距离统计同步调整。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.6 (2026-12-15)</strong>
                                    <ul>
                                        <li>考试系统练习可以补登成绩：联动失败（没关联上账号、交卷时没对应到活动等）时，在上课页“作业提交情况”里点考试系统练习一列的格子，或在作业评阅的考试系统练习明细里点“补登”“修改”，按考试系统里每题的得分填写。每道操作题、每道打字题各一项，选择判断题合计一项，每项按得分率折算成最高 10 分平日成绩、100 积分，填写时直接显示折算结果和合计；考试系统里交过卷、但没计入的学生可以一键带入考试系统成绩。补登和交卷成绩每项取较高的一次；修改或撤销补登时多发的积分扣回。含补登的成绩在“作业提交情况”里标“补”，在明细里标“补登”。</li>
                                        <li>学生课时页的考试系统练习显示得更清楚：除了最好成绩，还显示计入的平日成绩和每道题折算的平日成绩（每项满分 10 分，悬停看得分率）；老师补登的成绩标“老师补登”；在考试系统里交了卷、但成绩没同步到这个活动时，显示交卷分数和“成绩未同步，请告诉老师”，方便老师及时补登。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.5 (2026-12-15)</strong>
                                    <ul>
                                        <li>备份包变小：学生网页素材原来不管是否勾选“包含作业文件”都会备份，现在与学生提交的文件一样，只在勾选时备份和导入（老师给 HTML 活动的公共素材始终包含）；内容相同的文件（同一个视频、作业文件在多个课时中使用，学生重复上传的同一张图片等）在备份包里只存一份，导入时自动还原到各处；视频、图片、压缩包等本身已压缩的文件不再重复压缩，生成备份更快。新版本的备份包请用新版本导入，旧版本导入时重复的文件只会恢复其中一份。</li>
                                        <li>管理员“存储与清理”新增“整理存储”：内容完全相同的文件在服务器上只保留一份，各处仍可正常使用；重新上传 PPT/Excel 参考答案或原始文件后留下的、没有课时再用的旧文件一并删除。先显示可释放的空间，确认后执行；整理前先检查服务器磁盘是否支持合并（Windows 上 Docker 挂载的上传目录可能不支持，这时预览显示“磁盘不支持合并”，只删除旧批阅文件），文件正被学生下载时跳过这一个、下次再合并。占用空间统计中，合并后的文件只计算一次。</li>
                                        <li>每天的自动备份变小：原来把上传目录里的所有文件原样打包，重复的文件也各存一份，视频、图片还要再压缩一遍；现在平时的自动备份不含学生作业文件和学生网页素材（数据库和老师的文件都在），每周日凌晨做一次含作业文件的完整备份（文件名为 auto-backup-full-…，列表中标“含作业”），升级后第一次自动备份也是完整备份；保留最近 5 份，并始终保留最近一份完整备份；内容相同的文件只存一份，已压缩的文件直接存储，生成更快。“存储与清理”新增按目录统计，可以看出空间主要用在哪类文件上。</li>
                                        <li>修复备份列表的创建时间显示为 1970/1/1：Windows 服务器上 Docker 挂载的目录没有文件创建时间，现在取备份文件名中的生成时间；概览页“最近一次备份”因此也一直提示需要备份，现已正常；系统日志文件列表同样修复。</li>
                                        <li>修复重新上传 PPT/Excel 批阅的参考答案或原始文件时旧文件一直保留、越积越多：上传成功后，旧文件没有其他课时（如复制出来的课时）在用就删除。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.4 (2026-12-15)</strong>
                                    <ul>
                                        <li>修复举手撤销冷却可被绕过：学生举手后、还没有同学接单或老师接手就点“已解决”，原来不算撤销，可以马上再举手；现在与撤销一样计入次数，本节课撤销过一次后再这样点要确认。撤销冷却改为越撤越久：第二次撤销后等 1 分钟，第三次 2 分钟，第四次 5 分钟，之后每次 10 分钟（网页和考试系统都一样）。</li>
                                        <li>老师取消求助时可禁用举手：求助列表点“取消”后，可以只取消，也可以填写分钟数（1–45，默认 5）点“取消并禁用”，这位学生在这段时间内不能举手，学生端显示“老师暂停了你的举手，X 分钟后可以再举手”；同一位学生本节课第 3 次被老师取消起自动禁用 10 分钟。</li>
                                        <li>“今天”记录防刷屏：同一位学生同一活动、同样内容、同样结果且没人帮忙的记录合成一条，标出次数（如 ×25）和时间段；顶部列出今天举手 5 次及以上的学生（最多 3 位）；禁用过的记录标出禁用了几分钟。</li>
                                        <li>“其他问题”改为找老师：选“其他问题（找老师）”的求助只给老师、不派给同学，学生端显示“等待老师”，求助列表标“找老师”；派给同学的求助卡片只显示所选知识点，备注和自己写的问题只有老师看得到，避免借举手给同学传话、点名找人（网页和考试系统都一样）。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.3 (2026-12-15)</strong>
                                    <ul>
                                        <li>修复导入课时后操作题自动批阅不可用：课时导出时没有打包操作题（PPT / Excel）的原始文件与参考答案，导入后仍指向原课时的文件，导致参考答案无法下载、重新上传报错、评分提示文件不存在。现在导出会一并打包这些文件，导入后自动归到新课时下；旧课时包导入后会清空失效的文件记录，重新上传即可。已保存得分点的操作题评分时只按得分点判分，不再要求参考答案和原始文件存在，已导入的课时同步了得分点即可直接评分；参考答案仅在需要解析或重新解析得分点时使用。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.2 (2026-12-15)</strong>
                                    <ul>
                                        <li>课时草稿状态提醒与发布优化：课时编辑页顶栏新增课时状态切换（草稿 / 发布 / 归档），课时仍为草稿或已归档时在顶部提醒并可一键“发布课时”；上课管理选择草稿或已归档的课时时，在课程框标出状态并在活动列表上方提醒、可一键“立即发布课时”；单元列表的草稿状态改为橙色并附说明，避免发布了测验却忘了发布课时。</li>
                                        <li>测验访问权限提示与复用修复：学生端加载测验时附带当前所在的课时与活动（lessonId、activityId），避免同一份测验在多个课时或活动中复用、其中某一处未发布时误判无权访问；测验因所在课时仍为草稿、已归档、所在课程未对本班开放或活动未发布而返回 403 时，直接向学生端提示具体原因，不再只显示笼统的“获取测验失败 / 测验加载失败”。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.1 (2026-12-15)</strong>
                                    <ul>
                                        <li>修复数据量大时备份不完整：作业提交等记录很多（导出后超过约 500 MB）时，这类数据会因“Invalid string length”被跳过，备份包里缺少全部作业提交（更早的版本也有此问题）。现在导出、自动备份按条写出，导入和恢复前预览按条读取，不再受大小限制；写出中途出错时整个备份失败并删除不完整的文件，不再生成缺数据的备份包；导入前先校验文件，文件损坏时不清空现有数据。新版本导出的备份包旧版本仍能读取（数据量不大时）。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.20.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>恢复前预览：导入备份时先上传并显示备份时间、版本，以及各项数据在备份中与当前的条数对比（默认只列有差异的项，可显示全部；会减少现有数据的项标红），确认后才覆盖，无需重新上传；旧版备份包显示“旧版备份，无时间信息”，包里没有的数据导入后保留当前数据。导出备份和自动备份会记录备份时间、版本和各项条数。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.19.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>数据备份补齐漏掉的数据：班级成员名单、举手记录、考试系统关联与练习、HTML 活动素材、AI 工具与用量、题目修改记录、商店与众筹记录、游戏存档等此前未备份，现在都包含在内；每天的自动备份与手动导出的内容一致（此前自动备份只含部分数据）。导入旧备份包时，包里没有的数据保持不变，不会被清空。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.18.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>新增“课堂小结”：课表里点一节已上的课，弹窗分为“考勤”“小结”两页；小结显示出勤、迟到、缺勤、请假人数，本节课时每个活动“已完成 x/y”和未完成名单（截至现在，课后补交的也算），这节课的举手次数、解决数和常问知识点，以及发放的积分和人数。上课页点“下课”后，提示里点“查看小结”可直接打开。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.17.0 (2026-12-14)</strong>
                                    <ul>
                                        <li>界面皮肤改为每个人自己选择，不再跟随班级：教师、管理员点顶栏的“界面皮肤”，学生点首页和课程页顶栏右侧的调色板按钮（课时页不显示，避免分心），选择后立即保存并切换，下次登录仍然有效。学生不再使用班级负责教师的皮肤；电脑登记页也不再跟随开启登记的老师。</li>
                                        <li>两个皮肤改名为“Liquid Glass”和“极简”（原“液态玻璃”“默认”）。没有选过皮肤的教师和学生，以及登录页、电脑登记页，默认使用液态玻璃；觉得电脑变慢可随时切换到极简。</li>
                                        <li>液态玻璃皮肤下教师工作台、管理员控制台的内容区和侧栏上移，紧贴顶栏，和顶栏按钮之间的空隙与左右边距一致，不再显得偏宽；页面往下滚动后，顶栏下沿的模糊再往下延伸，滚上来的内容逐渐变模糊。</li>
                                        <li>液态玻璃皮肤下系统页面统一为彩色背景加白色卡片：打开网站时的启动画面（原来是空白页，较旧的电脑上要等几秒）、页面加载中、页面找不到或加载失败、首次设置页面；整站背景改为彩色，切换页面时不再闪一下灰白。提示消息、通知、气泡卡片、下拉菜单和日期选择改为更大的圆角和柔和的阴影，文字提示改为深绿色底；提示消息和确认框的按钮、图标也改为绿色。页面加载中的文字简化为“正在加载”。</li>
                                        <li>新增“举手 → 座位图”：在机房座位图上用箭头画出一段时间内的派单路径（帮好了、没帮好、拒绝或超时，次数越多线越粗，次数多的突出显示），桌子按举手次数、帮助次数标色，可按派单依据筛选；点座位只突出与他有关的路径并标出“距离”范围，“半径试算”按距离统计帮好的占比和接单率，用来调整派单距离。派单记录同时记下同学当时的座位。</li>
                                        <li>教师工作台左侧菜单重新整理：“举手”移到“教学”后面，举手统计和举手设置合并为一页，用“统计”“座位图”“设置”切换；“掌握情况”移到“教学”；AI 工具、AI 对话审核、AI 用量和知识库的 AI 备课、AI 出题、AI 聊天合并到“AI”，AI 对话的待审核和审核历史合并为一页；“班级与机房”只保留班级管理和机房管理。原来收藏的页面地址仍然可以打开。</li>
                                        <li>考试系统联动密钥改为每个机房一把，由管理员在“系统设置 → 考试系统联动”生成、重新生成或删除，“当前联动”显示每个机房考试系统最近 1 分钟的同步情况（候考或考试中、对应的班级和上课老师、已关联人数；找不到班级时显示“未找到班级”，鼠标移上去看原因），每 15 秒自动刷新。机房的考试系统填一次密钥，哪位老师在这个机房上课都能联动，不用每位老师各自生成、上课前再改；全校只有一个班在上课时直接用这个班；多个班同时上课时，先找在座位表里选了这个机房的班，没有时找没选机房的班，分不出时考试系统显示原因（如班级选的是其他机房）。教师端“举手设置”不再显示考试系统联动。原来按教师生成的密钥停止使用，升级后请管理员为各机房生成密钥，并把考试系统一起更新；删除机房时它的密钥一起失效。课时里添加“考试系统练习”时，可以选各机房考试系统同步来的试卷。</li>
                                        <li>课时编辑页“导出课时”新增“教学设计（PDF）”：把课时说明、学习目标、教学流程和每个活动的说明排成 A4 文档，在打印对话框中选“另存为 PDF”即可上交；课时说明、学习目标为空时不生成这一部分。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.16.0 (2026-12-11)</strong>
                                    <ul>
                                        <li>新增“举手求助”，在上课页工具栏按班开启（“允许举手”，默认关闭，关闭时进行中的求助一起结束）：上课时学生在课时页右下角点“举手”，选一个本活动的常见问题或写一句问题（表格、演示文稿类活动先选需要帮助的知识点，可多选、最多 3 个，补充说明可不填，老师在求助列表里能看到备注；派单顺序：已完成本活动的同学、平日成绩 A+ 和 A 的同学、最后是考试系统练习里掌握了所选知识点的同学，都只找“距离”设置以内的），不用喊老师，面板里显示排队位次、正在匹配的同学或已确认的同学，可点“已解决”“未解决”“撤销求助”。上课页工具栏新增“举手”按钮（显示人数），打开求助列表；座位图上举手的座位按状态描边（红：等老师，橙：派单中，蓝：同学帮忙，绿：老师辅导）并标出顺序和帮忙的同学。老师可以“我来”“完成”“取消”，在“今天”里查看记录和积分并撤销。</li>
                                        <li>同学互助派单：像打车派单一样，先派给座位附近（默认 2 个座位以内）已完成这个活动的同学，附近没有时派给附近本学期平日成绩 A+、A 的同学，再没有时派给附近在考试系统练习里掌握了所选知识点的同学；对方在网站的任何页面（游戏中心、测验练习等，游戏全屏时也会）顶部弹出求助卡片，15 秒内没接单就换下一位。只派给网页在前台且窗口正在使用、不在测验或打字考核中的同学。可举手的活动按班选择（默认练习、Python、考试系统练习），测验的求助只给老师。等了 3 分钟以上的求助优先，其次本节课还没得到过帮助的同学，老师的列表同样排序，等待 3 分钟起时间显示橙色、5 分钟起红色；接单后卡片提示“请对方指出卡在哪一步，讲清思路，由对方自己操作”。帮忙的同学点“完成协助”后马上可以接下一单，求助的同学确认“已解决”或“未解决”，2 分钟内没确认或下课时按已解决处理。帮忙积分基础 50 分，被拒绝、等得久或求助的人多时动态增加（最高 2 倍），求助的同学举手后提交（或重新提交）了这个活动才发放，下课后仍未提交的不发。每节课每人最多举手 3 次（还没人来就撤销的不算），超过的只给老师、列表标“超次数”，不告诉学生。可举手的活动、基础积分、距离、等待秒数、最高倍数、每节课举手次数、考试系统完成线、是否派给同学、是否允许举手按班设置：教师端“班级与机房 → 举手设置”列出任教的所有班，可以“应用到其他班”；上课时也可以在列表右上角齿轮里改。</li>
                                        <li>求助标签：按关键词自动给描述打标签（自动填充、列宽行高、公式函数、缩进、语法错误等），不需要联网；老师改过的标签用于以后相似的描述，并作为常见问题显示给学生。同一活动同一标签有 3 人以上时提示共性问题，可一起完成。“整理标签”按活动、标签列出本班今天的求助，可改名合并；点“AI 生成”时才调用大模型给出建议，确认后应用，AI 不可用时仍可手动整理；“AI 用量”新增“整理标签”。</li>
                                        <li>考试系统联动：教师在“举手设置”生成密钥，填到考试系统教师端；平台按姓名、电脑 IP 对上考试系统里的学生，对不上的可在上课页“考试关联”或考试系统里手动关联，学生页面顶部显示关联状态和得分。学生在考试系统里举手（表格、演示操作题先选需要帮助的知识点，可多选、最多 3 个，补充说明可不填，或选“其他问题”自己写），评分达到完成线（默认 80%）的同学可派单帮别人，选了知识点的优先派给在这次练习里做对这个知识点的同学，求助的同学举手后分数提高才发积分（平台上的课时活动同样要求举手后提交、分数比举手时高）；不允许评分的试卷不显示举手求助和演示视频。</li>
                                        <li>新增课时活动类型“考试系统练习”：选择考试系统里的试卷（考试系统教师端自动同步试卷列表），老师在考试系统中开始这张试卷后，学生在课时页点“打开考试系统”自动登录（itexam:// 协议，一次性凭证 2 分钟内有效）。交卷成绩记到这个活动，计入平日成绩和积分：每道操作题、每道打字题各算一项，选择判断题合计一项（按测验算），每项最高 10 分、100 积分，取最好一次，提高时补发差额（平日成绩新增“操作题”）；课堂完成情况和学生课时页显示最好成绩，只评分没交卷时课时页和“考试关联”标明“已评分，未交卷”；数据备份包含考试系统练习成绩、评分点和知识点掌握情况。</li>
                                        <li>新增“班级与机房 → 掌握情况”：按试卷查看考试系统每个评分点的通过率，以及每位学生已掌握、未掌握的评分点和求助过的问题；学生首页新增“已掌握”，按知识点显示（如“合并单元格”“条件格式”“动画”，由考试系统按评分点的检查类型归并，不显示“合并单元格 A2:E2”这样细碎的评分点）。</li>
                                        <li>新增“班级与机房 → 举手统计”：按班级和时间段查看举手次数、同学解决与老师辅导占比、派单接受率、等待和协助时长中位数、发放积分、超次数，每天举手次数和获得积分分布图，常见问题、积分作废原因和每位学生的明细。</li>
                                        <li>撤销求助冷却：本节课第一次撤销不受影响；再举手时提醒耐心等待，再撤销要确认；第二次起每次撤销后 1 分钟内不能举手（网页和考试系统都一样），防止看到派来的同学不满意就反复撤销、重新举手。</li>
                                        <li>举手相关文案改为正式用语：“已确认，请等待”“已完成协助，请确认”“排队中”“正在匹配”“接单 / 暂不接单”“完成协助 / 转交他人”“已解决 / 未解决 / 撤销求助”。</li>
                                        <li>上课页工具栏的“登录请求”按钮改为图标（鼠标移上去显示名称），课程选择框在空间不够时先收窄，有登录请求时工具栏不再挤成两行。</li>
                                        <li>学生登录不再弹出确认座位的座位图，点“登录”直接进入；IP 或设备冲突时才弹出登录请求。已登录的学生在同一台电脑（IP 相同）上重新登录不算设备冲突，不用老师同意。</li>
                                        <li>学生顶栏的积分及时刷新：兑换商品、众筹、提交作业等操作后马上更新，切回网页时、举手积分到账时也会刷新（老师评分等其他变化每分钟刷新一次）。</li>
                                        <li>修复数据恢复时“免费练习”“撤销测验奖励”两类积分记录被改成“其他”的问题。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.15.0 (2026-12-09)</strong>
                                    <ul>
                                        <li>网页素材清理，减少图片、视频、音频占用的存储空间：学生删除素材时，提交的作业没有用到就直接删除文件（以前提交过作业的网页删除素材都只做标记，文件一直保留）；重新提交作业后，旧版本用到、已删除的素材一起删除；教师删除活动公共素材时同样处理。删除学生（含批量删除、删除班级、管理员删除用户）时一起删除其网页和素材，以前会留下来。归档班级的“清理文件”也删除这些学生的网页素材（网页代码保留）。管理员“存储与清理 → 文件清理”新增“网页素材”，可按课程、班级和提交日期删除已提交网页作业的素材（网页代码保留），预览中按网页列出素材个数和大小；去掉“删除PDF预览文件”选项（系统已不再生成 PDF 预览），删除作业文件时旧版留下的 PDF 预览一起删除。“按课程统计”“按班级统计”也计入网页素材。“运维 → 脚本运行”新增“清理网页素材”，删除以前留下的没人再用的素材：账号已删除的用户的网页、已删除且提交的作业不再引用的素材、课时或活动已删除且没有网页引用的公共素材、磁盘上没有记录的文件；提交的作业引用的素材全部保留。升级后请管理员运行一次。</li>
                                        <li>网络实验室重新设计：浅色界面，与学生页面一致（液态玻璃皮肤下为绿色）。首页按“数据怎样传输”“地址与域名”“路由与排查”分组列出 7 个实验，显示每个实验的完成进度。每个实验右侧有实验任务、知识点和“检验一下”小题，做完任务自动打勾，进度按学生保存在这台电脑上；去掉原来下载 JSON 实验报告的弹窗。</li>
                                        <li>数据分包与传输：数据包在网络中飞行，可打开乱序和丢包，接收方发现缺包后请求重传，再拖动数据包按序号重组。存储转发：路由器显示缓存的分组，可比较分组交换和报文交换的用时（附理论值），点路由器设为故障后数据改走其他路径。</li>
                                        <li>网络协议：编码与解码（规则不一致时出现乱码，显示每个字符的比特）、逐层封装再逐层解封、仿抓包软件的数据包列表和 3 个识别挑战。IP 地址：8 个开关拼十进制数、子网计算器（网络位和主机位分色显示）、判断两台主机是否同一网段、IPv6 简写练习。</li>
                                        <li>域名解析：动画显示本机、本地 DNS、根、顶级域、权威服务器之间的查询和应答，有本机和本地 DNS 两级缓存及 TTL 倒计时，可查询不存在的域名。路由选择：自己点出最短路径、单步演示最短路径算法（距离表）、点链路断开后重新计算，并显示路由表。网络命令：浅色命令行，新增“故障排查”，在网线没插好、网关故障、DNS 故障、网站服务器故障中用命令找出原因，路线图标出 ping 和 tracert 到达的位置。</li>
                                        <li>测验结果页重新设计：顶部显示正确率圆环、得分、答对和答错题数；答题卡用绿色、红色标出每题对错，点题号跳到该题；可以“只看错题”；每题标明题型和对错，正确答案、你的选择用图标标出，解析放在浅色框里。不公布答案时只标出自己的选择，不公布分数时只显示已提交。</li>
                                        <li>课时页测验活动的答题记录重新设计：开始页下方直接列出（不再折叠），每次显示“第几次”、答对题数和得分条（80% 以上绿色、60% 以上橙色、以下红色）、提交时间（今天、昨天或日期）和用时，标出最佳的一次，超过 3 次时可“显示全部”；不公布分数时显示“分数未公布”，问卷显示“已提交”；答题过程中不再显示答题记录。</li>
                                        <li>测验分析页重新设计：去掉外层的框，标题和测验、班级选择、刷新、导出放在同一行，测验下拉框可以搜索；顶部指标改为“作答学生 N 人（共 M 人次）”、平均分、最高分、最低分和平均用时，同一学生多次作答按多次计（人次），题目分析和图表里的数量都标为“人次”。“题目分析”可按题号、正确率从低到高或从高到低排序（题号保持不变），正确率按 80%、60% 分为绿、橙、红三档；点“题目正确率”图表跳到题目分析并按正确率从低到高排列。提交记录显示“第几次”、用时（如 2分30秒），可搜索学生，可按得分、用时、提交时间排序；问卷不显示分数。</li>
                                        <li>学生“我的成绩”重新设计（教师在学情统计中查看单个学生的平日成绩也是这个页面）：顶部显示平日成绩、等级（如“B+ · 良好”）和“比班级平均高/低几分”；“成绩构成”用一条彩色条显示测验、打字、作业、Python、流程图、填空、电子表格各占多少，鼠标移上去显示计分方法；新增“得分明细”，列出每个计分活动的名称、所在课时、日期和得分（每个活动取最高一次），可按类别筛选，点成绩构成里的类别也可筛选，超过 10 项可展开。去掉雷达图、成绩详情弹窗和计算说明文字；学生端不显示标准差，等级 D、F 显示为“待提高”。教师查看时显示标准差和班级排名，上一位/下一位改为图标按钮并显示“第几位/共几位”。加载失败时可以重试。</li>
                                        <li>修复测验分析选择还没有学生提交的测验时显示“获取分析数据失败”，改为“还没有学生提交”（按班级筛选时显示“某班还没有学生提交”）；分析加载失败时可以重试。修复提交记录和统计中包含未提交（答题中）记录的问题。</li>
                                        <li>修复学生在课时页打开关联测验还是草稿（或未发布）的测验活动时，弹出“加载测验数据失败”且活动区空白的问题，改为显示“测验未开始”；其他原因加载失败时显示“测验加载失败”和“重试”。同时修复测验活动没有单独设置时，测验数据反复重新加载的问题。</li>
                                        <li>修复打字练习作弊漏洞：学生在浏览器开发者工具里复制原文、关掉禁止粘贴后再粘贴进去，可以得到很高的速度。现在开始打字时由服务器计时，提交后服务器按原文重新计算速度、正确率和是否达标（课时活动的目标速度和正确率以老师的设置为准），不再使用学生电脑上报的成绩；速度超过每分钟 300 字视为异常，不记录、不加积分。输入框拒绝一切粘贴、拖放和脚本输入（不论多少字），输入法输入不受影响（修复了用输入法正常打字时也提示“不允许粘贴”的问题）；显示的原文中插入看不见的字符，从开发者工具复制出来粘贴会对不上原文。同时减少打字时的重复渲染。</li>
                                        <li>修复学生电脑时钟不准（如停在 2017 年）时，限时测验倒计时和用时异常的问题：开始和继续答题时以服务器时间为准，继续答题的剩余时间由服务器计算。学生“我的成绩”也改为按服务器时间确定当前学期（原来按学生电脑的时间，时钟不准时会显示错误学期的成绩），得分明细的日期是否标出年份也按服务器时间判断。</li>
                                        <li>学生页面说明精简：测验未开始、提交次数用完改为一行状态，开始页去掉限时说明框（已在“限时”中显示），提交前未答题提示改为一句话；众筹详情去掉三个状态说明框，说明放到状态标签的悬停提示里；Python 活动去掉“作业已锁定”说明框（放到“老师已评分”标签的悬停提示里），教师评语改为普通卡片。</li>
                                        <li>学生首页重新设计：当前课程改为一行，显示课程、单元和当前课时，右侧“全部课时”和“继续学习”。“提交记录”顶部显示近 7 天提交次数、测验平均正确率和已评分项数，可按类型（作业、测验、Python 等）筛选；记录按天分组（今天、昨天、12月7日 周一），每条显示类型图标、名称、类型 · 课时 · 时间和右侧的结果：测验显示正确率圆环（80% 以上绿色、60% 以上橙色、以下红色）并注明答对几题，其他活动显示分数，未评分显示“已提交”；老师设置提交后不显示分数的测验不显示分数和正确率（原来首页会显示）。评语只显示一行、鼠标移上去看全文，整行点击进入活动或查看作业详情，默认显示 8 条，可“显示全部”。“打字练习”显示练习次数、总时长、平均速度和最快速度（鼠标移上去看准确率），最近 20 次的速度折线和目标线，以及最近 5 次的速度、准确率和是否达标（未达标的数值为橙色），去掉原来横向滚动的记录卡片和最佳记录卡片。两栏占满页面宽度、高度随内容，窄屏时上下排列；各区块加载失败时显示“重试”，不再连续弹出错误提示。左侧菜单分为“学习”“工具”“其他”三组；修复点“HTML 编辑器”“邮件”时页面报错警告的问题。颜色按用途分工：面板、统计块用中性浅灰，主色（玻璃皮肤绿色）只用于按钮、链接和选中状态；活动类型图标按学生在做什么分 4 种柔和颜色（作业靛蓝、测验和填空玫红、Python 和 HTML 琥珀、流程图和表格青），色弱学生也能区分；当前课程图标为青绿渐变；打字速度折线改用青色。按设计规范为白色面板加浅描边，不叠阴影。</li>
                                        <li>作业得分详情窗口重新设计（课时页和学生首页共用，学生首页原来的窗口去掉）：从首页打开时顶部显示活动名称和“课程 · 课时”；多次提交标出“第几次”和提交时间；提交的文件显示为可点击下载的文件块（文件名、大小）；分数大字显示在右侧，AI 给的分数注明“AI 评分”；Python 代码带文件名标题栏；评语放在浅色框里，区分“老师评语”和“AI 评语”，改进建议为编号列表。颜色随界面皮肤。</li>
                                        <li>座位跟着学生用的电脑走：学生用机房外或没有登记的电脑登录（包括老师同意换电脑后），而原座位已登记了另一台电脑时，清空学生的座位，学生显示在座位图旁未分配座位的学生里，不再留在原座位上；回到原来的电脑登录后回到原座位。原座位还没登记电脑时座位不变。没有座位的学生在没有登记的电脑上登录时进选座页，这台电脑登记在别的机房、或没有可选的座位（都已登记了其他电脑或有同班同学）时不进选座页；选座页上已登记了其他电脑的座位显示为不可选。</li>
                                        <li>管理员“系统设置”新增“网站信息”：可修改网站名称（登录页、学生顶栏和浏览器标签页显示）、学校名称（登录页底部显示），上传网站图标（浏览器标签页和登录页显示，不超过 256 KB），清空或“恢复默认”即恢复原来的名称和图标。新增“系统时间”：显示服务器时间和时区，与本机时间、网络时间（阿里云、腾讯等时间服务器）对比相差多少；服务器时钟不准又不方便改时，可“按网络时间校对”或“按本机时间校对”，之后截止时间、提交时间、定时任务等都按校对后的时间计算，可随时“取消校对”。</li>
                                        <li>液态玻璃皮肤下登录页的“查看座位图”按钮改为浅灰底加细边框，与输入框一致，不再和白色卡片融在一起；座位图上方的“讲台”改为绿色（原来仍是紫色）。</li>
                                        <li>修复几处班级选择里仍出现已归档的班级：管理员控制台的班级列表、学生管理的年级和班级筛选、新建和编辑学生时的班级选择、教师管理的“负责班级”、批量分配教师（分配时也不会再取消已归档班级的教师），打字成绩的班级筛选，邮件群发的班级选择。已归档的班级只在“归档管理”中显示；编辑原属已归档班级的学生时仍显示其原班级。邮件群发的班级名称改为“某级某班”（教学班显示名称）。</li>
                                        <li>修复共享课程的作业批阅能看到其他老师班级学生的提交：作业、流程图、电子表格、填空、Python、网页和测验的提交列表，测验答题记录导出，以及待批改数量，现在都只包括自己任教班级（含共同执教的教学班）的学生；创建或协作维护课程的老师也一样。管理员仍可看到全部。</li>
                                        <li>学习统计页面整合：去掉“班级平日成绩 / 班级学习统计”切换，班级页改为一张学生成绩表（排名、平日成绩和等级、各类活动得分与项数、打字速度），上方显示班级平均、合格人数、打字平均速度和等级分布，导出的 CSV 也包含各类得分和打字数据；点学生进入详情，平日成绩与学生“我的成绩”是同一页面，下方新增“学习表现”（打字速度、准确率、达标次数，测验和作业提交次数）。学习表现改为按所选学期统计（原来统计全部时间）。去掉原来的班级概览饼图、各项排行榜和学生学习统计页，以及几个打不开的独立统计页面地址。</li>
                                        <li>修复学生从游戏中心点“前往商店兑换”后进入没有顶栏和菜单的积分商店、不方便返回的问题，现在在学生页面内切换到积分商店。</li>
                                        <li>新增“AI 用量”：记录每次调用大模型的 token（AI 助手和追问建议、AI 工具、AI 评阅、解析题目、AI 备课），优先用服务商返回的用量，不返回时按字数估算。教师端“教学 → AI 用量”按学生显示所选时间内各功能的调用次数和 token、失败次数和最近使用时间，可按班级筛选、排序、导出 CSV，点学生看每次调用的明细；管理员在“运维 → AI 用量”看全校（含教师）。AI 工具列表的使用次数旁可看到 token 总数。AI 模型设置新增“附加参数”（JSON，可选），随每次请求发送，例如 DeepSeek 等推理模型填 {'{"thinking":{"type":"disabled"}}'} 关闭思考，回答更快，也不会因思考占满输出长度而没有回答。修复知识库服务不可用时，AI 备课改用系统模型却只能输出约 600 token、教案被截断的问题。</li>
                                        <li>新增“AI 工具”：教师可把单文件 HTML 网页（如网页美化工坊）上传为 AI 工具，发布给任教的班级，学生在“工具 → AI 工具”中使用（老师发布后才显示这一项）。网页调用大模型由平台代为请求，使用管理员配置的模型，网页里不再需要 API Key：新网页用 IntellaAI.chat()，已有的 OpenAI 兼容写法（fetch 到 …/chat/completions，含流式输出）不用改代码。网页在隔离的框架中运行，读不到学生的登录信息。可设置每人每天次数和单次最多输出，服务器检查班级是否开启 AI 和发布范围，列表显示今天和累计调用次数、使用人数；上传的网页里有 API Key 时提醒删除。接入标准见平台手册“AI & 智能特性”和 docs/AI_TOOL_STANDARD.md。</li>
                                        <li>AI 助手改进：管理员“AI 模型设置”新增“测试”，用表单中的值发一个很短的请求，显示是否可用和耗时，失败时显示原因（额度用完或欠费、服务商限流、API Key 无效、模型名称或地址不对、连不上），鼠标移上去看服务商返回的原文；保存后立即生效（原来最多要等 60 秒），去掉原来的说明框；Base URL 末尾多了“/”或填成完整接口地址（以 /chat/completions 结尾）时自动修正，不再返回 404。学生提问失败时在对话框里显示原因并把问题放回输入框，不再只提示“连接中断”。服务商偶尔限流时自动重试一次。服务器检查班级是否开启 AI 助手（原来只在学生页面检查）；每个学生同时只能问一个问题、每分钟最多 6 个，避免个别学生用光服务商的限额。继续对话时按学生当前所在的课时和活动回答（原来沿用第一次提问时的活动）。修复网络分片导致回答偶尔缺字的问题；回答长度上限放宽，不再在约 350 字时被截断。去掉不再使用的课程问答接口。</li>
                                        <li>学生页面去掉 emoji（Win7 上显示不正常）：测验结果的对错标记改为图标，流程图编辑器的操作提示改为“节点工具”旁的问号悬停提示，Python 错误提示和语法参考、网络实验室里的 emoji 全部去掉。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.14.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>机房改为全校共用：所有老师看到同一份机房列表，都可以新建和修改；机房名称全校不能重复，原来不同老师建的同名机房自动改名为“名称（老师姓名）”。还有班级在用的机房不能删除。全校只有一个机房时，没选机房的班级也使用它；有多个机房时，各班在上课页座位图下方选择自己的机房。</li>
                                        <li>机房可以登记每个座位上电脑的 IP（“座位与电脑”），座位网格与上课页座位图方向一致（讲台在下方，A 列在最右边）。三种登记方式：导入 IP 表（从 Excel 复制 IP 和座位号两列粘贴）；在机房列表点“登记电脑”开启登记码，到每台学生电脑上打开登记页确认；或在座位上直接填写。这三种方式登记的都直接为已确认。</li>
                                        <li>电脑登记页（/room-register，不需要登录，凭 6 位登记码，2 小时内有效）：显示本机 IP、已有记录，以及各班绑定这台电脑的学生和他们的座位（如“2024级3班 张三（D2）”），默认选中人数最多的座位，座位不一致时提示核对；点正确的座位后确认。不显示其他电脑的 IP，登记码错误次数过多时暂停 10 分钟。</li>
                                        <li>老师一人在教师机上确认：用教室管理软件把登记页地址推送到所有学生电脑后，打开登记页的电脑出现在“登记电脑”窗口的“待确认的电脑”列表里（标“在线”），列表还包括有学生绑定、还没确认的电脑。每台显示当前记录和按学生座位推断的座位（如“D2 5/6”），核对后可改座位、逐台确认；推断可靠（至少 2 名学生、70% 以上坐同一座位、没有冲突）的电脑可以“全部按推断确认”。推断不可靠的原因和学生名单在鼠标移上去时显示。推断只作参考，不会自动确认。学生电脑上的登记页每 15 秒刷新，老师在教师机上确认后随之显示已确认。</li>
                                        <li>没有登记的电脑：学生第一次登录选座位时记下所用电脑，状态为“待确认”，座位下方注明哪个班的谁；老师确认后才生效。学生不能选已确认为另一台电脑的座位。</li>
                                        <li>座位跟着绑定的电脑走：学生绑定的电脑（换电脑要老师同意）是唯一依据，电脑确认后，学生的座位就是这台电脑的座位。保存“座位与电脑”或登记页确认后，按各班学生最后绑定的电脑更新座位图（不清空座位，同一台电脑以最近登录的学生为准）；学生每次登录、老师同意换电脑后，也安排到所用电脑的座位，座位上原来的同班同学座位被清空。审批列表会提前显示“座位 → 某座位”。</li>
                                        <li>老师在上课页座位图上把学生调到别的座位，绑定也改为那个座位的电脑：学生到新座位直接登录，回原来的电脑需要老师同意。还没有登录记录的学生，以老师安排的座位为准。</li>
                                        <li>上课页“提前开放游戏”下面新增“学生登录后选座位”开关（默认开启）：关闭后，还没有座位的学生登录时不进入选座页，适合座位不够、多批学生轮流使用的选拔等场合；这个开关只有老师能设置。</li>
                                        <li>电脑没有登记、或班级没有选机房时，登录和座位的处理与原来完全一样。登录页“按这台电脑自动选择正在上课的班级”随电脑登记开始起作用。</li>
                                        <li>电脑登记页使用开启登记的老师的界面皮肤。电脑登记页和“座位与电脑”“登记电脑”“导入 IP 表”窗口不再显示说明文字和提示框，说明改为鼠标移到标题、按钮或标签上时显示，提示语改为简短说法。</li>
                                    </ul>
                                </Timeline.Item>
                                <Timeline.Item color="green">
                                    <strong>v1.13.0 (2026-12-08)</strong>
                                    <ul>
                                        <li>新增“液态玻璃”界面皮肤，每位教师自己设置：点顶栏的“界面皮肤”，在“默认”和“液态玻璃”之间选择，选择后立即保存并切换。学生使用本次登录所在班级负责教师的皮肤（行政班按该班教师，社团课等教学班按负责教师，共同执教的教师不影响）；登录页选好班级后立即换成该班的皮肤，老师改了皮肤后学生下次登录或刷新页面后生效。默认皮肤外观不变。折射效果需要 Chrome 或 Edge，其它浏览器只有普通的模糊效果；较旧的电脑上可能变慢，可随时切回默认。</li>
                                        <li>按 Apple 的 Liquid Glass 设计规范：浅色彩色背景；玻璃只用于顶栏、侧栏菜单、吸顶工具栏和少量按钮，教师顶栏的“信息科技”、页面标题、账号和登录页“欢迎回来”是有折射效果的玻璃按钮；卡片、表格、表单、登录卡片、座位图、弹窗都是不透明白色面板，文字清楚，旧电脑上也流畅。浏览器不支持模糊或系统开启“降低透明度”时，玻璃面板变为接近不透明的白色。</li>
                                        <li>覆盖全部页面：教师工作台、管理员控制台、登录页、选座页、学生顶栏、学生首页、课程详情、学生课时页、课时编辑页、网页编辑器和作品页、电脑登记页有专门的样式；课程管理、积分商店、统计、电子表格、考试成绩导出、系统日志等页面放在彩色背景上的白色面板里；邮箱、消息、聊天记录审核和电子表格编辑页保留原布局，只换背景。</li>
                                        <li>颜色统一为绿色：按钮、链接、选中项为绿色；测验、打字练习、填空、AI 助手、积分商店、作业评阅、测验管理、题库、AI 备课、网页编辑器、聊天消息、富文本和 Markdown 编辑器等处原来的蓝色、紫色换成绿色和青色，浅蓝色块换成浅绿灰，提示和警告用柔和的浅色底。学生测验（课时页里的测验和“测验练习”的自由练习、错题本、练习记录、未完成测验）的卡片为白色加浅绿描边，题号、答题卡、灰色和浅蓝色块统一为绿色系。流程图里表示含义的颜色（节点类型）不变，只换选中的颜色。</li>
                                        <li>所有弹窗和抽屉为不透明白色面板，遮罩只压暗、不模糊。选座页选中的座位为绿色、已占用为浅橙色；电脑登记页和“座位与电脑”中已确认为浅绿、待确认为浅暖黄。</li>
                                        <li>学生页面去掉 emoji 符号（Win7 上显示不正常）：登录页座位确认弹窗、学生退出登录时的教师验证弹窗。</li>
                                        <li>上课页“课程”选择框约 420 像素宽（窗口窄时自动缩小），课时名完整显示，课程和单元名过长时灰色省略，鼠标移上去显示完整路径。</li>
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
