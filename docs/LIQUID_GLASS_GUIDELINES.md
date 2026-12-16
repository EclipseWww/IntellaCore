# 液态玻璃皮肤设计规范

本文是“液态玻璃”界面皮肤（`<html data-skin="liquid-glass">`）的设计和实现规范。以后所有涉及这个皮肤的修改都按这里的原则做；有新的经验或例外，先更新本文。

参考：Apple 的 [Materials](https://developer.apple.com/design/human-interface-guidelines/materials)、
[Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass)、
[Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/liquid-glass)、
[WWDC25 Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/)。

## 一、核心原则：分层

页面从下到上分三层，每层的材质不同：

| 层 | 是什么 | 材质 |
| --- | --- | --- |
| 背景层 | 整页的彩色背景 `--lg-wallpaper` | 浅色底加几团很淡的颜色，只在面板之间的缝隙里露出来 |
| 内容层 | 学生和老师要阅读、填写、操作的东西：页面主体、卡片、表格、表单、登录卡片、座位图、弹窗 | **不透明或接近不透明的白色面板，不加模糊** |
| 控件层 | 漂浮在内容上方的导航和控件：顶栏、侧栏菜单、吸顶工具栏、少量药丸按钮 | **玻璃**：半透明 + `backdrop-filter` 模糊，或 liquid-glass-react 折射 |

Apple 的原话是：Liquid Glass 是给导航和控件用的独立功能层，漂浮在内容之上；**不要在内容层使用 Liquid Glass**，内容层用标准材质。

## 二、玻璃用在哪里

可以用玻璃（`backdrop-filter`）：

- 顶栏：教师工作台顶栏下沿的渐隐模糊带、学生顶栏、网页编辑器/作品页顶栏
- 侧栏导航：教师工作台侧栏、学生首页侧栏、学生课时页活动列表、课时编辑页活动列表
- 吸顶工具栏：课时编辑页的活动标题栏（内容滚到它下面）
- 折射药丸（liquid-glass-react）：教师顶栏的品牌、页面标题、账号，登录页“欢迎回来”。**全站同时可见的折射元素不超过 4 个**

不要用玻璃：

- 内容卡片、表格、表单、阅读区、代码区
- 登录卡片（是表单，属于内容）
- 弹窗和抽屉的面板（遮罩只压暗，不模糊）
- 装饰性元素（Logo 底板、背景光斑）
- 大面积区域：面积大、里面还会滚动的容器一律不加模糊

## 三、不要玻璃叠玻璃

- 玻璃面板里面的东西（菜单项、选中项、小标签）用实色或半透明白，**不再加 `backdrop-filter`**
- 内容面板里的卡片用**不透明白色**加浅边框，不用半透明白（半透明白叠在半透明面板上就是玻璃叠玻璃，边界会糊）
- 弹窗在任何面板上方都是不透明的

## 四、可读性

- 内容层面板不透明度不低于 0.92（`--lg-surface`）；面板里的卡片用 `#fff`
- 玻璃上的文字用深色 `--lg-ink`，次要文字 `--lg-muted`；玻璃底色不低于 0.5 白
- 折射药丸上铺一层白（`.lg-pill .glass::after`），保证文字在任何背景上都清楚
- 背景只用浅色和低饱和的光斑；登录页背景尤其要安静
- 弹窗遮罩 `rgba(24, 48, 38, .32)`，只压暗，不模糊

## 五、颜色

- 主色只有一个：`--lg-accent`（= `--c-primary`），渐变搭配 `--lg-accent-2`（= `--c-secondary`）。颜色来自用户选的配色（默认“青竹”：绿 `#2f7a62`、青 `#3b8ea5`），不要写死；antd 的主色由 `theme/skin.js` 按配色统一设置。配色变量见 [THEMING.md](THEMING.md)。下文写的“绿色”都指当前配色的主色
- 颜色按用途分工，每种颜色只做一件事，避免整页都是绿色：

  | 用途 | 颜色 | 用在哪里 |
  | --- | --- | --- |
  | 底和面板 | 中性浅灰：面板描边 `#ebebe8`、分隔线 `#f1f1ee`、统计块和分组标题底 `#f7f7f5` | 面板、描边、统计块，不带绿色调 |
  | 操作 | 主色绿（默认皮肤为蓝） | 主按钮、链接、选中的菜单和筛选标签、焦点 |
  | 区分类型 | 4 个颜色家族，只用于活动类型图标（12% 浅底 + 同色图标） | 文档作业靛蓝 `#5563d6`；答题（测验、填空）玫红 `#d24f80`；编程（Python、HTML）琥珀 `#c4832a`；图表（流程图、表格）青 `#0f9cc8`；其他类型中性灰 |
  | 表示好坏 | 绿 / 橙 / 红，柔和 | 正确率（80% 以上绿、60% 以上橙、以下红）、达标与否，必须同时有文字或数字 |
  | 数据 | 辅助色青 `--lg-accent-2` | 单条折线等图表，不和按钮抢主色 |
  | 数字和文字 | `--lg-ink` / `--lg-muted` | 分数、统计数字不上色（好坏分档除外） |

  类型颜色家族已用配色校验脚本检查：4 色两两可区分（含色弱，ΔE ≥ 11）、白底对比度 ≥ 3:1，且与主色绿可区分。不要再给单个类型加新颜色；新类型归入已有家族，或用中性灰。类型图标总是配文字标签，颜色不是唯一区分方式。
- 每屏只留一处“亮点”：当前课程图标用 `--lg-accent-2 → --lg-accent` 渐变方块配白色图标，其他地方不再用渐变
- 页面里写死的蓝色、紫色（`#1890ff`、`#4158D0 → #C850C0` 渐变等）改成配色变量：蓝色用 `var(--c-primary, 原色)`，紫色用 `var(--c-secondary, 原色)`，原来蓝紫并列区分的地方换完仍能分清
- 图表（recharts 的 `fill`/`stroke`）、SVG 属性、网络实验和流程图里表示含义的颜色（节点类型、数据包）不换，只换选中和控件的颜色
- 提示色（警告、错误）用柔和的浅色底：浅暖黄 `#faf6ec`、浅红 `#fbf3f1`，不用刺眼的纯黄、纯红底
- 灰色色块（`#f5f5f5`）和浅蓝色块（`#f0f7ff`）用 `var(--c-fill-2, #f5f5f5)`、`var(--c-primary-bg-2, #f0f7ff)`，玻璃皮肤下自动换成带主色色相的浅灰

## 六、性能和兼容

- 学生机是 Win7 + 旧电脑：模糊越少越好。同屏 `backdrop-filter` 元素控制在 4 个以内，模糊半径不超过 18px（工具栏可 14px）
- `backdrop-filter` 会让元素里 `position: fixed` 的子元素改为相对它定位：只加在没有 fixed 子元素的层上，或把模糊放到单独的背景层（见 `.lg-sider-backdrop`、`.lg-header::before`）
- Chrome 下负 `z-index` 的伪元素上 `backdrop-filter` 不生效，模糊层用 `z-index: 0`，内容抬到 `z-index: 1`
- 不支持 `backdrop-filter` 的浏览器（旧内核、兼容模式）和系统开启“降低透明度”（`prefers-reduced-transparency`）时，玻璃面板退回到接近不透明的白色
- liquid-glass-react 固定 1.1.1，Chrome 下发灰的修正见 `LiquidGlassPill.jsx`

## 七、实现约定

- 皮肤系统的结构（外观、配色、能力）见 [THEMING.md](THEMING.md)。液态玻璃的定义在 `frontend/src/theme/skins/liquidGlass.js`。每个人在顶栏自己选择外观和配色，存在自己的账号上，不跟随班级；没选过的、登录页和电脑登记页用默认皮肤（液态玻璃、青竹配色）。学生的选择按钮只放在学生顶栏（首页、课程页），课时页不放
- CSS 只按 `<html data-skin>` 写；组件里用 `useSkinFeatures()` 的能力（`floatingLayout`、`glassHeader`、`pageFrame`）判断，不直接比较皮肤名
- 教师工作台、管理员控制台的内容卡片和侧栏顶端紧贴顶栏下沿（64px）：顶栏药丸下方已有 12px 留白，再加外边距会比左右边距显得宽。顶栏下沿的模糊层（`.lg-header::before`）在页面顶部时只到顶栏下沿，往下滚动后才延伸 24px（`.lg-header-scrolled`），既不盖住卡片上边缘，滚动时也不会一刀切开
- 系统页面也按分层做：启动画面（`public/index.html`，脚本加载前按这台电脑上次的皮肤显示，背景要和 `--lg-wallpaper` 保持一致）、页面加载中（`DeferredLoading`）、页面找不到或加载失败（`PageUnavailable`）、首次设置（`Setup`）都是彩色背景上一张不透明白卡片。整站彩色背景铺在 `<html>` 上，最外层 Layout 透明，懒加载的空白时间也不闪成灰白
- 全局浮层（提示消息、通知、气泡卡片、下拉菜单、选择框和日期的下拉面板）按内容层处理：不透明白色、不加模糊，圆角 14px，描边和阴影与弹窗一致；文字提示用墨色 `#20322b` 底。`message`、`Modal.confirm` 等静态方法通过 App.jsx 里的 `ConfigProvider.config({ holderRender })` 跟随皮肤的主色
- 背景 `--lg-wallpaper`、登录页背景 `--lg-login-wallpaper`、顶栏模糊带底色 `--lg-tint-rgb` 由 `skins/liquidGlass.js` 按配色生成，暖色光斑固定

- 所有样式都加 `[data-skin="liquid-glass"]` 前缀（教师工作台用 `.teacher-workspace.lg-skin`），**默认皮肤不受任何影响**；每次改完两种皮肤都要截图对比
- 公共样式和学生、登录、页面外框在 `frontend/src/theme/liquidGlass.css`；教师工作台和管理员控制台在 `frontend/src/pages/teacher/LiquidGlassSkin.css`
- 没有专门样式的页面用 `SkinFrame` 包一层（`card`：放进白色内容面板；`bare`：只换背景）
- 原页面是行内样式的，加 className 后在 CSS 里用 `!important` 覆盖，不改默认皮肤的行内样式
- 行内样式或页面 CSS 里写死的颜色，包成语义变量加原色兜底，如 `'var(--c-primary, #1890ff)'`、`rgba(var(--c-primary-rgb, 24, 144, 255), .2)`：没有配色时显示原色，有配色时跟着变。不能用在 SVG 的 `fill`/`stroke` 属性、图表配置和拼接透明度的写法（如 `` `${color}20` ``）上，这些用 `skinColor()` 在 JS 里取色（见 THEMING.md）
- 弹窗和抽屉由 `liquidGlass.css` 的全局规则统一为不透明白色面板、遮罩只压暗，不用逐个加样式；需要特别标题栏的弹窗再加自己的 className
- 学生页面不用 emoji（Win7 显示不正常），图标用 antd 图标或 SVG
- 颜色、阴影、描边用 `--c-*`、`--lg-*` 变量，不新写一套数值，也不写死绿色
