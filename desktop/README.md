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

## Windows 安装与首次启动

NSIS 安装器只安装桌面应用。首次打开时，如果默认本机控制台未连接且无可用后端，应用内会显示「设置本地后端」。已有健康控制台直接打开；已配置的本地后端照常复用，不会重复设置。便携版、macOS/Linux 和自定义控制台连接不会弹出设置，也不会下载后端，可选择已有安装目录。

- **本机 SQLite（单机推荐，默认）**：数据保存在本机，不需要安装数据库服务。
- **已有 PostgreSQL**：填写已经运行的实例，默认端口 `5432`。
- **已有 MongoDB**：填写已经运行的实例，默认端口 `27017`。

点击「准备并启动」后，应用才会联网从 GitHub 获取 Pallas-Bot 和 uv，执行 `uv sync --extra perf` 准备 Python 和依赖，随后启动本地后端。SQLite 需要所用的 Pallas-Bot Release 已包含单机 SQLite 支持。应用不会安装 PostgreSQL 或 MongoDB 服务，也不会替用户接入协议端。

后端和运行工具位于 `%LOCALAPPDATA%\PallasBot`。首次准备会生成安装清单及缺失的 `backend/config/pallas.toml`（监听 `127.0.0.1:8088`），不会覆盖已有配置或数据。准备时会显示当前步骤。若失败，按该步骤的提示处理，也可从「打开日志」查看 `install.log`，修复后在应用内重试，无需重装。切换数据库类型会恢复各自未保存的连接字段，不会沿用另一个类型的密码。卸载桌面应用不会删除后端、配置或数据。

可用环境变量 `PALLAS_BOT_VERSION`、`PALLAS_BOT_SHA256`、`PALLAS_UV_VERSION` 固定下载版本或校验值，`UV_DEFAULT_INDEX` 指定 Python 包索引。
