"use strict";

const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { DEFAULT_CONSOLE_URL } = require("./config.cjs");

const PORTS = { postgresql: 5432, mongodb: 27017 };
const INSTALL_MARKER = "desktop-installed";
const STAGES = {
  backend: "正在下载并解压 Pallas-Bot",
  uv: "正在准备 uv",
  dependencies: "正在安装 Python 和运行依赖",
  configure: "正在保存本地配置",
};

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

module.exports = { STAGES, canOfferSetup, installedWindows, scrubSetupLog, trustedSetupSender, validateSetupChoice };
