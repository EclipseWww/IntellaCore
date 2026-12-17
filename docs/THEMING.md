# 界面皮肤与配色（主题系统）

本文说明皮肤系统的结构，以及怎样加配色、加新外观。各外观自己的设计规范另写（液态玻璃见 [LIQUID_GLASS_GUIDELINES.md](LIQUID_GLASS_GUIDELINES.md)）。

## 一、概念

| 概念 | 是什么 | 在哪里 |
| --- | --- | --- |
| 外观（皮肤） | 结构和材质：背景、玻璃还是实色、圆角、布局能力 | `frontend/src/theme/skins/*.js`，样式写在 `[data-skin="<名字>"]` 下 |
| 配色 | 一个主色（可加辅助色）算出的整套颜色变量 `--c-*`，**对所有外观都生效** | `frontend/src/theme/palette.js` |
| 能力（features） | 外观提供的布局能力，组件按能力分支 | 每个外观文件的 `features` |
| 外观的 antd 主题 | 圆角、控件高度、描边粗细、按钮阴影等，很多外观差异不用写 CSS；叠加顺序：页面主题 → 配色 → 外观 | 每个外观文件的 `antd(palette)` |

现有外观：

| 外观 | 自带配色 | 特点 | 样式 |
| --- | --- | --- | --- |
| Liquid Glass | 青竹 | 彩色背景、玻璃导航、白色内容面板 | `theme/liquidGlass.css`、`pages/teacher/LiquidGlassSkin.css`，规范见 LIQUID_GLASS_GUIDELINES.md |
| 极简 | 无（页面原色） | 原来的白色外观 | 无 |
| Material | M3 基准紫 | 按主色生成的色调分层（外层 `--md-container`、内容区 `--md-surface`、白色浮起卡片）、28px 大圆角、胶囊导航指示、色调按钮 | `theme/skins/material.css` |
| Fluent | Windows 蓝 | 按配色生成的 Bloom 背景（`--fl-bloom`）、导航放在背景上、内容是左上角圆角的半透明白色层、输入框底边、选中项左侧主色竖条，不用毛玻璃 | `theme/skins/fluent.css` |
| 黏土 | 紫 + 珊瑚橙 | 按配色生成的粉彩背景（`--clay-bg`），面板和按钮大圆角、外侧柔和投影加内侧高光（`--clay-puff`），输入框凹进去（`--clay-press`），导航选中和主按钮是主色到辅助色的渐变胶囊 | `theme/skins/clay.css` |
| 像素 | 草绿 + 泥土棕（固定，不能换配色） | 原创方块风格：棋盘格背景、顶栏下沿辅助色边、全部直角、3px 描边、硬投影、按钮按下下沉 | `theme/skins/pixel.css` |
| 水墨 | 黛色 + 朱砂（固定，不能换配色） | 宣纸底、页面底部淡墨远山（SVG）、细墨线面板、导航选中左侧朱砂小方印、标题宋体、引用楷体、三线表 | `theme/skins/ink.css` |

像素外观不使用任何具体游戏的名字、贴图、字体或标志。

