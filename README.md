<div align="center">

<img src="public/assets/brand-avatar.png" width="88" alt="Pallas-Bot">

# Pallas-Bot-WebUI

**帕拉斯（牛牛）的网页控制台**

在浏览器中管理 Bot 账号、插件、配置、数据与 AI 工作区。

[使用文档](https://PallasBot.github.io/Pallas-Bot-Docs/guide/web-console) ·
[Bot 本体](https://github.com/PallasBot/Pallas-Bot) ·
[下载发布版本](https://github.com/PallasBot/Pallas-Bot-WebUI/releases)

</div>

本仓库是 Pallas-Bot 的独立前端项目，由主仓的 `pb_webui` 插件提供静态托管与后端 API，不需要单独部署前端服务。

## 功能一览

| 模块 | 能做什么 |
| --- | --- |
| 运行与观测 | 仪表盘、消息与插件统计、群活跃趋势、实时日志与报错 |
| 接入与社交 | 管理 Bot 实例、协议连接、好友与群聊 |
| 插件与配置 | 插件商店、安装与更新、按实例启停、插件配置与命令权限 |
| 数据管理 | 数据库浏览、群与好友配置、文件管理、备份与恢复、统计与语料 |
| AI 工作区 | 模型和提供方、任务编排、人格与对话策略、工具、知识库、调用限额；表达学习、群黑话、记忆、表情标注、会话与用量统计 |
| 运维设置 | 媒体服务、更新与镜像源、控制台安全与外观偏好 |

支持深浅色、强调色、纯色或毛玻璃面板以及窄屏布局。实际可用的功能取决于 Bot 版本、已安装插件与外部服务。

## 界面预览

以下截图取自当前开发分支的真实前端，使用黑白纯色主题和模拟数据；不含真实账号、群号、密钥或聊天记录。

**仪表盘**

![仪表盘：Bot 在线状态、消息统计和运行信息](docs/assets/console-dashboard.png)

| 数据看板 | 插件商店 |
| :---: | :---: |
| ![数据看板](docs/assets/console-charts.png) | ![插件商店](docs/assets/console-plugin-store.png) |

**AI 工作区 · 模型与提供方**

![AI 配置：模型与提供方](docs/assets/console-ai-config.png)

<details>
<summary>手机端预览</summary>

<img src="docs/assets/console-mobile.png" width="360" alt="手机端数据看板">

</details>

## 使用控制台

1. 按 [快速开始](https://PallasBot.github.io/Pallas-Bot-Docs/guide/quickstart) 部署并启动 Pallas-Bot。
2. 打开 `http://127.0.0.1:8088/pallas/`；远程访问时替换为 Bot 所在主机地址。端口对应主仓 `config/pallas.toml` 中的 `[bootstrap] port`。
3. 输入 Bot 启动日志中的初始控制台密钥，并按指引设置自己的密钥。
4. 接入协议端、连接 Bot 账号，开始管理插件与各项配置。

WebUI 由 Bot 自动获取和挂载，日常使用者无需安装 Node.js。更新时优先使用控制台的「更新」页面或 Bot 的配套发布版本。

**兼容性：** 当前正式版 WebUI v1.4.0 要求 Bot v4.10.0，或包含提交 [`ef1b4ae4` · feat(console): 补齐复读归档分页上限、更新冲突结构化错误码与三项稳定性修复](https://github.com/PallasBot/Pallas-Bot/commit/ef1b4ae46b242ba5403b7f4086a56d1174b56634) 的版本。`release-manifest.json` 声明最低 Bot 提交，发布说明会列明要求。请先确认后端兼容性，不要仅升级控制台。

如需配置远程访问，请使用强密钥并通过 HTTPS 反向代理，不要将未保护的控制台直接暴露到公网。

## 本地开发

技术栈：**React 19 · TypeScript · Vite · React Router · TanStack Query · shadcn/ui · Tailwind CSS**

建议使用 Node.js 20 LTS 或更新版本。先启动本地 Pallas-Bot（默认 HTTP 端口 8088），再运行：

```bash
git clone https://github.com/PallasBot/Pallas-Bot-WebUI.git
cd Pallas-Bot-WebUI
npm ci
npm run dev
```

打开 `http://localhost:5173/pallas/`。Vite 会代理 `/pallas/api` 至 Bot 后端。端口不同时，可在环境变量中指定代理目标，例如：

```bash
VITE_PROXY_TARGET=http://127.0.0.1:9000 npm run dev
```

PowerShell：

```powershell
$env:VITE_PROXY_TARGET = "http://127.0.0.1:9000"
npm run dev
```

常用命令：

| 命令 | 说明 |
| --- | --- |
| `npm run test:smoke` | 运行 Vitest 测试 |
| `npm run build` | TypeScript 类型检查、Vite 生产构建、写入版本清单 |
| `npm run preview` | 本地预览生产构建 |
| `npm run sync:console-openapi-types` | 从主仓 OpenAPI 更新前端接口类型 |
| `npm run check:console-openapi-types` | 校验生成类型与 API 契约 |

OpenAPI 同步默认寻找同级 Pallas-Bot 仓库，也可通过 `PALLAS_BOT_ROOT` 指定路径。Bot 接口有变更时，先在 Bot 主仓同步 `openspec`，再更新前端类型。见 [WebUI 开发文档](https://PallasBot.github.io/Pallas-Bot-Docs/developer/webui)。

## 构建与部署

```bash
npm run build
```

构建结果位于 `dist/`，由主仓 `pb_webui` 托管：

| 来源 | 放置位置 |
| --- | --- |
| 本仓 `dist/` 或 WebUI Release 的 `dist.zip` 中的内容 | Bot 根目录下的 `data/pb_webui/public-react/` |
| Bot Release 附带、以 `public-react/` 为根的前端包 | Bot 根目录下的 `data/pb_webui/` |

最终应存在 `data/pb_webui/public-react/index.html`。手动更新静态资源后重启 Bot。

应用基址为 `/pallas/`，API 前缀为 `/pallas/api`，健康检查为 `GET /pallas/api/health`。

### 字体

界面优先使用 WebUI 自托管的官方 MiSans VF，代码与日志使用等宽字体。首次进入「更新」页且 Bot 尚未安装时，可阅读并同意[小米许可协议](https://hyperos.mi.com/font/zh/download/)后启动独立后台下载；跳过后仍可在「偏好设置 → 外观 → 界面字体」点击「下载到 Bot」。新版 Bot 从官网按需下载约 15 MB（旧版仍需完整 228 MB 字体包），保留约 20 MB 供所有设备使用，无需重启。字体下载不与控制台更新任务绑定，正常更新不会重复下载已持久化的字体。也支持构建前放置小米官方未修改的可变字体：

- `public/fonts/misans/MiSans-VF.ttf`（或小米原版 `MiSans-VF.woff2`）
- `public/fonts/misans/LICENSE.pdf`（字体包自带的许可文件）

字体文件与许可不提交到源码仓库。构建时提供的字体优先于 Bot 托管版本。两者均不可用时先尝试本机 MiSans，再使用系统后备字体，浏览器不会向第三方字体服务请求字体。

## 项目结构

```text
src/
  api/           HTTP 封装与生成的 OpenAPI 类型
  components/    公共控件和功能组件
  config/        导航与配置元数据
  layout/        控制台壳层与移动端导航
  pages/         常规页面与 AI 工作区
  styles/        全局样式、主题与页面样式
scripts/         构建、版本和接口同步
docs/            控件规范和界面截图
```

贡献前阅读 [AGENTS.md](AGENTS.md) 和 [控件约定](docs/ui-conventions.md)。CI 校验测试、类型、API 契约和构建。

正式版本由 GitHub Actions 发布，产出 `dist.zip`。在 Bot 仓使用 `python3 tools/release.py --webui vX.Y.Z /path/web.md` 预检；确认后加 `--publish <预检确认码>`，由签名标签提供版本号和公告。历史 Vue 实现保留在 [archive/vue](https://github.com/PallasBot/Pallas-Bot-WebUI/tree/archive/vue)。

## 相关项目

- [Pallas-Bot](https://github.com/PallasBot/Pallas-Bot) — Bot 本体、WebUI 后端与静态资源托管
- [Pallas-Bot-Docs](https://github.com/PallasBot/Pallas-Bot-Docs) — 项目文档
- [Pallas-Bot-AI](https://github.com/PallasBot/Pallas-Bot-AI) — 媒体能力后端

## 许可证

[MIT License](LICENSE)。
