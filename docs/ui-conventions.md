# React UI 约定

> 控件内核为 React + shadcn；色板保持 Pallas（主题与 accent 受用户偏好控制）。
> **标准：新功能与模块重构默认 shadcn + Tailwind。** hub 页级壳（`PageChrome` / `.console-hub-page__*` / `.panel` 等）为存量，按模块迁出，禁止扩大。

## 新页面验收

- 页头用 `PageMasthead`，正文用 `Card`；筛选用 `Select`，显示结果数，筛选无匹配时提供清除入口。
- 事件列表复用 `event-timeline.css` 的 `event-timeline`、`data-tone` 和 `event-tag`；普通状态用紧凑 `Badge`，同时保留文字。示例：`RepeaterPage.tsx`。
- 分区较多时可在桌面使用侧栏。基础配置和服务商复用 `config-directory.css` 的 1180px 断点。窄屏分区切换只用独立的全宽 `Select`，不加卡片、工具条或重复标签；服务商等对象列表有添加操作时才并排放按钮。示例：`SettingsPage.tsx`、`ProviderWorkspaceDirectory.tsx`。
- 常规保存与操作成功只用全局 `pushConsoleToast`，不在卡片或弹窗内重复保留成功提示；未保存、重启要求、可操作错误及独立诊断结果留在页面。正常保存不等于已热载，不将缺少运行验证提示为失败；确认框只说明一次目标和风险。
- 截断内容沿用 `installOverflowHints`，不为敏感字段添加提示。桌面和 ≤560px 检查长文本、空状态、筛选、展开与草稿保护。

## 迁移：hub → shadcn

| 阶段 | 做法 |
| --- | --- |
| **默认（新功能 / 重构）** | 页头 `PageMasthead`，工具条/正文用 shadcn（`Card` / `Button` / `Input` / `Select`…），**不要**再引入 hub 页级 class |
| **观感对齐** | 可对齐控制台密度与白底工具条「样子」（圆角、阴影、单行 chrome），但用 **Tailwind / shadcn 组件实现**，禁止绑死到 `.console-hub-page__chrome-tools` |
| **存量页** | 暂留 `PageChrome` / `.panel`；页头迁 `PageMasthead`；工具条统一 `ChromeTools` + `ChromeField`（`AiPageHeader` / `ConsoleChromeTools` / `ConsoleChromeField` 为兼容别名） |
| **禁止** | 新页或大重构再新增 hub 专用 CSS 文件、扩大 `Ui*`、新写 `.btn` / `.inp` 调用 |

`/ai/*` 是已落地的参考实现，不是试点；其它模块按同样标准迁移。

共享工具条：`components/ChromeTools.tsx` + `ChromeField.tsx`（可选 Lucide 图标、`ChromeOptionLabel`）；样式走 token + Tailwind。页标题 → 下一块间距统一为 `--console-page-masthead-gap`（默认 18px，与 `--hub-page-gap` 同步）；工具条 → 面板为 `--console-chrome-tools-gap`（默认 18px，与页面间距同步）。父级已有 `gap` / `space-y` 时页头与工具条不再叠底边距。

## 控件真相

| 用途 | 用 | 不要用 |
| --- | --- | --- |
| 按钮 | `@/components/ui/button` → `Button` | 新增 `UiButton` 调用（兼容层仅存量） |
| 输入 | `@/components/ui/input` → `Input` | 新代码堆 `.inp` / 新 UiInput |
| 下拉 | Radix `Select`（弹层随 `data-surface` 玻璃/纯色） | 原生 `<select>` / 新 `UiSelect`（系统菜单无法玻璃化） |
| 开关 | `Switch` | 自写 checkbox 冒充 |
| 字段标签 | `Label` + 布局；存量 `UiField` 可暂留 | 新写 `ui-field` 专用 CSS |

`Ui*` 已标 `@deprecated`，内部转发到 shadcn。**禁止新增 Ui* 文件或扩大其 API。**

### 按钮层级（控制台主色）

| variant | 用途 |
| --- | --- |
| `default` | 主操作：实心 `--accent` |
| `secondary` | 次要动作或已选项：中性浅填充，无描边 |
| `outline` | 刷新、筛选、返回等工具动作：中性底、细描边 |
| `ghost` | 低强调辅助动作：无常驻底色或描边 |
| `destructive` | 危险 |

遗留 `.btn` / `.btn--primary` 与 `Button` 同高、主色同系；新代码优先 `Button`。

### 下拉 / Dialog 弹层