- 每个人（教师、学生、管理员）在顶栏自己选外观和配色，存在自己的账号上：`User.uiSkin` 是外观，`User.uiPalette` 是配色（预设名、自定义主色 `#rrggbb`，或 `default`）。外观和配色互相独立：换外观配色不变，换配色所有外观都跟着变
- `default`（“默认”）表示用外观自带的配色（外观的 `defaultPalette`：液态玻璃是青竹，极简没有，页面显示各自的原色）。和外观自带配色相同的预设不在选择框里重复列出
- **积分**：学生换到没买过的配色花 200 积分（`backend/src/config/uiSkins.js` 的 `PALETTE_PRICE`），买过的记在 `User.uiOwnedPalettes`，以后换回来免费；“默认”、切换外观免费；教师、管理员免费。学生在“界面外观”页（`pages/student/AppearanceSettings.jsx`，从左侧菜单进；学生顶栏没有皮肤按钮）选，右边有常用控件和课时内容的预览；点没买过的配色先整页预览，底部确认栏点“200 积分”才扣分保存，取消或离开页面恢复原样。教师、管理员用顶栏的弹出框（`SkinPicker`）。两处的选择和扣分逻辑都在 `components/shared/useSkinChooser.js`。扣分在后端完成（先记为已买再扣分，余额不够就撤销），积分流水类型 `ui_palette`，累计花掉的积分（配色和自定义皮肤一起）记在 `User.uiSkinSpent`
- **统计**：教师工作台“积分与游戏 → 界面皮肤统计”（`components/Stats/SkinStats.jsx`，接口 `GET /settings/ui-skin/stats?classId=`，`backend/src/services/uiSkinStats.js`）：在读行政班学生正在用的外观、配色，买过配色的人数、次数和花掉的积分，各班对比。自定义颜色合并为“自定义颜色”，固定配色的外观按“默认”算
- **自己设计的皮肤**（外观值 `custom`）：学生花 1000 积分解锁一次（`backend/src/config/customSkin.js` 的 `CUSTOM_SKIN_PRICE`，`User.uiCustomUnlocked`，积分流水类型 `ui_custom_skin`），以后随便改；教师、管理员免费。见下面“六、自己设计的皮肤”
- `theme/skin.js` 把当前外观写到 `<html data-skin>`，把配色变量和外观专用变量（如 `--lg-wallpaper`）写到 `<html>` 的 style 上，并让 antd 主题的主色跟着配色走
- 这台电脑上次的外观和配色缓存在 localStorage（`uiSkin`、`uiSkinPalette`、`uiSkinCustom`、`uiSkinBoot`），登录页和启动画面（`public/index.html`）先用它

## 二、配色变量（`--c-*`）

由 `buildPalette({ primary, secondary })` 算出。主色太浅会自动调暗（白底对比度 ≥ 3.6），辅助色不给时按主色色相转 35° 生成。

**品牌色**（所有外观都用）

| 变量 | 用途 |
| --- | --- |
| `--c-primary` | 主按钮、链接、选中、焦点 |
| `--c-primary-hover` / `--c-primary-active` | 悬停、按下 |
| `--c-primary-light` | 较浅的主色（次要图标、进度） |
| `--c-primary-bg` / `--c-primary-bg-2` | 主色浅底（选中行、提示框）/ 更浅 |
| `--c-primary-border` | 主色浅描边 |
| `--c-primary-text` | 浅底上的深主色文字 |
| `--c-primary-rgb` / `--c-primary-active-rgb` | 半透明：`rgba(var(--c-primary-rgb), .12)` |
| `--c-secondary` 及 `-light` `-bg` `-border` `-rgb` | 辅助色：渐变的另一端、图表折线、原来的紫色 |

**中性色**（外观的 `tintNeutrals: true` 时才设置，带一点主色色相；否则页面保持纯灰）

| 变量 | 用途 |
| --- | --- |
| `--c-ink` / `--c-ink-rgb` | 正文、标题墨色；弹窗遮罩 |
| `--c-ink-2` | 次一级文字（菜单项、按钮文字） |
| `--c-muted` / `--c-muted-2` | 说明文字 / 更淡的说明 |
| `--c-shade-rgb` | 阴影：`0 8px 28px rgba(var(--c-shade-rgb), .12)` |
| `--c-fill` / `--c-fill-2` / `--c-fill-3` | 浅灰底（统计块、输入框）/ 稍深 / 进度条槽、禁用 |
| `--c-card-border` / `--c-border` | 卡片描边 / 输入框、格子描边 |

**网站图标**：由 `theme/brandMark.js` 按配色生成，组件用 `<BrandMark />`，浏览器标签页图标也用它；管理员上传了自定义图标时用上传的。

**不随配色变化的颜色**：警告、错误等状态色（暖黄、浅红）、活动类型的分类色、课表里区分班级的颜色、网络实验和流程图里有含义的颜色、PDF 导出。这些可以写死。

## 三、写样式的规则

