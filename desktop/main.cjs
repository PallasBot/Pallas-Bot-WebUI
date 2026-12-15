"use strict";

const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  dialog,
  ipcMain,
  nativeImage,
  shell,
} = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { resolveConfig, updateSettingsFile } = require("./lib/config.cjs");
const { createBackendManager } = require("./lib/backend.cjs");
const {
  defaultBackendLaunch,
  detectBackendInstallation,
  isPallasBotDir,
} = require("./lib/detect.cjs");

const APP_NAME = "Pallas-Bot";
const LOADING_PAGE = path.join(__dirname, "loading.html");
const LOGO_PATH = path.join(__dirname, "assets", "icon.png");

let config = null;
let mainWindow = null;
let tray = null;
let backend = null;
let logDir = "";
let logFile = "";
let quitting = false;
let consoleReady = false;
let healthMessage = "";
let loadGeneration = 0;
let trayMenuDirty = false;
let shutdownInProgress = false;
let detection = null;
let detectionAttempted = false;
let autoDetectedCommand = false;

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  if (!logFile) return;
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, `${line}\n`, "utf8");
  } catch {
    /* ignore log failures */
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sendStatus() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const webContents = mainWindow.webContents;
  if (webContents.isDestroyed()) return;
  webContents.send("desktop:backend-status", buildStatus());
  if (tray && trayMenuDirty) {
    trayMenuDirty = false;
    updateTrayMenu();
  }
}

function buildStatus(extra = {}) {
  const backendStatus = backend
    ? backend.getStatus()
    : {
        managed: false,
        running: false,
        pid: null,
        command: null,
        args: [],
        cwd: null,
        logFile: null,
        lastExit: null,
        lastError: null,
      };
  return {
    appVersion: app.getVersion(),
    electronVersion: process.versions.electron,
    platform: process.platform,
    arch: process.arch,
    consoleUrl: config?.consoleUrl ?? "",
    healthUrl: config?.healthUrl ?? "",
    consoleReady,
    healthMessage,
    backend: backendStatus,
    backendDir: config?.backendCwd || null,
    detectionSource: detection?.source ?? null,
    logDir,
    logFile,
    closeToTray: config?.closeToTray ?? false,
    ...extra,
  };
}

function setupBackendManager() {
  backend = createBackendManager({
    command: config.backendCommand,
    args: config.backendArgs,
    cwd: config.backendCwd,
    logFile: path.join(logDir, "backend.log"),
    onStatus: () => {
      trayMenuDirty = true;
      sendStatus();
    },
    log,
  });
  trayMenuDirty = true;
}

async function resolveDetectedBackend({ explicitCwd = config.backendCwd, force = false } = {}) {
  if (detectionAttempted && !force) return detection;
  detectionAttempted = true;
  const found = detectBackendInstallation({
    platform: process.platform,
    env: process.env,
    homeDir: os.homedir(),
    explicitCwd: explicitCwd || "",
  });
  if (!found) {
    detection = { source: "none" };
    log("no local Pallas-Bot installation detected");
    sendStatus();
    return null;
  }
  detection = found;
  config.backendCwd = found.backendDir;
  if (!config.backendCommand) {
    if (found.backendCommand) {
      config.backendCommand = found.backendCommand;
      config.backendArgs = [...found.backendArgs];
    } else {
      const launch = defaultBackendLaunch();
      config.backendCommand = launch.command;
      config.backendArgs = [...launch.args];
    }
    autoDetectedCommand = true;
  }
  log(`detected Pallas-Bot installation source=${found.source} dir=${found.backendDir}`);
  setupBackendManager();
  sendStatus();
  return found;
}