- 组件：`Select` / `Popover` / `DropdownMenu` Content → `ui-surface-popover`；`Dialog` / `AlertDialog` → `ui-surface-dialog`（居中实心底）
- **标题 / 副标题一律左对齐**（`DialogHeader` / `AlertDialogHeader` / Title / Description 默认 `text-left`；勿用居中标题）
- **配置类弹窗**用 shadcn `Dialog`，勿再用 `ConsoleModal` / 右侧 `Sheet`
- 存量 `ConsoleModal` 仅兼容未迁移弹窗；新配置类弹窗一律 shadcn `Dialog`
- 菜单：**近实心底** + 轻阴影；glass 模式只轻 blur（高不透明），避免半透 + 强阴影叠出脏边
- `SelectItem`：悬停用弱灰底，勾选色走 `--accent`（勿用重 accent 铺底）
- **配置弹窗一律实心底**（`--bg-card`），不随「毛玻璃」半透
- `data-surface="glass"` 主要影响页面卡片与壳层；原生 `<select>` 无法玻璃化，新表单用 Radix `Select`

### 输入框描边

- 控制台正文的共用样式见 `control-foundation.css`，不改首页、导航和登录；Dialog/Popover 内同样适用。
- 输入、下拉与搜索使用同一套边线，不叠常驻小阴影。卡片和浮层仍使用主题现有投影，受阴影强度偏好控制。
- 全局搜索沿用统一入口和索引，仅索引配置名称、键名、说明、来源，不加载配置的值。手机弹层保留背景与关闭按钮，点输入框才弹出软键盘；结果按页面、配置分组。
- 自由文本筛选统一使用 `SearchInput`（旧 `AiSearchInput` 兼容导出）：有内容时显示右侧 ×，清除只改变搜索词、不提交表单或执行批量操作，并把焦点还给输入框；禁用/只读不显示清除按钮。始终预留尾部空间并禁用浏览器原生重复 ×。由 URL 提供搜索词的页面清除时须同步删除其搜索参数，保留其他筛选。命令选择器复用 `SearchClearButton`。
- 中文输入法组词期间只更新输入控件的临时文本，候选确认后才提交搜索词、更新 URL 或触发外部变更；确认候选的 Enter、Esc 和方向键不执行页面快捷键。自由文本和编辑器复用共享输入组件，不另行处理拼音中间值。
- 键盘焦点用一条 2px 描边，不叠软圈。横向可滚的工具条把描边画在内部，避免裁掉焦点。下拉展开时也保留描边。
- 用实际键盘流程验证焦点：不仅要看见焦点，Enter/Space 也能执行明确的动作；带多个操作的卡片不要套整张按钮。

### 按钮

- 圆角用 `--radius-control`，**不要** `999px` 胶囊次要按钮
- 次要按钮用正文色与控件底色混合（默认 8%），不加独立阴影。不要用填充色替代键盘焦点描边。
- 主按钮：实心 `--accent` + 轻阴影，勿大面积 glow。

## 密度

- 普通控件圆角跟随偏好；页签和有按下状态的文字选项使用更短圆角，只读标签再短一档。不改变用户的圆角偏好及可选范围。开关保留完整胶囊。
- 高度：普通 Button、输入框、下拉及 Tabs 外轨统一 `--console-row-height`（40 CSS px）；紧凑 Button size="sm" 与紧凑 Tabs 外轨统一 `--console-compact-row-height`（36 CSS px）。同行用 `console-control-row`，紧凑行额外加 `console-control-row--compact`，禁止用 rem 高度或页内独立补差；内嵌图标、日历日期格与多行控件不属于独立工具栏按钮。
- Badge：比普通控件更小的圆角，不叠常驻阴影；只读标签不应像按钮。
- 工具条内 `SelectTrigger` / 原生 select：显式 `w-auto` / 定宽 + `shrink-0`，避免基类 `w-full` 盖住旁路按钮
- 刷新：`RefreshIconButton` → 内部 `Button`（outline/ghost），不要再叠 `.ui-btn` 太鼓胶囊
- 面板标题：`CardTitle` 默认 `font-semibold`（600）；字号走 `--console-panel-title-size`（默认 17px），明确的次级/紧凑标题使用 `density="compact"`（14px）；有图标用 `withIcon` 统一 6px 间距。勿再在页面上写死 `text-[0.9375rem] font-semibold` / `font-medium` 覆盖字重

- 独立功能卡片已有标题、且图标能帮助区分用途时，使用 `PanelTitleIcon`；纯数字卡、行项和卡片内小分组不重复加图标。外层标签已明确功能、卡片内只有工具条加列表时，不为加图标再重复造一行标题。

### 加载占位

