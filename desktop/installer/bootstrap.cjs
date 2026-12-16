"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const PALLAS_REPO = "PallasBot/Pallas-Bot";
const UV_REPO = "astral-sh/uv";
const DEFAULT_CONSOLE_URL = "http://127.0.0.1:8088/pallas/";
const DEFAULT_BACKEND_ARGS = ["run", "pallas", "daemon"];
const DEFAULT_PORTS = { postgresql: "5432", mongodb: "27017" };
const USER_AGENT = "Pallas-Bot-Installer/0.1";

function resolveLayout({ platform = process.platform, env = process.env, homeDir = os.homedir() } = {}) {
  if (platform === "win32") {
    const appData = env.APPDATA || path.join(homeDir, "AppData", "Roaming");
    const localAppData = env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
    const baseDir = path.join(localAppData, "PallasBot");
    const userDataDir = path.join(appData, "pallas-bot-desktop");
    return {
      baseDir,
      backendDir: path.join(baseDir, "backend"),
      uvDir: path.join(baseDir, "tools", "uv"),
      manifestPath: path.join(baseDir, "install.json"),
      settingsPath: path.join(userDataDir, "settings.json"),
      logFile: path.join(userDataDir, "logs", "install.log"),
    };
  }
  if (platform === "darwin") {
    const supportDir = path.join(homeDir, "Library", "Application Support");
    const baseDir = path.join(supportDir, "PallasBot");
    const userDataDir = path.join(supportDir, "pallas-bot-desktop");
    return {
      baseDir,
      backendDir: path.join(baseDir, "backend"),
      uvDir: path.join(baseDir, "tools", "uv"),
      manifestPath: path.join(homeDir, ".config", "pallas-bot", "install.json"),
      settingsPath: path.join(userDataDir, "settings.json"),
      logFile: path.join(userDataDir, "logs", "install.log"),
    };
  }
  const configHome = env.XDG_CONFIG_HOME || path.join(homeDir, ".config");
  const dataHome = env.XDG_DATA_HOME || path.join(homeDir, ".local", "share");
  const baseDir = path.join(dataHome, "PallasBot");
  const userDataDir = path.join(configHome, "pallas-bot-desktop");
  return {
    baseDir,
    backendDir: path.join(baseDir, "backend"),
    uvDir: path.join(baseDir, "tools", "uv"),
    manifestPath: path.join(configHome, "pallas-bot", "install.json"),
    settingsPath: path.join(userDataDir, "settings.json"),
    logFile: path.join(userDataDir, "logs", "install.log"),
  };
}

function createLogger(filePath) {
  return (message) => {
    const line = `[${new Date().toISOString()}] ${message}`;
    console.log(line);
    if (!filePath) return;
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.appendFileSync(filePath, `${line}\n`, "utf8");
    } catch {
      /* logging failure must not abort installation */
    }
  };
}

function isPallasBotDir(dir) {
  if (!dir) return false;
  try {
    const resolved = path.resolve(String(dir));
    if (!fs.statSync(resolved).isDirectory()) return false;
    const hasProject =
      fs.existsSync(path.join(resolved, "pyproject.toml")) ||
      fs.existsSync(path.join(resolved, "bot.py"));
    const hasPackage =
      fs.existsSync(path.join(resolved, "pallas")) &&
      fs.statSync(path.join(resolved, "pallas")).isDirectory();
    return hasProject && hasPackage;
  } catch {
    return false;
  }
}

function inspectExistingBackend(backendDir) {
  if (!fs.existsSync(backendDir)) return "missing";
  if (!fs.statSync(backendDir).isDirectory()) {
    throw new Error(`后端路径不是目录：${backendDir}`);
  }
  if (isPallasBotDir(backendDir)) return "existing";
  if (fs.readdirSync(backendDir).length === 0) return "empty";
  return "unknown";
}

function findEmptyDirSafe(dir) {
  if (!fs.existsSync(dir)) return;
  if (!fs.statSync(dir).isDirectory()) {
    throw new Error(`目标路径不是目录：${dir}`);
  }
  if (fs.readdirSync(dir).length > 0) {
    throw new Error(`目标目录已有其他内容，拒绝覆盖：${dir}`);
  }
  fs.rmdirSync(dir);
}

function assertSafeUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`无效的下载地址：${url}`);
  }
  const isLoopback = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost" || parsed.hostname === "[::1]";
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
    throw new Error(`拒绝非 HTTPS 下载地址：${url}`);
  }
  return parsed;
}

async function fetchJson(url, { fetchImpl = globalThis.fetch, headers = {} } = {}) {
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/vnd.github+json", ...headers },
    redirect: "follow",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new Error(`请求失败 HTTP ${response.status}：${url}`);
  }
  return response.json();
}

function assetSha256(asset) {
  const match = /^sha256:([0-9a-f]{64})$/i.exec(String(asset?.digest || ""));
  return match ? match[1].toLowerCase() : "";
}

function normalizeTag(version) {
  const text = String(version || "").trim();
  if (!text) return "";
  if (/^v/i.test(text)) return text;
  if (/^\d/.test(text)) return `v${text}`;
  return text;
}

async function resolvePallasRelease({
  version = "",
  sha256 = "",
  apiBase = "https://api.github.com",
  githubBase = "https://github.com",
  fetchImpl = globalThis.fetch,
  log = () => {},
} = {}) {
  const tag = normalizeTag(version);
  let release = null;
  try {
    const url = tag
      ? `${apiBase}/repos/${PALLAS_REPO}/releases/tags/${encodeURIComponent(tag)}`
      : `${apiBase}/repos/${PALLAS_REPO}/releases/latest`;
    release = await fetchJson(url, { fetchImpl });
  } catch (error) {
    log(`读取 GitHub Release 元数据失败，将尝试直接下载：${error.message}`);
  }
  if (release) {
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const asset = assets.find((item) => /^pallas-bot-.*\.tar\.gz$/.test(String(item.name || "")));
    if (!asset || !asset.browser_download_url) {
      throw new Error("Release 中缺少 pallas-bot-*.tar.gz 部署包");
    }
    return {
      tag: String(release.tag_name || tag),
      url: String(asset.browser_download_url),
      sha256: String(sha256 || assetSha256(asset)).toLowerCase(),
    };
  }
  let resolvedTag = tag;
  if (!resolvedTag) {
    const response = await fetchImpl(`${githubBase}/${PALLAS_REPO}/releases/latest`, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      throw new Error(`无法获取最新 Pallas-Bot Release：HTTP ${response.status}`);
    }
    const match = /\/releases\/tag\/([^/?#]+)/.exec(String(response.url || ""));
    if (!match) throw new Error("无法从 GitHub 重定向解析最新 Pallas-Bot 版本");
    resolvedTag = decodeURIComponent(match[1]);
  }
  return {
    tag: resolvedTag,
    url: `${githubBase}/${PALLAS_REPO}/releases/download/${encodeURIComponent(resolvedTag)}/pallas-bot-${encodeURIComponent(resolvedTag)}.tar.gz`,
    sha256: String(sha256 || "").toLowerCase(),
  };
}

function uvAssetFor(platform, arch) {
  const normalizedArch = arch === "amd64" ? "x64" : arch === "aarch64" ? "arm64" : arch;
  const table = {
    win32: {
      x64: "uv-x86_64-pc-windows-msvc.zip",
      arm64: "uv-aarch64-pc-windows-msvc.zip",
    },
    darwin: {
      x64: "uv-x86_64-apple-darwin.tar.gz",
      arm64: "uv-aarch64-apple-darwin.tar.gz",
    },
    linux: {
      x64: "uv-x86_64-unknown-linux-gnu.tar.gz",
      arm64: "uv-aarch64-unknown-linux-gnu.tar.gz",
    },
  };
  const assetName = table[platform]?.[normalizedArch];
  if (!assetName) {
    throw new Error(`不支持自动安装 uv 的平台：${platform}/${arch}`);
  }
  return {
    assetName,
    binaryName: platform === "win32" ? "uv.exe" : "uv",
  };
}

async function resolveUvRelease({
  platform,
  arch,
  version = "",
  apiBase = "https://api.github.com",
  githubBase = "https://github.com",
  fetchImpl = globalThis.fetch,
  log = () => {},
} = {}) {
  const { assetName } = uvAssetFor(platform, arch);
  const tag = String(version || "").trim();
  let release = null;
  try {
    const url = tag
      ? `${apiBase}/repos/${UV_REPO}/releases/tags/${encodeURIComponent(tag)}`
      : `${apiBase}/repos/${UV_REPO}/releases/latest`;
    release = await fetchJson(url, { fetchImpl });
  } catch (error) {
    log(`读取 uv Release 元数据失败，将尝试直接下载：${error.message}`);
  }
  if (release) {
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const asset = assets.find((item) => String(item.name || "") === assetName);
    if (asset?.browser_download_url) {
      return {
        url: String(asset.browser_download_url),
        sha256: assetSha256(asset),
      };
    }
    if (Array.isArray(release.assets) && release.assets.length > 0) {
      throw new Error(`uv Release 中缺少下载资产：${assetName}`);
    }
  }
  const url = tag
    ? `${githubBase}/${UV_REPO}/releases/download/${encodeURIComponent(tag)}/${assetName}`
    : `${githubBase}/${UV_REPO}/releases/latest/download/${assetName}`;
  return { url, sha256: "" };
}

async function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  await pipeline(fs.createReadStream(filePath), hash);
  return hash.digest("hex");
}

async function downloadFile(url, destPath, { fetchImpl = globalThis.fetch, log = () => {} } = {}) {
  assertSafeUrl(url);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  try {
    const response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      signal: AbortSignal.timeout(180000),
    });
    if (!response.ok) {
      throw new Error(`下载失败 HTTP ${response.status}：${url}`);
    }
    if (!response.body) throw new Error(`下载响应为空：${url}`);
    const total = Number(response.headers?.get?.("content-length") || 0);
    let received = 0;
    let nextReport = 25;
    const stream = new TransformStream({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (total > 0) {
          const percent = Math.floor((received / total) * 100);
          if (percent >= nextReport) {
            log(`已下载 ${percent}%（${received}/${total} 字节）`);
            nextReport = Math.min(100, percent + 25);
          }
        }
        controller.enqueue(chunk);
      },
    });
    const file = fs.createWriteStream(destPath);
    await pipeline(Readable.fromWeb(response.body.pipeThrough(stream)), file);
    if (total > 0 && received !== total) {
      throw new Error(`下载不完整：期望 ${total} 字节，实际 ${received} 字节`);
    }
    log(`下载完成：${path.basename(destPath)}（${received} 字节）`);
    return destPath;
  } catch (error) {
    fs.rmSync(destPath, { force: true });
    throw error;
  }
}

