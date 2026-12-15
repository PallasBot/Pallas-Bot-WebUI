"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseArgsString } = require("./config.cjs");

function isPallasBotDir(dir) {
  if (!dir) return false;
  try {
    const resolved = path.resolve(String(dir));
    if (!fs.statSync(resolved).isDirectory()) return false;
    const hasProject =
      fs.existsSync(path.join(resolved, "pyproject.toml")) ||
      fs.existsSync(path.join(resolved, "bot.py"));
    const hasPackage = fs.existsSync(path.join(resolved, "pallas"));
    return hasProject && hasPackage;
  } catch {
    return false;
  }
}

function normalizeManifest(raw, manifestPath) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const dirInput = String(
    raw.backendDir ?? raw.backendCwd ?? raw.installDir ?? raw.dir ?? raw.path ?? "",
  ).trim();
  if (!dirInput) return null;
  const manifestDir = path.dirname(manifestPath);
  const backendDir = path.isAbsolute(dirInput)
    ? path.resolve(dirInput)
    : path.resolve(manifestDir, dirInput);
  const backendCommand = String(
    raw.backendCommand ?? raw.command ?? raw.uvPath ?? "",
  ).trim();
  const backendArgs = parseArgsString(raw.backendArgs ?? raw.args);
  return { backendDir, backendCommand, backendArgs, manifestPath };
}

function readManifest(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return normalizeManifest(JSON.parse(raw), filePath);
  } catch {
    return null;
  }
}

function manifestPathsFor({ platform = process.platform, env = process.env, homeDir = os.homedir() } = {}) {
  const paths = [];
  if (env.PALLAS_INSTALL_MANIFEST) paths.push(env.PALLAS_INSTALL_MANIFEST);
  if (platform === "win32") {
    const localAppData = env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
    const appData = env.APPDATA || path.join(homeDir, "AppData", "Roaming");
    const programData = env.ProgramData || env.PROGRAMDATA || localAppData;
    paths.push(
      path.join(localAppData, "PallasBot", "install.json"),
      path.join(localAppData, "Pallas-Bot", "install.json"),
      path.join(appData, "PallasBot", "install.json"),
      path.join(programData, "PallasBot", "install.json"),
    );
  } else if (platform === "darwin") {
    paths.push(
      path.join(homeDir, ".config", "pallas-bot", "install.json"),
      path.join(homeDir, "Library", "Application Support", "pallas-bot", "install.json"),
    );
  } else {
    paths.push(
      path.join(homeDir, ".config", "pallas-bot", "install.json"),
      "/etc/pallas-bot/install.json",
    );
  }
  return [...new Set(paths.map((item) => path.resolve(item)))];
}

function commonBackendDirs({ platform = process.platform, env = process.env, homeDir = os.homedir() } = {}) {
  const dirs = [];
  if (platform === "win32") {
    const localAppData = env.LOCALAPPDATA || path.join(homeDir, "AppData", "Local");
    const programFiles = env.ProgramFiles || env.PROGRAMFILES;
    dirs.push(
      path.join(localAppData, "Programs", "Pallas-Bot"),
      path.join(localAppData, "Programs", "PallasBot"),
      path.join(localAppData, "PallasBot"),
      path.join(localAppData, "Pallas-Bot"),
      path.join(homeDir, "Pallas-Bot"),
      path.join(homeDir, "PallasBot"),
    );
    if (programFiles) {
      dirs.push(path.join(programFiles, "Pallas-Bot"), path.join(programFiles, "PallasBot"));
    }
  } else if (platform === "darwin") {
    dirs.push(
      path.join(homeDir, "Pallas-Bot"),
      path.join(homeDir, "PallasBot"),
      "/Applications/Pallas-Bot",
      path.join(homeDir, "Applications", "Pallas-Bot"),
    );
  } else {
    dirs.push(
      path.join(homeDir, "Pallas-Bot"),
      path.join(homeDir, "PallasBot"),
      path.join(homeDir, "pallas-bot"),
      "/opt/Pallas-Bot",
      "/opt/pallas-bot",
    );
  }
  return [...new Set(dirs.map((item) => path.resolve(item)))];
}

function readWindowsRegistryInstallDir() {
  if (process.platform !== "win32") return "";
  const { execFileSync } = require("node:child_process");
  for (const key of ["HKCU\\Software\\PallasBot", "HKLM\\Software\\PallasBot"]) {
    for (const value of ["InstallDir", "BackendDir", "InstallPath"]) {
      try {
        const output = execFileSync("reg", ["query", key, "/v", value], {
          encoding: "utf8",
          windowsHide: true,
          timeout: 1500,
        });
        const match = output.match(new RegExp(`${value}\\s+REG_[A-Z_]+\\s+(.+)`, "i"));
        const dir = match?.[1]?.trim();
        if (dir) return dir;
      } catch {
        /* key/value missing */
      }
    }
  }
  return "";
}

function pathKey(dir, platform = process.platform) {
  const resolved = path.resolve(String(dir));
  return platform === "win32" ? resolved.toLowerCase() : resolved;
}

function defaultBackendLaunch() {
  return { command: "uv", args: ["run", "pallas", "daemon"] };
}

function detectBackendInstallation({
  platform = process.platform,
  env = process.env,
  homeDir = os.homedir(),
  explicitCwd = "",
  manifestPaths = manifestPathsFor({ platform, env, homeDir }),
  readRegistry = platform === "win32" ? readWindowsRegistryInstallDir : () => "",
  validateDir = isPallasBotDir,
} = {}) {
  const manifests = manifestPaths
    .map((filePath) => readManifest(filePath))
    .filter(Boolean);
  const manifestByDir = new Map();
  for (const manifest of manifests) {
    const key = pathKey(manifest.backendDir, platform);
    if (!manifestByDir.has(key)) manifestByDir.set(key, manifest);
  }

  const tried = new Set();
  const tryDir = (dir, source, manifestOverride) => {
    if (!dir) return null;
    const resolved = path.resolve(String(dir));
    const key = pathKey(resolved, platform);
    if (tried.has(key)) return null;
    tried.add(key);
    if (!validateDir(resolved)) return null;
    const manifest = manifestOverride || manifestByDir.get(key);
    return {
      source,
      backendDir: resolved,
      backendCommand: manifest?.backendCommand || "",
      backendArgs: manifest?.backendArgs || [],
    };
  };

  const tryCandidate = (dir, source) => {
    if (!dir) return null;
    return tryDir(dir, source);
  };

  const fromExplicit = tryCandidate(explicitCwd, "settings");
  if (fromExplicit) return fromExplicit;

  const fromEnvHome = tryCandidate(env.PALLAS_BOT_HOME, "env");
  if (fromEnvHome) return fromEnvHome;

  const fromEnvCwd = tryCandidate(env.PALLAS_BACKEND_CWD, "env");
  if (fromEnvCwd) return fromEnvCwd;

  for (const manifest of manifests) {
    const hit = tryDir(manifest.backendDir, `manifest:${manifest.manifestPath}`, manifest);
    if (hit) return hit;
  }

  if (platform === "win32") {
    const registryDir = readRegistry?.();
    const hit = tryCandidate(registryDir, "registry");
    if (hit) return hit;
  }

  for (const dir of commonBackendDirs({ platform, env, homeDir })) {
    const hit = tryDir(dir, "common");
    if (hit) return hit;
  }

  return null;
}

module.exports = {
  commonBackendDirs,
  defaultBackendLaunch,
  detectBackendInstallation,
  isPallasBotDir,
  manifestPathsFor,
  normalizeManifest,
  readManifest,
  readWindowsRegistryInstallDir,
};
