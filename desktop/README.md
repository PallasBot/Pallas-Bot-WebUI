# Pallas-Bot Desktop（Electron 桌面壳）

可选的跨平台桌面外壳，复用现有 Pallas-Bot 后端与 WebUI，不改变 `uv run pallas`、Docker、systemd 等命令行运行方式。壳本身可以连接外部已启动的后端，也可以按配置启动并托管一个后端子进程。

## 快速开始

```bash
cd desktop
npm install
npm start -- --url=http://127.0.0.1:7969/pallas/
```

默认地址跟随 WebUI 文档为 `http://127.0.0.1:8088/pallas/`。也可以用环境变量 `PALLAS_CONSOLE_URL` 指定。

## 托管后端

壳只管理自己启动的子进程；如果启动时已有后端健康响应，会直接复用，不会重复启动或停止外部实例。建议把 `pallas daemon` 作为托管命令（它自己负责异常拉起）：

```bash
npm start -- \
  --url=http://127.0.0.1:7969/pallas/ \
  --backend-command=uv \
  --backend-args="run pallas daemon" \
  --backend-cwd=/path/to/Pallas-Bot
```

### 自动发现本地安装目录

后端不可达且未显式配置启动命令时，壳会依次检查：

1. `settings.json` 中保存的 `backendCwd`（包括加载页/托盘「选择后端安装目录…」保存的目录）
2. 环境变量 `PALLAS_BOT_HOME` / `PALLAS_BACKEND_CWD`
3. 安装器 manifest：`PALLAS_INSTALL_MANIFEST`、Windows `%LOCALAPPDATA%\PallasBot\install.json` 等、Linux/macOS `~/.config/pallas-bot/install.json`
4. Windows 注册表 `HKCU/HKLM\Software\PallasBot` 的 `InstallDir` 值
5. 常见默认目录（如 `%LOCALAPPDATA%\Programs\Pallas-Bot`、`~/Pallas-Bot`、`/opt/Pallas-Bot`）

目录需要包含 `pyproject.toml`（或 `bot.py`）和 `pallas/` 目录。未在 manifest 中指定启动命令时，默认使用 `uv run pallas daemon`。

安装器可写入如下 manifest：

```json
{
  "installDir": "C:\\Users\\me\\AppData\\Local\\Programs\\Pallas-Bot",
  "command": "uv",
  "args": ["run", "pallas", "daemon"]
}
```

也可以在 Electron `userData/settings.json` 中配置：

```json
{
  "consoleUrl": "http://127.0.0.1:7969/pallas/",
  "backendCommand": "uv",
  "backendArgs": ["run", "pallas", "daemon"],
  "backendCwd": "/path/to/Pallas-Bot",
  "autoStartBackend": true,
  "closeToTray": true,
  "autoLaunch": false
}
```

加载页与托盘菜单都提供「选择后端安装目录…」，选择后会校验目录并写入 `settings.json`。

支持的参数 / 环境变量：

| 参数 | 环境变量 | 说明 |
| --- | --- | --- |
| `--url` | `PALLAS_CONSOLE_URL` | 控制台地址（通常以 `/pallas/` 结尾） |
| `--backend-command` | `PALLAS_BACKEND_COMMAND` | 可选的托管后端命令 |
| `--backend-args` | `PALLAS_BACKEND_ARGS` | 命令参数，空格分隔或 JSON 数组 |
| `--backend-cwd` | `PALLAS_BACKEND_CWD` | 命令工作目录 |
| `--auto-start-backend` | `PALLAS_AUTO_START_BACKEND` | 后端不可达时自动启动托管命令 |
| `--close-to-tray` | `PALLAS_CLOSE_TO_TRAY` | 关闭窗口时最小化到托盘 |
| `--no-tray` | `PALLAS_DESKTOP_NO_TRAY=1` | 禁用托盘（调试 / 无托盘环境） |
| `--smoke-test` | `PALLAS_DESKTOP_SMOKE_TEST=1` | 启动后加载控制台并自动退出 |
| `--devtools` | `PALLAS_DESKTOP_DEVTOOLS=1` | 打开开发者工具 |

## 打包

```bash
npm run dist:win
npm run dist:mac
npm run dist:linux
```

产物输出到 `desktop/release/`。Windows 同时产出 NSIS 安装器和便携版 exe，macOS 使用 DMG，Linux 提供 AppImage 与 deb。正式分发前需要按平台配置签名/公证，并确认 `autoLaunch` 只在 Windows/macOS 调用系统登录项 API。

## Windows 安装器（一键准备后端）

Windows NSIS 安装器在复制桌面壳后，会调用 `installer/bootstrap.ps1`（通过 Electron 的 Node 模式运行 `installer/bootstrap.cjs`）自动准备后端。安装过程中新增「数据库」选择页：

- **使用本机 SQLite（单机推荐，默认）**：Bot 使用本地数据文件，不下载或安装数据库服务，无需填写连接信息。
- **连接已有 PostgreSQL**：填写可连接实例的主机、端口（默认 `5432`）、用户名、密码和数据库名，生成 `[bootstrap.postgres]` 配置。
- **连接已有 MongoDB（兼容旧版数据）**：填写已有实例的连接信息（默认端口 `27017`），生成 `[bootstrap.mongo]` 配置。

安装器不会安装 PostgreSQL 或 MongoDB 服务；这两个选项只写入连接配置。已有 `config/pallas.toml` 时跳过该页并保留原配置。

准备步骤：

1. 从 GitHub 下载最新 `PallasBot/Pallas-Bot` Release 的 `pallas-bot-*.tar.gz` 部署包，解压到 `%LOCALAPPDATA%\PallasBot\backend`。
2. 下载 uv 到 `%LOCALAPPDATA%\PallasBot\tools\uv`，执行 `uv sync --extra perf`（由 uv 准备 Python 3.12 与项目依赖）。
3. 首次安装时按所选数据库生成 `backend/config/pallas.toml`：监听 `127.0.0.1:8088`、空 `superusers`；不会覆盖已有配置或 `data/`。选择 SQLite 时需要所用 Pallas-Bot Release 已包含单机 SQLite 后端。
4. 写入安装清单 `%LOCALAPPDATA%\PallasBot\install.json`（`installDir`/`command`/`args`），并合并写入 Electron `settings.json`（`%APPDATA%\pallas-bot-desktop\settings.json`），壳启动后据此自动拉起 `uv run pallas daemon`。
5. 安装器会保留已有后端目录、配置与数据，重复运行只补齐缺失的 uv 或环境；卸载不会删除 `%LOCALAPPDATA%\PallasBot`。

安装阶段需要联网访问 GitHub 与 PyPI；失败详情写入 `%APPDATA%\pallas-bot-desktop\logs\install.log`，修复网络后重新运行安装器即可。可用环境变量 `PALLAS_BOT_VERSION`、`PALLAS_BOT_SHA256`、`PALLAS_UV_VERSION` 固定版本或校验值，`UV_DEFAULT_INDEX` 指定 Python 包索引；脚本化调用也可用 `PALLAS_DB_BACKEND`、`PALLAS_DB_HOST`、`PALLAS_DB_PORT`、`PALLAS_DB_USER`、`PALLAS_DB_PASSWORD`、`PALLAS_DB_NAME` 指定数据库。协议端接入仍需单独准备。便携版 exe 不会执行安装阶段引导；macOS/Linux 打包产物也暂未内置，可在壳内手动选择已有后端目录。
