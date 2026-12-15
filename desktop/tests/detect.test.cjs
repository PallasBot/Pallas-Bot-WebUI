"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  detectBackendInstallation,
  isPallasBotDir,
  manifestPathsFor,
} = require("../lib/detect.cjs");

function makeInstallDir(root, name) {
  const dir = path.join(root, name);
  fs.mkdirSync(path.join(dir, "pallas"), { recursive: true });
  fs.writeFileSync(path.join(dir, "pyproject.toml"), "[project]\nname = \"pallas-bot\"\n");
  return dir;
}

test("validates Pallas-Bot installation markers", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pallas-detect-"));
  try {
    const good = makeInstallDir(root, "good");
    const empty = path.join(root, "empty");
    fs.mkdirSync(empty);
    assert.equal(isPallasBotDir(good), true);
    assert.equal(isPallasBotDir(empty), false);
    assert.equal(isPallasBotDir(path.join(root, "missing")), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("prefers settings, then env, then manifests, then common directories", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pallas-detect-"));
  try {
    const settingsDir = makeInstallDir(root, "from-settings");
    const envDir = makeInstallDir(root, "from-env");
    const manifestDir = makeInstallDir(root, "from-manifest");
    const home = path.join(root, "home");
    const manifestFile = path.join(home, ".config", "pallas-bot", "install.json");
    fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
    fs.writeFileSync(
      manifestFile,
      JSON.stringify({
        installDir: path.relative(path.dirname(manifestFile), manifestDir),
        command: "uv",
        args: ["run", "pallas", "daemon"],
      }),
    );

    const fromSettings = detectBackendInstallation({
      platform: "linux",
      env: {},
      homeDir: home,
      explicitCwd: settingsDir,
    });
    assert.equal(fromSettings.source, "settings");
    assert.equal(fromSettings.backendDir, path.resolve(settingsDir));

    const fromEnv = detectBackendInstallation({
      platform: "linux",
      env: { PALLAS_BOT_HOME: envDir },
      homeDir: home,
      explicitCwd: "",
    });
    assert.equal(fromEnv.source, "env");
    assert.equal(fromEnv.backendDir, path.resolve(envDir));

    const fromManifest = detectBackendInstallation({
      platform: "linux",
      env: {},
      homeDir: home,
      explicitCwd: "",
    });
    assert.equal(fromManifest.source.startsWith("manifest:"), true);
    assert.equal(fromManifest.backendDir, path.resolve(manifestDir));
    assert.equal(fromManifest.backendCommand, "uv");
    assert.deepEqual(fromManifest.backendArgs, ["run", "pallas", "daemon"]);

    const commonDir = makeInstallDir(root, "Pallas-Bot");
    const fromCommon = detectBackendInstallation({
      platform: "linux",
      env: {},
      homeDir: path.dirname(commonDir),
      explicitCwd: "",
      manifestPaths: [],
    });
    assert.equal(fromCommon.source, "common");
    assert.equal(fromCommon.backendDir, path.resolve(commonDir));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("builds platform manifest search paths", () => {
  const linuxPaths = manifestPathsFor({
    platform: "linux",
    env: {},
    homeDir: "/home/tester",
  });
  assert.ok(linuxPaths.includes("/home/tester/.config/pallas-bot/install.json"));

  const winPaths = manifestPathsFor({
    platform: "win32",
    env: { LOCALAPPDATA: "C:\\Users\\tester\\AppData\\Local" },
    homeDir: "C:\\Users\\tester",
  });
  assert.ok(winPaths.some((item) => item.endsWith(path.join("PallasBot", "install.json"))));
});

test("uses registry candidate on Windows after manifests", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pallas-detect-"));
  try {
    const registryDir = makeInstallDir(root, "from-registry");
    const found = detectBackendInstallation({
      platform: "win32",
      env: {},
      homeDir: path.join(root, "home"),
      manifestPaths: [],
      readRegistry: () => registryDir,
    });
    assert.equal(found.source, "registry");
    assert.equal(found.backendDir, path.resolve(registryDir));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
