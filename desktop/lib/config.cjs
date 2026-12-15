"use strict";

const fs = require("node:fs");
const path = require("node:path");

const DEFAULT_CONSOLE_URL = "http://127.0.0.1:8088/pallas/";

function toBool(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parseCliArgs(argv) {
  const options = {};
  const args = Array.isArray(argv) ? argv : [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = String(args[i] ?? "");
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    const key = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
    let value = eq >= 0 ? arg.slice(eq + 1) : undefined;
    if (value === undefined && i + 1 < args.length && !String(args[i + 1]).startsWith("--")) {
      value = args[i + 1];
      i += 1;
    }
    options[key] = value === undefined ? true : value;
  }
  return options;
}

function parseArgsString(input) {
  if (input === undefined || input === null) return [];
  if (Array.isArray(input)) return input.map((value) => String(value));
  const text = String(input).trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map((value) => String(value));
    } catch {
      /* fall through to shell-like splitting */
    }
  }
  const args = [];
  let current = "";
  let quote = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quote) {
      if (char === "\\" && quote !== "'" && i + 1 < text.length) {
        current += text[++i];
      } else if (char === quote) {
        quote = "";
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) {
        args.push(current);
        current = "";
      }
    } else if (char === "\\" && i + 1 < text.length) {
      current += text[++i];
    } else {
      current += char;
    }
  }
  if (current) args.push(current);
  return args;
}

function normalizeConsoleUrl(input) {
  let raw = String(input ?? "").trim();
  if (!raw) return DEFAULT_CONSOLE_URL;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) raw = `http://${raw}`;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return DEFAULT_CONSOLE_URL;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return DEFAULT_CONSOLE_URL;
  parsed.hash = "";
  if (!parsed.pathname.endsWith("/")) parsed.pathname += "/";
  return parsed.toString();
}

function buildHealthUrl(consoleUrl) {
  const parsed = new URL(normalizeConsoleUrl(consoleUrl));
  const basePath = parsed.pathname.replace(/\/+$/, "");
  parsed.pathname = `${basePath}/api/health`;
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

function readSettingsFile(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function updateSettingsFile(filePath, patch) {
  const current = readSettingsFile(filePath);
  const next = { ...current, ...patch };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}

function resolveConfig({
  argv = process.argv.slice(2),
  env = process.env,
  userDataDir = "",
  readSettings = readSettingsFile,
} = {}) {
  const settingsPath = userDataDir ? path.join(userDataDir, "settings.json") : "";
  const settings = settingsPath ? readSettings(settingsPath) : {};
  const cli = parseCliArgs(argv);

  const consoleUrl = normalizeConsoleUrl(
    cli.url ?? env.PALLAS_CONSOLE_URL ?? settings.consoleUrl ?? DEFAULT_CONSOLE_URL,
  );
  const backendCommand = String(
    cli["backend-command"] ?? env.PALLAS_BACKEND_COMMAND ?? settings.backendCommand ?? "",
  ).trim();
  const backendCwd = String(
    cli["backend-cwd"] ?? env.PALLAS_BACKEND_CWD ?? settings.backendCwd ?? "",
  ).trim();
  const backendArgs = parseArgsString(
    cli["backend-args"] ?? env.PALLAS_BACKEND_ARGS ?? settings.backendArgs,
  );
  const disableTray =
    Boolean(cli["no-tray"]) ||
    toBool(env.PALLAS_DESKTOP_NO_TRAY, false) ||
    settings.tray === false;
  const closeToTray =
    !disableTray &&
    toBool(cli["close-to-tray"] ?? env.PALLAS_CLOSE_TO_TRAY ?? settings.closeToTray, true);
  const autoStartBackend = toBool(
    cli["auto-start-backend"] ?? env.PALLAS_AUTO_START_BACKEND ?? settings.autoStartBackend,
    true,
  );
  const autoLaunch = toBool(
    cli["auto-launch"] ?? env.PALLAS_AUTO_LAUNCH ?? settings.autoLaunch,
    false,
  );
  const smokeTest = Boolean(cli["smoke-test"]) || toBool(env.PALLAS_DESKTOP_SMOKE_TEST, false);
  const openDevTools = Boolean(cli.devtools) || toBool(env.PALLAS_DESKTOP_DEVTOOLS, false);

  const parsedConsole = new URL(consoleUrl);
  return {
    consoleUrl,
    origin: parsedConsole.origin,
    healthUrl: buildHealthUrl(consoleUrl),
    backendCommand,
    backendArgs,
    backendCwd,
    autoStartBackend,
    localBackendOverride: Boolean(env.PALLAS_BOT_HOME || env.PALLAS_INSTALL_MANIFEST),
    closeToTray,
    disableTray,
    autoLaunch,
    smokeTest,
    openDevTools,
    settingsPath,
  };
}

module.exports = {
  DEFAULT_CONSOLE_URL,
  buildHealthUrl,
  normalizeConsoleUrl,
  parseArgsString,
  parseCliArgs,
  resolveConfig,
  toBool,
  updateSettingsFile,
};