- 学生顶栏是吸顶的（sticky）。外观想让顶栏“放在背景上”时，不要用 transparent，要用和整页一样的背景并 `background-attachment: fixed`，否则往下滚时内容会透出来、和标题叠在一起

0. 整页背景用 `var(--page-bg, 原色)`：每个外观都定义了它（液态玻璃是彩色背景，Material 是色调表面，Fluent 是 Bloom 背景，像素是棋盘格）。新外观也要定义

1. **颜色只用变量**。所有外观都要生效的页面样式写成带原色兜底的形式：`color: var(--c-primary, #1677ff)`、`rgba(var(--c-primary-rgb, 22, 119, 255), .2)`。没有配色时（极简皮肤选“默认”）显示原色，选了配色就跟着变
2. 只在某个外观下的样式（`[data-skin="liquid-glass"] ...`）里可以直接写 `var(--c-primary)`，不用兜底，因为这个外观一定有配色
3. 行内样式同理：`style={{ color: 'var(--c-primary, #1677ff)' }}`。**不能用在** SVG 的 `fill`/`stroke`/`stopColor` 属性、图表配置、拼接透明度的写法（`` `${color}20` ``）里，这些在 JS 里取色：
   ```js
   const s = useSkinState();
   const color = skinColor(s, '--c-secondary', '#1677ff');
   ```
- 课时内容（Markdown）的标题、引用、表格、代码块有类名 `md-h1/md-h2/md-h3`、`md-quote`、`md-table`（外层 `md-table-wrap`）、`md-th/md-td`、`md-code-block`，视频按钮是 `md-video-link`，默认样式在 `MarkdownRenderer.css`，外观可以在自己的 CSS 里改
4. 组件按能力分支，不判断皮肤名：
   ```js
   const { floatingLayout } = useSkinFeatures();
   ```
5. 页面自己的 antd 主题要跟着配色走：`<ConfigProvider theme={useAntdTheme(teacherTheme)}>`

## 四、加一个预设配色

在 `palette.js` 的 `PALETTES` 加一项 `{ value, label, primary, secondary }`，所有外观自动都能用。`value` 一旦上线就不要改（存在用户账号上，学生买过的也按它记）；删掉的预设按“默认”显示。后端不用改。

## 五、加一个新外观

1. 新建 `frontend/src/theme/skins/<名字>.js`，照 `liquidGlass.js` 写：
   ```js
   export default {
     value: 'paper',             // 存在账号上，上线后不要改
     label: '纸本',
     features: { floatingLayout: false, glassHeader: false, pageFrame: true },
     defaultPalette: { primary: '#8a5a2b', secondary: '#b98b4e' }, // 自带配色，用户选“默认”时用；null 表示页面原色
     antd: palette => ({ token: { borderRadius: 2 }, components: { Button: { primaryShadow: 'none' } } }), // 可选
     fixedPalette: false,         // 可选：true 时只用自带配色，选择框不显示配色（像素、水墨）；后端 FIXED_PALETTE_SKINS 也要加上
     tintNeutrals: true,         // 中性色带主色色相
     vars: palette => ({ '--paper-bg': '...' }), // 外观专用变量，可选
   };
   ```
2. 加到 `skins/index.js` 的 `SKINS`；后端 `backend/src/config/uiSkins.js` 的 `SKINS` 加上 `value`（固定配色的还要加到 `FIXED_PALETTE_SKINS`，后端据此拒绝在这个外观下换配色）
3. 样式写在 `theme/skins/<名字>.css`，所有规则都以 `[data-skin="<名字>"]` 开头，在 `skins/index.js` 引入。只写结构和材质，颜色全用 `--c-*`。可以照 `material.css` 的分段写：整页底色 → 教师工作台（`.teacher-header` `.teacher-sider` `.teacher-page-surface`）→ 学生顶栏（`.student-header*`，原来是行内样式，要加 `!important`）→ 学生首页、课程详情 → 课时页（`.lesson-sider` `.lesson-content`）→ 登录页（`.login-page` `.login-card` `.login-submit`）→ 其它系统页面
4. 皮肤选择框、“界面外观”页和统计页的预览图：`components/shared/SkinPicker.css` 加 `.skin-swatch-<名字>`（64×42，外观页放大显示）
5. 需要启动画面也换样子时，在 `public/index.html` 加 `html[data-skin="<名字>"]` 的规则（可用 `--boot-wallpaper`、`--boot-primary`、`--boot-primary-bg`、`--boot-ink`）
6. 写这个外观的设计规范文档，说明分层、材质和例外
7. `npm test -- src/theme` 会检查每个外观的配置是否完整；改完后各外观、至少两种配色都截图看一遍（登录页、教师上课页、学生首页、学生课时页）