function runProcess(command, args = [], { cwd, env, log, streamOutput = false } = {}) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let output = "";
    let pendingLine = "";
    const emitLine = (line) => {
      if (!line) return;
      output += `${line}\n`;
      if (output.length > 16000) output = output.slice(-16000);
      if (streamOutput && log) log(line);
    };
    const collect = (chunk) => {
      pendingLine += chunk.toString("utf8");
      const parts = pendingLine.split(/\r?\n/);
      pendingLine = parts.pop() ?? "";
      for (const line of parts) emitLine(line);
    };
    let child;
    try {
      child = spawn(command, args, {
        cwd: cwd || undefined,
        env: env ? { ...process.env, ...env } : process.env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      reject(new Error(`无法启动 ${command}：${error?.message || error}`));
      return;
    }
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(new Error(`无法启动 ${command}：${error?.message || error}`));
    });
    child.on("close", (code, signal) => {
      if (settled) return;
      settled = true;
      if (pendingLine) emitLine(pendingLine);
      if (code === 0) {
        resolve({ code: 0, output });
      } else {
        const reason = signal ? `signal ${signal}` : `exit ${code}`;
        const tail = output.trim().slice(-1500);
        reject(new Error(`命令失败（${reason}）：${command} ${args.join(" ")}${tail ? `\n${tail}` : ""}`));
      }
    });
  });
}

function findFileByBasename(dir, basename, depth = 3) {
  if (depth < 0 || !fs.existsSync(dir)) return "";
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return "";
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === basename) return full;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const found = findFileByBasename(path.join(dir, entry.name), basename, depth - 1);
    if (found) return found;
  }
  return "";
}

function findPallasRoot(dir) {
  if (isPallasBotDir(dir)) return dir;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return "";
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(dir, entry.name);
    if (isPallasBotDir(candidate)) return candidate;
  }
  return "";
}

