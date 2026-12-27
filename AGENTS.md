# AGENTS.md

本文件用于指导人类贡献者与自动化 Agent 在 **Pallas-Bot-WebUI** 仓库内一致地工作。

## 项目概览

- **项目名**：Pallas-Bot-WebUI
- **技术栈**：React 19、TypeScript、Vite、react-router-dom、TanStack Query、shadcn/ui（Radix + Tailwind）
- **主要代码目录**：`src/`（页面 `src/pages/`、样式 `src/styles/`）
- **与主仓关系**：构建产物由 [Pallas-Bot](https://github.com/PallasBot/Pallas-Bot) 的 `pb_webui` 插件挂载，基址 **`/pallas/`**；默认静态目录 `data/pb_webui/public-react/`
- **历史 Vue**：分支 `archive/vue`，勿再往 `main` 合入 Vue 栈

## 本地开发

```bash
npm install
npm run dev    # 默认 5173，/pallas/api 代理到后端
npm run build  # tsc -b + vite build
```

后端端口非 8088 时：`VITE_PROXY_TARGET=http://127.0.0.1:<port> npm run dev`

控制台 OpenAPI 类型（同级需有 [Pallas-Bot](https://github.com/PallasBot/Pallas-Bot)）：

```bash
npm run sync:console-openapi-types   # 从 ../Pallas-Bot/openspec 生成
# 或安装 pre-commit 后：pre-commit install
```

路径可用 `PALLAS_BOT_ROOT`。Bot 侧改 API 后优先在主仓跑 `uv run python tools/sync_console_openapi.py`。

## Agent 工作约定

### 修改范围

- **优先修改 `src/`**，避免无意义的全仓格式化或无关文件改动。
- **最小必要改动**：只改完成任务所需的页面、组件与样式。
- **不提交密钥**：`.env`、token、私钥等勿入库。

### 代码风格

- 修改 WebUI 外观、布局或交互时先读 [Pallas UI Skill](.agents/skills/pallas-ui/SKILL.md) 与 [控件与页面约定](docs/ui-conventions.md)，按「新页面验收」逐项核对。

- 与周边 React/TS 文件保持一致：命名、导入顺序、组件结构。
- 样式优先复用 `src/styles/console/` 与既有 utility class；页面特有样式放对应 css 或带页面根类名前缀。
- 新增控件优先 shadcn（`src/components/ui/`）；注释保持精简。
- 新增函数非必要不要以下划线 `_` 开头。
- 录入已知结构值时，优先使用带预设选项的 `Combobox`，而非自由文本 `Input`；后端允许扩展值时保留自定义输入，并提供规范值搜索与说明。
- 结构化策略配置应提供符合用途的表单；原始配置仅放在原始 TOML 模式。
- **面向用户的用语**：插件 / 群触发称「命令」（勿写「口令」）；控制台登录称「密钥」；社区统计 / 共享语料访问凭证可保留「口令」。与主仓 `AGENTS.md` 一致。

### 界面文案

- **精简优先**：副标题、卡片说明、提示与空状态只保留理解所需的信息，不重复标题或复述用户一眼可见的操作。
- 删除「查看…」「可…」「请…」等冗余铺垫和明显流程；能写成短语就不写完整句，同类说明保持统一。
- **必要信息不能省**：默认值、限制、危险后果、权限、安全警告、迁移与兼容条件、关键配置关系仍须准确说明。
- **辅助信息必须分层**：状态靠近对象采用语义徽章；来源、时间、耗时、分支、ID 等事实复用共享元信息行；可选说明放对应问号或折叠；错误、真实影响和危险操作后果保留近场提示与确认框。不得机械删减或将所有小字改成彩色标签。详见 Pallas UI Skill「辅助信息分层」。
- 界面文案不使用中文句号（包括标题说明、卡片说明、表单提示、空状态、错误提示与确认框）；多句改用分号或换行，不用 `。` 收尾。示例：`浏览表情的识别结果，查看自动标注进度。标注全局共用。` → `识别结果与标注进度，标注全局共用`；`先看图片，再看牛牛怎么理解。原图未缓存的记录只显示标签。` → `未缓存原图的记录仅显示标签`

### 窄屏体验（必做）

控制台大量在移动端或窄窗口使用。**新增或改动面板标题栏、表格、批量操作、侧栏按钮时，必须考虑窄屏布局**，不可只做桌面宽屏。

**自检断点**：`@media (max-width: 560px)`（见 `src/styles/console/app.css` 等）。提交前用 DevTools 响应式模式或真机预览 **≤560px** 宽度。

**常见要点**：

| 场景 | 做法 |
| --- | --- |
| 面板标题 +「添加到侧栏」 | 宽屏标题与操作同排；窄屏标题与 `+` 同一行，批量/危险按钮次行，避免 `+` 单独浮在删除上方。 |
| 实例/协议类双行标题 | 沿用既有 `inst-db-panel__*` / PageChrome 布局约定。 |
| 表格 | 列多或含长路径时窄屏优先卡片列表，避免表头与可见列错位。 |

### 提交与 PR

- 推荐提交说明：`feat(scope): 中文说明` / `fix(scope): …`
- **自动化 Agent 创建 git commit 前**：先给出提交信息草案，**得到确认后再提交**。
- 不要擅自 `git push` 或做破坏性 Git 操作，除非维护者明确要求。
- 需要 **minor/major** 发版时，给 PR 打上 `bump:minor` / `bump:major` 标签（默认 patch）。

### 发版与 CHANGELOG（必读）

合入 `main` 的 Release 会跑 `prepend_changelog_section.sh`，**只认** `## [Unreleased]`：

1. 在 `dev` 的 `CHANGELOG.md` 里、`<!-- entries -->` 下写 **`## [Unreleased]`**，注明 `release-manifest.json` 要求的最低 Bot 提交（短 SHA、完整提交标题、完整 SHA 链接）及首个包含该提交的正式版（如有）。另写 `release-notes/vX.Y.Z.md`，文件名须与实际发版版本一致。发布后核对 GitHub Release 顶部兼容提示。
2. `chore(release): vX.Y.Z` 作 **`dev` tip** 时：把 Unreleased 升成正式段 **或** 仍保留 Unreleased 交给 Release 升版；**不要**在 tip 里手写已存在版本号的第二段 `## [X.Y.Z]`。
3. **不要手改** `package.json` / `package-lock.json` 的 version（合入 `main` 后由 Release 递增并打 `v*` tag）。
4. 若 tip 已是 `## [0.8.x]` 且无 Unreleased，Release 会再插一整段同版本 commit 列表 → **重复两段**；务必先 Unreleased。

跨仓顺序与 Bot 发版见工作区 `pallas-release` 规则。