- 首次读取用 `ConsolePageSkeleton` 或容器内的 `ConsoleBlockSkeleton`，保留标题、筛选和容器，不用大块留白配一行「加载中」。
- 已有数据的刷新保留内容，只在刷新按钮或状态位提示。加载、空数据和失败是不同状态；等待或错误时不要先显示空列表。
- 局部下拉和按钮可以保留紧凑转圈或文字；系统「减少动态效果」与控制台动效关闭时，骨架保持静态可见。

### 动效

- 标准层进入 180ms、退出 110ms、展开 140ms；普通控件反馈约 100–150ms，优先共用动效 token 与明确的颜色、透明度或 transform 属性。禁止全属性过渡。
- 不动画化长列表布局、滚动位置或普通轮询；同一趋势序列保持稳定 DOM，刷新保留可见数据。确有语义的进度宽度可短暂过渡。
- 动效可中断；不要用动画延迟操作、遮住数据或代替文字状态。温和、关闭与系统减少动态效果均保留最终可见状态及键盘、焦点反馈。

### 管理列表与分页

- 搜索、筛选、审阅或编辑的管理列表会持续增长时，在列表底部统一用 `ConsolePagerBar`。一页默认约 20 条；内容较长的样本卡可用 12 条。短概览、刻意限量的排行、连续日志和时间线不强制分页。
- 优先使用服务端分页。仅提供已加载结果的接口使用 `useConsoleLocalPager` 与 `slicePage`，先筛选再分片，不在翻页时重新读接口；使用 `showPager` 控制显隐，禁止以默认固定条数判断分页栏是否可用。筛选、范围和每页条数改变后回到第一页；删除后把页码限制在有效范围。
- 用接口真实总数或明确写「已载入」。只有 `has_more` 时不显示猜测的总数和跳页，仍复用同一个分页条。

### 配置分组标题

- 基础配置、复读配置和 AI 普通参数表单用一张外层卡片；卡内配置字段平铺，普通分组（包括单分组）复用 `ConfigSectionHeading`；标题仅使用图标与正文文字，不加背景色块、每组独立卡片或强分割线。
- 独立功能模块可保留卡片；章节标题不是选中态 Tabs。AI、基础配置、复读和插件配置遵循相同标题规则。

### 指标分组标题

- 多张同主题卡片使用 `StatsSectionLabel`（左侧标题 + 弱分隔线），组内仍保留各卡片的标题。例：运行概览的请求分布、响应效率、缓存与服务商。
- 统计对象、时间窗或口径发生变化时另起组，如 Token 与图片生成、累计量与实时运行状态。只有单张卡或已经有明确总览标题时不再加组标题。
- 分组标题不是 Tabs，也不是折叠开关。次要诊断细节优先沿用可折叠的 `ObservationDetailGroup`；需要标记独立语义区域时给 `StatsSectionLabel` 传 `id`，外层 `section` 用 `aria-labelledby` 引用。

## 表面类

| 类名 | 用途 |
| --- | --- |
| `surface-contrast` | 相对卡片再抬一层（配置区、工具条） |
| `surface-muted` | 弱背景分区 |

内部跟 hub token；可用 Tailwind 组合，但不要另开粉主题色板。

## Token 注意

- hub `--accent` / `--border` / `--text` / `--foreground` / `--primary` = **完整色值**，供 `color-mix`、glass、侧栏、`.panel`
- Tailwind / shadcn 只用 `--ui-*` **HSL 分量**（如 `--ui-primary`）；`applyShellTheme` 只同步这些
- **禁止**把 HSL 分量写进 `--border` / `--primary` / `--foreground` / `--card`（会导致边框与选中态消失、界面发「飘」）
- Tailwind 色名 `accent` → `--ui-accent`（soft hover），**不要**覆盖 hub `--accent`
- 存量 hub `.panel`：描边约 `border`×40–55% + 阴影分层；勿再叠 `0 0 0 1px` 与实线边双重描边

## 页内布局（shadcn 原生）

**壳**：外层仍走 `AppShell`（侧栏/顶栏）；**页内**用 shadcn，不再新写 hub 页级 class。

| 用 | 不要用 |
| --- | --- |
| `PageMasthead`（标题密度跟 tokens；`AiPageHeader` 为兼容别名） | hub `PageHeader` / `PageChrome` / `.console-hub-page__*`（新页） |
| 单行工具条：`Select` + `Input` + `Button`，白底/`bg-card` + 轻阴影；或 `ChromeTools` + `ChromeField` | 扩大 `.console-hub-page__chrome-tools` 专用依赖 |
| `Card` / `Button` / `Input` / `Badge` / `Sheet` / `Tabs` | `.panel`、`.btn`、`.inp`、`.ui-btn`（新代码） |
| Tailwind + shadcn token（`bg-card`、`text-muted-foreground`…） | 新建 hub 专用 CSS；扩大 `ai-hub.css` / `ai-history.css` |

