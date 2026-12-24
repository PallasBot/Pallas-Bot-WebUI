---
name: pallas-ui
description: Develop or audit Pallas-Bot-WebUI pages, shared components, layout, responsiveness, typography, themes, tables, dialogs, loading states and accessibility. Use whenever changing the WebUI appearance or interaction, or reviewing UI regressions.
---

# Pallas UI

优先读取仓库根目录的 `AGENTS.md` 和 [UI 约定](../../../docs/ui-conventions.md)，再查看正在修改的页面以及共用组件。设计约定、实际 CSS token 与现有组件是事实来源；发现它们冲突时，先澄清或修订约定，不另起一套局部风格。

## 实现顺序

1. 识别页面类型（管理、配置、观测、工作区或首页）与操作层级。保留信息结构、现有功能、颜色主题和个人偏好，不将其他产品的视觉风格直接搬入。
2. 复用 `PageMasthead`、共享滚动骨架、`ChromeTools/ChromeField`、`Card`、`PanelTitleIcon`、`SegTabs`、`ConsolePagerBar` 和 shadcn 原语。新增页面不扩大存量 hub 专用样式。
3. 正常/紧凑工具栏复用 40/36 CSS px token；同一行保持一致，非独立控件（图标、内部小动作、日历格等）按语义处理。采用统一间距 token，不叠加父级 gap 与子级 margin。
4. 固定标题与主要 Tabs，内容独立滚动；首页、日志/会话等特殊布局保留明确例外。外壳按 768/1024px 切换，正文以实际容器可用宽度为主；仅在明确内容需要时保留局部断点。
5. 自由文本筛选使用共享 `SearchInput`，命令选择器复用 `SearchClearButton`；统一右侧清除 ×，不得与删除记录混淆。清除只重置搜索词（含 URL 搜索参数），保留焦点。
6. 管理列表先筛选，再按真实 pageSize 分页。分页条能处理当前总数、未知总数与每页条数改变；不要依据默认条数隐藏分页条。加载、空数据、失败与刷新必须独立；已有数据刷新时保留内容。
7. 保留 MiSans、用户选择的颜色、圆角、玻璃透明度、阴影和动效。面板标题使用共用字号；仅有实际语义层级差异才采用紧凑变体。状态既有颜色也有文字，不重复制造标题和图标。
8. 保留键盘焦点、语义标签、足够触控区域、可取消的确认框和减少动效行为；长名称与 ID 不得挤出容器或失去可读入口。

## 导航、层级与稳定性

- Pallas 的贴边、简线、悬浮均为预留内容宽度的同一桌面外壳；悬浮只是独立表面，不遮住表格、表单或图表。保留导航名称、顺序、路由、分组及个性化宽度。手机复用既有五入口底栏与抽屉；不另起第二套导航。
- 折叠使用同一个可聚焦按钮，提供当前展开状态；初次读取本机偏好直接绘制对应状态，跨断点不覆盖用户选择。图标轨允许有意压缩、展平分组，但不能在切换中挤压文字、丢失键盘焦点或遗漏通知；鼠标悬停与键盘聚焦均可查看完整名称。
- 折叠和改变详情布局时一次计算正文最终宽度，不逐帧重新布局大表格与图表。详情分栏按实际容器宽度判定；任务类详情空间不足时只显示完整详情与返回列表，不强行压缩双栏。
- 一层功能卡片足以表达信息时，不再添加只为装饰的内卡、额外边框、阴影或重复标题。普通内容与分组用间距/弱分隔线；仅在独立交互、语义分区或安全确认需要时使用内层面板或弹窗。弹窗内不得再打开同类配置弹窗；必要的危险操作确认、文件选择与已有独立工作流可例外，须处理焦点返回。
- 悬停、选中、聚焦、刷新时保持控件外框、文字格宽和列表位置稳定；边框预留、焦点不改变尺寸、刷新状态放既有位置。初次骨架符合内容形状，不闪出空状态；错误与必要的状态变化优先正确、可读，而不是强行维持尺寸。

## 动效

- 动效服务于状态变化和反馈；标准层进入 180ms、退出 110ms、展开 140ms，控件约 100–150ms，优先共用 token。不要模拟无意义的弹簧、光晕或光标，不以导出帧率代替应用体验。
- 使用明确属性，禁止全属性过渡；避免滚动、长列表重排及轮询触发重复入场。短进度过渡可以使用 width。
- 动画可被后续交互中断，初始/最终静态样式都可读；温和、关闭和系统减少动态效果不隐藏数据、焦点或状态。

## 验收

- 运行相关 Vitest 回归测试，再运行 `npm run test:smoke` 与 `npm run build:ci`（或说明未运行的原因）。
- 构建后执行 `npm run test:ui-layout`；该命令在本地模拟接口，不访问真实 Bot。首次使用安装 Playwright Chromium：`npx playwright install chromium`。
- 实际交互验证新增/编辑/筛选/翻页/清空、空/错/加载/已有数据刷新；检查 320、390、768、1024、1280×720、1440px 和手机短横屏。必要时验证真实 iOS 或 WebKit，不把 Chromium 模拟称为真机。
- 动效改动执行 `npm run test:ui-motion`，在 Chromium 中验证标准、温和、关闭和系统减少动效的实际可见状态。
- 侧栏/共享布局改动还要实测贴边、悬浮、简线，快速键盘折叠十次、折叠后刷新、宽窄屏切换、图标轨 tooltip、长列表、详情可用宽度；检查 1280×720 首屏关键工具和正文是否可见，不能只看大屏。
- 对比浅色/深色、纯色/玻璃、键盘焦点和减少动效。以实际渲染尺寸、可见性、滚动与溢出为准；不要只检查 class 字符串。
- 记录例外、代表性截图或测量结果、失败项与尚未验证的场景；提交信息和推送遵循仓库维护规则。

## 外部参考（需要时查阅，不作为第二套样式）

- [Fluent 2 布局](https://fluent2.microsoft.design/layout) 与 [Atlassian spacing](https://atlassian.design/foundations/spacing)：间距尺度、命名一致性及组件组合。
- [Carbon spacing](https://www.carbondesignsystem.com/building-blocks/foundations/spacing/overview) 与 [Ant Design 布局](https://ant.design/docs/spec/layout)：管理后台的布局与密度。
- [Material 3 自适应布局](https://m3.material.io/foundations/layout/canonical-layouts) 与 [Apple HIG 布局](https://developer.apple.com/design/human-interface-guidelines/layout)：层级、导航、不同设备和辅助功能。
- [Emil Kowalski 动效 Skill](https://github.com/emilkowalski/skills) 与 [Material 3 motion](https://m3.material.io/styles/motion/overview/how-it-works)：可中断交互、自然短时反馈及减少动效。
