"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  DEFAULT_CONSOLE_URL,
  buildHealthUrl,
  normalizeConsoleUrl,
  parseArgsString,
  parseCliArgs,
  resolveConfig,
  toBool,
  updateSettingsFile,
} = require("../lib/config.cjs");

test("normalizes console urls and derives the health endpoint", () => {
  assert.equal(normalizeConsoleUrl(""), DEFAULT_CONSOLE_URL);
  assert.equal(normalizeConsoleUrl("127.0.0.1:8088/pallas"), "http://127.0.0.1:8088/pallas/");
  assert.equal(normalizeConsoleUrl("https://example.com/pallas/"), "https://example.com/pallas/");
  assert.equal(normalizeConsoleUrl("ftp://example.com/pallas/"), DEFAULT_CONSOLE_URL);
  assert.equal(
    buildHealthUrl("http://127.0.0.1:7969/pallas/"),
    "http://127.0.0.1:7969/pallas/api/health",
  );
  assert.equal(buildHealthUrl("http://127.0.0.1:7969/"), "http://127.0.0.1:7969/api/health");
});

test("parses cli arguments and backend argument strings", () => {
  assert.deepEqual(parseCliArgs(["--url", "http://x/pallas/", "--no-tray", "--smoke-test"]), {
    url: "http://x/pallas/",
    "no-tray": true,
    "smoke-test": true,
  });
  assert.deepEqual(parseArgsString('run pallas run --flag "hello world"'), [
    "run",
    "pallas",
    "run",
    "--flag",
    "hello world",
  ]);
  assert.deepEqual(parseArgsString('["run", "pallas", "run"]'), ["run", "pallas", "run"]);
  assert.equal(toBool("off", true), false);
  assert.equal(toBool("yes", false), true);
  assert.equal(toBool(undefined, true), true);
});

test("routes settings, env and cli precedence", () => {
  const settings = {
    consoleUrl: "http://127.0.0.1:7000/pallas/",
    backendCommand: "pallas-settings",
    backendArgs: ["settings-arg"],
    closeToTray: true,
  };
  const base = resolveConfig({
    argv: [],
    env: {},
    userDataDir: "/tmp/pallas-desktop-test",
    readSettings: () => settings,
  });
  assert.equal(base.consoleUrl, "http://127.0.0.1:7000/pallas/");
  assert.equal(base.backendCommand, "pallas-settings");
  assert.deepEqual(base.backendArgs, ["settings-arg"]);
  assert.equal(base.autoStartBackend, true);
  assert.equal(base.closeToTray, true);

  const overridden = resolveConfig({
    argv: [
      "--url=http://127.0.0.1:7969/pallas",
      "--backend-command",
      "uv",
      "--backend-args",
      "run pallas run",
      "--no-tray",
    ],
    env: { PALLAS_BACKEND_COMMAND: "env-command" },
    userDataDir: "/tmp/pallas-desktop-test",
    readSettings: () => settings,
  });
  assert.equal(overridden.consoleUrl, "http://127.0.0.1:7969/pallas/");
  assert.equal(overridden.healthUrl, "http://127.0.0.1:7969/pallas/api/health");
  assert.equal(overridden.backendCommand, "uv");
  assert.deepEqual(overridden.backendArgs, ["run", "pallas", "run"]);
  assert.equal(overridden.disableTray, true);
  assert.equal(overridden.closeToTray, false);
});

test("persists selected backend directory without dropping other settings", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pallas-desktop-settings-"));
  const file = path.join(dir, "settings.json");
  fs.writeFileSync(file, JSON.stringify({ closeToTray: false, consoleUrl: "http://x/pallas/" }));
  const next = updateSettingsFile(file, { backendCwd: "/opt/Pallas-Bot" });
  assert.equal(next.backendCwd, "/opt/Pallas-Bot");
  assert.equal(next.closeToTray, false);
  const saved = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(saved.backendCwd, "/opt/Pallas-Bot");
  assert.equal(saved.consoleUrl, "http://x/pallas/");
  fs.rmSync(dir, { recursive: true, force: true });
});