**页面级操作与筛选分开**：刷新、测试当前配置等页面级动作放进 `PageMasthead.actions`；空间足够时与标题同排，窄屏可用 `responsiveActions` 换行。影响当前筛选或选中条目的批量操作仍留在相应工具条，不挪到标题栏。选择器和搜索属于正文工具条，用 `ChromeTools wrapOnNarrow` 让关键控件自然换行。

**AI 配置与观测**：页头显示当前页动作；学习、记忆和回复诊断的 Bot／群范围也放在标题右侧，长名称截断，极窄时才换行。会话列表的账号选择器独占一行并撑满列表。正文工具条保留分段和段内筛选；换分区时，段内的 middle 插槽进入正文工具条，trailing 插槽进入页头。

**Token**：页内优先 Tailwind → `--ui-*`；需要 accent 实色时可用 hub 完整色 `--accent`，勿把 HSL 分量写进 hub 色槽。

**窄屏**：修改标题栏、筛选或表格时验证 320px 和 390px，并使用 iPhone 16 Pro 的 WebKit 触屏预设（402×681 CSS 视口、3× 像素比）检查手机日期及页头布局。优先让常用筛选与操作可见，不依赖隐藏的横向滚动区域。

**Tabs 宽度**：手机（≤560px）独占一行的分段铺满可用宽度，选项等宽填满轨道；与其它控制同行的分段按内容收窄。桌面默认按内容收窄，只有明确的全宽布局才铺满。共用 `SegTabs` 使用 `fullOnNarrow` 实现窄屏全宽，不单独给轨道加 `w-full` 而保留内容宽选项。

## 存量页骨架

| 组件 | 用途 | 迁移 |
| --- | --- | --- |
| `PageChrome` | Hub masthead | 模块重构时改为 `PageMasthead` |
| `ConsoleChromeTools` | Hub 紧凑工具条 | 新实现用 shadcn 单行条；本组件不扩大 API |
| `PageFill` / `PagePinned` | 满高 / 钉顶 | 可暂留 |
| `PageHeader` | deprecated → `PageChrome` | 勿新用 |

全控制台共用 shadcn 原语；页内布局见上文。

## 页面滚动

管理、配置、观测、列表页在可用视口下固定主标题与主要 Tabs，正文通过共享 page-viewport 独立滚动。首页与长文档保留原有滚动；日志/会话采用自身工作区布局。视口高度小于 340px 时允许退回外壳滚动，保障操作可达。

## 样式与业务 TS

`src/styles/console/`、api/utils 均自有。配置 dirty 行为另期。

## Toast

暂用 `ConsoleToastHost`；sonner 后置。


### 响应式外壳

- `md`（768px）以下：顶栏和抽屉；视口高度至少 540px 时显示五个等宽底栏入口（仪表盘、复读、任务、AI 观测、更多）。AI 观测进入运行概览，任务独立高亮；更多使用同一个导航抽屉，保留工作区切换、插件列表和运行日志入口；关闭时将焦点还给实际打开抽屉的按钮。
- `md` 至 `lg`（768–1023px）：顶栏和抽屉，不显示底栏。
- `lg`（1024px）起：桌面侧栏；JS 与 CSS 使用同一 `64rem` 边界。
- `≤560px` 是密集控件的局部紧凑阈值，不是导航断点。固定页头的最低高度仍为 340px。

### 外壳交互与信息层级

- 桌面三种侧栏外观共享预留宽度的外壳；悬浮卡片不覆盖正文。保留图标轨、已有分组展平及用户宽度偏好，不在折叠过程中连续改变正文宽度。折叠按钮始终是同一个元素，保持可访问名称、aria-expanded、焦点和固定按钮高度；轨道项目在悬停、聚焦时可查看名称，并保留通知圆点。刷新直接恢复本地保存的偏好，移动/桌面断点切换不覆盖它。
- 任务列表/详情（媒体、聊天回合、提醒）共用 `taskListStyles` 与容器查询：实际正文宽度达到 900px 才左右分栏，详情至少 560px；否则完整详情单列、保留返回列表，不重复加一圈装饰边框。详情区内部的标题、提示与返回列表按钮随现有正文滚动吸顶，使用可读的不透明浮动表面，不另开滚动容器，保留返回时的焦点与滚动锚点。其它分栏按实际容器宽度与最小可用内容判定，不照搬这组任务页阈值。复读、聊天回合和媒体任务的主列表使用同一紧凑诊断列（阶段/能力、状态、原因或进度）；正文列包含内容标题、实际回复及身份时间元信息。正文未记录或过期时保留真实诊断标题，不重复原因；窄容器折叠为上方标签和下方正文，不压缩内容或增加内卡。
- 悬停、选中、焦点和短暂刷新反馈不改变控件几何或把已有内容向下推；保留必要的错误与安全提示。刷新指示优先原位置，避免为每次轮询插入新的正文行。骨架贴近实际内容形状。
- 功能卡片已形成清晰区域时，内部仅为装饰不再叠卡片、边框或阴影；同类配置弹窗不得层层打开，危险确认等实际独立交互保留并验证焦点。不同页面的分组、诊断详情与可编辑表面有明确用途时可以保留。