async function extractArchive(archive, destDir, { platform = process.platform, runProcess: run = runProcess } = {}) {
  fs.mkdirSync(destDir, { recursive: true });
  const lower = archive.toLowerCase();
  if (lower.endsWith(".zip")) {
    if (platform === "win32") {
      try {
        await run("tar", ["-xf", archive, "-C", destDir]);
      } catch {
        const quote = (value) => String(value).replace(/'/g, "''");
        await run("powershell.exe", [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `Expand-Archive -LiteralPath '${quote(archive)}' -DestinationPath '${quote(destDir)}' -Force`,
        ]);
      }
      return;
    }
    await run("unzip", ["-q", archive, "-d", destDir]);
    return;
  }
  if (lower.endsWith(".tar.gz") || lower.endsWith(".tgz")) {
    await run("tar", ["-xzf", archive, "-C", destDir]);
    return;
  }
  throw new Error(`不支持的压缩包格式：${archive}`);
}

async function verifyDigest(filePath, expectedSha256, { log = () => {} } = {}) {
  const expected = String(expectedSha256 || "").trim().toLowerCase();
  if (!expected) {
    log("警告：发布元数据未提供 SHA-256，跳过下载完整性校验");
    return;
  }
  const actual = await sha256File(filePath);
  if (actual !== expected) {
    throw new Error(`下载文件 SHA-256 校验失败：期望 ${expected}，实际 ${actual}`);
  }
  log(`SHA-256 校验通过：${path.basename(filePath)}`);
}

function findUvBinary(uvDir, platform = process.platform) {
  const binaryName = platform === "win32" ? "uv.exe" : "uv";
  const direct = path.join(uvDir, binaryName);
  try {
    if (fs.statSync(direct).isFile()) return direct;
  } catch {
    /* not found */
  }
  return findFileByBasename(uvDir, binaryName, 2);
}

async function ensureUv({
  layout,
  platform,
  arch,
  env = process.env,
  version = "",
  apiBase,
  githubBase,
  fetchImpl,
  log,
  runProcess: run = runProcess,
}) {
  const existing = findUvBinary(layout.uvDir, platform);
  if (existing) {
    log(`复用已安装的 uv：${existing}`);
    return existing;
  }
  const info = await resolveUvRelease({
    platform,
    arch,
    version,
    apiBase,
    githubBase,
    fetchImpl,
    log,
  });
  const { binaryName } = uvAssetFor(platform, arch);
  const token = `${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  const stagingDir = path.join(layout.baseDir, `.uv-staging-${token}`);
  fs.mkdirSync(stagingDir, { recursive: true });
  try {
    const archiveName = path.posix.basename(new URL(info.url).pathname) || "uv-archive";
    const archivePath = path.join(stagingDir, archiveName);
    log(`正在下载 uv：${info.url}`);
    await downloadFile(info.url, archivePath, { fetchImpl, log });
    await verifyDigest(archivePath, info.sha256, { log });
    const extractDir = path.join(stagingDir, "extract");
    await extractArchive(archivePath, extractDir, { platform, runProcess: run });
    const binaryPath = findFileByBasename(extractDir, binaryName, 3);
    if (!binaryPath) {
      throw new Error(`uv 压缩包中未找到可执行文件 ${binaryName}`);
    }
    const sourceDir = path.dirname(binaryPath);
    findEmptyDirSafe(layout.uvDir);
    fs.mkdirSync(path.dirname(layout.uvDir), { recursive: true });
    fs.renameSync(sourceDir, layout.uvDir);
    const installedPath = path.join(layout.uvDir, path.basename(binaryPath));
    if (!fs.existsSync(installedPath)) {
      throw new Error(`uv 安装后未找到可执行文件：${installedPath}`);
    }
    log(`已安装 uv：${installedPath}`);
    return installedPath;
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

function hasSqliteSupport(dir) {
  return fs.existsSync(path.join(dir, "pallas", "core", "foundation", "db", "sqlite_storage.py"));
}

function tomlString(value) {
  return JSON.stringify(String(value ?? ""));
}

function normalizeDbBackend(value) {
  const raw = String(value || "sqlite").trim().toLowerCase();
  if (raw === "" || raw === "sqlite") return "sqlite";
  if (["pg", "postgres", "postgresql"].includes(raw)) return "postgresql";
  if (["mongo", "mongodb"].includes(raw)) return "mongodb";
  throw new Error(`不支持的数据库后端：${value}`);
}

function readDbChoice({ env = process.env, log = () => {} } = {}) {
  const fields = {};
  const configFile = String(env.PALLAS_DB_CONFIG || "").trim();
  if (configFile && fs.existsSync(configFile)) {
    const bytes = fs.readFileSync(configFile);
    const text = bytes[0] === 0xff && bytes[1] === 0xfe
      ? bytes.subarray(2).toString("utf16le")
      : bytes.toString("utf8").replace(/^\uFEFF/, "");
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("[") || line.startsWith("#") || line.startsWith(";")) continue;
      const index = rawLine.indexOf("=");
      if (index < 0) continue;
      const key = rawLine.slice(0, index).trim().toLowerCase();
      const value = rawLine.slice(index + 1);
      fields[key] = key === "password" ? value : value.trim();
    }
    fs.rmSync(configFile, { force: true });
    log("已读取安装器数据库选择");
  }

  const pick = (key, envKey) => {
    const value = fields[key] !== undefined ? fields[key] : env[envKey];
    return String(value ?? "").trim();
  };
  const backend = normalizeDbBackend(fields.backend ?? env.PALLAS_DB_BACKEND ?? "sqlite");
  if (backend === "sqlite") {
    return { backend: "sqlite" };
  }
  const host = pick("host", "PALLAS_DB_HOST") || "127.0.0.1";
  const portText = pick("port", "PALLAS_DB_PORT") || DEFAULT_PORTS[backend];
  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535 || String(port) !== portText) {
    throw new Error(`数据库端口无效：${portText}`);
  }
  const user = pick("user", "PALLAS_DB_USER");
  const name = pick("name", "PALLAS_DB_NAME") || "PallasBot";
  const password = fields.password !== undefined ? fields.password : String(env.PALLAS_DB_PASSWORD ?? "");
  if (!host) throw new Error("请填写数据库主机地址");
  if (!name) throw new Error("请填写数据库名");
  if (backend === "postgresql" && !user) {
    throw new Error("请填写 PostgreSQL 用户名");
  }
  return { backend, host, port, user, name, password };
}

function minimalPallasConfig(choice = { backend: "sqlite" }) {
  const backend = normalizeDbBackend(choice.backend);
  const lines = [
    "# 由 Pallas-Bot 桌面应用生成的配置；接入协议端后请按需修改 superusers 等配置。",
    "[bootstrap]",
    'host = "127.0.0.1"',
    "port = 8088",
    `db_backend = ${tomlString(backend)}`,
    "superusers = []",
  ];
  if (backend === "postgresql") {
    lines.push(
      "",
      "[bootstrap.postgres]",
      `host = ${tomlString(choice.host)}`,
      `port = ${choice.port}`,
      `user = ${tomlString(choice.user)}`,
      `password = ${tomlString(choice.password)}`,
      `db = ${tomlString(choice.name)}`,
    );
  } else if (backend === "mongodb") {
    lines.push(
      "",
      "[bootstrap.mongo]",
      `host = ${tomlString(choice.host)}`,
      `port = ${choice.port}`,
      `db = ${tomlString(choice.name)}`,
    );
    if (choice.user) lines.push(`user = ${tomlString(choice.user)}`);
    if (choice.password) lines.push(`password = ${tomlString(choice.password)}`);
  }
  lines.push("");
  return lines.join("\n");
}

function readJsonFile(filePath) {
  if (!fs.existsSync(filePath)) return { exists: false, data: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { exists: true, data: parsed };
    }
  } catch {
    /* handled as invalid below */
  }
  return { exists: true, invalid: true, data: {} };
}

function writeJsonFile(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.copyFileSync(tmp, filePath);
    fs.rmSync(tmp, { force: true });
  }
}

function writeSettingsFile(settingsPath, { uvPath, backendDir, log }) {
  const current = readJsonFile(settingsPath);
  if (current.invalid) {
    const backup = `${settingsPath}.invalid-${Date.now()}`;
    try {
      fs.copyFileSync(settingsPath, backup);
      log(`现有 settings.json 无法解析，已备份到 ${backup}`);
    } catch {
      log("现有 settings.json 无法解析，将在保留现有文件内容备份失败的情况下重写");
    }
  }
  const next = { ...current.data };
  if (!next.consoleUrl) next.consoleUrl = DEFAULT_CONSOLE_URL;
  if (!next.backendCommand) next.backendCommand = uvPath;
  if (!Array.isArray(next.backendArgs) || next.backendArgs.length === 0) {
    next.backendArgs = [...DEFAULT_BACKEND_ARGS];
  }
  if (!next.backendCwd) next.backendCwd = backendDir;
  if (next.autoStartBackend === undefined) next.autoStartBackend = true;
  if (next.closeToTray === undefined) next.closeToTray = true;
  writeJsonFile(settingsPath, next);
  log(`已写入桌面壳配置：${settingsPath}`);
  return next;
}

function writeManifestFile(manifestPath, { uvPath, backendDir, log }) {
  const manifest = {
    installDir: backendDir,
    command: uvPath,
    args: [...DEFAULT_BACKEND_ARGS],
  };
  writeJsonFile(manifestPath, manifest);
  log(`已写入安装清单：${manifestPath}`);
  return manifest;
}

async function syncProjectWithUv(uvPath, backendDir, { env = process.env, log = () => {}, runProcess: run = runProcess } = {}) {
  log("正在安装 Python 3.12 与项目依赖（首次安装需要联网，可能需要几分钟）...");
  await run(uvPath, ["sync", "--extra", "perf"], {
    cwd: backendDir,
    env,
    log,
    streamOutput: true,
  });
  log("Python 依赖安装完成");
}

function installFailure(code, message) {
  return Object.assign(new Error(message), { code });
}

async function runInstall(options = {}) {
  const {
    platform = process.platform,
    arch = process.arch,
    env = process.env,
    homeDir = os.homedir(),
    fetchImpl = globalThis.fetch,
    apiBase = "https://api.github.com",
    githubBase = "https://github.com",
    version = env.PALLAS_BOT_VERSION || "",
    releaseSha256 = env.PALLAS_BOT_SHA256 || "",
    uvVersion = env.PALLAS_UV_VERSION || "",
    syncProject = options.syncProject || syncProjectWithUv,
    runProcess: run = options.runProcess || runProcess,
  } = options;
  const layout = options.layout || resolveLayout({ platform, env, homeDir });
  const log = options.log || createLogger(layout.logFile);

  const onStage = options.onStage || (() => {});
  onStage("backend");
  log(`开始准备 Pallas-Bot 单机环境（${platform}/${arch}）`);
  fs.mkdirSync(layout.baseDir, { recursive: true });

  const state = inspectExistingBackend(layout.backendDir);
  if (state === "unknown") {
    throw installFailure("BACKEND_DIR_OCCUPIED",
      `后端目录已有其他文件，拒绝覆盖：${layout.backendDir}。请先备份并移走该目录，或手动清理后重试。`,
    );
  }
  const reusedExisting = state === "existing";
  const configPath = path.join(layout.backendDir, "config", "pallas.toml");
  const writeInitialConfig = !reusedExisting || !fs.existsSync(configPath);
  const dbChoice = writeInitialConfig ? (options.dbChoice || readDbChoice({ env, log })) : null;

  let releaseTag = "";
  if (reusedExisting) {
    log(`检测到已有 Pallas-Bot 后端，保留现有文件、配置与数据：${layout.backendDir}`);
    if (writeInitialConfig) {
      if (dbChoice.backend === "sqlite" && !hasSqliteSupport(layout.backendDir)) {
        throw installFailure("SQLITE_UNSUPPORTED",
          "该 Pallas-Bot 后端尚未包含单机 SQLite 支持，无法写入 SQLite 配置；请选择 PostgreSQL/MongoDB 或更新后端目录",
        );
      }
    }
  } else {
    const release = await resolvePallasRelease({
      version,
      sha256: releaseSha256,
      apiBase,
      githubBase,
      fetchImpl,
      log,
    });
    releaseTag = release.tag;
    log(`准备安装 Pallas-Bot Release [${release.tag}]`);
    const token = `${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
    const stagingDir = path.join(layout.baseDir, `.staging-${token}`);
    fs.mkdirSync(stagingDir, { recursive: true });
    try {
      const archiveName = path.posix.basename(new URL(release.url).pathname) || `pallas-bot-${release.tag}.tar.gz`;
      const archivePath = path.join(stagingDir, archiveName);
      log(`正在下载部署包：${release.url}`);
      await downloadFile(release.url, archivePath, { fetchImpl, log });
      await verifyDigest(archivePath, release.sha256, { log });
      const extractDir = path.join(stagingDir, "extract");
      await extractArchive(archivePath, extractDir, { platform, runProcess: run });
      const root = findPallasRoot(extractDir);
      if (!root) {
        throw new Error("部署包内容缺少 pyproject.toml 与 pallas/ 目录，无法安装");
      }
      if (dbChoice.backend === "sqlite" && !fs.existsSync(path.join(root, "config", "pallas.toml")) && !hasSqliteSupport(root)) {
        throw installFailure("SQLITE_UNSUPPORTED",
          `Release [${release.tag}] 尚未包含单机 SQLite 后端（缺少 pallas/core/foundation/db/sqlite_storage.py）；` +
            "请发布包含该能力的版本，或用 PALLAS_BOT_VERSION 指定已包含的版本",
        );
      }
      findEmptyDirSafe(layout.backendDir);
      fs.renameSync(root, layout.backendDir);
      log(`已解压部署包到：${layout.backendDir}`);
    } finally {
      fs.rmSync(stagingDir, { recursive: true, force: true });
    }

  }

  onStage("uv");
  const uvPath = await ensureUv({
    layout,
    platform,
    arch,
    env,
    version: uvVersion,
    apiBase,
    githubBase,
    fetchImpl,
    log,
    runProcess: run,
  });

  const syncPending = path.join(layout.baseDir, ".dependency-sync-pending");
  onStage("dependencies");
  const needsSync = !reusedExisting
    || !fs.existsSync(path.join(layout.backendDir, ".venv"))
    || fs.existsSync(syncPending);
  if (needsSync) {
    // uv can create .venv before a failed sync. Keep a retry marker until it finishes.
    fs.writeFileSync(syncPending, "");
    await syncProject(uvPath, layout.backendDir, { env, log, runProcess: run });
    fs.rmSync(syncPending, { force: true });
  } else {
    log("复用已有的后端依赖环境");
  }

  onStage("configure");
  if (dbChoice) {
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    try {
      fs.writeFileSync(configPath, minimalPallasConfig(dbChoice), { encoding: "utf8", flag: "wx", mode: 0o600 });
      log(`已生成 ${dbChoice.backend} 配置：${configPath}`);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      log(`已存在配置文件，保留不覆盖：${configPath}`);
    }
  }
  const manifest = writeManifestFile(layout.manifestPath, { uvPath, backendDir: layout.backendDir, log });
  const settings = writeSettingsFile(layout.settingsPath, {
    uvPath,
    backendDir: layout.backendDir,
    log,
  });

  log(`Pallas-Bot 单机后端已就绪：${layout.backendDir}`);
  return {
    backendDir: layout.backendDir,
    uvPath,
    manifestPath: layout.manifestPath,
    settingsPath: layout.settingsPath,
    manifest,
    settings,
    version: releaseTag,
    reusedExisting,
  };
}

async function main(argv = process.argv.slice(2), overrides = {}) {
  const layout = overrides.layout || resolveLayout();
  const log = overrides.log || createLogger(layout.logFile);
  try {
    const result = await runInstall({ ...overrides, layout, log });
    log(
      `安装完成：后端 [${result.backendDir}]，模式 [${result.reusedExisting ? "reuse" : "fresh"}]，版本 [${result.version || "existing"}]`,
    );
    return 0;
  } catch (error) {
    log(`安装失败：${error?.message || error}`);
    return 1;
  }
}

if (require.main === module) {
  main()
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = {
  DEFAULT_BACKEND_ARGS,
  DEFAULT_CONSOLE_URL,
  DEFAULT_PORTS,
  PALLAS_REPO,
  UV_REPO,
  assetSha256,
  createLogger,
  downloadFile,
  ensureUv,
  extractArchive,
  findPallasRoot,
  findUvBinary,
  hasSqliteSupport,
  inspectExistingBackend,
  isPallasBotDir,
  main,
  minimalPallasConfig,
  normalizeDbBackend,
  normalizeTag,
  readDbChoice,
  resolveLayout,
  resolvePallasRelease,
  resolveUvRelease,
  runInstall,
  runProcess,
  sha256File,
  tomlString,
  uvAssetFor,
  verifyDigest,
};