现有能力：

| 能力 | 作用 | 用到的地方 |
| --- | --- | --- |
| `floatingLayout` | 教师工作台、管理员控制台的侧栏和内容浮在背景上（`.lg-skin`） | TeacherDashboard、AdminDashboard |
| `glassHeader` | 教师顶栏、登录页用折射药丸 | TeacherHeader、Login |
| `pageFrame` | `SkinFrame` 给没有专门样式的页面铺背景、内容放进大卡片 | SkinFrame |

新外观想要类似效果但材质不同时，优先新增一个能力，而不是复用带玻璃样式的能力。

## 六、自己设计的皮肤

- **参数规格** `customSkinSpec.json`：前端 `frontend/src/theme/customSkinSpec.json` 和后端 `backend/src/config/customSkinSpec.json` 是同一份（前端测试会比对）。每个参数有 `key`（保存的名字）、`css`（代码模式里的变量名）、分组、类型（color / number / enum）、默认值、范围或选项。现有 7 组 32 个参数：颜色、背景（6 种样式）、面板（圆角、边框、6 种阴影、浮起还是贴边）、按钮和控件（圆角、形状、样式、按下效果、疏密）、顶栏和导航、文字（字体、大小、粗细、字距）、课时内容（小标题装饰、表格、引用）
- **只保存参数，不执行学生的 CSS**：后端 `normalizeCustomParams` 按规格检查（颜色必须 `#rrggbb`、数字限制在范围内、关键字必须在选项里），存在 `User.uiCustomSkin`。前端 `theme/customSkin.js` 的 `buildCustomSkin(params)` 把参数算成外观定义（`fixedPalette`，主色、辅助色来自参数）和 `--cs-*` 变量；结构在 `theme/skins/custom.css`，那里只用变量
- **编辑器** `components/shared/CustomSkinEditor.jsx`：模板（清爽、樱花、笔记本、科技蓝、方块、森林）、“调参数”（取色器、滑块、分段按钮）、“写代码”（`SkinCodeEditor`，CodeMirror：高亮、`--` 和冒号后自动提示、写错的行画波浪线）、“代码教程”（写法、颜色、单位、关键字、注释、常见错误、可以一键试的例子、由规格生成的变量表）。整页实时预览（`previewCustomSkin`），取消恢复原样。是否打开和草稿放在组件外的 `customSkinSession.js`：预览时外观的布局能力会变（如从液态玻璃换成自己的皮肤），编辑器所在组件会重新挂载，草稿不能放在组件 state 里；真正离开页面时才结束设计、恢复原皮肤。学生在“界面外观”页最后一张卡片打开（代替左栏，右边照常预览），教师在顶栏弹出框“设计我的皮肤”打开左侧面板
- **代码模式** `theme/customSkinCode.js`：`serializeSkinCode` 把参数写成 `:root { --primary: #5b6cf0; … }`，`parseSkinCode` 反过来解析，错误带行号和中文提示（拼错的变量名、选项会猜正确写法；少分号只提醒，值照样生效）。它只是参数的另一种写法，不会插进页面
- **加一个参数**：两份 `customSkinSpec.json` 都加 → `customVars` 算出变量 → `custom.css` 用变量。上线后不要改已有参数的 `key` 和选项值（已保存的皮肤会回到默认值）

## 七、还没做完的

页面里仍有不少写死的颜色（尤其是行内样式），它们在任何配色下都不变。改到这些页面时顺手换成 `var(--c-*, 原色)`。
