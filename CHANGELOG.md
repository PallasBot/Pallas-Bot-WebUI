# Changelog

本文件保留历史记录，后续版本公告与提交明细见 [GitHub Releases](https://github.com/PallasBot/Pallas-Bot-WebUI/releases)。

<!-- entries -->

## [Unreleased]

最低 Bot 提交：[`52731ee` · feat(llm): 支持多个 Ollama 实例独立管理](https://github.com/PallasBot/Pallas-Bot/commit/52731ee227197140e97069ab2ef5ced01b2978d9)。

### Added

- 本地 Ollama 服务商整合模型列表、连接配置、运行管理与模型分档，按实例独立读写并确认归属；旧版 Bot 不执行未确认实例的操作。

### Fixed

- Bot 账号配置弹窗按基础与权限、账号人格、插件分区，统一滚动与操作；修正自动气质转手动校验，退役重复表达基调编辑入口并保留历史配置。
- 好友与群聊、数据库、备份及插件商店的常规操作反馈复用全局通知；保留需要重启、诊断与错误等就近状态。
- 手机端全局通知移至底部导航上方，避免遮住页标题。

## [1.2.1] - 2026-12-28

最低要求：Bot v4.8.0。使用开发版时，请确认已包含提交 [`32b93dde` · perf(webui): 按需分段下载 MiSans 可变字体](https://github.com/PallasBot/Pallas-Bot/commit/32b93ddeef24fb3a2c18277bce05f6293f87411b)。

### Added

- 点击仪表盘的管理员标签，直接打开当前 Bot 的管理员配置。

### Changed

- 仪表盘的连接状态改用绿点沿心跳波形扫描，跟随动效偏好。

### Fixed

- 入站过滤的 Bot 词表优先展示真实昵称；群词表统一按群选择，不再限定 Bot。
- 修复备份管理卡片间距叠加。
- 复读诊断明确区分无有效纯文本与文本过短，提示非文本内容不记录（细分原因需 Bot v4.8.1）。

### 提交明细

### Added

* feat(webui): 仪表盘直达当前 Bot 的管理员配置 ([2b133b40](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b133b403d900e20c41c80dccfd9e622bc72d705))

### Fixed

* fix(webui): 明确复读正文与筛选诊断 ([c1a518e6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c1a518e601cfdc513033428135c22864e6b06f5e))
* fix(webui): 修正备份管理卡片间距 ([625919eb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/625919eb911df3bc616b6d5e1ff20c99b81449b7))
* fix(webui): 统一入站过滤账号与群选择器 ([2542944e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2542944efbc880e0a401737120d26bd71ad5124f))

### Changed

* test(webui): 隔离内置 MiSans 对字体下载布局测试的影响 ([cec9e855](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cec9e8553ffbf41a29b83ae987e80df7d6fd3099))
* style(webui): 仪表盘心跳改为绿点扫描描线 ([029d0197](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/029d0197b5a88611c814e7ea5dffead42490444e))
* style(webui): 移除仪表盘管理员标签的箭头 ([171eb3bd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/171eb3bd2b7dde3b4991d6a329065ecc7b2bfe4c))
* style(webui): 优化仪表盘 Bot 心跳波形与动效 ([43c625ea](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/43c625ea576a181201634b34713c05ddb619026b))

**完整变更**: [`v1.2.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.2.0...HEAD)


## [1.2.0] - 2026-12-27

最低要求：Bot v4.8.0。使用开发版时，请确认已包含提交 [`32b93dde` · perf(webui): 按需分段下载 MiSans 可变字体](https://github.com/PallasBot/Pallas-Bot/commit/32b93ddeef24fb3a2c18277bce05f6293f87411b)。

### Added

- 入站过滤按全局、账号和群管理规则，支持从消息记录快捷追加屏蔽词。
- 界面偏好和更新页可按需安装 MiSans，优先使用 Bot 自托管字体。
- 复读与聊天回合支持查看实际回复预览、身份信息和分层诊断。

- 更新页支持回看最近任务，断线后继续确认 Bot 是否以目标版本上线；需要支持更新历史的新版 Bot。

- 注册模型的价格币种可在输入框右侧直接切换，所有价格规则同步使用该模型币种；费用观测及导出按实际币种分列（需要新版 Bot）。

- 复读群回放按目标过门槛比例推荐接话档位，确认后仅调整本群，支持撤销；应用建议需 [Bot #446](https://github.com/PallasBot/Pallas-Bot/pull/446)。

- 任务编排保留任务分工与高低档，任务模型弹窗可直接保存并在失败时保留草稿；回复决策按显式模型配置启用（需同步更新 Bot）。

- 插件表单和原始 TOML 保存时检查草稿版本，遇到并发修改保留草稿，需 [Bot #446](https://github.com/PallasBot/Pallas-Bot/pull/446)。

- 复读概览选群后可对比档位、定位群配置；插件配置支持筛选历史与恢复覆盖，需 [Bot #437](https://github.com/PallasBot/Pallas-Bot/pull/437)。

- 复读按群设置可搜索群名、批量合并或完整复制配置；基础配置和复读设置可预览取消覆盖后的值及来源，预览需 [Bot #436](https://github.com/PallasBot/Pallas-Bot/pull/436)。

- 更新页增加独立出站代理配置和 GitHub 连通检测，可跟随运行环境、直连或使用自定义代理；需要新版 Bot，镜像源设置保持独立。

- 复读记录沿用任务详情工作区，宽屏左侧切换记录、右侧查看详情，窄屏独立详情并返回原列表。

- 复读概览支持独立开启本地诊断归档，按关键词、消息 ID 和 Bot/群范围浏览近 24 小时；新版 Bot 提供归档接口，旧版仍保留实时查询。
- 复读处理明细增加最慢阶段摘要、对齐的耗时和累计时间列，压缩环节结果。

- 基础配置和复读设置支持恢复默认值、取消 WebUI 覆盖；复读支持按群调整行为与频率，从诊断原因跳转到对应设置。需 [Bot #432](https://github.com/PallasBot/Pallas-Bot/pull/432)。

- 复读常用设置支持主动发言档位，显示本群语料、社区读写和历史同步的影响；独立行为开关与仅本群模式需 [Bot #431](https://github.com/PallasBot/Pallas-Bot/pull/431)。

- 配置页支持用「太吵了」「串群」等常用说法搜索；全局搜索跳转会展开目标分区并标记字段，清除后刷新不会恢复旧定位。

- 独立黑名单页面统一管理全局、群、群内用户与插件限制，桌面表格提供明确表头和对齐的 QQ 列，窄屏采用紧凑列表；提供原因、操作者、审计搜索及自动规则入口；自定义操作原因和跨页搜索需新版 Bot。

- 基础配置与独立全局搜索可按关键词检索页面及已安装插件配置，并跳转到相应字段；旧版 Bot 仍支持页面和本地配置搜索。

- 联网搜索可选自动轮询，展示各服务的成功率、耗时、最近状态和暂停时间；需 [Bot #430](https://github.com/PallasBot/Pallas-Bot/pull/430)。

- 联网搜索按 Bot 提供的服务列表配置，支持 AnySearch、Firecrawl、Exa 和博查，可单独测试连接并设置无结果时切换备用；需 [Bot #429](https://github.com/PallasBot/Pallas-Bot/pull/429)。

- 联网搜索支持将 TinyFish 设为主用或备用服务，并单独配置搜索密钥；需 Bot 包含 [TinyFish 支持](https://github.com/PallasBot/Pallas-Bot/commit/7bed30760a3072f8db4e94b97d417fbadfee1e55)。

- 基础配置与复读配置优先展示常用设置，支持跨分区搜索、保留草稿和撤销修改；配合 [Bot #428](https://github.com/PallasBot/Pallas-Bot/pull/428) 可选择接话频率、按百分比调整互动概率。

- 系统性能区新增 Bot 主进程独占内存、运行时长和本地数据占用；可比时在原占用条中标记 Bot 份额，同时明确 API 调用与插件执行口径。

- 数据库页显示 Bot 数据库总占用、各表与集合占用和占比，兼容 SQLite 与旧 Bot。

- 媒体页新增绘图归档和任务图片预览，提供本地图片筛选、下载与清理。
- 聊天回合与复读优先展示已授权的触发消息，并用标签区分阶段与结果。

### Fixed

- 版本历史收起按钮保留无底色轻量交互；移除偏好页冗余快捷跳转，保留密钥设置直达链接。

- 插件更新结束后重新读取共享版本数据，更新提示移至更新导航，待重启和版本待确认分开显示。

- 更新页 Bot 历史改为紧凑时间线，三个分支筛选在窄屏同行，更新操作随提交显示；据新版 Bot 提供的提交祖先关系区分更新、回退和切换，旧 Bot 未确认关系时使用中性切换。

- 更新检查等待自动镜像回退；刷新失败时明确标注保留的上次结果，避免误报已最新。

- 窄屏模型配置将费用币种与服务商选择、添加服务商合并在同一工具栏；服务商目录默认不选中，选择后才展示详情；任务分工双标签等宽，首选和备用模型、服务商及线路状态紧凑对齐；网络测试分别提示连接异常、HTTP 拒绝与限流。

- 更新进度连接中断后自动查询原任务，避免把连接问题误判为更新失败。

- 配置分组统一为图标与文字标题，字段保持平铺；减弱黑名单分割线。

- 全站日期时间统一采用短横线，保留本地时区、完整时间与跨年信息。
- 基础配置与复读配置统一采用数据库实例的搜索工具条，窄屏搜索独占首行、分区与保存同行；配置说明收进问号。
- AI 工具模块在手机端与工具分区选择器同行显示，极窄空间自然换行；模型货币选择器折行后右对齐。

- 修复中文输入法组词时拼音被提前写入查询、搜索和配置输入框，以及确认候选误触发命令的问题。

- 手机端全局搜索使用紧凑弹层；从导航抽屉选择重启或新页面时先关闭抽屉，再弹出确认。

- 社区统计按原读取时间校验缓存，热词刷新会等待两张榜单完成，并提示缓存回退。

- 内容审核拒绝等失败任务统一跳转报错归档；最近运行日志未匹配时提供归档查询入口。
- 复读正文开关切换后自动更新最近记录与已展开详情，无需手动刷新。
- 报错日志按完整保留记录搜索，支持清除搜索、返回来源任务，明确删除全部报错操作。
- 修复画画失败原因显示过于笼统的问题。

### Changed

- 学习页默认展示回复习惯，移除语义样本管理、独立标注路由和对应预算入口。历史用量仍可查看。
- 更新和重启共用进度弹窗，仪表盘改进连接状态展示；任务详情统一媒体概览与操作布局。

- WebUI 版本列表先展示更新说明，再分批验证兼容性。更新页显示发布源和检查耗时，「测试连接」显示 GitHub 令牌使用情况及 API 剩余额度（需新版 Bot）。

- 更新页先显示本地版本，WebUI 和 Bot 的检查结果分别展示，单项失败时仍可使用另一项的结果（需新版 Bot）。

- 基础配置、复读与 AI 普通配置统一单卡片平铺；变更历史与未保存状态、撤销操作紧凑同行，数据看板入站调度图表去除重复卡片；任务分工简化重复线路来源。

- GitHub 更新令牌统一移入「网络与镜像」，提供配置状态、创建引导和安全编辑入口；修正密钥显隐图标对齐，更新页控制台标题去除重复 WebUI。

- 统一媒体任务、聊天回合与复读的记录列表、详情工作区、短 ID 与复制交互；复读归档操作与标题并排。

- 基础配置与复读保留场景分区，字段详解收进问号，精简分区引导与依赖提示。

- 数据库默认展示存储总览，表名、记录及保留策略可搜索；清理预估与执行确认分开，移除独立好友配置页面。黑名单编辑与审计浏览统一在独立页面。

- 仪表盘账号卡片明确今日消息接收与发送统计，Bot 资源占用使用随主题明暗适配的中性色，避免与成功状态混淆。
- 精简统计与语料四个分区的文案，明确联邦去重、语料接入权限、公开名册隐私与热词快照口径。
- 手机端插件配置短数字、开关及简短下拉采用自适应双列，文本、密钥和复杂字段保留整行。
- 关闭统计与语料中的社区投稿入口，旧书签自动转向全网部署，不影响统计、协同和语料。
- 更新页版本信息统一居中，窄屏保留完整版本号查看入口。
- 全站搜索采用统一清除控件，移动端底栏新增复读与任务入口并集中其他导航。
- 明确模型请求账本不含图片生成的统计口径。

### 提交明细

### Added

* feat(webui): 优化仪表盘连接状态与数据看板默认区间 ([2dd61fd2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2dd61fd2d11683ea7bb7387c315e33296713e7d2))
* feat(webui): 统一 Bot 更新与重启进度弹窗 ([16cdf8ca](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/16cdf8ca00d448ea8358d95abf1b206aed6a0717))
* feat(webui): 统一任务详情布局与媒体概览 ([58cc87d1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/58cc87d1395d390c0e50720f151df558bf72d335))
* feat(webui): 更新页引导安装 MiSans ([c8066b76](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c8066b76c537b001f5dc240136ee48c837f009b9))
* feat(webui): 统一复读与聊天回合排查体验 ([f08595dc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f08595dc8d8bb15e40c7e151fa6dc3849012f003))
* feat(webui): 新增快捷添加屏蔽词弹窗 ([47662ae4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/47662ae4741575b3d4f76b7b5bc03871c2bbb705))
* feat(webui): 优化图表首次载入动效 ([09234c8b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/09234c8b721630dd1cda0ecd601ebde44549361a))
* feat(preferences): 在界面字体偏好中下载 MiSans 到 Bot ([a0675833](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a06758331a10cf24be8a2c8010d12443cacf40e3))
* feat(webui): 统一管理入站过滤规则 ([87a36107](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/87a3610755b032a64523336026a7b0c84f645379))
* feat(update): 恢复更新进度并验证新版上线 ([4499d12c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4499d12cd3e9076b68430ace8eaa9b61f405c4e0))
* feat(ai): 支持模型独立币种与分币种费用展示 ([5f5372e3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5f5372e307be582be9d2614494e651f2d3e2ffc5))
* feat(repeater): 按群回放推荐接话档位并支持确认应用 (#160) ([362b7b25](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/362b7b25ca5f3ea56d2482809789e71fd059563d))
* feat(config): 按草稿版本校验配置保存 (#159) ([b5d832c3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5d832c34d2f313106f92187bb29f59db76a9ba9))
* feat(config): 展示群复读回放与配置变更历史 (#158) ([e1b5cb0e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1b5cb0ed17ea3241c76b31869519ddd5340d70f))
* feat(config): 支持按群批量编辑与配置回退预览 (#157) ([9ab8123c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9ab8123c44ae81d06cbf2a7d98c2ee52306e2ce5))
* feat(update): 新增网络代理设置与进度恢复 ([58fe08f6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/58fe08f680ec235c935c59a17968b453b1729804))
* feat(config): 提供配置恢复与分群复读设置 (#156) ([c2a7733a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c2a7733ac8b543ff193b1e6527263999de322bee))
* feat(repeater): 支持归档检索与优化处理明细 ([65b3933a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/65b3933a9f782d2de834e557797530deac527a8d))
* feat(config): 完善复读频率控制与配置检索引导 (#155) ([734989fd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/734989fd2115edfaad2edb9e2f690caaa69f9759))
* feat(search): 全局页面与配置检索及移动端体验优化 ([38405f67](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/38405f67452b443fb5cd111042f6d92bab4faf56))
* feat(blacklist): 独立黑名单治理与数据库检索 ([a1edd603](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a1edd60320d249fc15421a62bfa87c6e63fae9a2))
* feat(settings): 按使用场景编排复读与基础配置 (#153) ([edaaa3d7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/edaaa3d735d123be391410bbabc73ecd99012e16))
* feat(ai): 联网搜索调度与服务健康面板 (#154) ([1b9c7307](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b9c730733458695253ccbe7cc0e48e58ccbe645))
* feat(ai): 动态配置和测试联网搜索服务 (#152) ([2d803b29](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2d803b29195003aa9db786e9c6f5442796e6c07b))
* feat(home): 展示 Bot 资源占用与运行时长 ([c471dbe6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c471dbe6dd46627804b62dd0aa5e0208c4a18d7f))
* feat(database): 展示数据库总量与各表占用 ([b5dae942](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5dae9429493ec042f6af7f3ec142e8474ef0419))
* feat(observation): 完善图片归档与任务日志体验 ([14c211bd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/14c211bdfc4e79c3d371432f480c8232ac504734))
* feat(observation): 完善 AI 任务诊断与日志跳转 ([ab287c4b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ab287c4b926da9f9b2735dd3118791b1f109b52e))

### Fixed

* fix(webui): 分离数据库清理预估与执行确认 ([430dfc1a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/430dfc1a7cda49c6deaa90738d28f38248c7bf0e))
* fix(webui): 保留日期快捷图标并修正黑名单布局断点 ([fa7cf0a0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fa7cf0a0f59d3926e2141664c9c8c89d3fd2c0d8))
* fix(webui): 优先加载自托管 MiSans 并统一侧栏排版 ([cb76ecb1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cb76ecb1a5ff44e371146bbde15b5260256319b7))
* fix(webui): 统一治理页面页头间距 ([ee21f82c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ee21f82c37f54007ec0f4eb8bd7cd9e2a0140313))
* fix(webui): 全局搜索定位并高亮目标配置 ([3936484f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3936484f8c92f2723516eec455478aee14aedd68))
* fix(webui): 精简偏好跳转与历史折叠按钮 ([27c49db4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/27c49db408e4c48ebd2397aca2033f98fe6104a7))
* fix(plugins): 刷新插件实际版本并集中更新提醒 ([635d2f0c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/635d2f0cd142ccf91de64167e1456e5c611e4507))
* fix(update): 自动回退期间保留可读版本状态 ([18555a54](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/18555a5455dfc561069f3d0b353e45c3ce1539ae))
* fix(webui): 优化模型配置布局与更新诊断反馈 ([17213363](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/17213363b9ecbbab1763d431ba37a017a083beab))
* fix(blacklist): 补齐桌面表头并统一列对齐 ([b29c8663](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b29c8663fa818cf0ee371acc49b1dab4c456339c))
* fix(ai): 对齐手机端工具分区选择器 ([b958c111](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b958c111ed3e27e6005633bae2876c724f4104ad))
* fix(blacklist): 优化审计时间排版 ([316ee9c7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/316ee9c72d0eb1416fdd2fb7080b8129fd80970f))
* fix(input): 修复中文输入法组词与候选确认 ([89570fc4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/89570fc44e1f50583346d1368b8ebb77cba625ce))
* fix(community): 对齐统计缓存时效与热词刷新状态 (#151) ([973fe8a8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/973fe8a823a2b942521a8949b5d776c1ecdb8181))
* fix(community): 统计与语料页面对齐当前统计口径和自动接入流程 ([743f4766](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/743f476602a26760cf8dba28be5af9bdda79cd6b))
* fix(home): 明确消息收发标签与资源占用配色 ([8e76da80](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8e76da80890a96532dcdf92e8ccbd124da552ac2))
* fix(ui): 优化移动端插件配置双列布局 ([5334d54c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5334d54cf14b36141905252f8562de08141eb34b))
* fix(community): 关闭社区投稿入口并兼容旧链接 ([1bfb26ec](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1bfb26eca910e9e8a88f590c27af3dbf323ddac0))
* fix(ui): 稳定侧栏与任务详情交互 ([0ed3780d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0ed3780d65f10aa3392e05101ca93509ac2ee7f4))
* fix(nav): 调整移动端 AI 观测入口 ([140c6bce](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/140c6bcef38fe7022a7c3c6dd050aa7423695820))
* fix(tasks): 统一失败任务报错入口 ([e266328b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e266328b3f2a7d9ce51d06c8f1b747d409f13f44))
* fix(repeater): 修复正文开关切换后刷新 ([489f5d01](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/489f5d0161555a9cbec25a56a3ce6234608a6a3a))
* fix(update): 居中显示版本信息文字 ([4b39583b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4b39583b019f36252fd1ccc7f32d6564821f4c24))
* fix(ui): 保留首次设置复检失败提示 ([3659414e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3659414e506d008bddc87ccbe8777a4cd09a5afd))
* fix(ui): 统一配置保存通知与回执 ([3d627caa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3d627caa51f62639a0a856eab6e8c75a6a98f485))

### Changed

* perf(update): 渐进展示版本列表与更新网络诊断 ([5d958b4a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5d958b4a0751d91aed2c36d6dba85b5330239a40))
* perf(update): 分项展示更新检查进度 ([ad78f0d5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ad78f0d572507795be62169edb4258dde2cb4d95))
* perf(ci): 均衡 WebUI 测试分片与浏览器缓存 ([3319b2cf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3319b2cfa28dd8cac70c136a5d34ae1901f86b37))
* refactor(webui): 退役独立好友配置页面 ([609c2bb4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/609c2bb42cd29e6bc01f9458305060444ecb81af))
* refactor(webui): 统一入站过滤选择器与消息审查入口 ([1e6b349f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1e6b349f0037d30b3eb02d797ad076154ab3124f))
* refactor(webui): 分层展示聊天回合诊断信息 ([422162cc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/422162ccda14b48a0e3b62b4eccc25e1caa0cce0))
* refactor(webui): 统一任务诊断列与历史操作布局 ([e67ec545](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e67ec545caff5f7de02d185690b36b0a92faf861))
* refactor(webui): 移除语义风格样本管理入口 ([e57b4221](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e57b4221fa36412b27ebfd7497eb3eb30212c686))
* refactor(webui): 统一辅助信息、字体层级与侧栏操作 ([dcc96780](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dcc96780496cc6cc25ed52766acbb16fd3f4664a))
* refactor(webui): 精简近期页面的辅助文案 ([ce4360f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce4360f3bbfc1847612c66bf79faf815f54ecf8a))
* refactor(webui): 统一任务记录元信息展示 ([382de827](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/382de827a0e09938dc63039a1be515d73df2fd28))
* refactor(webui): 优化入站过滤布局与词条管理 ([6303216a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6303216a67d5056d71890054755e49878ddfee1e))
* refactor(config): 统一配置单卡布局与历史操作 ([1e9af0aa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1e9af0aad44b740dd6afdfd1b3418968dd8a802d))
* refactor(update): 集中 GitHub 令牌配置与密钥显示 ([71545f2a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/71545f2a282fd58233e9617def13cb009154d23c))
* refactor(update): 统一提交时间线及移动端操作栏 ([bf431d6b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bf431d6ba3b3d58501a2d4425d83acbdcbe6e70e))
* refactor(ai): 简化任务编排与弹窗保存 ([8aa37b02](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8aa37b022eed2b83099eda6d10243d082e897cb9))
* refactor(tasks): 统一任务列表与详情浏览交互 ([63bac12a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/63bac12ae1bca8a9bce4e4bdad6ec56c6ff7fb71))
* refactor(repeater): 统一复读记录与任务详情工作区 ([7632277b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7632277b331aca05baa7ad5dfb2f009c2e26d45f))
* refactor(database): 退役重复黑名单审计浏览 ([248316c5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/248316c5bff0fd192bb29372e69cdd0097bd2497))
* refactor(community): 精简统计与语料文案及接入引导 ([e59ec19a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e59ec19a748c00dfe1de05ffea8f50293489c86f))
* refactor(ui): 统一搜索控件与移动快捷导航 ([d766eeb0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d766eeb048e10fa18f47043aac3d9d2c470848f0))
* test(webui): 补齐选择器浏览器验收数据 ([04bab4ea](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/04bab4ea4e6097bf6ae061f1874d85d23187dbaa))
* style(config): 移除分组标题色块 ([1b85cf82](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b85cf82a0a7d130aea487e4e0e2978f7aae53e0))
* test(webui): 同步黑名单与配置工具条验收 ([6138a45d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6138a45d2f06a58a74c25cb70161435496a1f704))
* style(config): 统一主题色分组标题与轻分割线 ([8f4bfaeb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8f4bfaeb3969d60ad6e81b2344f38adec2482112))
* style(ui): 统一全站日期时间格式 ([3f86bcbc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3f86bcbcf4faefb76dedc081a1b7cd28010c6d02))
* test(ui): 完善布局与交互验收规范 ([15c12d3d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/15c12d3dd1bfa54c6e81e09e0076dbc67ea11912))
* test(nav): 修复移动导航验收时序 ([5aeb5aa2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5aeb5aa2ed2c8b22a9d40eb422a9b754d5e0afda))
* test(media): 覆盖绘图归档切换与未保存配置保护 ([c1324ad3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c1324ad35d25f38a6094bae3dac49ab57f96e822))

**完整变更**: [`v1.1.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.1.2...HEAD)

## [1.1.2] - 2026-12-23

最低要求：Bot v4.7.1。使用开发版时，请确认已包含提交 [`b77ccdf0` · perf(webui): 区分缓存与手动更新检查](https://github.com/PallasBot/Pallas-Bot/commit/b77ccdf04c75ee6c94ba3f29b5053f0ab063feb2)。

### Fixed

- 修复管理列表缩小每页条数后筛选、删除时分页栏提前消失的问题。
- 修复关闭动效时趋势图不可见、数据更新重复播放的问题，收敛控件过渡范围。
- 升级 axios 至 1.21.0，修复 [GHSA-6746-99mh-37fc](https://github.com/advisories/GHSA-6746-99mh-37fc) 高危漏洞。

### Changed

- 统一功能卡片标题、图标间距与工具栏控件密度，优化偏好页自适应和部分加载状态。
- 补充项目级 UI Skill、设计规范与实际浏览器布局验收，沿用现有主题与交互。

### 提交明细

### Fixed

* fix(deps): 升级 axios 修复高危漏洞 ([7ef6fc17](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7ef6fc17d520806795decfc6bbe663918662465d))
* fix(ui): 修复趋势图动效与控件过渡 ([f273e589](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f273e5890ca0e8b7a39a99cdc95c795f366c4e81))
* fix(ui): 修复管理列表分页栏显隐 ([2996a69b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2996a69baeda68877c72ebec755a644f8b814f9c))

### Changed

* docs(release): 补充 v1.1.2 发布说明 ([c40fae54](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c40fae54aefb0e6ebad285964a44753826bb389d))
* refactor(ui): 统一控件密度与页面样式 ([e945be24](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e945be243c01848fa6043155671b491419983d73))
* test(ui): 完善动效规范与浏览器验收 ([ed63216e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ed63216e4cda6d5d7081a32bda73e61eef6e6c42))
* test(ui): 落地设计规范与布局验收 ([596e412b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/596e412b68de2854d413e4af517dbe9d399ac1c6))

**完整变更**: [`v1.1.1...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.1.1...HEAD)

## [1.1.1] - 2026-12-21

最低要求：Bot v4.7.1。使用开发版时，请确认已包含提交 [`b77ccdf0` · perf(webui): 区分缓存与手动更新检查](https://github.com/PallasBot/Pallas-Bot/commit/b77ccdf04c75ee6c94ba3f29b5053f0ab063feb2)。

### Changed

- 更新页区分版本公告和完整变更日志，发行公告独立维护。
- 更新页优先展示缓存结果，支持按需刷新，检查失败时保留最近一次成功结果。
- 优化 Docker 更新指引，以及当前启动版本、已安装版本和最新版本的展示。

### 提交明细

### Added

* feat(update): 优化 Docker 更新页与 Bot 版本展示 ([2bd7888d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2bd7888d9295547586cc61c68151f6acc6ffb611))

### Changed

* perf(update): 优先展示缓存并按需刷新 ([6dbc00fe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6dbc00fed2cb3f7a09ca1cb10b045fffda0087ef))
* refactor(release): 分离版本公告与变更日志 ([e7a9f6ab](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e7a9f6ab4953c203780a8b3533583cd8c224b1c1))
* test(dashboard): 同步 Docker 已安装版本标签 ([74528ea2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/74528ea259531141679383e14617e8c959d051d1))

**完整变更**: [`v1.1.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.1.0...HEAD)

## [1.1.0] - 2026-12-21

最低要求：Bot v4.7.0。使用开发版时，请确认已包含提交 [`299cbd4c` · feat(webui): 支持手动安装开发版控制台 (#415)](https://github.com/PallasBot/Pallas-Bot/commit/299cbd4caeb2ba0cfd2107c474018ecc3f4b121e)。

### 更新公告

- **AI 观测**：
  - 在「任务 → 聊天回合」查看接话原因、执行结果和后续反馈，追踪合并后的回合
  - 聊天回合支持分栏详情与阶段耗时；人物入口与任务标签重新整理
  - 可查看内置提示词与字数，表情标注图库与选取统计更清晰
- **复读**：
  - 从侧栏直接查看复读概览、近期接话时间线、延迟排行和学习统计
  - 在单条消息时间线中查看回答次数、互通范围和跨群来源等筛选结果，并区分处理延迟与主动等待
  - 可按账号、群号与消息 ID 排查消息，或搜索并修改复读配置
- **基础配置与界面**：
  - 从侧栏按分区查找核心设置与服务商；核心和复读表单只保存修改过的字段
  - 统一保存反馈、未保存修改提示、筛选和状态展示，优化侧栏、窄屏布局、固定页头与加载骨架
  - 管理页、学习、任务、插件商店等长列表分页更加统一；截断文字支持悬停查看完整内容
  - 事件时间轴、版本记录和仪表盘展示更统一，申请时自动选中对应 Bot
- **记忆与数据**：
  - 记忆查询布局和变更记录更清晰，图谱浏览更顺手
  - 记忆查询记录类型选择器收窄，减少误选
- **更新与修复**：
  - 更新页可选择兼容的 WebUI 开发版，版本列表可直接展开查看更新说明
  - 修复重启失败或超时后无法关闭进度弹窗、固定标签被滚动内容遮挡的问题
  - 恢复协议账号筛选与批量操作栏，修复记忆页标签页头副标题等问题

### Added

* feat(ai): 展示聊天回合与分层时间线
* feat(settings): 按分区管理基础配置
* feat(repeater): 集中展示复读概览、诊断与配置
* feat(update): 增加 WebUI 开发版频道
* feat(update): 在版本列表展开更新说明
* feat(webui): 统一长列表分页并完善学习记忆界面

### Fixed

* fix(ui): 修复固定标签被滚动内容遮挡
* fix(memory): 收窄记忆查询记录类型选择器

### 提交明细

### Added

* feat(update): 在版本列表展开更新说明 ([a3a35a81](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a3a35a81f3bfe5659fe43cb3caff52998e994d20))
* feat(webui): 统一长列表分页并完善学习记忆界面 ([42799f62](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/42799f6248cb5d37448703a5ef61b29b718d226d))
* feat(repeater): 优化复读概览与正文详情 ([a32805a7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a32805a797a8f65201f07d5deae17a659b769a84))
* feat(ai): 独立人物入口并调整任务标签顺序 ([8fde333d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8fde333d4dc58835f2497da22d8dbdc65ca5567f))
* feat(ai): 添加聊天回合分栏详情与阶段耗时 ([2f121954](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2f121954546cd61c59f8d612fc6191d1e435264b))
* feat(repeater): 重整复读观测与调度展示 ([e266679e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e266679eaf39bd48748b681ef80fbaf4dd837190))
* feat(update): 增加 WebUI 开发版频道 (#148) ([c58d7370](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c58d7370e582c9744c5416f2a7a649456d412cb3))
* feat(ai): 展示聊天回合与分层时间线 (#147) ([93c74638](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/93c74638b2558c73e6b07ce88e1e14783ef07c9e))
* feat(repeater): 将消息诊断整合到复读概览 ([48f360fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/48f360fb72fd028f6f00e45caa71d4d98e22c7fe))
* feat(settings): 统一基础配置与服务商的分区导航 ([6147ca7e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6147ca7e6c11905dcce22fef40219aea0a19a70d))
* feat(settings): 优化基础配置分区导航与窄屏布局 ([20f0fe69](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/20f0fe699c38fcfc7a2aa5d4f21e55caf166bf2f))
* feat(repeater): 统一复读时间轴与诊断页面布局 ([dfe4599c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dfe4599cbef6789392de3285dda23190d3839393))
* feat(repeater): 展示回答筛选结果 ([104bc35a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/104bc35a2f5db046b403f492e87c34e92f51c37a))
* feat(settings): 按分区管理基础配置 ([c55760d4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c55760d40b19df75011241032e3c79771e4b9653))
* feat(repeater): 侧栏直达复读时间线与延迟排行 ([dd4cce8b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dd4cce8becaa6f8853f0fa2db23fc841deda7fab))
* feat(repeater): 集中展示复读概览、诊断与配置 ([6609af1e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6609af1e90d3fe3cc938d7354bb534fca9c285c5))
* feat(ui): 优化管理页筛选与窄屏布局 ([535296d0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/535296d0640d4594453092c5a9d27ae8b90d7ac3))
* feat(ui): 统一保存反馈与未保存修改提示 ([25f9c31c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/25f9c31cfd767b1d11e790acbc08b858fea296bd))
* feat(ui): 统一管理页面的筛选与状态展示 ([21c7af3b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/21c7af3b8a987747a7089ac140d79144cdeff7b4))
* feat(ui): 为截断文字提供全站悬停提示 ([15a4bb0d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/15a4bb0df54040650c5286a747cae3c538f20035))
* feat(ai): 优化表情标注图库与选取统计 ([9d52a380](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9d52a380bcbfbf2e37dcd372550bb64d27db40d1))
* feat(ui): 统一事件时间轴与版本记录展示 ([d3070bb8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d3070bb884170f24fa36d7004d0a86adaf1c554e))
* feat(memory): 统一记忆查询布局并优化图谱浏览 ([f6403ee6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f6403ee62515ffc4f6980de554cc74cc580b0995))
* feat(dashboard): 展示控制台资源的构建类型与版本详情 ([db7853b6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/db7853b6bdcc241a194d8d25af9f97ea2a86be4b))
* feat(memory): 区分变更记录并优化图谱 ([125a2455](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/125a2455eac864b2000dacb47a86677d58229817))
* feat(ai): 展示内置提示词与字数 ([820a3907](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/820a3907fb89a47aae78f5afbfe7de735772043f))

### Fixed

* fix(ci): 修复发布流程复用检查的权限 ([9ed5f6a1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9ed5f6a1679ebc421324f745b1289487be7c267c))
* fix(memory): 收窄记忆查询记录类型选择器 ([e8b33a2c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e8b33a2cb957bf81fa03a7dfcd571a96330640bd))
* fix(ui): 修复固定标签被滚动内容遮挡 ([7ac2d497](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7ac2d49712d8dc3dc621c8ca2965fc668090f09c))
* fix(tasks): 提升任务标签并调整回合提示 ([3c5bcf2b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3c5bcf2bc4310ce0a07db1d33b739c6dde66ca40))
* fix(webui): 修复固定页头并重排复读工具条 ([61469c5f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/61469c5fcca6c719f67dbff87403bc4f64d88340))
* fix(media): 区分任务历史事件与实时状态 ([fd022d92](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd022d9249892093509af45eb65801956e4b2690))
* fix(nav): 调整侧栏顺序并独立任务入口 ([ba4b265c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ba4b265c795a06e89e396cd0c656626997c1a59a))
* fix(ai): 按回合状态说明缺失耗时 ([e336f972](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e336f9724b9f89706da09443f8b1c307d06742b6))
* fix(ui): 统一主要页面的加载骨架 ([d7381ad5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d7381ad57371d704bf1d2012c6c20d0444c32e0f))
* fix(theme): 首屏优先使用 MiSans ([81873082](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/818730821aba361cd5112e6e9dfb4657cc95c630))
* fix(ui): 统一响应式导航与工具栏间距 ([037842a2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/037842a229f679b4ce5ae688645700a84ecaa196))
* fix(release): 修正 WebUI 开发版的 Bot 兼容基线 ([e83e5a89](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e83e5a89bbdea7b296ebadf627560d1493299e0e))
* fix(restart): 允许在重启失败或超时后关闭进度弹窗 ([c4e05085](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c4e0508569f797d7b8e6baaaa15eb54cacaadab3))
* fix(protocol): 恢复协议账号筛选与批量操作栏 ([8180fade](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8180fade8bf7a72f87ff83dbf78bd463119e0031))
* fix(dashboard): 从仪表盘查看申请时选中对应 Bot ([0da31a7b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0da31a7b06db3b25430b1b5c7415ab8239da61c8))
* fix(memory): 统一移除记忆页各标签的页头副标题 ([becf4afa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/becf4afab538f64cf6b012862b9193cf9239c904))
* fix(release-tool): 在公告中显示最低 Bot 提交标题 ([8edf3e2a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8edf3e2a18d2a6bddd69db255c9047fd5a26fd2d))
* fix(ui): 固定管理页页头与版本弹窗操作区 ([e98e42d7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e98e42d75290cf58948c7193e9eb608c238fdfcc))

### Changed

* docs(ui): 补充新页面控件与布局验收规范 ([8f105473](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8f1054738e8b1ac64b79fa704d8b7ce54f142cd3))
* docs(ai): 统一主动接话统计与抽样说明 ([602b14da](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/602b14daae03da2e96af3f99ed09e3e63cac6421))
* docs(ai): 说明主动接话抽样与模型选题规则 ([4e72acde](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4e72acde4ff582552a97a121675ad3a13df1eec7))
* ci(webui): 优化开发版发布说明 ([4c54b5d2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4c54b5d2d33254e308feef2208fd4282eb20f78a))
* style(repeater): 分开展示处理延迟与主动等待 ([18816b53](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/18816b53ce065d9556f0135353c08aeed2c2809b))
* style(ai): 区分区间用量与今日实时统计 ([6432e46b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6432e46bd1e313dd399a80ff8e685c1bab9e0224))
* ci: 独立运行 OpenAPI 校验 (#149) ([98fc10ea](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/98fc10ea98264ad2261a6addfc55a4ea04edafb8))
* style(config): 统一配置表单工具栏与分组缩进 ([550f3ba6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/550f3ba6010a7459152621a6bbdb942876d8f49a))
* style(dialog): 精简更新记录与二次确认弹窗 ([398eb71f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/398eb71f736ad85358a739a21fa095f39f598c73))
* style(sidebar): 优化折叠导航的图标间距与滚动体验 ([3ce21a83](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3ce21a83f75dbaba85008741620520f763299200))
* style(ui): 优化学习、会话、任务和插件商店的展示 ([1260773a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1260773a11911c9bdf06cb441e44cb6e15b08fb1))
* test(memory): 同步变更记录默认筛选断言 ([4d7886a4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4d7886a485fd376a140011160d5fdfe4bdcd916d))

**完整变更**: [`v1.0.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.0.2...HEAD)

## [1.0.2] - 2026-12-19

最低要求：Bot v4.6.1。使用开发版时，请确认已包含提交 [`dfc356a4` · fix(webui): 独立采样并缓存仪表盘性能指标](https://github.com/PallasBot/Pallas-Bot/commit/dfc356a46947b065b04b2de40a7ae3ca01fe573e)。

### 更新公告

- **仪表盘**：性能指标单独加载和刷新，减少打开首页时的等待
- **AI 配置**：清空任务的备用模型后不再显示旧选择，保存服务商配置与检测连接分别提示结果
- **版本记录**：加宽每页条数选择框，避免选项显示不全
- **更新页面**：版本来源选择器完整显示「分支提交」
- **文档阅读**：更新公告和插件说明中的提示、警告等内容使用一致的样式

### Fixed

* fix(ui): 独立加载和刷新仪表盘性能指标
* fix(ui): 清除任务编排中的备用模型残留
* fix(ui): 区分服务商保存确认与连接检测
* fix(ui): 加宽 Bot 版本记录条数选择器
* fix(ui): 完整显示更新页面的分支提交选项
* fix(ui): 统一 GitHub Markdown 提示块渲染

### 提交明细

### Fixed

* fix(ui): 加速仪表盘性能指标加载与刷新 ([e1b64b0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1b64b08d118effa6e686e781551de68ecc36ea3))
* fix(ui): 统一 GitHub Markdown 提示块渲染 ([25ba494](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/25ba494410f3c09d91c5d656e5f0f714d7c02edb))
* fix(ui): 扩宽 Bot 版本记录条数选择器 ([bf03f2a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bf03f2a035b3a56c2b59dfc40c3a08e3db93f817))
* fix(ui): 区分服务商保存确认与连接检测 ([e379a35](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e379a35a39799f3ba6af960a77483d5f3bd1a718))
* fix(ui): 修复任务编排备用模型残留 ([3521984](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3521984923e38edd27b6e6d875b684aa45c1eabd))

### Changed

* chore(release-tool): 发版时快进主干并同步 dev ([555d19a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/555d19aae41eaccf845b0e340ad47f5129759d7d))

**完整变更**: [`v1.0.1...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.0.1...HEAD)

## [1.0.1] - 2026-12-18

### Added

* feat(ui): 缓存账号头像并按需刷新 ([97dd16c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/97dd16ca07afe7d39e2952116bf01ed3ef9f368b))
* feat(release): 校验联合发版版本并支持按标签重建 ([c0b4a43](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c0b4a43c7503b786157af1bcc474ae7d77110908))

### Fixed

* fix(webui): 支持 GitHub Markdown 提示块渲染 ([9142b7a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9142b7aec2f9fe6e6b9eb0f3522f3e8db0bda651))

### Changed

* docs(release): 精简 v1.0.0 更新公告 ([5df3661](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5df36615cc9377074cda14addff76e3dedb1548a))
* docs(release): 优化发行页结构与安装说明 ([0bf54fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0bf54fb8d6680933d4d54cc2f084daab769abece))

**完整变更**: [`v1.0.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v1.0.0...HEAD)

## [1.0.0] - 2026-12-18

需要 Bot 提交 [`d937274f`](https://github.com/PallasBot/Pallas-Bot/commit/d937274fec691aea91b8e87b3f64c9b7ac312ee4) 或更高版本，Bot v4.6.0 已包含该提交。

### 更新公告

Pallas 控制台正式进入 1.0。现在可以在多台设备上使用同一套外观设置，也能在手机上单独打开任务详情。

- **界面与偏好**：新增清爽、沉浸和极简三套外观方案，字体、强调色与自定义壁纸可跨设备同步
- **AI 配置**：常用设置按功能分区，可查看配置来源、影响范围和待保存的修改
- **记忆管理**：支持试搜记忆、从回收站恢复条目，修改前可预览受影响的关系
- **媒体服务**：安装前可查看所需模型、下载量与磁盘空间，安装中断后可恢复进度
- **任务追踪**：按账号、群或状态筛选媒体任务，查看各阶段耗时、送达结果和报错日志
- **插件管理**：可对比兼容版本、锁定或降级插件，在配置窗口搜索设置项

### 功能详情

- **媒体服务与安装**：
  - 安装前可按能力查看依赖、模型、鉴权、磁盘与 Redis 来源，确认设备、下载量与重启范围，中断后可恢复进度并复检
  - 支持创建专用 Redis，也可在控制台查看、测试和安全更换外部媒体 Redis 连接，异常时给出明确原因与复检入口
  - 媒体页可就地启动服务、准备扩展与模型清单；Docker 部署提供宿主机更新、回退与定时更新指引
  - 运行日志支持快速队列、级别筛选、关键词高亮、换行与实时跟随，断档和旧端明确提示
  - 点歌与翻唱优先显示歌名和原唱歌手，详情保留音色与歌曲 ID
- **任务与观测**：
  - AI 观测新增媒体任务视图，可按 Bot、群、能力与状态查看提交、回调、送达、阶段耗时和失败原因；失败任务可直接打开报错日志
  - 媒体任务列表与详情统一分隔线和布局，阶段耗时与阶段时间线分开展示，支持时间、关键词与详情深链
  - AI 任务页支持提醒与媒体任务切换，宽屏分栏、手机独立详情；主动跟进可配置每日上限并支持暂停与继续
  - 调研、工具轨迹和提醒展示重试原因、超时与失败信息；提醒和会话唤醒可暂停并在剩余时间内继续
  - 任务范围筛选并入运行导航行，日志来源名称统一为媒体 API
- **插件与版本**：
  - 插件与本体支持选择、降级或锁定版本，可按兼容性筛选、查看版本日志并恢复社区插件备份；自动更新支持兼容、补丁与仅通知
  - 插件列表可确认补装缺失依赖；插件头像和商店图片优先加载缓存缩略图
  - 插件配置弹窗支持搜索与分组折叠，插件治理可搜索命令并调整权限与冷却
  - 更新页统一固定导航、搜索与筛选，插件版本改为一体式列表，支持官方/社区筛选并保留更新、锁定与历史版本操作
  - 自动更新配置改为桌面双列，插件更新策略可直接对比，保留即时保存、执行确认与备份行为
- **AI 配置与记忆**：
  - AI 配置页按职责分区：顶部总开关与左侧分区栏，常用配置前置，高级项可折叠并编辑原始 TOML；联网搜索支持主用服务、备用顺序与服务页签
  - 配置字段展示当前值来源与影响范围，修改未保存时显示待保存摘要并保护草稿；普通 AI 配置保存入口移至固定导航行，服务商、原始配置与工具目录保持独立操作
  - 方舟知识库就绪与今日调用限额统一卡片指标和状态标签；回复诊断整理试答工具栏、阶段导航与编辑区，人格仅支持本轮临时调整，长期修改从群聊人格入口进行
  - MCP 服务器支持独立启停、手动连接测试和工具发现，工具目录提供服务器管理入口，旧版 Bot 自动兼容
  - 工具主导航显示当前子分区并统一人格状态标签，保留配置草稿与键盘焦点提示
  - 记忆页支持记忆流、检索调优、回收站与图谱影响预览；人物档案区分稳定偏好与关系备注
  - 方舟知识库、本地语义检索、模型发现与表情标注提供准备进度、能力展示或失败重试
- **界面与偏好**：
  - 外观、字体、强调色、侧栏、背景与动效偏好可保存到 Bot 并多客户端共享；支持 MiSans、系统字体与自定义本机字体，缺失时回退，并发修改不会静默覆盖
  - 偏好页精简说明，同步状态移入外观卡，失败与冲突统一提示；遮罩、毛玻璃、圆角与阴影支持更宽调节范围
  - 新增清爽、沉浸与极简外观方案；固定页头与工具栏、正文独立滚动，优化窄屏筛选、分区导航与任务详情
  - 统一图标动效、控件高度、分组层级和文案精简；提供路由异常恢复、首次设置检查与草稿保护
  - 移除首页重复更新行动条，保留版本卡更新入口与自动更新状态；防止普通搜索和配置字段误填浏览器账号
  - 记忆与对话快速预设统一分段选择，服务商与模型标题使用紧凑标签；统一指针与键盘焦点描边、运行分区刷新与标题操作
  - 好友与群聊筛选移至搜索后方，用量统计分类改为固定日期行旁的分裂按钮，运行日志来源选择并入导航行；统一记忆、学习、媒体就绪、语料、工具与弹窗的分隔线主题色
- **其他修复**：
  - 修复媒体设置锚点跳转造成的半屏空白、实例与网关卡片键盘误触、提醒编辑失败后无法提交，以及窄屏控件和状态提示问题
  - 修复工具导航鼠标点击描边、分区切换图标消失、人格状态标签不统一及刷新加载提示不一致

### Added

- 控制台偏好与自定义壁纸支持保存到 Bot，多客户端共享并保护并发修改。

- 控制台外观支持自定义强调色并通过服务端同步，字体偏好支持 MiSans、系统字体及自定义本机字体。

- MCP 服务器支持独立启停、手动连接测试与工具发现，工具目录提供服务器管理入口。

- 媒体 Redis 设置支持来源展示、连接测试、确认更换与队列复检。

- 插件更新页支持选择、降级或锁定版本，查看版本日志并恢复社区插件备份。

- 日志报错支持按任务 ID 查询并展开匹配记录，任务失败可直达报错归档。

- 媒体页可直达对应运行日志，支持快速队列、按日志头级别筛选、关键词高亮、换行和复制筛选结果；实时日志批量刷新，暂停跟随保持阅读位置，窗口断档提示可能遗漏。旧版 Bot、鉴权失败和文件缺失分别提示。

* 控制台任务页新增「媒体任务」分段，展示唱歌、牛牛说、点歌、播放与画画任务的阶段、耗时、参数和失败原因；支持能力 / 状态筛选与自动刷新。
* 插件配置弹窗支持按分组、配置项名称、键名或说明搜索，工作区切换移至顶部。
* 插件治理支持搜索命令，在同一行调整权限和冷却时间。
* 偏好设置的外观页显示界面字体，支持重新检测 MiSans 和前往小米官网下载。

### Changed

- 媒体任务列表与详情统一分隔线布局，阶段耗时与任务阶段时间线分开展示。

- 自动更新配置改为桌面双列并直接对比插件更新策略；更新页插件版本改为一体式列表，支持官方/社区筛选。

- 移除首页重复更新行动条，保留版本卡更新入口与自动更新状态；运行日志来源更名媒体 API，任务范围筛选并入运行导航行。

- 首页优先加载账号与统计摘要，社区数据和当前账号异常明细独立加载，减少首次打开时的重复请求。

* 精简全站页面副标题、卡片说明与表单提示，减少重复说明。
* 界面文案统一不使用中文句号，多句改用分号分隔。
* AI 工作区搜索框统一线性搜索图标、清空按钮与高度，数字使用等宽字体。
* 工具目录支持搜索与点击查看详情，集中编辑工具说明、触发词、调用时机及启停；调用参数只读展示；工具配置使用带分裂菜单的主导航并保持草稿与旧链接。
* 记忆与对话快速预设统一分段选择，服务商与模型标题使用紧凑数量标签；消除任务列表首行重复留白。
* 偏好页精简说明并统一同步失败与冲突提示，支持更宽的外观参数与自定义强调色。
* 用量统计分类改为固定日期行旁的分裂按钮，点击名称返回顶部、点击箭头切换分类；运行日志来源选择器并入运行导航行。
* 提醒列表刷新失败时可在弹窗内重试并保留草稿；提供方菜单在手机上也能查看完整配置路径。

### Fixed

* 整理回复诊断的试答工具栏、阶段导航和编辑区；人格仅支持本轮临时调整，长期修改从群聊人格入口进行。

* 修复工具导航鼠标点击描边、分区切换图标消失及人格状态标签不统一；统一指针与键盘焦点描边及刷新加载提示。

* 防止普通搜索与配置字段误填浏览器账号，保留登录密钥管理；统一运行分区刷新与标题操作。

* 修复媒体设置锚点跳转、配置分组滚动留白、窄屏控件与状态提示问题。

* 日志报错入口归入运行日志导出与筛选工具栏；移除重复导航，保留原报错归档链接。

* 统一普通与紧凑按钮、Tabs 和同排选择器为精确的 40px / 36px，避免字号比例造成高度偏差。

* 修复手机 Safari 网页缩放后日期范围与快捷按钮再次换行的问题；好友与群聊等双列筛选工具条中的嵌套选择器铺满各自网格单元；媒体分区在窄屏统一使用下拉导航；Ollama 运行入口支持再次点击关闭；图谱设置移至卡片右上角，记忆设置统一使用描边按钮。

* 修复窄屏全宽 Tabs 轨道的选项未均分问题；学习、记忆和回复诊断的范围选择器统一置于标题右侧，会话账号选择器填满列表宽度，日期范围与快捷按钮优先同排。
* 表情标注页合并刷新入口，搜索输入自动筛选。

* 修复窄屏配置分节缩进及触屏帮助图标被点击区域放大的问题。

* 人物与好感度设置入口改为人物档案卡片内的描边按钮，跳转保留 Bot 与群范围并定位到关系与好感度分组。
* 修复跳转到配置分组时误滚动外层容器导致的半屏空白。
* 修复提醒编辑弹窗在任务列表刷新失败后仍可点击提交且无反馈的问题，保留已填草稿。
* 修复旧版记忆设置链接丢失 Bot、群范围与锚点的问题。
* 统一学习分区和记忆二级分区的标签尺寸与浅灰轨道，模型价格明确标注输入、输出与单位。
* 模型库移除重复的当前提供方文字与列表底部配置文件路径，路径收进更多操作菜单；上游模型数量与已注册模型区分显示。

### 提交明细

### Added

* feat(preferences): 支持自定义本机界面字体 ([cfaa408](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cfaa408049007f12d2404afb8072f781fdd16c35))
* feat(preferences): 精简同步反馈并扩展自定义外观 ([c61b3df](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c61b3df2cd113070360ef771b3de176e9e279d93))
* feat(ai): 支持 MCP 服务器启停、连接测试与工具发现 ([630b0a2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/630b0a2cd133bd46ba886d55080533e58e6c820a))
* feat(ui): 优化 AI 观测与配置导航及保存体验 ([f68200e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f68200e63f6007476833d8867dab27153caae8bf))
* feat(ai): 任务失败直达日志报错归档 ([bcdfb7f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bcdfb7fbfffd8d68e9b5c84ea568aad72592b261))
* feat(preferences): 同步控制台偏好与服务端背景 ([502793e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/502793e352d1b20c8ca3a9c94a38f8f5ddad2117))
* feat(media): 增加 Redis 设置与队列复检 (#145) ([8bf0d19](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8bf0d19b29788eb32d70e77537b13156f6c0339a))
* feat(ui): 将社区投稿并入统计与语料工作区 ([0bf8dce](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0bf8dce9361a2f8bd93c9909740beb0eceb8ab15))
* feat(ui): 新增动效偏好与外观方案并整理布局 ([e1adad8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1adad8ad2e0d8392dea440e3d246c7966683f9e))
* feat(ui): 增加侧栏导航布局与本地背景偏好 ([d26e045](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d26e045f74e146cda871d472094b94252fe25626))
* feat(plugins): 版本管理页与插件版本选择 (#144) ([27268ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/27268ada0c07a3bbcccb87f9d28ed0dd6b245083))
* feat(dashboard): 展示 Docker 容器性能与环境 ([af002ee](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/af002eea0d6eca708bde707d65146d8e0ed3a1cc))
* feat(update): 区分 Docker 覆盖更新与镜像更新指引 ([258a2ca](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/258a2ca30b514862ce8025ffb586d2a0960a4ec7))
* feat(media): 优化运行日志筛选与实时跟随 ([b489c16](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b489c16cc9578cd663638621c0d977370257303b))
* feat(media): 展示 Redis 来源、安装确认与恢复状态 (#143) ([8cb8809](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8cb8809723c0510b867985af103449b30ec063ee))
* feat(media): 恢复安装进度并展示能力自检 (#141) ([d42030c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d42030c25d38b8660e720100c29ba02597490492))
* feat(media): 点歌与翻唱优先展示歌名歌手 (#142) ([1d4f94f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1d4f94f66ec5b22962cc2e978fbe9aa7b3b237fd))
* feat(media): 完善安装预检计划与确认 ([3a31c80](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3a31c8085113f26d675dadf1ebbd6a8ef767c812))
* feat(media): 增加能力就绪检查与安装接线体验 ([670e231](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/670e23170af07e511fa8b5db450fb34b99061f9f))
* feat(ai): 展示媒体任务阶段进度 ([1fcc20a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1fcc20a50bad2d984c8430d8cdf6f69dd452cad5))
* feat(ai): 任务页新增媒体任务观测视图 ([e97c6e5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e97c6e5a1c43645b38f4fa2d10f2c6b71bc742e6))
* feat(ai): 优化工具目录与详情配置 ([8946cf7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8946cf78596b66a40ec02161fcb5513aa4d1f747))
* feat(ui): 固定页头与工具栏，正文独立滚动 ([dc6898b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dc6898b2fa4c3912391fda9458ff5bc51d0d3d31))
* feat(preferences): 展示界面字体状态与下载入口 ([dc76d12](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dc76d12060786ef2974e5127bfb19fadb9b1b3ba))
* feat(plugin): 优化插件配置与治理弹窗 ([c034a22](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c034a22f37d00a7173ceca95939a1f89ce3efb09))
* feat(ai): 精简 AI 配置与任务编排界面 ([aa5762a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/aa5762a4de0575cfc1fe7a935b4b8e6801fdbbdd))
* feat(charts): 数据看板默认汇总所有账号 ([64c86dc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/64c86dca56c1b7bd194c57c438f50084eeb1edf9))
* feat(ui): 统一日期范围选择与快捷项 ([b22b06d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b22b06d25ae2567238b153b06f5851ecaf689868))
* feat(ai): 按功能页迁移配置并新增配置检查与预设 ([6a95c6e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a95c6e55efad2fd253a03c7abad725eeb520c14))
* feat(memory): 补充人物与图谱记忆设置入口 ([f6443f4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f6443f47f8909f6410ac48e7944d1a83e441d07c))
* feat(memory): 将记忆与向量设置迁入记忆页 ([f3b6df8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f3b6df80f639a48f01fdf8f4a6fc7832011cbf2d))
* feat(memory): 按任务层级重构记忆工作台 ([bf371f2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bf371f270f40ce6a6fee5e3441daf1026ecb4e36))
* feat(memory): 区分偏好关系并管理会话回顾 ([9337cf6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9337cf6cd064161062a5a46a73ea261a9eeb93f3))
* feat(memory): 展示记忆沉淀与审核记录 ([6e8334c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6e8334c13ccae6736c41c8db3c0fb36362e76d6f))
* feat(knowledge): 自动准备知识库并展示进度 ([93bc4bd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/93bc4bd5e68cdb9bc98d144d417b914879e5c739))
* feat(llm): 自动发现模型并展示能力 ([31ba49e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/31ba49e6ec198fd7d0e6330f6668f1b26ed2431b))
* feat(media): 引导媒体服务安装与启动 ([81dfb4a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/81dfb4a673311e8f28a946a77bc9589b1c72c9e0))
* feat(plugins): 在插件列表提供依赖修复入口 ([37df516](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/37df516e9575b01bcf5e1fa8a63a2d52478f67c8))
* feat(memory): 引导本地检索自动启用与故障恢复 ([e1963bb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1963bb278852fdb11081c822b7ec108134616a0))
* feat(memory): 简化记忆检索配置与测试 ([d5685e7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d5685e740923b6b0108521c7e020a726e946e994))
* feat(ai): 展示配置来源与待保存摘要 ([fae9277](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fae927755a7cbc8362b4a003d5efb92d0947a94b))
* feat(ai): 管理主动跟进任务 ([4bdddad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4bdddad94e1d677c9d9701711a91de39d91085f7))
* feat(ai): 任务工作台支持分栏与移动端独立详情 ([d9217a0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d9217a01da1e611fb1cfbca2c87dd3b86fdd948f))
* feat(ai): 支持配置主动跟进每日上限 ([6ebe520](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6ebe520e4222e8d1a4e347a179096ac9a1691213))
* feat(ai): 展示工具可靠性与重试效果 ([0350bf0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0350bf02c7c73fa4474486e728d96bc7abd5c896))
* feat(ai): 展示工具重试策略与空查询状态 ([033d281](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/033d281d4250fb6bfdb730de38d34e5cea5841a7))
* feat(ai): 展示后台调研执行进度 ([c51bc85](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c51bc8584b1f2227d9c4da2bbafb798fcd6b8313))
* feat(ai): 提醒列表支持暂停与继续操作 ([3e6f0ba](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3e6f0ba35f99ffcfc334bfde3f67c33900ba35d9))
* feat(ai): 按执行轮次展示工具轨迹与失败原因 ([225ed39](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/225ed39e6ec2e474464abdb881d3055f9756f804))

### Fixed

* fix(webui): 防止浏览器误填配置并完善更新页筛选 ([ce3bdb4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce3bdb4f9df19eea68915913fdf4f26a57514da5))
* fix(ui): 统一指针与键盘焦点描边 ([64d1d8f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/64d1d8f5a1e113e6b0496072da92eb42fd5ee747))
* fix(ui): 刷新时统一控制台加载提示 ([d4e8167](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d4e8167effa6ae989490f258a65edb9a5c52a079))
* fix(ui): 统一运行分区刷新与标题操作 ([62248df](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/62248df3e9e53007f5d4fae12ca17e3d603d4111))
* fix(ui): 消除任务列表首行重复留白 ([8d2564e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8d2564ed25d354c1975f33714408222c1215d5f9))
* fix(webui): 为 MCP 工具目录增加服务器管理入口 ([c61c175](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c61c1758e8edd868714f1c1a6af663cec0919297))
* fix(ui): 优化 AI 导航、任务筛选与人格状态标签 ([d58a593](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d58a5930f6d2c99a3c0f4fe4ed83df464be9c811))
* fix(ai): 整理回复诊断布局与人格调整边界 ([53c4900](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/53c49004b94da137af142e0d249f51ea1bdc6b84))
* fix(ui): 统一列表分隔线与社交筛选布局 ([b89a787](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b89a78722eb2ac31971568f5178c4e087eec9fd0))
* fix(ui): 优化媒体 Redis 卡片与任务列表详情 ([4d35307](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4d353075a82c6f436264de2fab2d1e243ef5ee35))
* fix(ui): 强化悬浮侧栏主题描边与层次 ([defb53b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/defb53b96d264dbb79d4e1dc28f04aa24cde474c))
* fix(plugins): 复用插件缩略图缓存并避免重复加载 ([b016652](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b016652a2bcff2daf3ea85d0768f00896928f9d4))
* fix(ui): 统一仪表盘版本标签与字号 ([5bb728a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5bb728a820855474348306aff387cd24d461ecf1))
* fix(preferences): 隔离偏好同步的并发字段冲突 ([e8be3a5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e8be3a5e9b7fdd2e30f7da78c8cc24fa34ee162a))
* fix(ui): 微调悬浮侧栏与正文间距 ([0a621cb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0a621cb8c20c9edf8d35a507e88d470c821afe93))
* fix(ui): 收短悬浮侧栏并统一工作区菜单间距 ([0fb1cfc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0fb1cfc443f99a927f4e36ad81adb6452391a9cc))
* fix(plugins): 修复插件头像与配置选择控件 ([2df60f9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2df60f9abe0e1e6ad74f8e58428646362bb930e1))
* fix(ui): 修复媒体设置锚点跳转导致主内容截断 ([71eb473](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/71eb473dbfcef8e04986c075730a0c2d800e17b6))
* fix(ui): 修复键盘误触与窄屏控件及状态提示 ([94b313b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/94b313b1154f7a524ab6266a3026fb694ba12495))
* fix(ui): 增加中文路由异常恢复边界 ([6bec070](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6bec0709e2047d499b8462e5406b1a2660f96e2a))
* fix(auth): 阻断未知首次设置状态并支持检查恢复 ([dac18ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dac18adbb6549ce69258aa0f9cc2e1e229d8eaf9))
* fix(dashboard): 精简版本号与更新状态展示 ([2c76143](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2c7614307427e1b0e1865efe1ef5de9e8384a3ed))
* fix(ui): 统一文件与偏好及报错卡片透明度 ([e4846a8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e4846a85ce645bbe80a251f0e1c33fc491a72166))
* fix(store): 优化插件商店卡片头像与移动操作布局 ([06248dc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/06248dc7474ec4463d12a6fafd3887231c1bc945))
* fix(update): 移动端宿主机平台标签铺满轨道 ([3e92f56](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3e92f56b4de90fb69c90ad5b62c6cfa6db418306))
* fix(media): 完善运行日志筛选与实时跟随 ([9f82d5c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9f82d5c1dc4cbf71036a0d2e98b0609bc964e6aa))
* fix(media): 简化安装任务进度与恢复布局 ([0b20a13](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0b20a1308e7944f46cbd7757d17a8edb6cc33fd2))
* fix(deps): Vite 开发服务器安全漏洞 ([b0aaffd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b0aaffddef28b7da56c877846c7fa54d25cd0a50))
* fix(ai): 完善媒体任务详情、失败诊断与投递耗时展示 (#138) ([7fc1f68](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7fc1f689d3c2322c900f0c424fbe96248c508127))
* fix(test): 对齐日志与媒体页面及基础控件回归检查 (#139) ([994b0c5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/994b0c5f6a2dd837170ccfb9a73d02dc553d5173))
* fix(ai): 完善媒体任务详情与故障恢复 ([c456184](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c45618421c38aaf8ee6d0f3faffc99f50932a252))
* fix(ai): 完善媒体任务筛选与窄屏布局 ([f2701e4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f2701e4f92db506e72092934565a5d46a95aab57))
* fix(ui): 统一普通与紧凑控件高度 ([32a8de9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/32a8de92d6f900e451fc30787b45d692251685f8))
* fix(ui): 修复窄屏筛选、分区导航与设置入口 ([f84b394](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f84b394906330c534905b926f9af7628ff1cdae1))
* fix(ai): 合并表情标注刷新与搜索入口 ([652baa4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/652baa4dcaaeb82d55de3dc0b457bf1633b681b0))
* fix(ui): 统一窄屏 Tabs 与筛选控件布局 ([d411bbd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d411bbd727b7e6eab48d7f29fca54432a447fb20))
* fix(ai): 完善工作区操作反馈与只读状态 ([0499fa5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0499fa5c325e89be8476d3b80df490f16aab494e))
* fix(ui): 统一配置分组缩进与帮助图标 ([58ee265](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/58ee26553020c70ca8b37e932cd5b089dcce65dd))
* fix(ai): 统一工作区交互细节与搜索样式 (#137) ([15a4999](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/15a499998d754e4877b196b2be6d60af71007c64))
* fix(ui): 限制窄窗固定正文的滚动留白 ([363405e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/363405efd89b32e68994b82b69e29f7f322d221b))
* fix(ai): 兼容未确认配置并更新拆分后的回归断言 ([76c083e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/76c083e4b20dc7cc2c159045b11e474e2c73466f))
* fix(ai): 提醒刷新失败保留只读结果 ([5fc392c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5fc392c943779d90b78b665664303ed09ee5b2ea))
* fix(ai): 明示会话维护与规则保存对象 ([cd22ada](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cd22adadb9eab55f8107f7237981b82b17beb994))
* fix(ai): 隔离配置保存范围并保护表单与原始草稿 ([6235b80](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6235b80e4adee3efe448a0799b1c7a97d2db2a27))
* fix(ai): 保留旧工作区链接的范围与锚点 ([87e46cc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/87e46cc38bc29c8a5bcbe9f0289844c17667067b))
* fix(ai): 明确学习设置未确认状态 ([f645027](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f645027d36a1cdc7e3325a613cdbf26101979785))
* fix(ai): 修复人物与好感度设置跳转与入口样式 ([453f966](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/453f966239541458d409479d7f24a57083ad4a4f))
* fix(ui): 修复配置说明浮层滚动 ([658eae8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/658eae8663a9a9599ee605261ab0139e6dfe7ea0))
* fix(ui): 补齐全站图标动效 ([14127ea](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/14127eafd3a62309604450d5fdc7dd074de9ad5e))
* fix(ui): 让毛玻璃标签页轨道跟随卡片底色 ([4d11f14](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4d11f14fdd3be7be37656005eeb75e02670fe7b8))
* fix(ui): 避免切换路由时停留旧页面 ([d8b9cd2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d8b9cd2b318b41475fa7b2b3780ccff03d5b3d29))
* fix(ai): 隔离全局页面与群聊范围 ([d4a09e1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d4a09e1316bb3a1df1400aadb81442589415d137))
* fix(config): 修复折叠分组标题点击与字段网格结构 ([f0ea5e5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f0ea5e591ecfb55683695f6733ddd1322798fc94))
* fix(charts): 让数据看板概览卡片跟随全局透明度 ([036c0de](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/036c0defb818288458301d2b0ec2ee3a4d0e54fe))
* fix(ui): 让配置分组标题跟随主题色 ([4bad436](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4bad436281dbb600334bb62191f5ea861282b6b9))
* fix(memory): 调整记忆页范围选择与分页工具条 ([fc353cd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fc353cd52fe6bf5bae4c2d4dccc4b755b4a90199))
* fix(memory): 记忆沉淀改用控制台组件 ([006d2f7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/006d2f7f3d49912ee9137a135bbe1ac3968d6bad))
* fix(ai): 精简提醒布局与工具轨迹展示 ([5ada350](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5ada3500166315c977445f9ed00bbb4488ca6961))

### Changed

* docs(release): 优化发行页说明文案 ([1007aec](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1007aec3aa8a64f8dc33f43d63ca3801f599db7b))
* docs(comments): 清理外部实现引用 ([12a9154](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/12a9154e388775155139d6800af935c4fdc539e5))
* docs(webui): 重写项目 README 并更新界面截图 ([b5e994e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5e994eac0e001d3dfcd194fb73ac2e4243f60d9))
* docs(agents): 界面文案统一不使用中文句号 ([63b5ada](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/63b5adaabba8e5135b80de8bca3032a5ff88a77d))
* docs(agents): 补充界面文案精简与句号约定 ([1eeb7ec](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1eeb7ecf98249bc41571990c4940f9bc7af4105b))
* docs(changelog): 记录界面优化内容 ([e446ea1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e446ea1e6683b1be05c4bcb62db5caa876ba6a90))
* perf(plugins): 优先加载插件图像缩略图 ([14ba831](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/14ba831bd9937641517a93cc00096e8743b5dab4))
* perf(home): 按需加载首页数据并减少重复请求 ([a36b458](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a36b4581b3ae208c62c7dd51074e8c3ba6ea9bb0))
* perf(build): 为静态资源生成 Brotli 和 Gzip 变体 ([63a2e5c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/63a2e5c8bffe1d58e219aca46154de9f0aa18bb2))
* perf(ui): 按路由拆分页面私有样式 ([4f91bfe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4f91bfe72966a75db36e18f651e7cbac964a3f14))
* perf(ui): 减少后台查询与重复版本检查 ([1ec1a0c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1ec1a0cac3e002d6111498f472fb2404c86ffe45))
* refactor(ui): 合并媒体服务连接与回调设置 ([d85ecc8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d85ecc8abb11189d66817d41f93c56f9c17bc39d))
* refactor(logs): 整合日志报错导航入口 ([cda8fdf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cda8fdf8804e335f72a86c6bd4d1978385507245))
* refactor(ai): 分离记忆查询控件与图谱读取 ([cff7158](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cff71581b5a708def040537a8573d14343b9f36f))
* refactor(ai): 重整表情标注与观测工作区 ([1e3471b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1e3471b77a55b8fb01b5b669f1c51bc9d166d658))
* refactor(ai): 拆分对话约束与回顾并保护记忆草稿 ([c8d5ec9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c8d5ec90958887b3cc8a43d18d27abd75f963c47))
* refactor(ai): 分离模型库及上游能力展示 ([1588ae9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1588ae987d501fd16966f3ad4e4787b73f7d0674))
* refactor(ai): 统一记忆导航与记录阅读工作区 ([0a53260](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0a5326049df333fb13e74f835cb39f1ed9eaf331))
* refactor(ai): 分离回复诊断片段并保护草稿 ([f6c32ee](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f6c32eebb4590ea251e242299ae2ec7a541db437))
* refactor(ai): 拆分会话记录并保护操作范围 ([9da6388](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9da63884b23ee9e0523e1e67ef3c88f4ab23f9c0))
* refactor(ai): 独立配置内容分区与原始表单 ([33f78f7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/33f78f75296ec1ba750d35f592ad6adc7990f6bd))
* refactor(ai): 拆分模型定价、任务编排与 Ollama 分档 ([dbfafa2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dbfafa2c369f37feed7660a591df9abcf7e542e1))
* refactor(ai): 重整学习工作区与独立样本面板 ([3b0f24c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3b0f24cd98edd63bcbf48da0c0fd2b652b7bda66))
* refactor(ai): 统一工作区分区导航与配置刷新边界 ([067405b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/067405bfffceb636f1014bea9d85d38b035412fa))
* refactor(ui): 精简工具栏选择器 ([9067cc2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9067cc24fe8affc379ab22e612eb67238800200b))
* refactor(ai): 重整 Ollama 运行与分档入口 ([64ebbd5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/64ebbd5b34570fde84f0a968d34ce3bccdc92470))
* refactor(ui): 移除全站界面文案中文句号 ([956e054](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/956e0542c8cea11c52b38cfa06fe92c4dc9070eb))
* refactor(ui): 精简全站页面与表单文案 ([99a0707](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/99a0707a509ac0f741103041015667111b6e82cb))
* refactor(ai): 优化模型发现与上游能力展示 ([3fabda6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3fabda6939d8a4994378681fd6c73a9c93655795))
* refactor(ui): 精简镜像源配置与仓库列表 ([ac98bad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ac98baddcf1128ecef8c8c86e7728ce7f9e869c1))
* refactor(ui): 为图标和图表细化交互动效 ([2e1e507](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2e1e5070fb2548754a58362c88873138f7f30979))
* refactor(ai): 统一表情标注筛选分段控件 ([086081b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/086081b5a5e8afa03ac4de1cb4e42d6008e138cb))
* refactor(ui): 统一插件列表头像与紧凑布局 ([38e0615](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/38e06158c1d8274df6ede99ec64e41f77be8495d))
* refactor(ui): 统一页头与工具条控件高度 ([675ec05](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/675ec051312e54c891b4c47381981341e25875e4))
* refactor(ui): 添加按钮与标签页的悬停回落反馈 ([646b449](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/646b449255311ecb5af4a5ef5adc22e0e80fc4f1))
* refactor(ui): 简化未保存草稿确认框 ([d950308](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d950308e943ef10fcab15b6c96f0b1eb429bc510))
* refactor(database): 精简分区切换轨道 ([684a026](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/684a02616c6511a951140dd6dce251431a34ef41))
* refactor(ai): 简化学习与记忆页布局 ([fb73ac1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fb73ac1d2d9227e2b10eb34a859ba58c7300ef1d))
* refactor(logs): 优化运行日志的分列与换行 ([0c9e080](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0c9e0808bae1b7aeeca067c2b79ec41ee21fabe8))
* refactor(ui): 媒体配置页改用顶部标签导航 ([e94aa5c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e94aa5cd77fa3989352a81dad3047ec7a547bc54))
* refactor(ai): 简化会话记录筛选与布局 ([dfef74b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dfef74b2549323bf1a91c033a9b2cb74cc35f693))
* refactor(ui): 重排媒体配置并升级通用配置组件 ([17b0e5f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/17b0e5f38e123fb002f623cc823c623e139b7d80))
* refactor(ui): 统一分段尺寸与选中反馈 ([90e86e0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/90e86e0e63a89c0a4a332ddd9e192bd3fa0e29f1))
* refactor(ui): 收紧全站工具条并统一卡片反馈 ([e70ec27](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e70ec27cf7e9fe50bc1482e4588a9a29a2bb0c54))
* refactor(ai): 重排配置组件并改版联网搜索设置 ([13300c7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/13300c72569a10542798e10b4efb7c77cd1a31e5))
* refactor(ai): 按 GsCore 风格重构 AI 配置页 ([d92af35](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d92af35c02e5b3c0e4ce9ba0207bcbcdbf288a7d))
* refactor(ui): 统一状态与版本标签样式 ([f3901bb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f3901bbff67bb9fbfd1b4b6ad87b67c62c928824))
* refactor(ui): 统一浮动操作提示样式 ([f5768b5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f5768b50a43d25caaf216867c27cddbaa7f34a9f))
* refactor(ai): 按后端元数据渲染配置表单 ([42f99cb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/42f99cb76c466065b02e5f3a8828dd97178fae4c))
* refactor(ai): 收拢配置字段表面并移除残留项 ([5b64f18](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5b64f18908416484e8a2bf7e03efb9e339de2190))
* style(update): 对齐自动更新通知账号选择 ([569e4fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/569e4fbb1ed00f4197753dfed5a30f1d07642d60))
* style(update): 重整自动更新布局与插件策略选择 ([7ce9b90](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7ce9b90b09e31d748a748f554142ed9ea73fe230))
* style(home): 移除首页重复更新行动条 ([8641657](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8641657666d7371e7eb7da1d1731c88c9af80bb6))
* style(ai): 统一快速预设分段与数量标签 ([4cf5858](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4cf58586476475270c88132e09cb9d97510337f7))
* style(update): 统一更新页导航与插件版本列表 ([b12a5fe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b12a5fe5309c2c88b1255bc09b672000505a3f8d))
* test(ui): 同步入站调度与状态提示回归断言 ([c116359](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c116359fb0920d518d8150596a41d9712c8ba6de))
* test(home): 对齐账号在线状态与社交数据加载断言 ([c4dda4d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c4dda4dea7a1a60ae18b56f22ceb748d4bb31f18))
* chore(ci): 提供开发版构建产物 ([364a3d9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/364a3d956d6d0b30f998e22242aa7745f68405ab))
* chore(ci): 使用 Node.js 24 并行检查并在发版前复用 CI ([202b72b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/202b72b8764b34553b6b201b6768abe6fe5ad912))
* test(ai): 覆盖工具策略切换草稿与独立提交 ([430d8fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/430d8fbb787c479254a064a8e77e2fa2bed5a6bf))
* test(ai): 校验全局标注操作与刷新结束 ([2a3c72c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a3c72ca43179517f29465486a0fa25bfe306a4e))
* test(ai): 覆盖原始草稿冲突后的重读确认 ([fb5f607](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fb5f6078b953609db455551c18e8115f8c2d4372))
* style(ai): 整理记忆记录模块格式 ([0f7e591](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0f7e5919ba72508468ffec818db9c1fd45f201e3))
* style(ai): 优化回复习惯四项分布布局 ([7b8f7f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7b8f7f3123ebf8589071038f8efc493f501af2a3))
* style(ui): 费用币种符号跟随强调色 ([2f86005](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2f8600576c1b6c0b55d7577410605b09edc7a6f7))
* style(ui): 统一费用币种选择样式 ([bf5a19b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bf5a19bf73b2d7ad25affa2d19db1835e41921d7))
* style(ui): 收紧统计与语料和文件管理间距 ([0308996](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0308996b35c17cf96ff8f69813ab8639bba2332a))
* test(ui): 同步媒体配置页顶部导航断言 ([821b547](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/821b54763491ca0cb106e7ca997e594f7959ec14))
* style(ui): 统一配置分组层级与浅灰标签背景 ([22fe9b0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/22fe9b03199f0bcda4ff4c4e747e384d396d5f1c))
* style(ui): 淡化插件列表外框并将锁图标移至开关左侧 ([cd49070](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cd49070d1a29a3e234ce5c2849c75788d8821b46))
* style(ui): 调整插件列表双列布局与边框透明度 ([6ea1adc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6ea1adce66ef0fac853509e88c45fff85d0b3e43))
* test(ui): 同步按路由拆分后的样式检查 ([2b68a5b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b68a5bbaa9d552a93c6f9283ed05fa1db5ace80))
* chore(ai): 移除学习返哺配置与纠错入口 ([0481d07](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0481d07249d2735d9aba4b993abf96dda62e18d9))

**完整变更**: [`v0.9.37...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.37...HEAD)

## [0.9.37] - 2026-12-16

### 更新公告

- 需要 Bot commit `d9b0e687859bd5634b008fb03f72609e9f993cfb` 及以上（Bot v4.5.0 已包含）；旧版 Bot 请勿只升控制台
- **AI 工作区**：
  - 重整 AI 工作区导航，群记忆、人物关系、表达学习、人格与接话策略分区更清晰
  - 群记忆支持按群浏览、内容更正与图谱查看；人物档案合并展示关系备注、好感度与人物资料
  - 新增跨群「群表达学习」视图，可搜索、编辑、删除语义样本并重建画像
  - 新增 AI 表情标注管理页，支持筛选、预览与清理已有标注
  - 记忆与向量设置集中展示，向量状态支持按群回填缺失或模型不一致的历史记忆向量
  - 人设配置支持清除指定 Bot 或群的覆盖并恢复继承；优化接话策略、调用限额、工具目录与 MCP 管理布局
  - 支持按群查看智能对话用量与任务明细
- **群黑话与互通组**：
  - 新增群黑话审核页，可查看、修改、删除群洞察学习到的词条
  - 新增互通组管理页，支持创建、编辑、删除互通组并查看群范围解析结果
- **提醒与日志**：
  - AI 提醒页统一展示提醒、会话唤醒和历史任务记录，补充失败原因与实际执行结果
  - 更新或插件配置失败时可直接跳转到对应诊断日志
- **插件与配置**：
  - 插件列表按收藏与来源分组，切换插件改为紧凑网格；手机端使用精简卡片并优化菜单布局
  - 配置表单统一章节标题与分隔线，完善保存反馈与草稿保护
- **控制台体验**：
  - 统一主题层级、阴影、状态标签、按钮与轻动效
  - 重整偏好分区并支持外观即时预览；登录页支持验证后更换密钥
  - 全站优先使用 MiSans 字体
  - 重整社区部署统计、协同与语料页面，以及图表看板、存储与备份、媒体服务概览、更新与自动更新页面

### Changed

* feat(ai): 统一 AI 提醒页名称并展示任务结果与历史记录说明
* feat(ai): 记忆设置集中展示自动沉淀、IP/人物偏好、图谱、关系好感度与淡出命中配置
* feat(ai): 向量状态新增「回填记忆向量」按钮，分页补写历史缺失或模型不一致的记忆向量
* feat(ai): 重整 AI 工作区导航、学习记忆页面与用量统计
* feat(ai): 新增群表达学习、AI 表情标注、群黑话审核与互通组管理页面
* feat(plugins): 插件列表按收藏与来源分组并支持紧凑网格切换
* feat(webui): 统一配置表单样式、主题层级与偏好分区，重整日志、更新、存储与媒体页面

### 提交明细

### Added

* feat(plugins): 将插件切换改为紧凑网格 ([8a406f5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8a406f5efa80dcffd654967425c7e0b268289b8b))
* feat(ai): 支持按群查看用量与任务明细 ([58884bf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/58884bf39f5defa2a5da5057f8937f719e77694b))
* feat(plugins): 按收藏与来源分组展示插件 ([4bca8ff](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4bca8ff046489f4cec890967989d50bc3afb21c2))
* feat(community): 整理部署统计、协同与语料页面 ([bb0f2a9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bb0f2a972cd16252bf7d6a78ab7e4e144f6e946b))
* feat(ai): 图形化回复画像并整理学习证据 ([11aa609](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/11aa6095f6c550c7168e584f1c6f548d8e0d5188))
* feat(ai): 增加表情预览和单条标注清理 ([49666ef](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/49666eff19549e7b8def712e4cda0f09ed1d31bc))
* feat(ai): 独立表情标注入口并整理回复画像 ([b99434c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b99434cac79a8082cd13c656026c60ce8f7e5799))
* feat(ai): 集中记忆设置并提供向量回填入口 ([b0e5e72](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b0e5e727127248fe91eb3e00621c4584c5d5b8ea))
* feat(ai): 收敛记忆与人物入口并移除场景正反例 ([181606e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/181606e129e153fd0e3798535a29a78459f230f5))
* feat(ai): 重整群记忆与人物关系页面 ([a37055e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a37055ef4f15fdc2999d0d8425b72c95a5604bcb))
* feat(ai): 精简表达学习分区与维护入口 ([7dd9c5e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7dd9c5ed25e228c91f1626c588efec1ebb572ecf))
* feat(navigation): 增加 AI 工作区入口并统一标签对齐 ([b34295a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b34295ad884d7f7228b21f329178dc5c315fee83))
* feat(plugins): 优化手机横卡与桌面行点击编辑 ([6a7c55e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a7c55e58be5fa4c728ee780680000e040948fee))
* feat(plugins): 手机端使用精简插件方块 ([b5a2538](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5a25383981e27ff71dd5bc992e9f213fa3b1baf))
* feat(auth): 优化登录页并支持验证后更换密钥 ([e94118b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e94118b684c1288b0419897fd55e62517326bafc))
* feat(logs): 从更新和插件配置失败跳转到诊断日志 ([e709898](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e709898fe7335bfeff60a32af35b2799e8d21010))
* feat(preferences): 重整偏好分区并加入外观即时预览 ([52c9780](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/52c97803981142bb783f60b05df8645f98b728b5))
* feat(ai): 优化会话列表与对话阅读布局 ([a4ef91b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a4ef91be14a135a077f32726d9a7ff6881dea243))
* feat(database): 重整存储分区与备份入口 ([af38341](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/af383415e84d97193c95241fa981c77ae088dc41))
* feat(media): 增加服务概览与媒体功能入口 ([46c550d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/46c550d7d85f5f70a17e0dd7cb923c08901870bc))
* feat(charts): 按概览、趋势和诊断组织数据看板 ([b2944c6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b2944c62b468f76bcb52e8e003ae9b5b2d690705))
* feat(webui): 完善 AI 子页并统一全站文案 ([73affb2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/73affb2d8260a5e364b690a2f0ae1237e7ad9e7e))
* feat(ai): 优化工具目录与 MCP 管理 ([6cfd2fd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6cfd2fdc54ae8e5f69a90696e7b8be8d904d40dc))
* feat(ai): 重整运行概览与用量统计 ([34c66a9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/34c66a9fe899864835bb82e471d456b6be17c481))
* feat(ai): 整理记忆与向量设置 ([820b950](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/820b9506a3a0c9a5e2c51f5fea1d4f29f421f9e9))
* feat(ai): 重整调用限额并展示今日用量 ([7129ac6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7129ac6a98f71534cd9ab2807b913d2cddf2655f))
* feat(ai): 重整接话策略与选项卡层级 ([549326a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/549326a7645dd452ac2464c3d6684f562b8366d6))
* feat(ai): 重整人格配置并支持恢复继承 ([55eadf2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/55eadf2d0b5114d4c50e2487748282b3cea64234))
* feat(ai): 优化学习快捷开关与移动端布局 ([f6918fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f6918fb135a4b89093192a5f3f0fe3ff8197fd46))
* feat(ai): 优化学习与记忆工作区交互 ([9cb2536](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9cb2536ce9b9df9a970ec9989f709e407c51969c))
* feat(ui): 全站优先使用 MiSans ([10f0cda](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/10f0cdaa457d5f901b2d280f5596a31d2234a202))
* feat(learning): 新增群黑话审核与互通组管理页 ([52025c4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/52025c43c1487521b449437caf7755eda1241031))
* feat(ai): 重整 AI 工作区与学习记忆页面 ([4e6e19b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4e6e19b03282fdfc4d21d4236165ba680a883afd))
* feat(governance): 支持记忆条目内容更正 ([fe300ff](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fe300ff04f9f4ced6b7c8009c9288356e44b852a))
* feat(governance): 新增群表达学习浏览与样本编辑 ([83739e8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/83739e854984f1bfb85bb17502d757ec63034f6e))

### Fixed

* fix(plugins): 修复插件切换滚动并压紧配置弹窗 ([523f223](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/523f223aff08f5cd1e61b9e269e7a7597a572505))
* fix(community): 在线版本分布统一 v 前缀 ([e36945c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e36945c7e2aa4e9581535927b2e6d375a0bcbac0))
* fix(ai): 按群回填记忆向量并明确远程数据发送 ([881c17c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/881c17c9ddc8e9a882e2ef752cb48ae62e269ab7))
* fix(ai): 修正提醒页到期投递文案 ([266861f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/266861f187163f1b5c2275eca9c187bc743a56f6))
* fix(ai): 恢复工作区页面交互 ([4b937ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4b937ad32edd53d2f562590da20c4f542228cd5f))
* fix(ai): 明确提醒任务观测范围 ([3e60721](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3e6072164797d5bc1d84c78f4dda58d158be579c))
* fix(navigation): 移除移动端顶栏搜索入口 ([e3c8ba7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e3c8ba763d742d456086651da9498ccebf6fe007))
* fix(plugins): 将方块菜单固定在右上角 ([1e49b4a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1e49b4a571e4b33286e4adf4351a382775ce6ec6))
* fix(plugins): 完善配置保存反馈与草稿保护 ([1385e03](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1385e03406a900b4f739481709134d6807031241))
* fix(webui): 统一确认反馈与轻动效 ([99980bd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/99980bd9dfe8fc75a2109f6414c20f13b8bf1f73))
* fix(plugins): 对齐插件列表操作并优化移动端菜单 ([08f8eb6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/08f8eb6b5b18b08aae1833d694470b0ec4b530b4))
* fix(webui): 统一侧栏折叠图标并完善偏好提示 ([9a35a92](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9a35a9241b4943c8fe3c5e651639e622f5619f54))
* fix(plugins): 简化列表与商店操作并对齐弹窗按钮 ([98bc5b3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/98bc5b3b64aecbf52f3d5f7ad68bf904178bda31))
* fix(update): 明确更新状态、重启提示和自动更新设置 ([21d20f6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/21d20f60c69a1279aed05a8407d47155c06a604e))

### Changed

* perf(plugins): 优先加载轻量图标并简化手机列表 ([b9b4e95](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b9b4e9533f614ca6c6c6ff0ecd6216122e257c02))
* refactor(ui): 统一配置表单的章节标题与分隔线 ([bac6db0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bac6db028103e4e56d802eee117de76184a2b61a))
* refactor(ai): 精简记忆查询与维护入口 ([11b666b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/11b666b0a0ddc23c7e56544d95f19a70b44a9c2e))
* style(webui): 统一控制台主题层级与阴影 ([760194d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/760194dc4949d8c8c92682c868f57c42558af4ce))
* test(logs): 区分普通和诊断入口的日志来源 ([3cd7e0f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3cd7e0f5fa75523509084da50364a2c774e827c4))
* style(webui): 统一区分状态标签与普通信息 ([fb79381](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fb793817d30249632d070019f9c02e1767060a4d))
* chore(api): 同步黑话词条控制台类型 ([d8f1201](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d8f12010005a255e8891b390c6443baadddd2e44))
* chore(api): 同步相通组控制台类型 ([f26e18d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f26e18de7afd2e11118e7107ecc3ee3c609ca5d0))

**完整变更**: [`v0.9.36...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.36...HEAD)

## [0.9.36] - 2026-12-15

### 更新公告

- 需要 Bot commit `5188c12b4b2f72df50ec89343a2628db4f6562d0` 及以上（Bot v4.4.7 已包含）；旧版 Bot 请勿只升控制台
- AI 观测重整导航和概览；Token、请求次数、费用可按任务、模型或提供方查看
- 模型配置拆分连接与模型库，优化计费规则和任务编排的编辑布局
- 插件列表改为单列，可在配置窗口快速切换插件；桌面插件商店简化操作
- 统一按钮层级、控件圆角和键盘焦点；改善手机导航、工具条和首屏加载
- 数据库可选单机 SQLite，保存后重启生效；联网搜索补齐 DeepSeek 和 Keenable 配置

### Added

* feat(config): 支持 DeepSeek 搜索密钥配置
* feat(db): 数据库后端支持选择 SQLite
* feat(plugins): 支持在配置窗口快速切换插件
* feat(ai): 重整观测导航与用量统计分组

### Fixed

* fix(config): 联网搜索分组补齐 Keenable 搜索密钥
* fix(deps): 更新安全审计告警依赖

### Changed

* perf(webui): 加快页面首屏与路由切换
* feat(store): 简化桌面插件商店操作
* feat(ai): 优化任务编排、模型计费设置与编辑布局
* style(ui): 统一共用控件圆角、键盘焦点与按钮层级

### 提交明细

### Added

* feat(ai): 重整观测导航与用量统计分组 ([337c8f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/337c8f36f6ff883301b4772744e92ea0e3e4b16c))
* feat(ai): 优化模型计费配置与编辑布局 ([870c8a9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/870c8a92e89761dbc4091f2c9bc0a30d3d7ba73b))
* feat(plugins): 支持在配置窗口快速切换插件 ([0327b27](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0327b27c92c57a228fbb6411038c531e23c3d64e))
* feat(db): 数据库后端支持选择 SQLite (#136) ([bae7d28](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bae7d281b67d863bd08a259abf86c1a0281c14a2))
* feat(store): 简化桌面插件商店操作 ([c8448ba](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c8448baf5d1ac0379eac52f8a5f96fd4db8adc6c))
* feat(ai): 优化桌面模型配置与任务分工 ([1b53a78](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b53a78e40d7a41e911168a849077f17682fd71b))
* feat(webui): 移动端底部导航与桌面导航优化 ([57756e7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/57756e765f5378cc8885128be4d0913fa0763b8b))
* feat(config): 联网搜索分组支持 DeepSeek 密钥 (#134) ([041e8f5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/041e8f530f7987289cacc45bf0e23cb85def1fe0))

### Fixed

* fix(webui): 联网搜索分组补齐 Keenable 密钥 ([6a54f4c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a54f4c0314aa725930f0975b261400ec6606a9f))
* fix(webui): 统一手机端工具条与商店双列布局 ([fab02c9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fab02c9c36a85f1b8760ad46239c05808b14b392))
* fix(webui): 优化窄屏操作区与首屏加载 ([cdf445d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cdf445dbaf7418943b8fef46e32350163254e587))
* fix(deps): 更新安全审计告警依赖 (#135) ([4dabc96](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4dabc96b900e73cacea40b3e1821755260e62c85))

### Changed

* perf(webui): 加快页面首屏与路由切换 ([0af7444](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0af7444c697e26d636f6bb565df797b1767623ed))
* style(ui): 统一主次按钮层级 ([3081732](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3081732d0c03af5491c6de316e93a62cd554874a))
* style(plugins): 将插件管理改为单列长条 ([6423c1f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6423c1ffcd478bdebd30b20a13c95253cded26e4))
* style(ui): 统一共用控件圆角与键盘焦点 ([0d775fe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0d775fe46bc576faffa0253ae248f1da34617bf2))

**完整变更**: [`v0.9.35...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.35...HEAD)

## [0.9.35] - 2026-12-14

### 更新公告

- 需要 Bot commit `5c5ee63c577b6af43674559a80b3f04f2adf575a` 及以上；请勿只升控制台
- 窄屏下插件更新、安装和删除确认等弹窗恢复居中尺寸，内容过长时在弹窗内滚动
- 工具条中的保存、导出、刷新等操作固定在右侧，筛选内容可横向滚动
- 毛玻璃下工具条固定操作区改为圆角玻璃托盘，不再出现突兀白块

### 提交明细

### Fixed

* fix(webui): 收敛窄屏弹窗与固定工具条操作 ([6b05e18](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6b05e189f2ac560fb7ece596142890629290c797))

### Changed

* test(webui): 对齐工具条固定与玻璃断言 ([d6353ec](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d6353ec4481d427c5f0cf0d95a245387448c3122))

**完整变更**: [`v0.9.34...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.34...HEAD)

## [0.9.34] - 2026-12-13

### 更新公告

- 需要 Bot commit `5c5ee63c577b6af43674559a80b3f04f2adf575a` 及以上；请勿只升控制台
- 配置编辑保留未保存草稿，并显示保存后的生效状态
- AI 观测保留 Bot 和群筛选；任务支持分页、按归属取消及本地提醒查询，提醒不会主动发送消息
- 修正搜索图标、窄屏工具条和删除确认弹窗
- 统一 AI 页签样式，更新品牌头像

### 提交明细

### Added

* feat(ai): 按会话管理提醒任务 ([26f02f0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/26f02f05aba556c311f2dbeced812fb60dabdffb))
* feat(config): 配置保存状态展示 ([28060fc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/28060fc5e7761c2dd75f3464f4fc8ef8b9371a6f))
* feat(config): 配置生效状态展示 ([0cedbf9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0cedbf9bb8999bca58dec6315e3b6a90a0c1e387))

### Fixed

* fix(webui): 优化窄屏控件布局 ([4d98183](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4d98183bfb3509b55217aae55e8a7c116034453e))
* fix(ai): 统一观测与治理页面控件样式 ([3d5c78e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3d5c78ecf505901fc41e3b7ce16c9ca9e166f7f5))
* fix(ai): 观测页选中标签文字可见性 ([04a18d0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/04a18d0fc8d2c19b1c900c4676598f71fe007dae))
* fix(ai): 观测页标签样式一致 ([fc528e5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fc528e5bc7e1fbeabfc073ff35487fa1553351b7))
* fix(ai): 治理页标签圆角一致 ([0498f45](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0498f45bf66c826a49395aa06d2e447ed3b5708e))

### Changed

* style(brand): 更新品牌头像 ([8eae945](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8eae945ad4257124ca0c8acc6b279db731fcd876))
* chore(openapi): 同步控制台接口类型 ([d670aba](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d670aba015e97a07d70becce74280396254a4544))

**完整变更**: [`v0.9.33...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.33...HEAD)

## [0.9.33] - 2026-10-26

### 更新公告

- 需要 Bot commit `5c5ee63c577b6af43674559a80b3f04f2adf575a` 及以上；请勿只升控制台
- AI 观测可保留 Bot 和群筛选；任务支持分页、按归属取消和新建本地提醒。任务操作需要支持新版任务接口的 Bot；提醒到期后可查，不主动发送消息。
- 控件恢复为 Radix/shadcn 实现，移除 HeroUI 运行时与样式依赖

### Changed

* refactor(webui): 恢复 Radix 控件体系

### 提交明细

### Changed

* refactor(webui): 恢复 Radix 控件体系 (#133) ([52ce04f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/52ce04f12ba58dbfe75da7534c81438b55260d77))

**完整变更**: [`v0.9.32...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.32...HEAD)

## [0.9.32] - 2026-10-23

### 更新公告

- 需要 Bot commit `5c5ee63c577b6af43674559a80b3f04f2adf575a` 及以上；最低要求与当前 WebUI 版本一致

### Changed

* fix(protocol): 关闭公开托管入口并保留通用 OneBot 连接状态
* feat(protocol): 协议连接页只读展示外置连接，托管操作仅在本机装插件时可用

### 提交明细

### Added

* feat(protocol): 协议连接页收敛为外置连接与本地托管 ([ea5c802](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ea5c802311598e7e1bbef5e7002f8e8f1acb6959))

**完整变更**: [`v0.9.31...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.31...HEAD)

## [0.9.31] - 2026-10-23

### 更新公告

- 需要 Bot commit `5c5ee63c577b6af43674559a80b3f04f2adf575a` 及以上；请勿只升控制台
- **群配置**：
  - 可为单个群追加屏蔽词，继承全局词库且不覆盖全局配置
  - 追加词受全局屏蔽功能开关约束
- **插件商店**：
  - 区分索引版本与已安装版本，刷新后同步显示最新状态
- 工具链安全升级

### Added

* feat(groups): 支持为单个群追加屏蔽词

### Changed

* chore(webui): 升级 Vite 与 Vitest 工具链，清除开发依赖安全告警

### Fixed

* fix(deps): DOMPurify 安全下限升至 3.4.17

### 提交明细

### Added

* feat(social): 群追加屏蔽词配置 ([df94344](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/df943444eb7e1ea40e42f65363dc736a03bf3ee6))

### Fixed

* fix(deps): DOMPurify 安全下限升至 3.4.17 ([ee96477](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ee96477c97f363b8f529eb4bf6a9d7b98537200a))
* fix(deps): 前端工具链安全下限 ([76881d0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/76881d0568c136ba2928ed0fa31b567040f3b755))
* fix(plugin-store): 保证商店刷新结果一致 ([017b3d4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/017b3d4c58ea3fefa42e5a8a733f9db2c52a61e3))
* fix(plugin-store): 社区插件版本来源区分 ([ef99b58](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ef99b5808eb010f1c514c5b0cdab3530cb5ae557))

**完整变更**: [`v0.9.30...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.30...HEAD)

## [0.9.30] - 2026-10-19

### 更新公告

- 需要 Bot commit `8cd3adfb4a24ebc128b89769c0cbe33d47470f5a` 及以上，兼容要求不变
- 修复 Safari 下移动端侧栏及遮罩高度不足、底部内容裸露的问题

### Fixed

* fix(webui): 移动端侧栏与遮罩完整覆盖视口

### 提交明细

### Fixed

* fix(webui): 移动端侧栏与遮罩完整覆盖视口 (#132) ([b7846ab](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b7846ab2558854bdc90a5cc0cbc1c7462dbeaf88))

### Changed

* docs(webui): 整理 v0.9.30 更新公告 ([9555b95](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9555b95a73b3a5f6d7f30b280c77a59c41b03327))

**完整变更**: [`v0.9.29...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.29...HEAD)

## [0.9.29] - 2026-10-13

### 更新公告

- 需要 Bot commit `8cd3adfb4a24ebc128b89769c0cbe33d47470f5a` 及以上；请勿只升级控制台
- 统一配置控件外观，优化移动端配置弹窗、下拉浮层与模式切换轨道
- 修复窄屏弹窗滚动、分组按钮对齐及下拉字段名称播报
- 保留键盘焦点提示，并适配减少动态效果设置

### Changed

* refactor(webui): 迁移 HeroUI v3 控件体系并升级 React 19 与 Tailwind CSS 4
* style(webui): 统一控件外观，优化移动端浮层与配置模式切换轨道
* refactor(webui): 保留键盘焦点提示并适配减少动态效果设置

### Fixed

* fix(config): 修正协议选项、实例配置边距与移动端配置弹窗布局
* fix(config): 让分组选择文字与展开箭头保持同行

### 提交明细

### Changed

* docs(webui): 整理 v0.9.29 更新公告 ([a3e8c10](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a3e8c10ffcd80757eb13e01d5639fb871ee78815))
* refactor(webui): 迁移 HeroUI v3 控件体系 (#131) ([f4e42a1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f4e42a17b0f525a213c20785aaa31eb38a2d1fce))

**完整变更**: [`v0.9.28...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.28...HEAD)

## [0.9.28] - 2026-10-09

### Fixed

* fix(plugin-store): 社区插件版本来源区分 (#130) ([fbf0692](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fbf069261610bfc446f5be1e9f7d4f5af5a6087d))

**完整变更**: [`v0.9.27...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.27...HEAD)

## [0.9.27] - 2026-10-06

### 更新公告

- 需要 Bot commit `8cd3adfb4a24ebc128b89769c0cbe33d47470f5a` 及以上
- 新增 Ctrl/Cmd+K 快速导航
- 标签页和下拉选项增加连续选中高亮，适配减少动态效果设置
- 配置未修改时禁用保存，仍可检测配置
- 明确好友与入群申请的跨页全选范围
- 数据库维护预估不再自动保存策略，失败提示更清晰
- 手机端页面工具条统一保持单行，超宽时横向滑动

### 提交明细

### Added

* feat(webui): 控制台交互体验完善 ([a6458b6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a6458b6c8dbd1dbf63b6e1add790b85bb541a7a2))

**完整变更**: [`v0.9.26...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.26...HEAD)

## [0.9.26] - 2026-10-04

### 更新公告

- 需要 Bot commit `8cd3adfb4a24ebc128b89769c0cbe33d47470f5a` 及以上；请勿只升控制台
- **配置编辑**：
  - 通用配置、插件配置、模型提供方和媒体配置增加未保存草稿保护
  - 刷新与保存中的旧响应不再覆盖后续编辑，切页前确认是否放弃修改
- **插件与实例**：
  - 写入后同步刷新目录与关联页面，避免显示旧配置
  - 旧请求不再回填已经失效的目录缓存
  - 模型提供方配置统一读写入口，保存后同步关联缓存
  - 插件搜索与分类随页面地址保留，返回列表时恢复筛选
- **日志与后台任务**：
  - 日志断线按事件位置恢复，重复内容去重并隔离旧连接回调
  - 离开页面停止观看安装、更新和协议任务，不取消实际后台任务，返回后可继续查看
  - 关闭或重新打开协议操作对话框时，旧请求不再触发过期提示和操作
- **界面与安全**：
  - 窄屏下插件、实例、协议和数据库操作栏不再遮挡内容
  - 数据库查询失败显示错误，不再误报为空列表
  - 初始化向导仅允许站内跳转，更新生产依赖的安全补丁
  - 清理字体构建中可由 WOFF2 替代的重复 WOFF 文件
  - 移动菜单支持焦点循环、Escape 关闭与确认框取消后的焦点恢复
  - 健康检查失败显示状态过期，不再沿用旧的已连接提示
  - 配置字段关联名称与说明，扩大触屏操作目标并保持横屏输入字号
  - 登录界面统一使用「密钥」称呼

### Changed

* refactor(webui): 配置与插件管理接入生成的控制台接口契约，校验异常响应并保留兼容字段
* chore(webui): 更新路由、HTTP 客户端、内容净化与构建依赖
* chore(build): 仅清理已有 WOFF2 对应文件的冗余 Fontsource WOFF 产物
* test(webui): 补充草稿、缓存、日志及任务观看生命周期回归，并接入 CI

### Fixed

* fix(webui): 未保存配置在切页、刷新和异步保存期间保持独立草稿
* fix(webui): 插件与实例写入后同步失效关联查询，隔离旧目录响应
* fix(webui): 日志流恢复、事件去重、鉴权探测与离页清理保持一致
* fix(webui): 任务观看和协议对话框停止后不再接收旧回调或重启提示
* fix(webui): 窄屏操作栏换行与数据库查询错误提示
* fix(security): 初始化向导跳转限制为同源站内路径
* fix(webui): 提供方配置读写统一收口并同步关联缓存
* fix(webui): 移动菜单焦点、连接状态、配置标签与触屏操作体验
* fix(webui): 插件筛选随地址恢复并避免窄屏配置工具条重叠

### 提交明细

### Fixed

* fix(webui): 移动端日常操作体验完善 ([2728a72](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2728a7251c84718a8dd7bb5169e180588e06f13e))
* fix(webui): 提供方配置读写统一收口 ([5319054](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/53190541eb7a15fcee2f90091e5b4b0c1e9c97d3))
* fix(protocol): 任务观看生命周期隔离 ([8dc404a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8dc404a0ce349410c603442802039d62e9e4267b))
* fix(webui): 窄屏操作与数据库错误提示 ([080f348](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/080f348a21e57fdd700527df0cc8404894f431df))
* fix(webui): 任务进度观看随页面退出停止 ([1715196](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1715196e25208277938d12a1a90ee7ee2c66812c))
* fix(webui): 日志流恢复与连接清理 ([421fab5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/421fab5d6313e391af01042f78d2558428852c1a))
* fix(webui): 插件与实例目录缓存同步 ([afba615](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/afba6158ba463578e5c3240c04e68590d5ebdecf))
* fix(webui): 配置草稿防止静默丢失 ([7be21f7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7be21f727e60c1c1b005682500e64a62eb63ae6e))
* fix(webui): 设置向导限制站内重定向 ([3d51281](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3d5128105ac2944991e4e158d7d92fcd7b371a83))

### Changed

* perf(webui): 字体产物移除冗余 WOFF ([ed88a1f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ed88a1f02b7254d0a51141a3e5dcae9cfa52c9b5))
* refactor(webui): 控制台配置接入生成契约 ([7fabc40](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7fabc4040c24f00b3c37fff7f6834792c99246f8))
* chore(deps): 路由与构建依赖安全更新 ([1d5776b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1d5776b4daf5c0c5351612db8385d402a3604e02))
* chore(deps): 生产依赖升级至兼容安全版本 ([7144491](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7144491ad48762232836b50e29199babad6ec217))
* test(webui): 测试基线纳入持续集成 ([5a09e6f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5a09e6f5176e0a4f2fd318935933bdf9cc355b2b))

**完整变更**: [`v0.9.25...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.25...HEAD)

## [0.9.25] - 2026-09-20

### 更新公告

- 需要 Bot commit `0547b2389a27959954863af32a44e6e7f1971ab9` 及以上；请勿只升控制台
- **任务编排**：
  - 新增记忆与后台任务：群事件记忆、群友偏好、IP 知识、记忆图谱、会话摘要、好感度判定、语义风格标注
  - 并入低级任务：改一次低档主备即全部生效，无需逐项配置；未配置时仍跟随提供方默认模型
  - 这些任务调用量大，低级任务建议选择价格更低的模型
  - 修正文案，说明低档覆盖范围与视觉选图独立配置

### 提交明细

### Fixed

* fix(webui): 记忆与后台任务并入低档编排 ([20a9999](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/20a99998b64237fc755e7f240bd7fbac03e87d03))

**完整变更**: [`v0.9.24...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.24...HEAD)

## [0.9.24] - 2026-09-09

### 更新公告

- 需要 Bot commit `0547b2389a27959954863af32a44e6e7f1971ab9` 及以上；请勿只升控制台
- **大模型配置**：
  - 提供方预设新增 Ollama 原生请求方式，思考模型直连对话接口
  - 定价规则支持多时段区间，可配置跨零点时段
  - 注册模型配置默认折叠显示
  - 统一大模型配置导航文案
- **媒体配置**：
  - 媒体配置独立为单独页面
- **配置页**：
  - 优化配置页操作逻辑

### 提交明细

### Added

* feat(webui): 注册模型配置默认折叠显示 ([1ee05d1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1ee05d183e11bfbd39ae9107a32e5b9cde8099c6))
* feat(webui): 提供方定价规则支持多时段配置 ([33cffdb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/33cffdb6813387a6b5da804a9a2b73e147af30c6))
* feat(webui): 优化配置页操作逻辑 ([689145f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/689145f542a31d70e9090be5f4854df9c466d583))
* feat(webui): 提供方预设支持 Ollama 原生请求 ([e618025](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e6180257ef95275a8381163df4feca4e3364d9c7))
* feat(webui): 将媒体配置独立为单独页面 ([a31f745](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a31f7452811731b84553a80954c02a3c4715c177))

### Changed

* chore(webui): 统一大模型配置导航文案 ([82b1d68](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/82b1d6818aa84a1c203635ea5eb94d4fabe48cf6))

**完整变更**: [`v0.9.23...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.23...HEAD)

## [0.9.23] - 2026-09-08

### 更新公告

- 需要 Bot commit `7f7073cde3562c030f1ae213e169f6d53c935574` 及以上；请勿只升控制台
- **语义风格治理**：
  - 语义风格卡展示当前读管线、v2 备份和实验熔断状态
  - 支持从「更多操作」回滚至 v2 读管线

### 提交明细

### Added

* feat(webui): 语义风格 v3 状态与回滚维护 ([65beb30](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/65beb301c4b18d351b01e464fbad95ad9085393a))

**完整变更**: [`v0.9.22...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.22...HEAD)

## [0.9.22] - 2026-09-06

### 更新公告

- 需要 Bot commit `568fe430848ed063cc1ab8841c1f12ce2530936c` 及以上；请勿只升控制台
- **黑名单审计**：
  - 数据库页「存储」新增「黑名单审计」只读入口
  - 支持查看全局用户、群、群内用户的拉黑 / 解禁历史
  - 展示目标、动作、操作者、原因和时间，并支持分页与完整行详情
  - 好友配置列表补充最近一次拉黑 / 解禁操作及操作者搜索
- **插件目录**：
  - 展示社区插件缺失的运行依赖
- **媒体服务**：
  - 安装区补充详细安装文档链接

### Added

* feat(database): 展示黑名单审计历史
* feat(webui): 插件目录展示社区插件缺失依赖

### Changed

* feat(ai): 媒体服务安装区增加详细安装文档链接

### 提交明细

### Added

* feat(webui): 媒体服务安装区增加详细安装文档链接 ([60821d3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/60821d3e599fe66a0bad66fd95a3baf95d7bcb8f))
* feat(database): 展示黑名单审计历史 ([5519a3f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5519a3f7e349ae76ec15aa51e4edc6fccd023740))
* feat(webui): 插件目录展示社区插件缺失依赖 ([214aa66](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/214aa66d69910b8102f81b80660f7f81c33e1e19))

### Fixed

* fix(webui): 合并 v0.9.21 CHANGELOG 重复段 ([57d1da3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/57d1da399f3232c75012a0a445c8b1640f34c8f6))

**完整变更**: [`v0.9.21...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.21...HEAD)

## [0.9.21] - 2026-09-05

### 更新公告

- 需要 Bot commit `aa1f1092` 及以上；请勿只升控制台
- **日志报错**：
  - 列表溢出时保持展开卡片完整，堆栈区域在卡片内滚动

### 提交明细

### Fixed

* fix(webui): 日志报错卡片保持展开布局 ([511410e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/511410ecc8b3d976c0c40b1f69527df9b16e33d5))

**完整变更**: [`v0.9.20...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.20...HEAD)

## [0.9.20] - 2026-09-05

### 更新公告

- 需要 Bot commit `aa1f1092` 及以上；请勿只升控制台
- **治理页**：
  - 开关小标题恢复加粗，功能名更清晰

### 提交明细

### Fixed

* fix(webui): 治理页开关标题恢复加粗

### 提交明细

### Fixed

* fix(webui): 治理页开关标题恢复加粗 ([6c69c4b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6c69c4bc84d02252b042710b689116b74ca883d6))

**完整变更**: [`v0.9.19...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.19...HEAD)

## [0.9.19] - 2026-09-01

### 更新公告

- 需要 Bot commit `aa1f1092` 及以上；请勿只升控制台
- **AI 配置**：
  - 新增「预算」分段，集中管理各任务每日调用/输入上限与上下文预算
  - 预算字段帮助标注次数与 token 单位

### 提交明细

### Changed

* refactor(webui): 预算分段单位说明移入字段帮助
* feat(webui): 预算分段帮助标注次数与 token 单位
* feat(webui): AI 配置新增预算分段集中管理每日上限

### 提交明细

### Added

* feat(webui): 预算分段帮助标注次数与 token 单位 ([373abc5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/373abc5ac16ce6d6a3d80a872de002f342f950c3))
* feat(webui): AI 配置新增预算分段集中管理每日上限 ([baed002](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/baed00284ffb7a41f2d39f3c2336a4bd95dd5112))

### Changed

* refactor(webui): 预算分段单位说明移入字段帮助 ([c761917](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c7619173cb2fe47ee176886fde0c278608f6a0e3))
* chore(webui): 同步控制台 OpenAPI 预算字段类型 ([4893ef8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4893ef8eb90c42babba56befb816da78d006fae9))

**完整变更**: [`v0.9.18...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.18...HEAD)

## [0.9.18] - 2026-08-30

### 更新公告

- 需要 Bot commit `34a0d840` 及以上；请勿只升控制台
- **AI 观测**：
  - 好感度判定任务补中文名，观测更易读
  - 「醉聊」统一为「酒后聊天」
- **AI 治理**：
  - 移除已退役的口癖候选链路

### 提交明细

### Changed

* fix(ai): 好感度判定任务补中文名，醉聊统一为酒后聊天
* refactor(ai): 移除退役的口癖候选链路

### 提交明细

### Fixed

* fix(ai): 好感度判定任务补中文名，醉聊统一为酒后聊天 ([e1e4733](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1e473304989e6b3df0ecccaf2b6c801c890cda0))

### Changed

* refactor(ai): 移除退役的口癖候选链路 ([b07f715](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b07f715c966f6a411984b16b871b8865202bd324))

**完整变更**: [`v0.9.17...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.17...HEAD)

## [0.9.17] - 2026-08-30

### 更新公告

- 需要 Bot commit `34a0d840` 及以上；请勿只升控制台
- **入站调度观测**：
  - Charts 页新增复读准备 P95 与复读任务数量
  - 展示被动任务执行 P95、最老任务年龄及复读各阶段耗时

### 提交明细

### Added

* feat(charts): 展示入站调度诊断指标 ([dfe8a31](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dfe8a3144b32f6ddd58506aef8059f888b2ab294))

**完整变更**: [`v0.9.16...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.16...HEAD)

## [0.9.16] - 2026-08-29

### 更新公告

- 需要 Bot commit `1e713e82` 及以上；请勿只升控制台
- **AI 治理**：
  - 群风格与语义面板合并，治理页信息分层更聚焦，直接查看某群的语义样本与回复形态
  - 展示群语义实际样本：列出该群整理出的前句→接话、接话复盘与行为策略
  - 任务名中文化，观测与统计更易读
- **AI 观测**：
  - 统计页新增「导出」：按当前日期区间导出计费统计 CSV，含区间汇总、每日明细与 Token / 画画的 Provider、模型、任务明细，Excel 可直接打开
  - 导出菜单新增「调用明细」：bot 按请求级 usage 账本流式导出每次 LLM 调用的时间、任务、Provider、模型、Token 与费用明细（需配套 Bot）
- **配置**：
  - 提供方名称支持改名，并级联同步引用

### 提交明细

### Added

* feat(ai): 展示群语义实际样本 ([6a43256](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a432569f9aea03476d9b4329a27f9f785c711b7))
* feat(ai): 整理依据与表情标签统计可读性优化 ([21f26ff](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/21f26fff9d7c71009d459a3c722d25ccd127f29d))
* feat(ai): 治理页群风格与语义操作收敛与信息分层 ([0959418](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/09594180b240f45e82766cf8ad0506cf8d1772ee))
* feat(ai): 提供方配置名称支持改名 ([dcf821e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dcf821ede226fc78c3188146d812f1016394db14))
* feat(ai): 统计页导出下拉新增调用明细 CSV ([136116b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/136116bdb3995bc465169597716251da02d47150))
* feat(ai): 统计页新增计费导出 CSV ([91a71cc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/91a71cce5a0db342526a3403ee5df84b1d8ec99d))
* feat(ai): 观测页任务名中文化 ([1b20751](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b20751c156be9be1acaa59b48fc8bb0aabd66c4))
* feat(ai): 语义风格移除摆设开关，合并群风格与语义面板 ([7ca20cd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7ca20cd1a83b8d92a1a2ad5a71a75194b7a1f7f2))

### Changed

* chore(api): 同步 OpenAPI 类型（提供方改名端点） ([35ac4c8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/35ac4c8c9ea7bed30a05822c9184931e07092b43))
* chore(api): 同步 OpenAPI 类型 ([dbb9faf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dbb9faf75f81fc8ea377525c25052455a11b87a5))
* chore(api): 同步 OpenAPI 类型 ([459f5a5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/459f5a5237567f9c6031d3c3482008dbdba079a5))
* chore(ai): 移除观测队列前端轮询 ([349dc9d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/349dc9d3ab0f558ae49c68d42c8b5d2d55de49e5))

**完整变更**: [`v0.9.15...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.15...HEAD)

## [0.9.15] - 2026-08-27

### 更新公告

- 需要 Bot commit `1e198188` 及以上；请勿只升控制台
- **Bot 更新**：
  - Bot 更新面板列出的提交条数可配置，并补上展开三角与全页风格统一
- **任务编排**：
  - 模型下拉列宽自适应，长模型名不再溢出；「视觉选图」与表情图分节说明「聊天看图」均复用该视觉模型
  - Provider 默认设置文案优化
- **AI 观测**：
  - 回复路径剔除语料选句，观测更准
- **配置**：
  - base_url 提示默认补 `/v1`，支持 `/v4` 等版本段
- **模型兼容**：
  - 新增 Bot commit 兼容清单说明

### 提交明细

### Added

* feat(webui): Bot 更新面板条数可配置并补展开三角 ([d3208e2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d3208e2d66075c5e122f438326785affee1297b4))
* feat(webui): AppShell 首屏分两批，置后外部请求 ([9576d29](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9576d2944b4a8f701d5a638ad79796f14820b29f))
* feat(webui): base_url 提示默认补 /v1，支持 /v4 等版本段 ([ce8d09e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce8d09e207741bba3788dcfec755f5e5250e3382))
* feat(release): 增加 Bot commit 兼容清单 ([6d13dc3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6d13dc3c6999f481dd217fd1cc3e1eff5eff6aba))

### Fixed

* fix(webui): Bot 更新面板展开三角与全页风格统一 ([fce4e2a7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fce4e2a717e21462150f48a3ff90c077f5249369))
* fix(ai): 任务编排模型下拉列宽自适应防溢出 ([4ad605c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4ad605c976c41e0473d02b5432776cc3ea09b670))
* fix(ai): 任务编排模型下拉长模型名溢出 ([3f119c8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3f119c82b817d8c0affacd7dcaccfb208264396c))
* fix(ai): 任务编排「视觉选图」与表情图分节说明「聊天看图」复用 ([53a7e7f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/53a7e7f9c4440cb4390abcec2add7826b7bb0ba4))
* fix(ai): AI 观测回复路径剔除 corpus_select 语料选句 ([1659328](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/16593285f91a5d0d695f937e66ae64c5f6a13236))
* fix(release): 修正文档中的 Bot 更新来源 ([78cf5de](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/78cf5de55066cc6b8e1831eed62582e8a2e0a9c6))
* fix(ai): 优化 Provider 默认设置文案 ([e41a3dc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e41a3dcb3a3f5d4df6d13baf5b98aad2e16a443b))

**完整变更**: [`v0.9.14...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.14...HEAD)

## [0.9.14] - 2026-08-25

### 更新公告

- 需要 Bot commit `1e198188` 及以上；请勿只升控制台
- **AI 治理**：
  - 移除反哺写回入库面板与相关类型，治理页更聚焦；已接入的写回调整回归纠错加权
- **仪表盘**：
  - 好友 / 群聊卡片 30 秒内复用缓存不重复刷新，切账号更顺滑
- **图表**：
  - 移除未消费的全量插件运行统计请求，图表打开更快

### 提交明细

**完整变更**: [`v0.9.13...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.13...HEAD)

## [0.9.13] - 2026-08-23

### 更新公告

- 需要 Bot ≥ 4.3.9；请勿只升控制台。
- **AI 治理**：
  - 回复流水线工作台重构：身份 / 时机 / 形态 / 措辞 / 发送各阶段卡片更清晰，展开 / 查看更顺手
  - 治理范围与账号选择器交互优化，选择切换更顺滑
  - 移除未接通的面板，治理页更聚焦

### 提交明细

### Added

* feat(ai-governance): 重构回复流水线工作台 ([cd35ae8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cd35ae8d9acb9fed4b48bcbcf4a2d4c7e510aac6))
* feat(ai-governance): 优化治理工作台与选择器交互 ([2fcc865](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2fcc865434aef8c2615a50574defb82e06e5392f))

### Fixed

* fix(ai-governance): 移除未接通的观察队列面板 ([fd827c6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd827c69772ba379c6d90fb651f188f183ca61b7))

**完整变更**: [`v0.9.12...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.12...HEAD)

## [0.9.12] - 2026-08-22

### 更新公告

- 需要 Bot ≥ 4.3.8；请勿只升控制台。
- **AI 治理**：
  - 重构为「Prompt 流水线」页，回复生成按身份 / 时机 / 形态 / 措辞 / 发送五阶段可视化；观测下的人物 / 记忆并入治理页
  - 旧「牛格」页与 AI 观测原入口重定向到治理页对应标签
- **基础提示词**：
  - 支持对内置基础提示词追加 / 替换补充内容，可随时恢复历史版本或回到纯内置
- **模型与提供方**：
  - 模型选择不再先注册后使用，选中即注册
  - 提供方支持一键复制为新提供方
  - 价格配置收起后显示价格摘要
- **日志**：
  - 新增运行级别在线切换（保存即生效，无需重启）
- **修复**：
  - AI 观测的回复路径统计剔除 Repeater 语料选句，计数更准确

### 提交明细

### Added

* feat(ai): 重构 AI 治理为 Prompt 流水线 ([1ddbfeb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1ddbfeb992f2b4068de5c1857bb368ca498964fb))
* feat(ai): 增加风格与基础提示词治理页 ([32ddc17](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/32ddc177c45a0f19b81b68b7731f9ea0e19e1051))
* feat(logs): 日志页新增运行级别切换 ([71fb6b5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/71fb6b5397fd7fe32494e5d350b09b12ca6107e3))
* feat(ai): 模型选择不再过滤已注册模型，选中即注册 ([796bdae](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/796bdaeaf8bbead369dd4b7a61031b7fb0c96b3b))
* feat(ai): 价格配置收起后显示价格摘要 ([4c1fd89](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4c1fd89f69ccf1666d9ac31ad19d59ff6c249328))
* feat(ai): 提供方支持一键复制为新提供方 ([e65b421](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e65b421c69ae634be43f608a6d6d32f139951f05))

### Fixed

* fix(ai): 完善 Prompt 治理面板与工具条 ([d340e2d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d340e2d0da3003bc8c970187fcb3a8b14d2d42b1))
* fix(ai): 模型选择浮层默认进入常用页签 ([55f5f3a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/55f5f3a459ee4532a3add0170afc3d41ebca698e))
* fix(ai): 修复注册模型 draft 状态缺失导致无法选中即注册 ([ade9af7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ade9af701b55d82bf4603f309eb84c888dacf910))
* fix(ai): AI 观测回复路径剔除 repeater 语料选句 ([54205c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/54205c08d5901604ed1778e5025b21e63a70527a))

### Changed

* chore(ai): 清理 LLM 与 Repeater 断链后的遗留入口与文案 ([7d79742](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7d79742d6bde93398ae58ebeafec95b5696b7829))
* chore(ai): 分层任务编辑卡片文案同步退役 task 清理 ([ff391f1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ff391f1318ae74cdc5fd59df1008a4d9bda1b715))
* chore(ai): 提供方任务列表清理退役 repeater 选句/润色 task ([55e627f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/55e627fd94b5a1de2d2471cc9c6d134d050be79b))

**完整变更**: [`v0.9.11...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.11...HEAD)

## [0.9.11] - 2026-08-20

### 更新公告

- 需要 Bot ≥ 4.3.7；请勿只升控制台。
- **本地模型路由**：
  - 移除已废弃的接话（repeater_*）路由任务，路由只跟踪存活任务，更准确反映实际负载

### 提交明细

### Fixed

* fix(llm): 本地路由任务收敛为存活任务 ([03486e1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/03486e125df3a365f5e71a05ccbcd2b582f59332))

**完整变更**: [`v0.9.10...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.10...HEAD)

## [0.9.10] - 2026-08-20

### 更新公告

- 需要 Bot ≥ 4.3.6；请勿只升控制台。
- **AI 观测 · 人物**：
  - 关系笔记新增按内容、来源、QQ 号搜索
  - 可在控制台直接手动修改关系备注文本
  - 好感度等级与数值可手动调整，越界输入会提示范围
- **界面**：
  - 下拉选择弹出不再向上越出屏幕，手机端也能看到完整选项
  - 手机端输入控件字号提升到 16px，聚焦输入不再触发页面自动放大
  - 更新页 Commit 历史默认折叠，只显示最新一条，点开可看全部
- **AI 配置**：
  - 移除「会话内核」配置段，关系备注 / 好感度改挂到 AI 观测「人物」段

### 提交明细

### Added

* feat(update): 更新页 Commit 历史面板默认折叠只显示最新一条 ([ea1eb6e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ea1eb6e75b31483e30086dea739f6b660f917a1b))
* feat(ai): 关系笔记好感度面板支持手动改数并补越界校验 ([ea7d1e7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ea7d1e7e39d620209b491416c7cece80a0b72ddc))

### Fixed

* fix(ui): 下拉弹出贴近触发控件不再越出屏幕，窄屏控件字号 16px 防 iOS 聚焦放大 ([a898f3e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a898f3e0d12f42d7ac8e4a24cb1e9cf939435f2d))
* fix(ai): 好感度输入越界时提示数值范围 ([6494c59](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6494c59e4d511980cc6223a8f2358f8c64e87582))

### Changed

* chore(ai): 移除会话内核配置段残留图标映射 ([fd9ee6c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd9ee6cd20e6bd857b3d9c9c13840b988b56729c))

**完整变更**: [`v0.9.9...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.9...HEAD)

## [0.9.9] - 2026-08-20

### Added

* feat(ai): 恢复「会话内核」配置段入口 ([96bdef9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/96bdef9b2725b5583ea9c41bd845dcd2e9c6fb3c))

### Fixed

* fix(ui): 密钥标签在窄标签行时换行 ([0c1e326](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0c1e326e4b506db6ea75882d24a760a93c7ae536))

**完整变更**: [`v0.9.8...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.8...HEAD)

## [0.9.8] - 2026-08-20

### 更新公告

- 需要 Bot ≥ 4.3.5；请勿只升控制台。
- **AI 配置**：
  - 恢复「会话内核」配置段，关系备注（含好感度等级与手动调整）、会话状态与记忆条目可在控制台直接查看。
- **界面**：
  - 修复密钥类字段的标签在窄标签行时换行的问题。

### 提交明细

### Added

* feat: 记忆条目显示相对时间新鲜度 ([024412f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/024412fefbab20a6c7aab9daf887c4a3e5e279c2))
* feat(webui): LLM 进阶配置分组默认折叠 ([1a448e4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1a448e420eb1f5e5df3b4f150922dfa803cfc222))
* feat(webui): 归纳 LLM 策略配置分组并收纳散落字段 ([2f71de8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2f71de82f7898293a9d7e65920225815d4f0f37c))
* feat: LLM 配置分组——新增记忆知识组并隐藏开发项 ([843522d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/843522da306b7ae66583804f838588be3d231257))
* feat(webui): 账号 persona 支持配置 seed 与处事风格 ([3bf6fbf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3bf6fbfa28bc5098302931310aee02c1e4643d6c))

### Fixed

* fix(webui): 账号稳定气质回显自动派生值并统一文案 ([891fd65](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/891fd6583dc36bd302f42d5c34428e605f5288e7))

### Changed

* docs: 控制台截图入 README ([ccf594e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ccf594e07a7cf6307fb741882e355c0a996c1c18))
* chore(webui): 移除已废弃的决策模型配置项 ([1c3bd7a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1c3bd7ae056deba48d2ceadeb4047e6467b0268a))

**完整变更**: [`v0.9.7...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.7...HEAD)

## [0.9.7] - 2026-08-18

### 更新公告

- 需要 Bot ≥ 4.3.2；请勿只升控制台。
- **插件管理**：
  - 商店卡片更新按钮统一显示；插件管理卡片新增三点菜单与禁用按钮。
  - 移除插件管理页的部署模式顶部提示。

### 提交明细

**完整变更**: [`v0.9.6...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.6...HEAD)

## [0.9.6] - 2026-08-16

### 更新公告

- 需要 Bot ≥ 4.3.0；请勿只升控制台
- **文件管理**：
  - 新增「文件管理」页面：可下拉面包屑导航，浏览项目根目录、查看/编辑文本、新建/重命名/删除、上传/下载与图片预览
- **生命周期**：
  - 新增「图片缓存文件」数据集，可预估并清理无引用孤儿文件

### 提交明细

**完整变更**: [`v0.9.5...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.5...HEAD)

## [0.9.5] - 2026-08-14

### 更新公告

- 需要 Bot ≥ 4.2.5；请勿只升控制台。
- **AI 统计**：
  - 回复路径按触发方式拆分展示，接话·语料选句与 @ 直出、别名感知、主动发言、续聊区分显示

### 提交明细

### Added

* feat(ai): 回复路径展示触发方式与接话拆分

### Changed

* chore: 同步 pallasConsoleOpenapi 生成类型

### 提交明细

### Added

* feat(ai): 回复路径展示触发方式与接话拆分 ([d4ba2b0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d4ba2b05cf8a1713daff1238559f49f67252a74e))

### Changed

* chore: 同步 pallasConsoleOpenapi 生成类型 ([f08bbc5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f08bbc54fa1637c3bcc85e7802abc3d7a149562b))

**完整变更**: [`v0.9.4...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.4...HEAD)

## [0.9.4] - 2026-08-13

### 更新公告

- 需要 Bot ≥ 4.2.2；请勿只升控制台。
- **图表**：
  - 入站 P95 拆分为分派/全执行两段，并展示调度执行耗时
- **插件**：
  - 修复插件状态旧快照覆盖导致的显示异常
- **弹窗**：
  - 窄屏下保存与操作按钮保持靠右一行，不再换行全宽

### 提交明细

### Added

* feat(charts): 入站 P95 拆分发/全执行并展示调度执行耗时 ([df31b0c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/df31b0c51d239d2327dfd8af5ca1ba716214e9a0))

### Fixed

* fix(governance): 防止插件状态旧快照覆盖 ([dd5e0f1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dd5e0f12af4476af21e6bbbdae6765ec1129c102))
* fix(ui): 窄屏下弹窗操作按钮保持靠右一行，避免换行全宽 ([e8ecc59](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e8ecc598411dc3db5ec7f7bbc667e44e26563f2e))

**完整变更**: [`v0.9.3...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.3...HEAD)

### 提交明细

### Added

* feat(charts): 入站 P95 拆分发/全执行并展示调度执行耗时 ([df31b0c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/df31b0c51d239d2327dfd8af5ca1ba716214e9a0))

### Fixed

* fix(ui): 窄屏下弹窗操作按钮保持靠右一行，避免换行全宽 ([e8ecc59](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e8ecc598411dc3db5ec7f7bbc667e44e26563f2e))
* fix(governance): 防止插件状态旧快照覆盖 ([dd5e0f1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dd5e0f12af4476af21e6bbbdae6765ec1129c102))

### Changed

* docs(changelog): 最近版本更新公告按功能分类排版 ([a0de4c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a0de4c065ac311f801f0fb2cee3f1c68b531ce31))

**完整变更**: [`v0.9.3...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.3...HEAD)

## [0.9.3] - 2026-08-12

### 更新公告

- 仍需 Bot ≥ 4.2.1；请勿只升控制台。
- **图表**：
  - 点击坐标可固定信息面板，再次点击或点击图表外取消
- **运行日志**：
  - 固定面板新增复制整行按钮
  - 报错展开正文自适应视口并内部滚动
- **偏好设置**：
  - 主题色选择不再受黑白预设限制，始终可调
- **主题**：
  - 跟随系统深浅色会实时切换
  - 深色模式导航选中、开关、上新点与链接悬停对比更清晰
  - 幽灵按钮不再出现悬停背景块

### 提交明细

### Added

* feat(charts): 图表点击坐标固定 tooltip，再次点击或点击面板外取消 ([d46de3c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d46de3c35804c11fd757fff13eb0d2bddc03b1c5))
* feat(logs): 固定日志详情新增复制整行按钮 ([3f66315](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3f66315d06b3f3f955f9773657eec4e9b022baa0))
* feat(ui): 幽灵按钮 hover/active 仅图标动效，去背景方块 ([c24eb55](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c24eb55eab6b0236e4a5bd9a283335ee6e76b356))
* feat(log-errors): 展开报错正文自适应可视区并内部滚动 ([86d10c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/86d10c015f8436f060f2090b09ccd191e71fa705))
* feat(theme): 跟随系统深浅色切换时实时应用主题 ([bcc786a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bcc786ab6dc366a61f91711b21095cf7f7779d52))

### Fixed

* fix(charts): 取消固定时隐藏 tooltip，趋势图 tooltip 位置阈值参数化 ([e294b73](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e294b73e07fb41e8984c4c583ce756ced6058188))
* fix(theme): 深色模式适配：开关钮/插件开关/上新点/链接 hover 对比，gs 选中态压暗 ([1d0f73f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1d0f73fa90aca08d58279469bf45e5e7409215ae))
* fix(prefs): 主题色面板始终显示，开发模式开关去除多余刷新避免闪烁 ([5c0146f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5c0146f2435aed5b8f8b93c952c162cb87d950b3))

**完整变更**: [`v0.9.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.2...HEAD)

### 提交明细

### Added

* feat(theme): 跟随系统深浅色切换时实时应用主题 ([bcc786a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bcc786ab6dc366a61f91711b21095cf7f7779d52))
* feat(log-errors): 展开报错正文自适应可视区并内部滚动 ([86d10c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/86d10c015f8436f060f2090b09ccd191e71fa705))
* feat(ui): 幽灵按钮 hover/active 仅图标动效，去背景方块 ([c24eb55](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c24eb55eab6b0236e4a5bd9a283335ee6e76b356))
* feat(logs): 固定日志详情新增复制整行按钮 ([3f66315](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3f66315d06b3f3f955f9773657eec4e9b022baa0))
* feat(charts): 图表点击坐标固定 tooltip，再次点击或点击面板外取消 ([d46de3c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d46de3c35804c11fd757fff13eb0d2bddc03b1c5))

### Fixed

* fix(charts): 取消固定时隐藏 tooltip，趋势图 tooltip 位置阈值参数化 ([e294b73](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e294b73e07fb41e8984c4c583ce756ced6058188))
* fix(prefs): 主题色面板始终显示，开发模式开关去除多余刷新避免闪烁 ([5c0146f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5c0146f2435aed5b8f8b93c952c162cb87d950b3))
* fix(theme): 深色模式适配：开关钮/插件开关/上新点/链接 hover 对比，gs 选中态压暗 ([1d0f73f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1d0f73fa90aca08d58279469bf45e5e7409215ae))
* fix(ui): 图表悬停提示深色模式可读性修复，并放宽控制台密钥下限至 6 位 ([3124b64](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3124b64dfea46aeb6231a2f7126299201000d56c))

### Changed

* chore(changelog): 补齐 0.9.2 提交明细 ([9e0e88e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9e0e88e7db6b355a903749931223da74a85b82dc))

**完整变更**: [`v0.9.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.2...HEAD)

## [0.9.2] - 2026-08-12

### 更新公告

- 需要 Bot ≥ 4.2.1；请勿只升控制台。
- **报错页**：
  - 改为独立可展开小卡片，去掉嵌套面板内滚动，查看报错更直观
- **插件**：
  - 卸载统一收敛到管理页，内置插件提示不可卸载，卸载需输入插件名确认
  - 管理页与商店卡片按钮配色、版本标签不换行与窄屏布局优化
- **统计页**：
  - 新增表情标签区与表情视觉空状态
- **日志**：
  - 行首业务前缀高亮支持中文空格、连字符与纯字母前缀

### 提交明细

### Added

* feat(log-errors): 报错页改为独立可展开小卡片，去掉嵌套面板内滚动 ([fe35a82](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fe35a82b2bd64d6157724d5a49e89f6c363aa859))
* feat(protocol): SnowLuma Runtime 卡片改整卡多选，去掉勾选框，与实例页交互一致 ([a2998e0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a2998e0c53614b835b52e49be0228b11794da989))
* feat(ai): 统计页新增表情标签区与表情视觉空状态 ([0189994](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/01899940429650329504fa2aa149833bc8601a59))
* feat(logs): 前缀高亮支持中文空格与连字符（HTTP 服务等） ([b0961e1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b0961e120a7b9f8a4318e4dbda653f8b2fade1e9))
* feat(ui): 管理页插件卡片统一提供卸载入口，内置插件提示不可卸载 ([c1ff5bf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c1ff5bfc23846d9e937571bfa924cdc2685e3b96))
* feat(logs): 日志行首纯字母业务前缀按模块色系高亮 ([a93e455](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a93e45517b950e1389ea7d2089ec72d4152f858d))
* feat(ui): 插件卸载统一移到管理页，配置弹窗增加输入名校对的卸载确认 ([5e90c2e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5e90c2e266a661d4ffed672aa847d07ad0bc07ff))

### Fixed

* fix(ui): 卡片悬停效果统一，实例卡补浮空，插件卡彩色光环收紧 ([52aa33b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/52aa33b27a011280420849eb3ec01b7b94d2c283))
* fix(ui): 插件管理页卡片归属与版本标签不换行 ([ce025ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce025add458af19bcff2d86384a3cdb4bb60db2c))
* fix(ui): 商店卡片次级按钮改实心强调色，管理页卡片按钮窄屏保持一行 ([c2efc03](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c2efc039088cffa42f288320f38ff791f284920c))
* fix(ui): 商店卡片次级按钮彩色预设下强调色浅染 ([3cb3971](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3cb3971bb1e216c28871005b55680990689eb0da))
* fix(ui): 插件卡片按钮配色随主题，shadcn 危险按钮保持灰阶，窄卡片按钮堆叠 ([bc36ebb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bc36ebbfb94cbb56233aa904e87a96d4425f07d8))
* fix(ui): shadcn 预设下 --accent 被覆写为前景色，插件卡片按钮改用 --accent-hue 真强调色 ([eced103](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/eced1034444be93272a822e8579ee2623f761878))
* fix(ui): 商店卡片按钮直接复用管理页样式，次级按钮补齐标准底色 ([6ba00f2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6ba00f22e4a9f0c4357d31f16103a657ad44f350))
* fix(ui): 商店卡片 GitHub/版本标签不换行，仓库按钮背景用明显强调色 ([a7b6996](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a7b6996f95bf165b4db07ea54c2c9c1308aeb9dd))
* fix(ui): 商店卡片次级按钮也采用强调色浅染 ([c05a8c1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c05a8c1ea1b82bc570d2fb42958aab17c4038e4e))
* fix(ui): 卸载按钮仅可卸载插件显示，删除才需输名；商店按钮改实心强调色 ([d91bb39](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d91bb39f9c43a8c7cf46e0ac55c8f4ff5aa1a32f))
* fix(ui): 商店卡片更新按钮改强调色，脚按钮圆角统一为全局变量并补齐图标 ([12ad50d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/12ad50d88c5e8ab49032c8ec09e9e94c527a02fc))

### Changed

* chore(dev): 安装 playwright 便于浏览器测试 ([ae65a35](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ae65a353fb2600b84a0ccf7b2289319aec0eb9af))

**完整变更**: [`v0.9.1...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.1...HEAD)

## [0.9.1] - 2026-08-11

### 更新公告

- 需要 Bot ≥ 4.2.0；请勿只升控制台。
- **数据库生命周期**：
  - 物理对象列支持自动换行，长表名、索引名不再截断或撑宽表格，窄屏查看更完整
- **侧栏与日志**：
  - 重启会优先使用轻量重启能力，控制台不必等待完整系统操作返回
  - 运行日志级别徽章对齐与扫描更清晰
- **插件**：
  - 来源筛选、卡片标签和版本展示保持一致，官方、社区与本地插件更容易区分
- **界面**：
  - 实例卡为昵称预留稳定宽度，短名称不会挤压状态信息
  - 弹窗关闭按钮统一为标题栏操作，减少重复按钮

### Fixed

- 修复数据库生命周期页物理对象列无法换行的问题。
- 修复插件来源筛选与卡片展示不一致的问题。
- 修复轻量重启入口与运行日志级别徽章的展示细节。

### 提交明细

### Added

* feat(ui): 实例卡片最小列宽保证昵称 5 字不换行 ([e35d96a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e35d96a5078df0ef718c1d252ecbfeb0af830486))
* feat(ui): 弹窗关闭按钮改为方形悬停/按下动效，移除底部重复关闭 ([5ad2f9e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5ad2f9eb93066bec74bb37ca564a1c57fb927da4))
* feat(ai): 展示群表达与表情标签维护 ([c20cc47](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c20cc47c15f9c7e0600dedee8185ca673fe22e7f))
* feat(ui): 统一状态与信息标签样式 ([fdd7993](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fdd7993de9a81086f24b85e320e1d0371c8c341b))
* feat(plugins): 统一插件卡来源标签 ([35654bb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/35654bbee6f47f4c3c37abc9ea4cfdba4e9fa4d6))
* feat(update): 汇总 AI Runtime 更新状态 ([6b005b4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6b005b4ff9cb8b2f1fcf37632bd68e7d5333ef70))
* feat(ai): 配置歌曲缓存生命周期 ([4309fdc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4309fdc1eea1fa93c40d94890bd864fedc778b93))
* feat(database-ui): 完善生命周期管理交互 ([b1d4c18](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b1d4c183b514db11f7fd3e1f24536628ca8908c9))
* feat(database-ui): 增加生命周期管理页面 ([d672513](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d67251376c2b1ab3b5e2bad580b206e5944f75eb))
* feat(update): 开放 Docker Release 与协议镜像更新 ([c211e48](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c211e48e849cbbb59e51d9743d48a6bda8e42f20))

### Fixed

* fix(plugins): 同步来源筛选与展示 ([28d78ae](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/28d78ae4ba7677915e112b53711267139164c294))
* fix(shell): 侧栏重启按钮改用轻量重启能力接口 ([da31962](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/da31962b88c4a3f8d4496b12bfecbaf6c1d4079f))
* fix(logs): 运行日志级别徽章对齐 scope 徽章中线 ([b502147](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b502147adf874f02b9e4117d9fb8a65890f7b6c1))
* fix(lifecycle): 数据库生命周期物理对象列允许换行 ([7b86086](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7b86086666a6720c10687f2a9cb1da86088b8467))
* fix(ai): 回显已保存的脱敏密钥 ([74f5c71](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/74f5c7106b44374196f14cd8c5e7c0a496b92026))
* fix(update): 提升深色模式状态标签可见度 ([450692d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/450692d4ca7055f0f7cac3a6a20bf34c3ae4e7e7))
* fix(charts): 悬停提示跟随图表位置 ([7f3b745](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7f3b745e50281502103c82cfce2d9a7539e64e81))
* fix(plugins): 统一插件卡与配置面板描边 ([bf939ee](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bf939ee3f075332687a5dbbf49ceaef2f42ef366))
* fix(database-ui): 修复表格换行与分页条数 ([f5124e5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f5124e591db7b24494c859a23b35830171ad6228))
* fix(ai): 优化唱歌页移动端双列布局 ([9a33c12](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9a33c12bb950c09e92d4eec1f6ffa1812b7233a9))
* fix(plugins): 按字段保存插件治理配置 ([2d85524](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2d85524a0b2e3a8f36e53ac79bb7e8f0d490fc02))
* fix(protocol): 避免未加载协议插件时误报挂载异常 ([7fd3e28](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7fd3e280704506e90f36a816f98c1ea17021c69e))

### Changed

* refactor(plugins): 优化插件商店载入 ([ecaf456](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ecaf456e075add050d7970c5b6ee39e2b0757a26))
* refactor(update): 简化 Docker 更新面板状态判断 ([06f149f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/06f149f64a8e2f348fdd0e94be4b5bff65b6a04c))
* chore(api): 同步控制台 OpenAPI 类型 ([e6ee1bf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e6ee1bfbd336fc398805a60a451c047763610dcf))

**完整变更**: [`v0.9.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.9.0...HEAD)

## [0.9.0] - 2026-08-11

### 更新公告

- 需要 Bot ≥ 4.2.0；请勿只升控制台。
- **数据库**：
  - 新增生命周期管理页：查看各数据对象的规模与保留策略，预览清理影响后确认执行，并跟踪运行结果
- **AI 观测**：
  - 新增群表达与表情标签维护，可直接查看和维护表情语义标签与群表达画像
- **更新**：
  - 开放 Docker Release 与协议镜像更新，并统一汇总 Bot、AI Runtime 与协议端更新状态
- **AI 配置**：
  - 新增代理歌曲缓存生命周期设置
- **插件**：
  - 卡统一来源标签、描边与状态样式，深色模式可读性提升
- **修复**：
  - 协议端未加载插件时的误报挂载异常、插件治理配置按字段保存、图表悬停提示跟随等问题

### 提交明细

### Added

* feat(protocol): 增加账号昵称独立保存 ([f85f052](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f85f052810a35e48cea310459c9dd97f5cd518b4))
* feat(protocol): 支持 Runtime 名称即时回显并修复窄屏布局 ([f7073f9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f7073f9bf0d46ecc19d6ad8579c8c815a1e3f12a))
* feat(webui): 接入全局 Bot 收藏同步 ([f0ff96d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f0ff96d94832004bd0bc780eb05511185414d20f))

### Changed

* chore(api): 同步消息运行时候选接口类型 ([09b05f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/09b05f306225ad4f1dee8d631aa6d7fe6ce6d77a))

**完整变更**: [`v0.8.31...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.31...HEAD)

## [0.8.31] - 2026-08-09

### 更新公告

- 仍需 Bot ≥ 4.1.32；请勿只升控制台。
- **界面**：
  - 优化控制台面板的边界、网格与加载态，信息层级更清晰
- **AI 观测**：
  - 补充费用、用量与调用详情展示，并统一进度与占比视图
- **模型与日志**：
  - 模型价格条件支持连续输入小数
  - 运行日志默认查看主进程来源

### 提交明细

### Added

* feat(webui): 优化控制台面板与 AI 观测布局 ([6ed4f52](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6ed4f5224ae382931827058377d36d3ccaac5b36))

### Fixed

* fix(webui): 优化价格输入与日志默认来源 ([7b1f1fb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7b1f1fb9259ec9c188b5b9089fe597839a3c7567))

**完整变更**: [`v0.8.30...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.30...HEAD)

## [0.8.30] - 2026-08-07

### 更新公告

- 需要 Bot >= 4.1.32；请勿只升控制台。
- **AI 配置**：
  - 提供方可注册多个模型，并为每个模型配置按输入 Token 区间、每日时段或按次计费的价格条件

### Added

- 提供方配置支持注册多个模型，默认调用模型可作为任务编排的常用模型。
- 模型费用支持按 Token 或按次的价格条件配置。

### Fixed

- 注册模型选择器首次打开会发现可用模型。
- 模型价格条件切换计费方式时不再新增重复配置，并使用每日时段选择器编辑时段。

### 提交明细

### Added

* feat(ai-config): 支持提供方多模型与价格条件 ([e17b32f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e17b32f100ede343febd278fe66311adec6ea62c))

**完整变更**: [`v0.8.29...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.29...HEAD)

## [0.8.29] - 2026-08-07

### Added

* feat(charts): 展示入站执行容量 ([fd497d8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd497d87ec571c70b5e99a508bc6028a15c2c6fb))
* feat(ai): 增加复读语义风格控制台 ([8448afa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8448afa48ff23007f8efcedb5f08f3ce52b71e44))
* feat(ai): 支持视觉选图任务编排 ([74164b4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/74164b4983c947c26f0656b7409ecc135b23daae))
* feat(charts): 丰富入站压力趋势 ([421bfd8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/421bfd87a02b568bdb367a093b7365add5fa798e))
* feat(charts): 图表化入站调度历史 ([86e23f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/86e23f3b795f71ce6b44549725fd4ea59a4ed5bd))
* feat(charts): 展示学习流水线与调度指标 ([ccf75d8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ccf75d889391ab5c09b5adad99927dc16d50c665))

### Fixed

* fix(test): 修复浏览器环境 smoke 测试 ([2a7ad11](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a7ad1186822ce22432cc772d5ed7cb3ef2baa99))
* fix(webui): 统一手机端顶部品牌名称 ([e434ccb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e434ccbfafdfb5914d19e4060a9251488fac1e26))
* fix(toolbar): 恢复钉住操作区毛玻璃底 ([afbce40](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/afbce40e93a50b94a31295d8e0a4bca83802902a))
* fix(ai-config): 常用模型展示提供方默认值 ([883c379](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/883c379e10359f3458333799d90caf1c839f1047))
* fix(ai-config): 展示提供方密钥尾号提示 ([20bd224](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/20bd22459d216ec6b5ac30d70bd243741e707176))
* fix(ai): 修正视觉选图分档与任务标签布局 ([677cae6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/677cae6d304457bce65f3cd497bef6abafb7a328))
* fix(charts): 默认展示近期入站历史 ([f98f498](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f98f498a8543a17303484363d99d408b17d9e101))

### Changed

* refactor(ai-config): 收紧智能对话常用配置 ([4eea174](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4eea17461095fb4b5d6fda81c14ad96e192f2d1c))
* refactor(ai): 收敛复读页职责 ([5241e64](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5241e64d0b7051ba8baf5e608e2b9e16a1abba57))

**完整变更**: [`v0.8.28...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.28...HEAD)

## [0.8.28] - 2026-08-05

### 更新公告

- 需要 Bot >= 4.1.31；请勿只升控制台。
- **入站调度**：
  - 面板补齐学习流水线、近期历史、执行容量与预算高压趋势，便于判断高峰降级和排队状态
- **智能对话**：
  - 支持视觉选图任务编排与复读语义风格配置，常用模型配置更紧凑、密钥识别更清晰
- **窄屏**：
  - 优化顶部品牌与工具栏操作区显示

### 提交明细

### Added

* feat(charts): 展示 LLM 预算高压指标 ([581f397](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/581f397e8790a555d2045c1f7d0d2d51016f4a24))

### Fixed

* fix(protocol): 托管账号优先显示实例名 ([6568ab9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6568ab963a3b0b7e74595dbbb657e71e30a0437e))

**完整变更**: [`v0.8.27...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.27...HEAD)

## [0.8.27] - 2026-08-05

### 更新公告

- 仍需 Bot >= 4.1.28；请勿只升控制台。
- **协议**：
  - 创建账号会读取并显示协议管理的默认后端，未手动修改时与私聊“创建牛牛”保持一致

### 提交明细

### Added

* feat(charts): 展示后台任务积压状态 ([951f9c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/951f9c05c7a142ee273489972c4706d6a91fa4cb))
* feat(charts): 展示学习队列运行指标 ([1061eba](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1061eba3d19cec43d3a8fdf7c582e51a3014de7d))

### Fixed

* fix(charts): 修复入站调度窄屏标题换行 ([7520b5a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7520b5a0405189343f78bf98843eec45de8d4952))
* fix(charts): 修复入站调度窄屏标题对齐 ([b2f31c5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b2f31c5d97a82d494afbe130187a543032a71ab6))

**完整变更**: [`v0.8.26...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.26...HEAD)

## [0.8.26] - 2026-08-04

### 更新公告

- 需要 Bot >= 4.1.28；请勿只升控制台。
- **入站调度**：
  - 面板展示队列、车道与 P95 分级，高峰状态更容易判断
- **日志**：
  - 支持查看消息主进程、work aux 与 embed aux 的独立来源
- **协议**：
  - SnowLuma Runtime 支持选择独立镜像，协议运行环境切换更清晰
- **插件商店**：
  - 进入后会清除更新提醒，避免已查看内容持续显示绿点

### 提交明细

### Added

* feat(logs): 支持辅进程日志来源 ([ff48525](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ff48525611216cee956d3f5f4130f07384481e52))
* feat(protocol): 添加 Snowluma Runtime 独立镜像切换能力 ([dbd83c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dbd83c05ce6619964220e2377686d2a905995032))
* feat(charts): 增加入站调度面板 ([2da8a73](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2da8a7399ceaac81fd75acc2a8ecef9440311f8e))

### Fixed

* fix(charts): 区分入站 P95 告警等级 ([1938e96](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1938e96f8236ba9a0694a90f89904630eb8026c2))
* fix(charts): 优化入站调度面板状态呈现 ([4800891](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4800891f7f9e727655280156dd75ae42df525f8e))
* fix(plugin-store): 进入商店后清除更新提醒绿点 ([d3fac87](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d3fac872bc5749b6a3ffda8ca7ac7124fcfa9460))

**完整变更**: [`v0.8.25...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.25...HEAD)

## [0.8.25] - 2026-08-03

### 更新公告

- 仍需 Bot >= 4.1.27；请勿只升控制台。
- 协议账号保存操作改为「保存配置」，并单独反馈 SnowLuma WS 是否已热更新。

### 提交明细

### Fixed

* fix(protocol): 保存配置不再误示重启 ([5859560](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/58595608d9823e3bd9f7cb5d095b254cb47ec6f5))

**完整变更**: [`v0.8.24...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.24...HEAD)

## [0.8.24] - 2026-08-03

### 更新公告

- 需要 Bot >= 4.1.27；请勿只升控制台
- 账号配置可填写处事方式、主动程度、分歧处理、偏好与避免项，并将「牛格种子」明确为表达基调
- Bot 重启弹窗按真实进度逐项显示已发送指令、进程退出、等待恢复和恢复在线
- 修复账号、群和用户配置中开关开启时整个控件外框被强调色覆盖的问题
- 多机协同部署补充部署名配置提示，排查节点归属更直接
- SnowLuma WS 配置保存后会明确显示连接是否已热更新

### 提交明细

### Added

* feat(protocol): SnowLuma WS 配置支持热更新 ([7adb7a9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7adb7a9feb1eac805ad973ab1740ec278caa6185))
* feat(restart): 以阶段进度展示 Bot 重启状态 ([18af955](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/18af95560cbdd0b9e3710fcd8572b653ec006cee))
* feat(persona): 支持控制台配置账号处事风格 ([13bbd2a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/13bbd2a2acaebfe00c2f859faa7ee10ef356341a))
* feat(community): 支持多机协同部署名配置提示 ([5e510ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5e510adf2c17a0d6f7c1a3d7ce6bb588e7804941))

### Fixed

* fix(community): 修复部署显示名编辑被刷新覆盖 ([430077b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/430077bb62bc0950f1703400d91facaae202f606))
* fix(ui): 修复配置开关开启态 ([d3ccec5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d3ccec5c268d7c1af4b799007e887a8a5a958bbc))

**完整变更**: [`v0.8.23...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.23...HEAD)

## [0.8.23] - 2026-08-03

### 更新公告

- 仍需 Bot ≥ 4.1.26；请勿只升控制台
- CPU 型号改在核心使用率图下方显示，不再占据 CPU 指标标题区

### Fixed

- 修正系统性能卡片中 CPU 型号位于核心使用率图上方的布局

### 提交明细

### Fixed

* fix(home): 将 CPU 型号移至核心图下方 ([f25562b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f25562b1a0859f3dbcce41eb4a3682715e85644b))

**完整变更**: [`v0.8.22...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.22...HEAD)

## [0.8.22] - 2026-08-03

### 更新公告

- 需要 Bot ≥ 4.1.26；请勿只升控制台
- AI 人员页补齐 CPU 型号与口癖候选分页，长列表更易查看
- 窄屏下优化唱歌音色配置布局
- LLM 运行时调试不再展示已退役的人设塑形细节

### 提交明细

### Fixed

* fix(ai): 优化唱歌音色窄屏布局 ([311c022](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/311c022ad26b8f9ff44ca8f4cb52145637f3b829))
* fix(ai): 分页加载口癖候选并展示 CPU 型号 ([c094513](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c09451314543c6c57d1de2b140a360fc972cd7b3))

### Changed

* refactor(api): 清理退役人设调试类型 ([b556617](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b55661793636a58c76ac1e482a35173cb9f764ef))

**完整变更**: [`v0.8.21...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.21...HEAD)

## [0.8.21] - 2026-08-02

### 更新公告

- 仍需 Bot ≥ 4.1.24；请勿只升控制台
- 下载 / 安装等忙碌态不再让下载图标整颗乱转，改为加载指示

### Fixed

- 按钮忙碌态：非刷新类图标改用 Loader2，避免 Download 等图标鬼畜旋转

### 提交明细

### Fixed

* fix(ui): 忙碌态下载图标改用 Loader2 避免鬼畜旋转 ([8b5bf43](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8b5bf43ff290fc1fac97193d2a6f544da8081c2c))

**完整变更**: [`v0.8.20...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.20...HEAD)

## [0.8.20] - 2026-08-02

### 更新公告

- 仍需 Bot ≥ 4.1.24；请勿只升控制台
- 唱歌音色列表可一键添加音频映射，并改为多列卡片布局
- 音频映射多组可并排显示
- 唱歌推理下拉固定包含 RVC，选项展示更清晰

### Added

- 音色列表「添加映射」快捷入口

### Changed

- 音色资产与音频映射改为多列布局
- 唱歌推理下拉固定包含 RVC 并优化展示

### 提交明细

### Added

* feat(ai): 音色列表支持一键添加音频映射 ([aa80ead](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/aa80ead019dead674c0271833bbe392a3e2f2634))
* feat(ai): 唱歌推理下拉固定包含 RVC 并优化展示 ([a9538bf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a9538bf661ea19f000a6395602a2772c1897e1c1))

### Fixed

* fix(ai): 音色资产与音频映射改为多列布局 ([cf44122](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cf4412208cd351be82716bbec17e6cbbd38972e4))

**完整变更**: [`v0.8.19...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.19...HEAD)

## [0.8.19] - 2026-08-02

### 更新公告

- 仍需 Bot ≥ 4.1.24；请勿只升控制台
- 更新页历史提交表改为横向滚动，长说明与操作按钮不再自动换行

### Fixed

- 更新页 Bot 历史提交表单元格不换行，窄屏可左右滑动

### 提交明细

### Fixed

* fix(update): 历史提交表横向滚动不换行 ([7e2a51b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7e2a51b5e6d5cb2828083deb9f7f73ebf9a14c7d))

**完整变更**: [`v0.8.18...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.18...HEAD)

## [0.8.18] - 2026-08-02

### 更新公告

- 需要 Bot ≥ 4.1.24；请勿只升控制台
- 更新页增加 Bot Release / Commit 历史与定向更新（需配套 Bot）
- 修复更新页等 `asChild` 按钮把空图标交给 Slot 导致的白屏
- 实例与协议账号工具条可按连接状态筛选
- 操作按钮统一补图标与悬停动效；开关统一为控制台样式
- 日志列表改为文档流布局，避免换行叠行；scope 徽章缩短为导入 id
- 默认控件圆角改为 10px；侧栏选中圆角跟随偏好并去掉加粗
- 插件商店在空基线时不再把整店标成上新绿点

### Added

- 更新页 Bot 工具条与版本历史面板
- 实例 / 协议账号连接状态筛选

### Fixed

- `Button` 在 `asChild` 时不再向 Slot 传入 null 图标子节点
- 日志虚拟列表绝对定位导致的换行叠行
- 插件商店空基线整店绿点

### Changed

- 操作按钮图标与刷新动效
- 开关统一走 `console-bool-switch`
- 默认 `--radius-control` 10px；侧栏跟随控件圆角

### 提交明细

### Added

* feat(ui): 操作按钮统一补图标与悬停动效 ([f30ccc3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f30ccc3f0f0f6f9215b5038df99f05e538ff530e))
* feat(update): 更新页 Bot 工具条与版本历史面板 ([2a80227](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a8022755af1155a50dc90d72f44aa771736be7b))
* feat(instances): 工具条增加连接状态筛选 ([825f386](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/825f3869f389c047c10547880c521a2cb06dc80c))

### Fixed

* fix(prefs): 默认控件圆角改为 10px ([1c21645](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1c21645822d6110ac236007f07c51f953e29b2ef))
* fix(logs): 日志改文档流布局并缩短 scope 徽章 ([511cee0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/511cee0415ddcf94cedf550387e8d288107ba41d))
* fix(prefs): 侧栏选中圆角跟随控件半径并去掉加粗 ([e516cd4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e516cd4911d00aeabab98c7750da8711d713a26e))
* fix(ui): 刷新/商店/编配图标与账号选择器展示 ([c5ef118](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c5ef1187958ccbd56f405b2196fc9ae64e7d52a2))
* fix(ui): 开关统一走 console-bool-switch ([4dea86a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4dea86a1b06634532c2504b0e2b804debc6da0e8))
* fix(ui): asChild 时避免 Slot 收到 null 图标子节点 ([76e988e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/76e988e558aab94a0a59f8cca9202d1e1df4af73))
* fix(prefs): 分段与控件圆角跟随 --radius-control ([736c2b9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/736c2b95c9e6b8f8d4b2a7dc6da9eb28366d48fc))
* fix(plugin-store): 避免空基线把整店标成上新绿点 ([b581367](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b581367b7f453b09b97491b2b68f7547054195df))

**完整变更**: [`v0.8.17...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.17...HEAD)

## [0.8.17] - 2026-08-01

### 更新公告

- 需要 Bot ≥ 4.1.23；请勿只升控制台
- 媒体页「音频映射」说明改为标明：左侧是命令前缀（如「一歌」→「一歌唱歌」）

### Changed

- 音频映射副标题文案

### 提交明细

### Fixed

* fix(ai): 音频映射说明标明命令前缀用法 ([1bf8efe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1bf8efe896b3d8426a0f99fff15498b6788f5794))
* fix(changelog): 补齐 0.8.16 更新公告 ([4108b0e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4108b0ef38d06b5eabcffab7fe1681c383b20894))

**完整变更**: [`v0.8.16...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.16...HEAD)

## [0.8.16] - 2026-08-01

### 更新公告

- 仍需 Bot ≥ 4.1.22；请勿只升控制台
- 修正 0.8.15 变更说明重复段，并在 AGENTS 中写明须先写 `## 迁移至签名标签前的待发布记录` 再发版

### Fixed

- 合并重复的 0.8.15 CHANGELOG 段

### Changed

- AGENTS：补充 Unreleased 发版与 CHANGELOG 约定

### 提交明细

### Fixed

* fix(changelog): 合并重复的 0.8.15 段并保留更新公告 ([7450a69](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7450a6949acd5fedf3915a1dd50f0c6c7c8e3f39))

### Changed

* docs(agents): 补充 Unreleased 发版与 CHANGELOG 约定 ([034d57a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/034d57a7d0c2808c4efa71cd4cdd3bb531f6c440))

**完整变更**: [`v0.8.15...v0.8.16`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.15...v0.8.16)

## [0.8.15] - 2026-08-01

### 更新公告

- 需要 Bot ≥ 4.1.22；请勿只升控制台
- 媒体服务进程在跑但健康异常时，可点「启动」自动修复，或「重启」强制停再起
- 启动后轮询等到健康就绪，不再只看进程是否在跑
- 插件商店支持更新/上新导航提醒；Bot QQ 可用 Combobox 选择
- 修复商店提醒圆点截断与社区店超时清点

### Added

- 插件商店更新/上新导航提醒与 Bot QQ Combobox

### Fixed

- 媒体 Runtime 不健康时的启动修复与重启入口
- 商店提醒圆点截断与社区店超时清点

### 提交明细

### Added

* feat(plugin-store): 商店更新/上新导航提醒与 Bot QQ Combobox ([ee4f131](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ee4f1310e9c36ecdc0d5072238c15f9a2a335ce8))

### Fixed

* fix(ai): 媒体服务不健康时可修复启动并支持重启 ([3dd0357](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3dd03570ce234d9e8b25b2b53f684a9918f9e5ae))
* fix(plugin-store): 修复提醒圆点截断与社区店超时清点 ([2b2e46f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b2e46fa7bad7a3cfa9f25789c31b845d829ea1f))
* fix(ai): 补齐 SingSpeakers speaker_backends 类型 ([b807734](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b80773472cf8548cfcd86f74456864fd5b3bc95e))

**完整变更**: [`v0.8.14...v0.8.15`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.14...v0.8.15)

## [0.8.14] - 2026-08-01

### 更新公告

- 需要 Bot ≥ 4.1.21；请勿只升控制台
- 媒体服务启停后自动刷新运行状态，启动中会显示「启动中」
- 唱歌音色列表可为每个音色单独指定优先推理后端（覆盖全局优先）

### Added

- 音色行可选优先 SVC 后端，并保存 `speaker_backends`

### Fixed

- 媒体 Runtime 启停后轮询刷新，避免界面仍显示已停止

### 提交明细

### Added

* feat(ai): 音色列表可指定优先推理后端 ([d643cfb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d643cfb399d5b7a29905710e804a9c4d875f6936))

### Fixed

* fix(ai): 媒体服务启动后轮询刷新运行状态 ([97406a9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/97406a9cd1bfca80a8e5b275a73481401dfbfb0b))
* fix(changelog): 合并重复的 0.8.13 段 ([77b9e30](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/77b9e307a929a499f9a90396640214efca4df8a0))

**完整变更**: [`v0.8.13...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.13...HEAD)

## [0.8.13] - 2026-08-01

相对 **0.8.12** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.18；请勿只升控制台
- 协议账号：外置连接可查看、选中与断开本机 WS；卡片展示协议与端口，完整能力仍需协议插件
- 账号 / 实例卡片：点卡片选中、点昵称编辑；显示 QQ 头像；选中仅描边不高亮底
- 状态胶囊更紧凑；运行中用强调色；弹窗内状态尺寸不变
- 加载态三态消闪；壳层预取；社区页进页更快
- 实例页批量操作迁入工具条；窄屏日志 meta 贴紧

### Added

- 外置连接断开本机 WS；协议卡协议/端口与头像
- 账号/实例卡点击选中（无勾选框）

### Fixed

- 社区页进页加速与数值级加载态
- 窄屏日志 meta 贴紧与正文换行
- 外置预览/空列表导致的控制台白屏循环更新

### Changed

- 加载态三态消闪与壳层预取
- 实例全选等批量操作迁入工具条
- 状态胶囊样式与选中描边

### 提交明细

### Added

* feat(protocol): 外置断开、实例卡选中与头像展示 ([aa8410d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/aa8410d81e1e5c28a21102ba0060ae06ce58ab85))
* feat(webui): 加载态三态消闪与壳层预取 ([0aa2e73](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0aa2e739e339114d6a976d43c7c277bbf5a26859))

### Fixed

* fix(console): 社区页进页加速与数值级加载态 ([26ae8d5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/26ae8d5697a0c6fcbf6bfc68bf11611e346e5369))
* fix(logs): 窄屏日志 meta 贴紧与正文换行 ([33e25b6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/33e25b60993b46115a03c2b5f14f31395d3f45e9))

### Changed

* refactor(instances): 全选等批量操作迁入工具条 ([3347add](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3347add2802038acf3d6e31bfb1a098896306b7d))

**完整变更**: [`v0.8.12...v0.8.13`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.12...v0.8.13)

## [0.8.12] - 2026-07-31

相对 **0.8.11** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.17；请勿只升控制台
- AI 配置可看回调端口状态并一键对齐
- 更新 / 插件商店等异步任务切页后可恢复进度
- 运行日志：定宽布局、级别与 scope 着色、多行完整显示；级别筛选收进顶部筛选区
- AI 统计：Token 输入/输出双纵轴；发言感知与工具调用/会话占比；接话路径文案与 @ 对话区分更清晰
- 隐藏尚未接入的音频/视频能力勾选；音频映射分区标题与用语对齐

### Added

- 回调端口状态、一键对齐与高级表单
- 切页后恢复异步 job 进度
- 统计页发言感知 / 工具调用 / 工具会话占比
- Token 趋势双纵轴（输入左、输出右）

### Fixed

- 运行日志叠字、续行误合并、单行截断与窄屏布局
- pip 插件卡空行：副标题展示包名/模块 id

### Changed

- 接话路径与任务路由文案（现编非 @ 对话等）
- 思考强度说明与 DeepSeek 提示

### 提交明细

### Added

* feat(ai): 统计双纵轴与发言感知/工具占比 ([2ac0ca0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2ac0ca04d89ba3f794bec83e7d58ca4893d22006))
* feat(console): 切页后恢复异步 job 进度 ([0a7a2f0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0a7a2f0e05f1e6d0d5f4c3a473cf35955c5336ae))
* feat(ai): 回调端口状态、一键对齐与高级表单 ([e3a2c5a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e3a2c5a92b12506665f13e9583c228378279ee4a))

### Fixed

* fix(logs): 运行日志定宽布局与级别/scope 着色 ([0c416cf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0c416cf88974f4ab0528d172822f4df616dac4a1))
* fix(ai): 隐藏未接入的音频与视频能力勾选 ([edfa3b5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/edfa3b53f81de0ad464e6189401c6eef390d8090))
* fix(ai): 对齐音频映射分区标题并改用语 ([643e20c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/643e20c3ca6b8e67437867c6840dc8bf0d6c9075))

### Changed

* docs(ai): 补充思考强度中性说明与 DeepSeek 提示 ([352e8c4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/352e8c477c8c8ac72141f58e92b949fb2febdff7))
* docs(agents): 同步面向用户用语约定 ([1d119cd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1d119cd4ff2bdadd5621a5ac222585b4d03da0b3))

**完整变更**: [`v0.8.11...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.11...HEAD)

## [0.8.11] - 2026-07-30

相对 **0.8.10** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.16；请勿只升控制台
- 更新页统一 WebUI / Bot / 插件自动更新；进度走任务流；汇报用牛可任选在线账号
- 媒体页可更新 Runtime；安装主按钮按状态切换；有更新才出更新按钮
- TTS 页可配中翻日
- 记忆页可配 Embedding 提供方与线路（仅远程时显示网关）；探测状态更清晰
- 接话 / 媒体分区下拉有轻分组；插件配置保存失败只 toast，不再顶部重复报错

### Added

- 统一自动更新面板（WebUI / Bot / 插件）与汇报用牛账号选择器
- 记忆页 Embedding 提供方状态、诊断提示与 Provider 网关
- TTS 中翻日配置；媒体连接页更新 Runtime

### Fixed

- 自动更新走 job 进度；补汇报类型字段样式
- Embedding 仅远程显示线路；网关添加/编辑按钮对齐
- 插件配置保存失败只 toast，去掉弹窗顶部重复报错

### Changed

- 媒体页文案去黑话；安装主按钮按状态收敛；按 `has_update` 显隐更新按钮
- 接话 / 媒体分区下拉轻分组；精简配置段声明

### 提交明细

### Added

* feat(ai): 记忆页 Embedding 接入 Provider 网关面板 ([e9a60e7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e9a60e7b4aeb1bbc87158023ff0c7d311f4dff28))
* feat(ai): 记忆页 Embedding 提供方状态与配置 ([8d9e856](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8d9e8563e460804b67e04866c8228e4ff3cb088a))
* feat(ai): Runtime 安装按 has_update 显隐更新按钮 ([10e66da](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/10e66da2be71ede4b657a44b427223d6b9a52fd9))
* feat(update): 汇报用牛改用账号选择器，支持任选在线 ([ef342cf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ef342cf4aa92455f11461554d4a982826e0c305d))
* feat(ai): TTS 页增加中翻日配置 ([c68fdb1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c68fdb1a0d3041e0fe5e602a1d8134557601ff0e))
* feat(ai): 收敛媒体服务安装主按钮 ([ae17979](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ae17979d37345b915012dc9a5a0a3be907cb38bc))
* feat(ai): 媒体页文案去黑话并精简插件嵌入 ([b2df2c3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b2df2c3a8fccd91af9f5e4bd1bdbb9f7b1e4f508))
* feat(update): 统一自动更新面板（WebUI/Bot/插件） ([66de14e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/66de14ee7f042c71f5676c27478c8a39c8d08de0))
* feat(ai): 媒体连接页支持更新 Runtime ([3b96a9e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3b96a9e115ad0ac6149dbd8c662e20bf43850a6e))

### Fixed

* fix(ai): Embedding 仅远程显示线路；网关添加/编辑按钮对齐 ([16252a8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/16252a8df294ecb4d1ddaf652e0895be2fe38f54))
* fix(plugins): 配置保存失败只 toast，去掉弹窗顶部重复报错 ([3dcc60d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3dcc60d3e5b49ae1951cc913b9e167a888fbbb96))
* fix(ai): Embedding 记忆页展示端点字段与诊断提示 ([d77934f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d77934f32c8db447983cbede40cac75fc18b98e3))
* fix(update): 补自动更新汇报类型并统一汇报用牛字段样式 ([c200313](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c200313a4676b40a651de1a4fc9905f3ca685111))
* fix(update): 自动更新走 job 进度，面板移到 Bot 下方 ([dfee93e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dfee93e75b974af3a061646a42e5b0a289e89f48))

### Changed

* refactor(ai): 接话/媒体分区下拉分组，精简配置段声明 ([43c18b9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/43c18b9271e06566d513043627b18825bf8fc125))
* chore(api): 同步 Embedding 诊断 OpenAPI 类型 ([34ee9dd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/34ee9ddeeec3b0cdb1d588d7fb270dd59851a116))

**完整变更**: [`v0.8.10...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.10...HEAD)

## [0.8.10] - 2026-07-29

相对 **0.8.9** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.15；请勿只升控制台
- 媒体页说明收到标题旁问号弹层，长文不再常驻虚线框；弹层正文不再被圆角裁切
- 媒体资产下载可看进度条与任务日志（需配套较新的 Pallas-Bot-AI）
- 控制台登录改称「密钥」；插件触发统一称「命令」
- 插件列表在收藏之后固定「牛牛核心」靠前

### Added

- 媒体资产下载进度条（`AiJobProgressBlock`）

### Fixed

- 配置说明弹层圆角裁字
- 媒体说明收纳与 TTS 提示文案精简

### Changed

- 登录相关文案：口令 → 密钥；插件触发：口令 → 命令
- 插件目录排序：收藏后优先 `pb_core`

### 提交明细

### Added

* feat(ai): 媒体资产下载显示进度条 ([04bbfe0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/04bbfe085cf6b806a11c7d81f097b0f375c9fd3e))

### Fixed

* fix(plugins): 插件列表在收藏后固定牛牛核心靠前 ([fd75f7e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd75f7ee09b09a802bd9a9c163339b4283de0a22))
* fix(ai): 媒体说明收进标题旁问号并修弹层圆角裁字 ([164b2de](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/164b2defc8b81cfb55630b71fbfb2522c76e1ce8))

### Changed

* chore(ui): 控制台登录改称密钥，插件触发改称命令 ([e6004c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e6004c0c33c9391c1a5e09e6b5e05da77d82ee8f))

**完整变更**: [`v0.8.9...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.9...HEAD)

## [0.8.9] - 2026-07-29

### Added

* feat(ai): 媒体服务安装进度面板 ([fe0311a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fe0311abe952091c5e9b000a66e1d3ae326aade1))

### Fixed

* fix(ai): 任务编排模型列表按提供方收窄 ([9cbb1c1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9cbb1c1bb9d19e5d332318a17172b904e52e6edb))
* fix(ai): 媒体资产等面板待 Runtime 健康后再请求 ([7112de5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7112de527e4db804c15fc28950055083a3aef90c))
* fix(ui): 拉开更新进度条与完成后文案间距 ([8a4f563](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8a4f56394526229b6a9dddb52f7b850d93a86ba5))

**完整变更**: [`v0.8.8...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.8...HEAD)

## [0.8.9] - 2026-07-29

相对 **0.8.8** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.14；请勿只升控制台
- AI 媒体服务支持安装进度面板（克隆 / 引导安装可看日志流）
- 媒体资产等面板会等 Runtime 健康后再请求，减少空报错
- 任务编排模型列表按当前提供方收窄
- 更新进度条与完成后文案间距略拉开

### Added

- 媒体服务安装进度面板

### Fixed

- Runtime 未就绪时不抢先拉媒体资产
- 任务编排模型列表按提供方过滤
- 更新进度条文案间距

### 提交明细

### Added

* feat(ai): 媒体服务安装进度面板 ([fe0311a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fe0311a))

### Fixed

* fix(ai): 任务编排模型列表按提供方收窄 ([9cbb1c1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9cbb1c1))
* fix(ai): 媒体资产等面板待 Runtime 健康后再请求 ([7112de5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7112de5))
* fix(ui): 拉开更新进度条与完成后文案间距 ([8a4f563](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8a4f563))

**完整变更**: [`v0.8.8...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.8...HEAD)

## [0.8.8] - 2026-07-29

### Added

* feat(console): 危险操作统一二次确认弹窗 ([00a7035](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/00a7035632c6dbfe173a6d3224764b6575dda954))

### Fixed

* fix(community): 多机协同入池文案支持自动写入密钥 ([5f83392](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5f83392e8857601da948d6b5be5a85665b735070))

**完整变更**: [`v0.8.7...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.7...HEAD)

## [0.8.8] - 2026-07-29

相对 **0.8.7** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.13；请勿只升控制台
- 危险操作统一二次确认弹窗；窄屏下保留外边距，避免贴边
- 社区页多机协同入池说明对齐自动写入密钥

### Added

- 统一确认弹窗与相关 hooks

### Fixed

- 窄屏确认弹窗边距
- 多机协同入池文案（可自动写入密钥）

### 提交明细

### Added

* feat(console): 危险操作统一二次确认弹窗 ([00a7035](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/00a7035))

### Fixed

* fix(community): 多机协同入池文案支持自动写入密钥 ([5f83392](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5f83392))

**完整变更**: [`v0.8.7...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.7...HEAD)

## [0.8.7] - 2026-07-28

相对 **0.8.6** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.12；请勿只升控制台
- 对话配置 → 工具：可增删 MCP 服务器（stdio / HTTP、工具白名单、HTTP 允许前缀）
- 保存后刷新工具目录；注册失败与常驻连接状态可在页上看到

### Added

- 工具页 MCP 服务器配置卡片

### Changed

- MCP 状态摘要展示常驻连接数

### 提交明细

### Added

* feat(ai): MCP 状态展示常驻连接数 ([a7cc24c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a7cc24c4eb089aafa087aa81b447f46daa7b8666))
* feat(ai): 对话工具页增加 MCP 服务器配置入口 ([92a99f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/92a99f35146db2f80c3ac235f629d3e26ffce468))

**完整变更**: [`v0.8.6...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.6...HEAD)

## [0.8.6] - 2026-07-28

相对 **0.8.5** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.11；请勿只升控制台
- 运行日志默认更安静（info+）；级别改为色点；行首时间只显示时分秒
- 范围改为「消息 / 控制台 / 其它」；按 worker 筛选更准；实时状态不再乱闪
- 虚拟列表支持可变行高与换行；可导出当前视图
- LLM 连通测试：flush 密钥、跳过已禁用提供方；草稿可测并展示错误详情

### Added

- 运行日志导出当前视图
- 虚拟列表 react-virtual 可变行高

### Fixed

- 切换分片来源时清空实时缓冲，避免串台与闪烁
- SSE 批刷降低重绘抖动；git-mirror 改写 Bot remote 只调 apply-bot

### Changed

- 日志范围：消息 / 控制台 / 其它（对齐 Bot facet）
- 默认启用级别改为 info+（v2 存储键）
- 级别标签收成色点；行首时间仅时分秒

### 提交明细

### Added

* feat(logs): 范围改为消息/控制台/其它并稳住实时流 ([e7d8bd6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e7d8bd6630357510030805a44a4f27582555670d))
* feat(logs): 级别标签收成色点 ([91b9baf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/91b9baf6bc3cb0487b51316f3168025b49da7238))
* feat(logs): 虚拟列表改用 react-virtual 可变行高 ([186d662](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/186d662f25ade6065f410fe307656875f8511f26))
* feat(logs): 运行日志页支持导出当前视图 ([23ff565](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/23ff5652f9505346c2e940943dc51ad12caa9e2a))

### Fixed

* fix(logs): 行首仅时分秒，并按来源键过滤条目 ([349a206](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/349a206dd3e86a18bbbfd4da8620edefe15ff65c))
* fix(logs): 默认级别改为 info+（v2 存储键） ([7945564](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7945564b0e93868c1a7727d7d05359893e6eb886))
* fix(llm): 连通测试 flush 密钥并跳过已禁用提供方 ([23e3aef](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/23e3aef34e5307e2177fa00bea4bb3c5506e4769))
* fix(llm): 草稿可测连通并原样展示提供方错误 ([5461606](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/546160650253c97432c748daf3b43f04d0a85215))
* fix(logs): 日志流行内取消 scope 定宽空隙 ([c154e21](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c154e21b56d563dc91c8d0689911b44f0f384ba7))
* fix(git-mirror): 改写 Bot remote 改为只调 apply-bot ([8eca3b0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8eca3b027fd3f9ea4627b3fa38a3903a6c3b0e73))

### Changed

* perf(logs): 运行日志 SSE 约 90ms 批刷 ([a111251](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a1112510b0289e9398c6d6220e622b137204e354))

**完整变更**: [`v0.8.5...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.5...HEAD)

## [0.8.5] - 2026-07-27

相对 **0.8.4** 至本版的控制台更新。

### 更新公告

- 需要 Bot ≥ 4.1.10；请勿只升控制台
- 协议账号：卡片操作与电源开关更顺手；停 QQ 后状态与后端一致
- SnowLuma Runtime：配置进对话框；成员可单独启停 QQ；多选与工具条整理
- 实例页协议账号改为卡片视图；偏好磁贴与窄屏侧栏等小修正
- 提供方网关模型选择改用统一 Combobox

### Added

- Protocol Runtime 配置对话框；成员单独启停 QQ
- SnowLuma Runtime 删除与多选清理

### Fixed

- 协议账号启停后状态与 `process_running` 对齐，避免骨架整页闪白
- Runtime 多选框与已连接账号样式；多选操作迁入页面工具条

### Changed

- 协议账号 / 实例页改为卡片视图
- 提供方网关模型选择改用 AiModelSelect

---

### 提交明细

### Added

* feat(protocol): Runtime 配置对话框与账号卡片启停体验 ([d492e8c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d492e8ce71ac6bfaf31dc177525f2e6cf9e4e266))
* feat(protocol): Runtime 卡片悬停文案与成员启停 QQ ([6faac34](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6faac348eb84bd0fad1751641deca77c001ad72a))
* feat(protocol): SnowLuma Runtime 支持删除与多选清理 ([5b0f372](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5b0f37254359a51d18eb1eea8f5d33b0af14ecf8))

### Fixed

* fix(protocol): Runtime 多选框与已连接账号样式对齐 ([f12fbf7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f12fbf7dcd3b2ed3ad8d3068b35cf40480749e55))
* fix(protocol): Runtime 多选操作迁入页面工具条 ([4853a4e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4853a4eb2f5319211434279f777625b9707e4b29))
* fix(provider): 网关模型选择改用 AiModelSelect ([a8d647c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a8d647c8fe28875c7a39610cb8b196a318086e38))

**完整变更**: [`v0.8.4...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.4...HEAD)

## [0.8.4] - 2026-07-27

相对 **0.8.3** 至本版的控制台更新。

### 更新公告

- **需要 Bot ≥ 4.1.10**；插件商店进度、观测统计等依赖新后端，请勿只升控制台
- 插件商店：安装 / 更新 / 卸载可在卡片内看进度与百分比，不再干等无反馈
- AI 观测：费用分区与区间明细、调用/用量分布图、日期筛选与补零趋势更完整
- 操作成功/失败改为右上角 toast，少占版面
- 首页延后拉更新检查、资源轮询更省；路由按需加载，首屏更轻
- 协议：Runtime 面板与 SnowLuma 选择更好用；好友群配置页整理
- 偏好可一键复原单项；部分文案「反哺」改为「纠错」
- 社区页窄屏 KPI 布局修正；README 代码复制按钮更稳

### Added

- 插件商店异步装更卸与卡片进度条
- AI 观测：费用分区、分布图、日期筛选与补零趋势
- 偏好项复原；协议 SnowLuma Runtime 选择增强

### Fixed

- 社区页窄屏 KPI 布局
- README 代码块复制按钮状态

### Changed

- 多页操作反馈改为 toast；「反哺」文案改为「纠错」
- 路由懒加载与样式按需引入；hub 主题与进度条布局

---

### 提交明细

### Added

* feat(prefs): 偏好项复原与阴影默认值 ([f6d5e8b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f6d5e8b9055c2b8a96fde9e742558cd243ea9077))
* feat(plugin-store): 异步装更卸与卡片进度 ([c68cafb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c68cafbba3e196eee306726f37374b03fc4700c0))
* feat(protocol): Runtime 面板与 SnowLuma 选择 ([df7ad4d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/df7ad4d93d62e037a486408aba894dcfe13ac2c0))
* feat(ai-stats): 分布图与日期筛选 ([9e0fc69](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9e0fc697150969f0b51b124209a8f1d4de7a729b))
* feat(ai-stats): 补零趋势、提供方堆叠与日历禁空日 ([cfc99fd](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cfc99fd20b8fbf42736421ddc579504451ce4bb1))
* feat(ai-stats): 费用分区与区间费用明细 ([a7b892b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a7b892bbf82f9734973a9514c8d282e1aedf4d9e))

### Fixed

* fix(readme): 稳定代码块复制按钮状态 ([79ab695](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/79ab695ff59375ceba529f027b42392e591c2a66))
* fix(community): 窄屏 KPI 左对齐并用 Lucide 图标 ([773c283](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/773c28334711ec8aaab51e6979c4b0d750573a31))
* fix(ai-stats): 百万级紧凑数字用两位小数 ([a09e265](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a09e265c75367f7246b2ff575ae90b76c5d05ab4))
* fix(ai-stats): 提供方调用按日期区间聚合 ([3f9a494](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3f9a4947906dcec4fdf612452515c0cb0f91e670))

### Changed

* perf(shell): 路由懒加载与样式按需引入 ([61d8bac](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/61d8bac7f684a6abbb3b93cdd3ae067b4b848187))
* perf(home): 延后更新检查并拉长资源轮询 ([6cbb0c4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6cbb0c4dcff15a4f993a840e4f4752612647463f))
* refactor(social): 整理好友群配置页 ([ae8d15b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ae8d15bfd0e8cb49f55134aaf5f7b3b5606de287))
* refactor(ui): 操作反馈改用 toast ([9919b16](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9919b16513d27b533438c4345987fa230228b5b9))
* style(ui): 行高、主按钮与迁移提示 ([1b6048d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b6048ddc88ded777ee3bf05f6b4f05e6afdc036))
* chore(copy): 「反哺」改为「纠错」并收紧观测文案 ([30f542d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/30f542d4d9beed6bf7984b8ed954ea1e2eab9539))
* style(console): hub 主题与商店进度条同行百分比 ([af2fb96](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/af2fb9606db181619e870a5a3a7a583c54e58187))

**完整变更**: [`v0.8.3...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.3...HEAD)

## [0.8.3] - 2026-07-27

相对 **0.8.2** 至本版的控制台更新。

### 更新公告

媒体服务「测试连通」不再误报不可达；任务编排改高低档会同步全任务列表；提供方 API 密钥芯片可拖拽排序并标主用。

### Added

- API 密钥 TagsInput 支持拖拽改序，第一位显示「主用」

### Fixed

- 媒体服务测通结果字段与控制台 API 对齐（`ok` / `status_code`）
- 任务编排高低档写回对应任务组，避免有全任务配置时界面不刷新

### 提交明细

### Added

* feat(ai-config): API 密钥芯片支持拖拽排序 ([e11da7a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e11da7a2ffbb4b88b995e7405752b29f921acbdb))

### Fixed

* fix(ai-config): 高低档编排同步写回全任务 ([384baa5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/384baa59538f7ed235e178379f32a0fa048f99fb))
* fix(ai-config): 测通成功文案在无状态码时省略 HTTP 段 ([2441bba](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2441bba08ccb93073f2c73d290c268d04f785715))
* fix(types): 社区连通结果用手写契约避免 OpenAPI 退化 ([745e282](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/745e282bcb8f3d34a4289f373380b10d7a277a5f))
* fix(ai-config): 媒体服务测通按 ok 字段判定 ([9cd651f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9cd651f171cadebea2acb1dc475c255a6c79b1d0))

### Changed

* docs(release): 补充 0.8.3 公告（密钥排序与任务编排） ([27a9e58](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/27a9e58c30df5ef2e6bab701ec5174c742071e3f))
* chore(openapi): 同步控制台类型以消除 CI drift ([0ed3ae1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0ed3ae1f3675f5a48dfcab56db35492dd1fb2f93))

**完整变更**: [`v0.8.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.2...HEAD)

## [0.8.2] - 2026-07-27

相对 **0.8.1** 至本版的控制台更新。合入 main 发版后，本说明会升为正式版本段并附提交明细。

### 更新公告

去掉已下线的「酒后对话附带语音」配置项；配置分区标题分隔线在窄屏/滚动时不再被裁切。

### Fixed

- 移除 `chat_tts_enable`（酒后附带语音）字段标签；语音请用官方扩展「牛牛说」
- 配置分区标题分隔线被裁切

### 提交明细

### Fixed

* fix(ui): 移除酒后对话附带语音配置项 ([c00e855](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c00e855fb3e873fd85e35e87cd900d2d4d2d2a26))
* fix(ui): 修复配置分区标题分隔线被裁切 ([c067c68](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c067c689965211f7cfe0d41a88335ef852935a3b))

### Changed

* docs(release): 准备 0.8.2 更新公告（Unreleased） ([c9b98d1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c9b98d1d258079aa7f5e19708c7f03c2b13fad41))

**完整变更**: [`v0.8.1...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.1...HEAD)

## [0.8.1] - 2026-07-26

### 更新公告

CHANGELOG 弹窗更易扫读：标题层次、列表圆点与字号间距已调整；全文分节标题与 Bot 仓库对齐为 Added / Fixed / Changed。

### Fixed

- CHANGELOG / 发行说明 Markdown 列表在 Tailwind preflight 下丢失圆点

### Changed

- 更新页 CHANGELOG 弹窗正文与标题层次加大，窄屏 footer 可纵向排布
- CHANGELOG 与发版脚本分节统一为 Keep a Changelog 英文标题（Added / Fixed / Changed）

### 提交明细

### Fixed

* fix(update): CHANGELOG 弹窗更易读并统一 Added/Fixed/Changed ([e962442](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e962442e0f4df586b0488eed3c1b600635a1f439))

**完整变更**: [`v0.8.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.8.0...HEAD)

## [0.8.0] - 2026-07-26

相对 **0.7.12**（随 Bot **v4.1.6** 捆绑）至本版的控制台更新。

### 更新公告

本版加强人设对话治理与本轮动作决策配置，AI 字段说明面向新手重写，更新后可弹出仓库 CHANGELOG；社区投稿独立成页。

#### 你会明显感觉到

- 场景正反例、本轮回复风格变体、人设输出防火墙可用中文表单配置
- 对话策略里一键开关本轮动作决策；模型走「接入 → 任务编排 → 本轮动作决策」
- 应用更新后可弹出 CHANGELOG；偏好里可开关弹窗
- 社区投稿独立成页；挂载已有 SnowLuma Runtime 时不覆盖镜像

### Added

#### AI / 人设

- 场景正反例：新增 / 编辑 / 启停 / 删除；场景字段改为可搜索 Combobox（规范值 + 自定义）
- 本轮回复风格变体：启用、概率、风格芯片；自定义 affect 映射仍可保留
- 人设输出防火墙：中文表单（启用、严格度、策略、重述上限），不再暴露原始 JSON 键名
- 对话策略：本轮动作决策开关；发言感知配置分组（随 0.7.12 已入 main，本版一并收录说明）

#### 更新与偏好

- CHANGELOG 弹窗与更新页排版；开发 / 更新偏好合并，开发模式开关布局修正

#### 社区

- 社区投稿独立成页；去掉更新页上重复的运维面板

### Fixed

- 配置表单点开关后内容被顶出可视区
- AI 配置保存反馈改为 toast（去掉易被忽略的行内绿字）
- 恢复更新日志 OpenAPI 类型契约
- 幽灵复制按钮成功后显示同色打勾
- 协议：已有 SnowLuma Runtime 挂载时不覆盖镜像

### Changed

- AI 配置分区、任务说明与字段帮助文案整理

### 提交明细

### Added

* feat(ai-config): 人设防火墙改用中文专用表单 ([8d3e7c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8d3e7c0fc419f1ec35540305dd0fee1bad388804))
* feat(persona): 场景示例改用可搜索选择框 ([4485de8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4485de8c3716d926d25c27daad0011a89db7f3f2))
* feat(persona): 增加场景正反例管理界面 ([67108af](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/67108af36a3aebe95cd3cb1a21a1927f0ea2908a))
* feat(ai): 配置本轮回复风格变体 ([74b35ed](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/74b35ed163c02cb3ec14bd432bc4ada08ece90ec))
* feat(ui): 社区投稿独立成页，并移除更新页重复运维面板 ([a56faf9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a56faf95f7cc83bd196d3e409a705f15df8de9a8))
* feat(update): CHANGELOG 弹窗与更新页排版优化 ([ef50a6d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ef50a6d6d9c2ad5aa06055294a7783cc9b6f769b))

### Fixed

* fix(ai-config): 保存反馈改为 toast ([741c5c7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/741c5c73600b37a105cc3c6c4b08b70cbff714bc))
* fix(ai-config): 优化本轮决策与风格表单 ([a507850](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a507850ace8e4cc8b29be40fd10516f9179acf93))
* fix(persona): 补齐场景示例管理错误反馈 ([e37e33d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e37e33d5eabd9c2de4a4a50dec7e229eb7408be6))
* fix(ui): 修复配置表单点开关后内容被顶出可视区 ([69ef95e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/69ef95ed7bf1f30b30f6d95eddc59a7f96709425))
* fix(api): 恢复更新日志类型契约 ([e2c704b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e2c704b9fec6d3bf90228dcb7548da6e517b3cd0))
* fix(prefs): 合并开发与更新偏好并修正开发模式开关布局 ([bc96469](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bc964696724da394b7072fe5008c5ba132d52d81))
* fix(ui): 幽灵复制按钮成功后显示同色打勾 ([af14858](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/af1485862b87a2216c05818f864a66fb1c8023bb))
* fix(protocol): 挂载已有 SnowLuma Runtime 时不覆盖镜像 ([51b73c4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/51b73c40c4282005a5c476bad33a87700c21f193))

### Changed

* docs(release): 准备 0.8.0 更新公告并支持 Unreleased 升版 ([55cfd60](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/55cfd602f2c0776a39b6c821559275775c3f850e))
* chore(ai-config): 优化配置分区与任务说明 ([877479c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/877479c8b5cef0be89e64d99063d2c09da631aae))

**完整变更**: [`v0.7.12...v0.8.0`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.12...v0.8.0)

## [0.7.12] - 2026-07-26

### Added

* feat(ai): 对话策略页暴露发言感知配置分组 ([4b81608](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4b816081701d0aa95ce7184c7a20c74151dea528))

**完整变更**: [`v0.7.11...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.11...HEAD)

## [0.7.11] - 2026-07-26

### Added

* feat(webui): README 代码块恢复幽灵 Copy 按钮 ([8d9aed4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8d9aed40d49a00cb6b0f06a83f19eeea4c52ec12))
* feat(ai): 优化人物工具任务页与联网搜索配置入口 ([43a7c6a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/43a7c6ae1d0f5b6cf8556296b902968dadc36bfb))
* feat(ai): 增加人物、工具与任务观测入口 ([1b99123](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1b99123781ad2702292d2995591724237b607a40))
* feat(ai): 近 7/30 天 Token 卡展示费用 ([48b9032](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/48b9032f522d6b5dfd341bc0a6152258026cb5e7))
* feat(ai): 对话策略字段改用软召回配置标签 ([9d95a59](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9d95a59cba1a9431ae9ec0683a1c80d22dffb8ab))

### Fixed

* fix(ai): 口癖文案对齐短习惯并支持停用已启用项 ([8340281](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/83402815aa88ab8e9ea4ae0601b66307df191123))
* fix(ai): 工具可见性与联网搜索文案更易懂 ([f61d13c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f61d13c84235cd71b792cf6dc53474b51bd49b5e))
* fix(ai): 配置文案「闲聊」改为「LLM 对话」 ([78a6936](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/78a6936a34caed5e1dd410821a5cc8b3497a1873))

### Changed

* refactor(ai): 更新任务页面文案与过滤功能 ([02fc18c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/02fc18cfe3666d23ff00b5364964417b3aec42b1))
* refactor(ai): 观测工具并入配置并优化人设导出 ([d1b9b5c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d1b9b5c75b983b0a393f6fbb9c0dd67bb29ce336))

**完整变更**: [`v0.7.10...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.10...HEAD)

## [0.7.10] - 2026-07-26

### Added

* feat(protocol): NapCat Overview 展示 WebUI token 与端口 ([aeccb7a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/aeccb7a10c1e910236614fadc455a49d3b607b7d))

**完整变更**: [`v0.7.9...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.9...HEAD)

## [0.7.9] - 2026-07-26

### Added

* feat(ui): 长列表选择统一 Combobox 搜索 ([e1b8c9f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e1b8c9fbadec0bdcf003e72056521a4f432b754a))
* feat(ui): Bot 账号选择改用可搜索 Combobox ([0424cae](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0424cae4d702a785d46e7d098824da0325518300))
* feat(ai): 对话工具页增加口语选型预览与描述覆盖 ([28f15f5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/28f15f5894d0f4f51977ff6f10e67cd342ab42ba))
* feat(ai): 对话工具页支持 hints 覆盖与策略字段 ([5bf4b2c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5bf4b2cf72bd3c0917a8d2c02f70f6d26af9b883))
* feat(ui): 唱歌/TTS 保存上工具条，音色映射按 Speaker 分组 ([fc19a2b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fc19a2be3f6101bdd291f88510ce3f82dccdd9c4))
* feat(database): 增加 Mongo→PostgreSQL 迁移向导 ([b2daa23](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b2daa231f5c873fed7c99b30d6c62ebaa9f48d00))
* feat(database): 健康摘要与表白名单只读浏览 ([d4cc7f3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d4cc7f39c00f576a5a3633f6e78d063dcaa39350))
* feat(ui): 配置弹窗身份头栏与字段「?」说明 ([08083ca](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/08083cad3fd275ccf4bf91595267837c2de1884f))
* feat(protocol): 分段下拉选项补充图标 ([20fdaa2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/20fdaa2cd91fc41f7f298430d36a14eac77cf16f))
* feat(ui): 工具条右侧操作横滑右钉，支持竖向 sticky ([d84016d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d84016d31e694f8d69c87726fc270358bd2f80e8))
* feat(database): 后端配置并入分区 Select，弹窗标签加粗 ([2def335](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2def3357429ab65aeb480a7308c69832f42b0ea9))
* feat(database): 后端配置并列卡片与连通探测 ([9d6d627](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9d6d62724616c209861756939f1b8afb34d67f40))
* feat(protocol): Docker 镜像选择器，账号与资产页可搜可选本地镜像 ([f52deeb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f52deeb77809943e9fc010fda1d14163abf075e3))
* feat(ui): 抽取 CopyIconButton，社区与 AI 记忆改用幽灵复制图标 ([882725f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/882725f61ecfc31da0d3ee0c0f7dbc9692ac7d3d))
* feat(update): 对接更新进度 job，进度条显示真实百分比 ([e26b405](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e26b405d6c8a6a62126d9e8cb63376e199d1f0d9))
* feat(community): 语料与热词同页双面板，本部署改称本机语料 ([85a0e28](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/85a0e2842390756b8a3f020e7ef654ba003eec86))
* feat(plugin-config): 工作区迁入 ChromeTools 并隐藏类型标签 ([dab2888](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dab28882c1debc042cbcf8a83135f7f8f7239bb3))

### Fixed

* fix(ci): OpenAPI 漂移检查同时接受 Bot main/`dev` openspec ([b5ada30](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5ada30b8de27964c4a3a8f0fe846091f61c2b68))
* fix(ui): 好友群聊分区 Select 显式图标并按内容宽度 ([6a35a0b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a35a0bd373a8c62746bdd987a602276b05de165))
* fix(ui): 好友群聊分区 Select 触发器显示图标 ([ad1c56b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ad1c56bae9f61860d00ab365b536246a93e2215d))
* fix(ui): 存储视图切换、滚动锚定与工具条 Select 收窄 ([d788290](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d7882903de8f7bea85d9567a7e52962b1c5754f2))
* fix(protocol): 窄屏账号分区 Tab 均分可点 ([14b67fa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/14b67fa0af1d7747ee6a81de42ff1df11dd8e314))
* fix(database): 群与好友配置支持删除记录 ([c7298e6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c7298e669c4cd597098c9d59e6ba180ccc5a5e25))
* fix(ui): 修复工具条 Select 中文被纵向裁切 ([1bcd676](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1bcd67617ebfd5874a53250bd8c85f2f58eed5e5))
* fix(store): 连点更新时保持排队中按钮状态 ([f4298a5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f4298a5c65f04cec6b9fdcc7efbcf1016a85a94e))
* fix(database): 健康 KPI 移至条末 ([ed65ab1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ed65ab1de42692e0522a4194f4a741ec030847eb))
* fix(database): 只读浏览改为短字段列表与行详情 Dialog ([37d4002](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/37d400253cceebacc4a342846383aa1dee8e797f))
* fix(ui): 帮助图分组恢复分区卡，与插件配置分组对齐 ([c1b231b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c1b231b0b73a18e2376f30f1ea4e915801e56b73))
* fix(plugins): 无 field_groups 时仍按 ui_group 渲染配置分组 ([46e2a2c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/46e2a2cffc84c638d9fc68b1bd5e38e2c6df1f0f))
* fix(logs): 报错页来源 Select 前置，刷新回到工具条 ([121f824](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/121f8242769b3e7c19af08290e860ce14a0ad878))
* fix(database): 探测/保存时去掉 password_set ([dc36c5e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dc36c5e2c7001961a15e6f7cb470c8291964d910))
* fix(ui): 优化看板/社区载入态，抽取 ConsoleHint 并同步仪表盘账号 ([e993273](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e9932730983dd853b13a2d4eb8f91ee7cddeb309))
* fix(store): 插件详情 README/更新日志分栏改为 Select ([70ec52f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/70ec52f35bd30c28f152a89a4f5fa5db440c39c9))
* fix(ui): masthead 窄屏同行、商店操作上移并去掉重复保存提示 ([3b94eef](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3b94eef53dde3a6153e202244eec4e097aa2c111))
* fix(ai): 窄屏配置网格保持两列 ([f837760](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f837760fd4839261ccd76f58c352c63f3759d243))
* fix(social): 群配置封禁与轮盘同行并对齐标题字重 ([a31c27a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a31c27a9035619778a0ad128e543cb88d4efae6e))
* fix(backup): 修复窄屏「开始备份」按钮错位 ([bad5ddb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bad5ddbaed35950b189719ce8ff982b6c57798bc))
* fix(social): 群好友弹窗 footer 同行，名单改芯片输入 ([469f9ef](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/469f9ef628716a86f8dde7414d20ff625a572f67))
* fix(shell): 手机侧栏导航竖直居中且文字左对齐 ([79253c0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/79253c077fd2dec0bccf6a72367830263e9a134c))
* fix(ai): 作用域提示统一虚线框，情感零点线加粗 ([0bf758e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0bf758e6f347269e9ed6178598d7e79e0b0af3be))
* fix(login): 深色主题改用 --bg-deep 等变量 ([f857bb4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f857bb4c03c3d0fe4604c0dce903f45246ef6d3a))

### Changed

* docs(release): 重写 v0.7.8 说明（含自 v0.7.2 累计） ([65e359c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/65e359cdc6c86e002cfbbe5f0a48c299c2ce279f))

### Changed

* refactor(ui): 群/好友配置弹窗对齐 divider 与开关字段 ([b5d968a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5d968a8a0458f2f3adcd60b5c9b59f42fecb139))
* refactor(ui): 恢复 Git 镜像源弹窗 divider 扁分区 ([36d2203](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/36d22033e6939f2475ba839dd553f0836790e7dc))
* refactor(ui): 配置弹窗改用 divider 扁分区 ([6fe5587](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6fe55879b35ef96ec838aa8fe03e97e6a5e64d18))
* refactor(ai): 刷新与保存回到工具条，新增提供方后整页保存 ([3aa7462](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/3aa74628116cb770ec384c43bc85d5ce100ff03b))
* refactor(protocol): 重启全部并入协议账号选项菜单 ([e3ed899](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e3ed8999a70d165b0434c99e06f3e65fd284afa9))
* refactor(chrome): 统一工具条行距与簇距约定 ([5002623](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5002623bbc04cceb6362c2db28d707ecdf8e4e7f))

### Changed

* chore(api): 按 Bot main openspec 对齐 console 类型 ([8311381](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8311381bc1db64b6a61512693a40f9bea0338d39))
* chore(api): 同步 console OpenAPI 类型（LLM tools preview/overrides） ([aa0059c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/aa0059c4e31c495bfeabef282b76e19f12571b9a))
* chore(ui): 帮助图分组说明去掉技术字段名 ([ff4b1ac](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ff4b1acd97dc70931454272b128de151cd44a5f4))
* chore(ui): 帮助分组与协议 WebUI 文案微调 ([758a773](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/758a77375ce5821954bf7cbcf16278a1cdc3caa0))
* chore(ci): main 直推不再触发 Release 发版 ([d6aa069](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d6aa069671c095e86788c0d21682fe2f58f6439a))

**完整变更**: [`v0.7.8...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.8...HEAD)

## [0.7.8] - 2026-07-25

相对 **0.7.2**（Bot **v4.1.1** 捆绑）至本版的累计说明；中间 0.7.3～0.7.7 的逐条提交见下文各节。

### 更新公告

- AI：工具清单、语料预览/检索试探、历史工具轨迹；统计趋势与记忆/门控；任务编排高低档/全任务
- Provider：通用主备线路面板；帮助图分组与芯片 portal
- 社区投稿：面板、可不选 Bot、粘贴截图；数据看板插件筛选
- 协议：账号工作区与 Docker 镜像拉取；账号选择器收藏排序
- 修复：样式失效、Tailwind content、看板中文名/页头版本、窄屏弹窗边距

### Added

#### AI / 对话

- 对话配置：LLM 工具清单面板；「本进程未加载」等禁用原因文案
- 语料源：条目预览、检索试探
- 历史会话：工具轨迹展示
- 任务编排：高低档 / 全任务切换（全任务优先）
- AI 统计：趋势图、记忆 / 门控面板

#### Provider / 帮助

- 通用主备 Provider 线路面板（`provider_gateway`）
- 插件配置帮助图分组与芯片 portal 滚动

#### 社区与看板

- 社区投稿面板；可不选 Bot；支持粘贴截图；无 Bot 截图瓦片展示
- 数据看板：插件筛选与 AI 统计展示优化
- 多处账号选择器：收藏账号优先排序

#### 协议

- 账号工作区体验与 Docker 镜像拉取进度
- 原生 WebUI 鉴权旁注等字段展示

### Fixed

- 分区注释被提前闭合导致样式失效；Tailwind `content` glob 被误删
- 看板中文名与布局；页头版本 / 主题展示；移除流量编排
- Git 镜像源弹窗窄屏留白

**完整变更**: [`v0.7.2...v0.7.8`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.2...v0.7.8)

## [0.7.7] - 2026-07-25

### Changed

* chore(api): 同步控制台 OpenAPI 类型 ([70f75f5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/70f75f5d5bfc2b722a7893adc344de842da97b8f))

**完整变更**: [`v0.7.6...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.6...HEAD)

## [0.7.6] - 2026-07-25

### Added

* feat(provider): 通用主备 Provider 线路面板 ([a13f736](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a13f7361445eb300efe18a94d63c425af6bf7f00))
* feat(help): 插件配置帮助图分组与芯片 portal 滚动 ([0abc877](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0abc877ca2086979cbff8af30099ef49b556cddc))
* feat(community): 投稿可不选 Bot，支持粘贴截图 ([2362613](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2362613721eb21132c0ac1fd6a394c3a4c00a0e6))
* feat(charts): 数据看板插件筛选与 AI 统计展示优化 ([7331050](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7331050954a614678902824af3d1a7ec4aad9a6d))
* feat(community): 社区投稿面板，并统一 Bot Select 展示 ([c6e2349](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c6e23499c8c780de57f09d02f9e06b1d52f5dece))
* feat(ai): 任务编排支持高低档/全任务切换且全任务优先 ([6d5ab1e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6d5ab1e3bb972ffb28f172a8f66ac386913e608b))
* feat(ai-stats): 统计页增加趋势图与记忆/门控面板 ([dacd4ad](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dacd4ad6e07187bf8fbdfd44c3871bfc64d807d1))

### Changed

* refactor(community): 投稿页迁 shadcn Card，无 Bot 截图用瓦片展示 ([2b4dafa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b4dafa31d8236ba0c97df8eed9e825f3ace0073))

**完整变更**: [`v0.7.5...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.5...HEAD)

## [0.7.5] - 2026-07-24

### Fixed

* fix(console): 看板中文名与布局，页头版本与主题修正 ([c388077](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c388077b9b2ee076e3f06e5fd7101c4b8d6952f0))
* fix(console): 看板中文名与布局，移除流量编排并修正页头版本展示 ([e0c8b66](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e0c8b6659ddba8d70bee6e67c6863b87c5ef7711))
* fix(ui): Git 镜像源弹窗窄屏留 16px 呼吸距 ([5f1983f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5f1983fb2d075d695884e2762433f31456add87d))

**完整变更**: [`v0.7.4...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.4...HEAD)

## [0.7.4] - 2026-07-24

### Fixed

* fix(build): 恢复 Tailwind content glob（注释清洗误删 /**/） ([a0af0fa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a0af0fa9bd1fe294a0fa24254182a5f62680c175))

**完整变更**: [`v0.7.3...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.3...HEAD)

## [0.7.3] - 2026-07-24

### Fixed

* fix(styles): 修复分区注释被提前闭合导致样式失效 ([2a2965e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a2965ea6ab1f7edc66de3228af53d750cdf016b))

**完整变更**: [`v0.7.2...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.2...HEAD)

## [0.7.2] - 2026-07-24

### Changed

* chore(openapi): 同步 Bot 控制台 OpenAPI 类型 ([e51315e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e51315e00053490e6a879b0acbd218249ce7b778))

**完整变更**: [`v0.7.1...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.1...HEAD)

## [0.7.1] - 2026-07-24

### Changed

* docs: 精简 ui-conventions 表述 ([9432229](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9432229b49eeb2d3c2ef9deec4919fb0a6e5dbcb))

**完整变更**: [`v0.7.0...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.7.0...HEAD)

## [0.7.0] - 2026-07-24

### Added

* feat(console): 壳层页面、配置控件与 OpenAPI 类型 ([5e971b1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5e971b1290d184e0a2feb3a7cbd330fb4c6d50a3))
* feat(protocol): Runtime 页与画画网关控件 ([d31da9e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d31da9e10105a48eb044c6a077db7ce81603ed26))
* feat(ai): 观测/记忆/人格页与配置分段 ([ece61aa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ece61aa8a7dfd4fbbb40a3ea6fd8786277bc5228))
* feat(ai-config): 对话开关增加酒后 TTS 项 ([ce25936](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce2593698842660efc787fcb728e0f36e6809f92))
* feat(react): AI 配置区对齐 ChromeTools 与 shadcn 字段 ([0b23053](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0b230531f5c046901a2486204578d1ce4af5e849))
* feat(react): 控制台主页面迁 PageMasthead 与 Card ([b5d4971](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b5d4971f91705ad9eea91477cb57e83c811442fc))
* feat(react): 统一页头工具条并加强控件描边 ([05b6eaf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/05b6eafd25d7dc54fbe8623da63bde9ab583b3bd))
* feat(react): 控件骨架自有化并解耦 Vue 源码依赖 ([05526b1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/05526b18282e65eb32255615d50037a1faa3ecdb))
* feat(react): 配置表单与分栏增加对比色表面 ([1cea547](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1cea54795692fa0bf9150686d4f7654e2ccfbb4d))
* feat(react): 非 AI 视觉对齐 P2（页面密度与窄屏） ([30d4ed7](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/30d4ed78bf8e8b98e272670858ae4dbd369aa7d7))
* feat(react): 非 AI 视觉对齐 P1（Update/Community/对话框） ([633b717](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/633b717dd3c8dfb8714278d87ba1e580b1b97757))
* feat(react): 非 AI 视觉对齐 P0（Ui* 与配置/侧栏） ([02cee76](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/02cee7629ac609356c84e64927becd84b1964aa5))

### Fixed

* fix(react): 修复深色模式主按钮与搜索图标对比度 ([06e2e9f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/06e2e9f48a1f2cc666ed5165311cffc22505ff22))
* fix(react): 配置字段展示与插件 README 辅助 ([03e269e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/03e269eb847145a49a7b6ef5af035d00b584f6a1))
* fix(react): 协议账号日志面板对话框下去掉多余 glass ([fd8cc87](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fd8cc87f045a664ea9a64d797b5850fb71642c7e))
* fix(react): 协议账号/商店脚/主题按钮与 README 视觉收口 ([ab5f29e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ab5f29eb447a841c6d778da81d07228337adf0fa))
* fix(react): 协议账号弹窗/商店脚栏/README/主题按钮对齐 ([074f3df](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/074f3dfca166e250d2af09b7bcb7bbf62dd17b30))
* fix(react): 对齐日期选择器、系统性能条与弹窗画布 ([5c93c22](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5c93c22ddef2925933ad7458708a146f221b26a7))
* fix(react): 对齐协议端入口与 Runtime 面板 ([f187db8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f187db8734559bf3f8634e622f11cb2c0e6d084a))
* fix(react): 重构日志报错页卡片与操作区 ([abaa8b8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/abaa8b8aca922ab37279653450e914e28d0ab2e0))
* fix(react): 重构数据看板图表布局与图例 ([cf427f5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cf427f5d2139774988ba1744558d23a43455d9a1))
* fix(react): 修复运行日志行重叠 ([e86f47c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e86f47c1838d125ef39abf2eb51601f5c4dadb95))

### Changed

* refactor(react): 壳层导航与 Tailwind 主题桥接 ([0115c2b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0115c2b95f090766d2049b29037ec092ca53c119))
* refactor(react): 弹窗与共享组件对齐 shadcn Dialog/Select ([f0e5c1d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f0e5c1d74fab31a4447b5c6b0d355d16e282ee04))
* refactor(ai): align template indentation and improve readability in AiHistoryPage.vue ([96a1dbe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/96a1dbe07dfd0c430776cbee9093a3acab96c01b))

### Changed

* chore(repo): React 提升为仓库根并更新发版 CI ([f82d789](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f82d789defffad752c90061f4cf8477db108c64c))
* style(react): 同步 hub/token 与页面密度样式 ([1cb4fa2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1cb4fa2983839094581ed65b111c8cf429c2ef0e))
* chore: 忽略本地 agent 与 worktree 目录 ([c425843](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c425843622dd88f262941a40863e3399d890d0cc))

**完整变更**: [`v0.6.51...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.51...HEAD)

## [0.6.51] - 2026-07-22

### Added

* feat(protocol): 增加账号运行时切换设置 ([a682490](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a6824907a3d761ce418b4459148a9ccfac287d8e))

### Fixed

* fix(protocol): 修复控制台接口基址 ([baeebb3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/baeebb351286b81d6c2f2d4157e7c1922ca35bb7))

### Changed

* chore(worktree): 忽略本地工作树 ([865a348](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/865a34811b11c20d02f6c853677d11ccf36eea47))

**完整变更**: [`v0.6.50...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.50...HEAD)

## [0.6.50] - 2026-07-22

### Fixed

* fix(ai-config): 修复响应式分区与模型操作布局 ([08b7be8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/08b7be8d0fbcf1674e63fa415174321141a893da))
* fix(home): 恢复 KPI 右侧入口宽度 ([2a81fae](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a81fae6e164821a2d460d7e018952e375f8642e))
* fix(home): 保持 KPI 右侧入口同行 ([264fcf0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/264fcf09e74919e5cb6c9ec90da8180ee2b05ff0))
* fix(webui): 修复控制台布局与构建版本标识 ([437b088](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/437b088fb282cab2737f489ffb0e3b324f398f5f))

**完整变更**: [`v0.6.49...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.49...HEAD)

## [0.6.49] - 2026-07-22

### Fixed

* fix(webui): 优化 AI 配置窄屏布局 ([647161a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/647161ae689c92e3e3dc11adbd0ca73df6df8952))

**完整变更**: [`v0.6.48...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.48...HEAD)

## [0.6.48] - 2026-07-22

### Added

* feat(ai): 配置页搜索、专家模式切换与模型管理紧凑操作 ([cac5039](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cac50399a724c02e4ec107048ecd0d369bd2ec2d))
* feat(ai): AI 首页卡片顺序与显隐偏好 ([02ce58f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/02ce58f11811073a82728e5bd706613f6d1ed284))
* feat(ai): 拆分历史会话工作区并按 workspace 同步路由 ([7fe6466](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/7fe64669d483336c2cb712fef504c89d5e058803))
* feat(ai): 侧栏按 AI 可达性收成 essentials 导航 ([2053028](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/20530282dd1471130453b5abe3d7aadd1cf61d03))
* feat(protocol): 协议账号日志按二维码行分段渲染 ([c7b9e51](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c7b9e5105cd40b5761e0eaea5f08aec8d4fe1704))
* feat(protocol): SnowLuma Runtime 管理与创建流 ([d3ee813](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d3ee8130346ae7956a6365d7be3728b71e46fbb8))

### Fixed

* fix(ai): AI 体检向导接入 PagePinned 钉顶布局 ([bc3b7e6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bc3b7e62c6ad208e24c78f65da36dc29a8764ffc))
* fix(ui): 插件商店非本地分区隐藏空工具条 actions ([956d99d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/956d99d25f395efccf9b9b5ec3d27ed8688ab4a4))
* fix(ui): 运行日志搜索筛选同行并移除刷新按钮 ([4598890](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/459889061e1a22715fbdda468556ac12076f090a))
* fix(ui): 实例与协议面板标题栏统计位与搜索全宽 ([ef44ece](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ef44ecea33dadb0e15aa3d24f59bdd3d0480a495))
* fix(ui): Hub 工具条窄屏保持单行并截断来源 select ([c12ab38](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c12ab38bddf5bc4dc3652650cbb94d96583ffd99))
* fix(ui): Safari 日期控件与统计筛选窄屏布局 ([50a26ce](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/50a26cea8d78d598efaee3ac74572fc95971e28c))

### Changed

* style(ui): 侧栏滚动条默认隐藏、悬停显现 ([89d6e29](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/89d6e293ba6715e1f58f7353c7bf950cbb02a6ca))

**完整变更**: [`v0.6.47...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.47...HEAD)

## [0.6.47] - 2026-07-21

### Fixed

* fix(ui): 高流量页与 AiHistory 双栏窄屏收口 ([fa4aa26](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fa4aa26e2a9853f67881cbbb67729d172bfa0afc))

### Changed

* refactor(ui): 外迁 AiHistory 页面共享样式到 ai-history.css ([9ab8baa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9ab8baa5b3667f352df930eef6b03de1faac55f2))
* refactor(ui): 拆分 AiHistory 判定轨迹与孤立行为块 ([882516a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/882516acb6bbb035022514699623d9392ad2195a))

**完整变更**: [`v0.6.46...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.46...HEAD)

## [0.6.46] - 2026-07-21

### Added

* feat(ui): AiHistory 会话区 PageFill 与列表密度收口 ([ba719fa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ba719fac53d01a9f299f1492f83d0842a905b741))

### Fixed

* fix(ui): AiHistory 抽离组件后恢复共享样式 ([2c420f8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2c420f857b5a70116cb4d77429556c0ce7da8593))

### Changed

* refactor(ui): 拆分 AiHistory 回合维护体与牛格观测面板 ([2a78eb3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a78eb3a84a5244fdc6f229a6ba412a07bfe90a2))
* refactor(ui): 拆分 AiHistory 规则编辑与重放弹窗 ([80e8686](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/80e86868b25ed18576b484b85f8241f7d59313ef))
* refactor(ui): 拆分 AiHistory 维护区业务面板 ([8c8f265](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8c8f2654d5840b71b4ee9fa75a623670434c74ad))
* refactor(ui): 拆分 AiHistory 塑形与高级调试块 ([1369de4](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1369de4caef964559f53624e7766208cf7797a46))
* refactor(ui): 拆分 AiHistory 回合线程与行为标注控件 ([4ae6c93](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4ae6c93645bed3cc3b5c26a224ac3a8ebb40cde8))
* refactor(ui): 拆分 AiHistory 维护/规则/记忆工作区壳 ([1c91ced](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1c91cedd729769f2355e269a219ab8367d3e4681))
* refactor(ui): 拆分 AiHistory 工作区 chrome 与会话双栏壳 ([476f36e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/476f36e03c451dae5d1d22d0cf51e282ddbec03c))

**完整变更**: [`v0.6.45...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.45...HEAD)

## [0.6.45] - 2026-07-21

### Added

* feat(ui): 首页窄屏页头与 AI/插件配置轻量抛光 ([9e9f985](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9e9f98541f5555390d8f67e47f33bd29036b68b2))
* feat(ui): 运行日志页接入 PageChrome 与钉顶工具条 ([f67f306](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f67f306d7af67f6292e76bfc8a8fe4dd62af9a91))
* feat(ui): 残留 .btn 接入 UiButton 并补齐窄屏选择器 ([8e3f4d5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8e3f4d5c5fb4e8820ef36b5de8a4b0ffb5d4d7d8))
* feat(ui): 数据看板日期筛选改为扁平工具条 ([d762659](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d762659c7b3222cdd01675bb5a553b779b0f5cff))
* feat(ui): 分页器与配置弹窗接入 UiButton ([0f96511](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0f96511564ef592e7a2065864c5fc7fd940dbb00))
* feat(ui): Setup/AI 向导与协议子页 PageChrome ([2b9f643](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b9f6432d3b88efa34030fe5e7b154afdeef1a4b))
* feat(ui): 社区页 KPI 改为扁平 MetricTile ([0d18a7c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/0d18a7c03a3488a98644e52b6581e6c92fcf5357))
* feat(ui): 数据看板与社区页 PageChrome 对齐 ([cfa0e7e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/cfa0e7ecda39fb4e02510bc4aa79d084560f7885))
* feat(ui): AI 观测/历史外层 chrome 扁平化 ([0879662](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/08796627d2d9a64502bb79682a9dc5d061b3f8ca))
* feat(ui): 收藏星与协议返回链对齐 UiButton ([e2f0a8e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/e2f0a8e9fdfc9900dfaa9b180b596d9c67d1a815))
* feat(ui): 数据库/备份页 PageChrome 与扁平 KPI ([033a42c](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/033a42c8d3d604e25a14fa49735996ab8582c9c0))
* feat(ui): 实例/协议/好友群 PageChrome 对齐 ([6c946f1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6c946f18ad917c2e3e74e27bae21c9d3a69eaae1))
* feat(ui): 首页 KPI MetricTile 去嵌套噪音 ([4b0bdea](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4b0bdea0e04f126c575fe6b1f8cc342abc3f4111))
* feat(ui): 插件商店搜索与空态去嵌套 ([b0380ca](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b0380cac88439934063b4b8e696ffa4bfbf272cd))
* feat(ui): 布局 gutter token 与 PageFill/PagePinned ([dce3eda](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/dce3edaf87b901aff1c0eb44b9e112cfd9d56e8d))
* feat(ui): PageChrome 与表面契约，Prefs/Update/Plugins 去嵌套 ([273ce11](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/273ce11a5f3657b0e9c8b900e89dbcd8ea1a94a0))
* feat(ui): 更新页与 AI 统计/历史布局清爽化 ([411cdbc](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/411cdbce140d0198b523ad89cf650874e2d50da0))

### Fixed

* fix(ui): 配置项帮助按钮贴齐字段标题 ([487fdce](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/487fdce1748f158376215b1fdb6ae3461566258a))
* fix(ui): 修复数据库页 KPI 条被异常撑高 ([070c8a8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/070c8a85c9e31e225be30de8cbbbf64412135239))

### Changed

* chore(openapi): 同步 Bot LLM Provider 模型发现接口类型 ([9808a0a](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9808a0a06d9916d41d085e3761edb94b6344f9f4))

**完整变更**: [`v0.6.44...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.44...HEAD)

## [0.6.44] - 2026-07-21

### Added

* feat(ui): 协议与商店等残留控件接入 Ui* ([c8d4e5b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/c8d4e5b591db8080e34a99f130ac7a96f51e0007))
* feat(ui): 圆角滑块并联动控件半径 ([4c47b87](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/4c47b871eb41e872d4b4cb8077e34ea24bfc87a7))
* feat(ui): 全局按钮去胶囊化 ([ad5d698](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ad5d6983186706ffa43cf17473f9d59b2a99f353))
* feat(ui): 按钮去胶囊化并清爽 Git 镜像源弹窗 ([85dcdbe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/85dcdbe6a8191f3835014e8b132a496a42e5bbb5))
* feat(ui): AI History/Statistics 筛选接入 Ui* ([18de9f9](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/18de9f9106b3eb7845a2f513b7474cea014c82cd))
* feat(ui): 侧栏字重收口并扩展 Ui* 接入 ([a0611d6](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a0611d66f83f498e207b6cdc9782bb20be55b4d0))
* feat(ui): 列表筛选与 Hub 搜索接入 Ui* ([39321c3](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/39321c3d870d3b1fe37d04159346f1eb02a10ff5))
* feat(ui): 扩展 Ui* 原语并接入配置表单 ([a419149](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a419149f84ce69c431f804f7db139826ec29628e))
* feat(ui): 配置表单与表面系统清爽化 ([8af57ca](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/8af57cae565898bdacbade80b2d24db52de8884b))

### Fixed

* fix(charts): 移除总看板 AI 专项跳转块 ([9853639](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/9853639877f7c133546232be81382d1a2501205d))
* fix(ui): 协议账号操作栏搜索与按钮对齐 ([6a5e229](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6a5e229a7a632e0d369f06329b2d4a3c6ba01f0e))
* fix(ui): 合并配置字段帮助按钮样式规则 ([2051fe0](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2051fe0c62a0374608fe6a3ccb8de5fdacedbf0e))
* fix(ui): 配置网格长标签截断防叠字 ([bc7fffa](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bc7fffa585ce1d959e65e31efba49c6dc02764c1))
* fix(ai-config): 刷新模型不经 AI，并解除须先选模型的死锁 ([5358ec5](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5358ec5c6b4f398744278e95d392284f1851d262))
* fix(webui): 首页与日志体验收口，更新说明支持表格与复制 ([bb08940](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/bb08940d97622c1e81511ce78f15c96aa80a780e))

**完整变更**: [`v0.6.43...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.43...HEAD)

## [0.6.43] - 2026-07-21

### Fixed

* fix(webui): 集中嵌入式刷新与窄屏标题栏样式 ([f4a4dfe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f4a4dfee91c35fd3668a3142e0a34a296d33dd62))
* fix(webui): AI 历史「去验证」切换会话工作区并监听 query ([eef1a41](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/eef1a41c4ee1143a16cfa23cff85b357d8f5e2cf))
* fix(webui): 图表与 AI 统计日期工具栏去掉月份仅保留起止 ([212211e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/212211e5de357c952eda15d43f4a2aa9a2734aeb))
* fix(webui): AI 配置窄屏标题栏与嵌入面板扁平化 ([2b7dc34](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b7dc3497121bf5d9f11644a4245dafb0fa5ab25))

### Changed

* refactor(webui): 抽出 PanelHdCollapseCaret 并迁移面板展开收起 ([f237e76](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/f237e76a3a14252fe51094b8f014b21d1471bc63))

### Changed

* style(webui): 好友申请 container query、prefs 单行与其它窄屏样式 ([df9c47b](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/df9c47bee4bd6874f1ba6d6d5475babb3186e977))
* style(webui): RefreshIconButton 默认 embedded 并统一标题旁刷新样式 ([22cd181](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/22cd181665effd593a9490fb45da5e208b149c93))
* chore: 预提交同步控制台 OpenAPI 类型 ([2a77c70](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2a77c70508255a8578396335486371961e026b73))

**完整变更**: [`v0.6.42...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.42...HEAD)

## [0.6.42] - 2026-07-20

### Added

* feat(webui): 官方商店插件镜像可单独切换 ([6b3df2d](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/6b3df2db7639b5b7371a0ae0570ed0afc9e77642))
* feat(ai-config): 能力包媒体模型管理、LLM/媒体 IA 与控制台 UI 修复 ([79b6ccf](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/79b6ccf481b8b60d0f4cb5008afde0bd16dbdb10))

### Fixed

* fix(webui): 窄屏按钮布局、规则弹窗与画画运行态展示 ([48b4b41](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/48b4b419e79ef6d17a10d97d528ca44eaf9570d9))
* fix(ai-config): 按 review 修正镜像 scope 应用与下载轮询 ([61a6ff8](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/61a6ff883603814dd99796c737714563dcce61fe))

### Changed

* chore(openapi): 同步 Bot main 控制台 OpenAPI 类型 ([b05e856](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/b05e8564b7bb216c6c9d21474f38b185d186d87d))
* chore(openapi): 生成类型与 Bot main openspec 对齐 ([fba47c1](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/fba47c1b42b52679aea623ab5df681f76999cf30))
* chore(openapi): 同步控制台 OpenAPI 生成类型 ([acfe24f](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/acfe24f891b1e3a4af1742985d003ecfa158eeb3))

**完整变更**: [`v0.6.41...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.41...HEAD)

## [0.6.41] - 2026-07-20

### Added

* feat(ai-config): Docker 连接态与 LLM 聊天文案 ([1fdfe07](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/1fdfe070ffb997b88b82e04eb651e02aa70e9586))

### Changed

* docs(draw): 画画页强调直连网关，弱化 AI Runtime ([2b82dbb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/2b82dbb3c899178e180f63f0c9cd6ad9fc6fd59c))

**完整变更**: [`v0.6.40...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.40...HEAD)

## [0.6.40] - 2026-07-20

### Added

* feat(ai-config): AI Runtime 托管状态与启停控件 ([5b380f2](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/5b380f2b928db5ab83a4b1e8b27cbe6e5c231e48))

### Changed

* docs(ai-config): 闲聊改为内核 Provider，弱化必须装 AI Runtime ([598e523](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/598e5239177fff83beb3bdbe69112c665661f854))

**完整变更**: [`v0.6.39...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.39...HEAD)

## [0.6.39] - 2026-07-20

### Added

* feat(webui): 更新页与插件商店接入 Git 镜像源 ([ccb4f3e](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ccb4f3ecfcf5df7c81d8a230e71c294b25ad7cb1))

### Fixed

* fix(ai): 默认 healthPaths 与 AI /health 对齐 ([d8d9781](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/d8d9781c866318c3da1a9ae4f7f7c5a453eef4f9))

### Changed

* chore(openapi): 同步 Bot main 控制台类型 ([ce1abfe](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/ce1abfef2c3da7a0e672a9d5de9c776d0a9a9622))
* chore(ci): Keep a Changelog 并去掉发版类型脚注 ([a950bbb](https://github.com/PallasBot/Pallas-Bot-WebUI/commit/a950bbb7a8587aa3899368a3236c34a84b4cb744))

**完整变更**: [`v0.6.38...HEAD`](https://github.com/PallasBot/Pallas-Bot-WebUI/compare/v0.6.38...HEAD)