async function checkHealth() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(config.healthUrl, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
    });
    if (response.status >= 200 && response.status < 500) {
      healthMessage = "";
      return true;
    }
    healthMessage = `后端返回 HTTP ${response.status}`;
    return false;
  } catch (error) {
    healthMessage = error && error.name === "AbortError" ? "等待后端超时" : "无法连接后端";
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function showLoadingPage({ force = false } = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const current = mainWindow.webContents.getURL();
  if (!force && current.startsWith("file:")) return;
  await mainWindow.loadFile(LOADING_PAGE).catch((error) => {
    log(`failed to load loading page: ${error?.message || error}`);
  });
}

async function ensureConsole({ force = false } = {}) {
  const generation = ++loadGeneration;
  if (force) consoleReady = false;
  if (consoleReady) {
    sendStatus();
    return;
  }
  await showLoadingPage();
  sendStatus();

  let attempt = 0;
  let startedBackend = false;
  while (!quitting && generation === loadGeneration) {
    const healthy = await checkHealth();
    if (generation !== loadGeneration) return;
    if (healthy) {
      consoleReady = true;
      sendStatus();
      log(`backend ready, loading ${config.consoleUrl}`);
      await mainWindow?.loadURL(config.consoleUrl).catch((error) => {
        log(`failed to load console: ${error?.message || error}`);
      });
      return;
    }

    attempt += 1;
    if (!detectionAttempted) {
      await resolveDetectedBackend();
      if (generation !== loadGeneration) return;
    }
    if (
      !startedBackend &&
      config.backendCommand &&
      config.autoStartBackend &&
      backend &&
      !backend.isRunning()
    ) {
      startedBackend = true;
      log("backend not reachable, starting managed backend");
      backend.start();
    }

    sendStatus();
    await delay(1000);
  }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function openExternalUrl(url) {
  if (!/^https?:\/\//i.test(url) && !/^mailto:/i.test(url)) return;
  void shell.openExternal(url);
}

function isConsoleUrl(url) {
  try {
    const target = new URL(url);
    if (!config || target.origin !== config.origin) return false;
    const basePath = new URL(config.consoleUrl).pathname;
    if (basePath === "/") return true;
    const base = basePath.replace(/\/$/, "");
    return target.pathname === base || target.pathname.startsWith(`${base}/`);
  } catch {
    return false;
  }
}

function createWindow() {
  const icon = nativeImage.createFromPath(LOGO_PATH);
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    icon: icon.isEmpty() ? undefined : icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
    if (config.openDevTools) mainWindow?.webContents.openDevTools({ mode: "detach" });
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith("file:")) return;
    if (isConsoleUrl(url)) return;
    event.preventDefault();
    openExternalUrl(url);
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, description, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    log(`did-fail-load url=${url} code=${code} description=${description}`);
    if (config && consoleReady) {
      consoleReady = false;
      healthMessage = description || "页面加载失败";
      void showLoadingPage({ force: true }).then(() => {
        sendStatus();
        setTimeout(() => void ensureConsole({ force: true }), 1000);
      });
    }
  });

  mainWindow.webContents.on("did-finish-load", () => {
    const url = mainWindow?.webContents.getURL() ?? "";
    if (config?.smokeTest && url.startsWith(config.consoleUrl.replace(/\/$/, ""))) {
      log(`smoke test loaded ${url}`);
      setTimeout(() => {
        quitting = true;
        backend?.stop();
        app.exit(0);
      }, 300);
    }
  });

  mainWindow.on("close", (event) => {
    if (!quitting && config?.closeToTray && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  void showLoadingPage({ force: true }).then(() => {
    sendStatus();
    void ensureConsole();
  });
}

function updateTrayMenu() {
  if (!tray) return;
  const backendStatus = backend?.getStatus();
  const managed = Boolean(backendStatus?.managed);
  const contextMenu = Menu.buildFromTemplate([
    { label: "显示 Pallas-Bot", click: () => showMainWindow() },
    {
      label: "重新加载控制台",
      click: () => {
        if (consoleReady && mainWindow) {
          mainWindow.webContents.reload();
        } else {
          void ensureConsole({ force: true });
        }
      },
    },
    {
      label: "重启托管后端",
      enabled: managed,
      click: () => {
        void restartBackend();
      },
    },
    {
      label: "选择后端安装目录…",
      click: () => {
        showMainWindow();
        void chooseBackendDir();
      },
    },
    { type: "separator" },
    {
      label: "打开日志目录",
      click: () => {
        fs.mkdirSync(logDir, { recursive: true });
        void shell.openPath(logDir);
      },
    },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        quitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(contextMenu);
}

function createTray() {
  if (config.disableTray) return;
  try {
    const source = nativeImage.createFromPath(LOGO_PATH);
    const trayIcon = source.isEmpty() ? source : source.resize({ width: 16, height: 16 });
    tray = new Tray(trayIcon);
    tray.setToolTip(APP_NAME);
    tray.on("click", () => showMainWindow());
    trayMenuDirty = true;
    updateTrayMenu();
  } catch (error) {
    log(`tray unavailable: ${error?.message || error}`);
    tray = null;
  }
}

function configureApplicationMenu() {
  const template = [];
  if (process.platform === "darwin") {
    template.push({
      label: APP_NAME,
      submenu: [
        { role: "about" },
        { type: "separator" },
        { role: "hide" },
        { role: "hideOthers" },
        { role: "unhide" },
        { type: "separator" },
        { role: "quit" },
      ],
    });
    template.push({
      label: "编辑",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    });
  }
  template.push({
    label: "视图",
    submenu: [
      { role: "reload" },
      { role: "forceReload" },
      { role: "toggleDevTools" },
      { type: "separator" },
      { role: "resetZoom" },
      { role: "zoomIn" },
      { role: "zoomOut" },
      { type: "separator" },
      { role: "togglefullscreen" },
    ],
  });
  if (process.platform === "darwin") template.push({ role: "windowMenu" });
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function restartBackend() {
  if (!config?.backendCommand) {
    await resolveDetectedBackend({ force: true });
  }
  if (!backend || !config?.backendCommand) {
    return { ok: false, error: "未找到本地 Pallas-Bot 安装目录，请先选择安装目录" };
  }
  log("restarting managed backend");
  consoleReady = false;
  await showLoadingPage({ force: true });
  sendStatus();
  await backend.restart();
  void ensureConsole({ force: true });
  return { ok: true };
}

async function chooseBackendDir() {
  if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, error: "窗口不可用" };
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "选择 Pallas-Bot 安装目录",
    buttonLabel: "选择目录",
    properties: ["openDirectory"],
  });
  if (result.canceled || !result.filePaths?.length) return { ok: false, canceled: true };
  const dir = path.resolve(result.filePaths[0]);
  if (!isPallasBotDir(dir)) {
    await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "目录无效",
      message: "所选目录不是 Pallas-Bot 安装目录",
      detail: "需要包含 pyproject.toml（或 bot.py）以及 pallas 目录。",
    });
    return { ok: false, error: "invalid_dir" };
  }
  try {
    updateSettingsFile(config.settingsPath, { backendCwd: dir });
  } catch (error) {
    log(`save settings failed: ${error?.message || error}`);
  }
  config.backendCwd = dir;
  if (autoDetectedCommand) {
    config.backendCommand = "";
    config.backendArgs = [];
    autoDetectedCommand = false;
  }
  if (backend?.isRunning()) {
    backend.stop();
    await backend.waitForExit(3000);
  }
  detectionAttempted = false;
  detection = null;
  log(`selected backend directory ${dir}`);
  await resolveDetectedBackend({ explicitCwd: dir, force: true });
  consoleReady = false;
  await showLoadingPage({ force: true });
  sendStatus();
  void ensureConsole({ force: true });
  return { ok: true, backendDir: dir, detection: detection?.source ?? null };
}

function registerIpcHandlers() {
  ipcMain.handle("desktop:get-status", () => buildStatus());
  ipcMain.handle("desktop:retry", () => {
    detectionAttempted = false;
    void ensureConsole({ force: true });
    return { ok: true };
  });
  ipcMain.handle("desktop:reload", () => {
    if (consoleReady && mainWindow) {
      mainWindow.webContents.reload();
    } else {
      detectionAttempted = false;
      void ensureConsole({ force: true });
    }
    return { ok: true };
  });
  ipcMain.handle("desktop:restart-backend", () => restartBackend());
  ipcMain.handle("desktop:select-backend-dir", () => chooseBackendDir());
  ipcMain.handle("desktop:open-logs", () => {
    fs.mkdirSync(logDir, { recursive: true });
    void shell.openPath(logDir);
    return logDir;
  });
  ipcMain.handle("desktop:quit", () => {
    quitting = true;
    app.quit();
    return true;
  });
}

async function onReady() {
  app.setName(APP_NAME);
  const userDataDir = app.getPath("userData");
  config = resolveConfig({
    argv: process.argv.slice(2),
    env: process.env,
    userDataDir,
  });
  logDir = path.join(userDataDir, "logs");
  logFile = path.join(logDir, "desktop.log");
  fs.mkdirSync(logDir, { recursive: true });
  log(
    `starting app=${app.getVersion()} electron=${process.versions.electron} platform=${process.platform} url=${config.consoleUrl}`,
  );

  if (config.autoLaunch) {
    try {
      if (process.platform === "win32" || process.platform === "darwin") {
        app.setLoginItemSettings({ openAtLogin: true });
      }
    } catch (error) {
      log(`auto-launch unavailable: ${error?.message || error}`);
    }
  }

  setupBackendManager();

  registerIpcHandlers();
  configureApplicationMenu();
  createWindow();
  createTray();

  if (config.smokeTest) {
    setTimeout(() => {
      if (!quitting) {
        log("smoke test timeout");
        quitting = true;
        backend?.stop();
        app.exit(2);
      }
    }, 20000);
  }
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on("second-instance", () => showMainWindow());
  app.on("before-quit", (event) => {
    quitting = true;
    if (backend?.isRunning() && !shutdownInProgress) {
      event.preventDefault();
      shutdownInProgress = true;
      backend.stop();
      void backend.waitForExit(3000).then(() => app.quit());
    }
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
  app.on("activate", () => {
    showMainWindow();
  });
  app.whenReady().then(onReady).catch((error) => {
    log(`startup failed: ${error?.stack || error}`);
    app.exit(1);
  });
}