### 字重层级

正文与未选中导航为 400，操作按钮、选中导航、Tabs 和普通标签为 500，分组标题和真实状态为 600，页标题和关键数字为 700。优先复用共享控件默认字重；不通过给普通操作加粗表达选中态。字体文件来源与字重独立：MiSans 模式优先 WebUI 自托管官方可变字体，本机 MiSans 与系统字体作为后备；系统和自定义模式独立。侧栏导航及底部操作采用 14px、主题正文色，保持普通/选中 400/500 层级。

### 辅助信息：状态、事实、帮助、风险

| 信息类型 | 视觉层级与位置 | 示例 |
| --- | --- | --- |
| 主标题与操作 | 清楚的标题、主操作；删除复述性副标题 | 已有「系统更新 / 插件版本」Tabs，不再逐字介绍 |
| 真实状态 | `Badge` / `StatusTone` 紧邻所属对象，语义色+文字 | 未确认、已同步、有新版本、待重启 |
| 辅助事实 | `ConsoleMetaRow` + `ConsoleMetaItem`，短值、图标、低对比度；身份/来源可用轻描边，不把所有字段变成彩色徽章 | 发布源 GitHub、检查耗时 1.13 秒、跟踪 origin/dev |
| 使用说明 | 对应标题/字段后的 `ConfigHelpTrigger`；必要长说明使用 `ConsoleHint` 折叠；影响当下决定的范围/限制仍就近显示 | 原有分支保留、默认值、统计口径 |
| 风险与错误 | 影响当前决策或需要修复的状态常显；危险操作还必须在确认框中明确具体后果 | 强制更新可能丢失本地修改、需重启、缓存结果不能视为最新 |

元信息行要与所属标题/控件/记录形成一组，不在内容之间散落多个独立灰字段落。页头、卡片和配置分组的第二行说明/元信息与标题的整体左边缘对齐（有图标时以图标左边缘为准），不缩进到标题文字下方；真实嵌套内容可保留结构性缩进。时间线的时间紧邻记录标识，不受右侧操作按钮影响。回合时间线默认只展示阶段、状态、时间及必要的异常原因；展开诊断详情才显示有字段名称的判断信息、指标与原始代码，不逐阶段重复通用触发文案。窄屏按内容自然换行，文字、图标与徽章同基线；不为装饰增加卡片、强边框、色块。说明必须可点击/键盘获取，不能依赖仅桌面 hover。状态与危险后果不得因为精简而隐藏；一个事实只在一个首要位置展示（风险确认属于必要重复）。复核实际界面，而不是全站机械替换 muted 文本：统计标签、图例、时间、错误和空态均有其作用。

### 设计变量与验收

- 间距优先引用共享语义 token，常规基础值可按 4px/8px 节奏组合，保留已经确定的 18px 页面间距和用于紧凑图标对齐的 2/6/10px 等值，不进行全站机械取整。父容器统一管理子项间距。
- 全局外壳断点与局部内容断点分开；正文优先按容器真实宽度自适应，而不是仅以屏幕宽度推断。例外需有实际布局理由。
- 普通正文、辅助标签与面板标题区分语义层级；数据图表的标注需在窄屏可读，紧凑文字仍应提供可访问性与完整信息入口。
- 构建后运行 `npm run test:ui-layout`（Playwright Chromium，模拟 API，不访问真实 Bot）；用实际 DOM 尺寸验证 40px 工具栏、视口断点、页头固定与横向溢出；36px 紧凑控件由共享尺寸回归测试约束。加入 1280×720 短桌面、三种侧栏外观、键盘连续折叠十次、初帧偏好恢复、窄宽断点、日志/配置代表页及任务详情分栏。测试只覆盖代表性入口，修改其他页面仍应按具体功能在窄屏、不同主题和键盘交互中验证。
