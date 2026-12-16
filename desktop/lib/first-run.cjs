"use strict";

const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { DEFAULT_CONSOLE_URL } = require("./config.cjs");

const PORTS = { postgresql: 5432, mongodb: 27017 };
const INSTALL_MARKER = "desktop-installed";
const STAGES = {
  connection: "正在检查本机是否已有运行中的后端",
  backend: "正在下载并解压 Pallas-Bot",
  uv: "正在准备 uv",
  dependencies: "正在安装 Python 和运行依赖",
  configure: "正在保存本地配置",
};

// Only known stage labels and actionable messages go to the renderer.
function setupStatus(phase, stage, reuseConfig, failureCode) {
  const status = { phase, step: stage, stage: STAGES[stage], reuseConfig };
  if (phase === "error") {
    status.error = {
      connection: "无法完成连接检查。可以重新检查，或打开日志查看详情。",
      backend: "未能准备 Pallas-Bot。请检查网络和后端目录权限，再重试。",
      uv: "未能准备运行工具 uv。请检查网络和本地文件权限，再重试。",
      dependencies: "未能安装 Python 或运行依赖。请检查网络，再打开日志查看失败原因。",
      configure: "未能保存本地配置。请检查文件权限和可用空间，再重试。",
    }[stage];
    if (failureCode === "BACKEND_DIR_OCCUPIED") {
      status.error = "默认后端目录已有其他文件，未覆盖。请先备份并移走这些文件，或选择已有的后端安装目录。";
    }
    if (failureCode === "SQLITE_UNSUPPORTED") {
      status.error = "此版本不支持 SQLite。可改用已有的 PostgreSQL / MongoDB，或换用支持 SQLite 的 Bot 版本。";
    }
  }
  return status;
}

function installedWindows({ platform, packaged, env, resourcesPath, exists = fs.existsSync }) {
  return platform === "win32" && packaged && !env.PORTABLE_EXECUTABLE_FILE &&
    !env.PORTABLE_EXECUTABLE_DIR && Boolean(resourcesPath) &&
    exists(path.join(resourcesPath, INSTALL_MARKER));
}

function canOfferSetup({ installed, config, connected, detected }) {
  return Boolean(installed && !connected && !detected && config?.consoleUrl === DEFAULT_CONSOLE_URL &&
    config.autoStartBackend && !config.backendCwd && !config.backendCommand && !config.localBackendOverride);
}

function trustedSetupSender(event, webContents, loadingUrl) {
  const frame = event.senderFrame;
  return Boolean(webContents && event.sender === webContents && frame &&
    frame === webContents.mainFrame && frame.url === loadingUrl);
}

function validateSetupChoice(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("请选择数据库类型。");
  const { backend } = input;
  if (backend === "sqlite") return { backend };
  if (backend !== "postgresql" && backend !== "mongodb") throw new Error("不支持该数据库类型。");
  function field(key, label, max, trim = true) {
    const value = input[key] ?? "";
    if (typeof value !== "string" || value.length > max || /[\x00-\x1F\x7F]/.test(value) ||
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)) {
      throw new Error(`${label}格式无效。`);
    }
    return trim ? value.trim() : value;
  }
  const host = field("host", "主机地址", 253);
  const ipHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (!net.isIP(ipHost) && !/^[a-z0-9](?:[a-z0-9_-]{0,62})(?:\.[a-z0-9](?:[a-z0-9_-]{0,62}))*\.?$/i.test(host)) {
    throw new Error("请填写主机名或 IP 地址，不要带协议或端口。");
  }
  const suppliedPort = input.port ?? "";
  const portText = typeof suppliedPort === "number" ? String(suppliedPort) : field("port", "端口", 5);
  const port = portText === "" ? PORTS[backend] : Number(portText);
  if ((portText && !/^[0-9]{1,5}$/.test(portText)) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("端口必须在 1–65535 之间。");
  }
  const name = field("name", "数据库名", 128);
  const user = field("user", "用户名", 256);
  const password = field("password", "密码", 1024, false);
  if (!name) throw new Error("请填写数据库名。");
  if (backend === "postgresql" && !user) throw new Error("请填写 PostgreSQL 用户名。");
  if (backend === "mongodb" && password && !user) throw new Error("填写 MongoDB 密码时也需要用户名。");
  return { backend, host: ipHost, port, name, user, password };
}

function scrubSetupLog(message, choice) {
  const password = choice.password;
  if (!password) return String(message);
  const variants = [...new Set([password, encodeURIComponent(password), JSON.stringify(password).slice(1, -1)])]
    .sort((a, b) => b.length - a.length);
  return variants.reduce((result, value) => result.split(value).join("[已隐藏]"), String(message));
}

module.exports = { STAGES, canOfferSetup, installedWindows, scrubSetupLog, setupStatus, trustedSetupSender, validateSetupChoice };
