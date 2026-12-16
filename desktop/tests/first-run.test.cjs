"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const test = require("node:test");
const { resolveConfig } = require("../lib/config.cjs");
const {
  canOfferSetup, installedWindows, scrubSetupLog, setupStatus, trustedSetupSender, validateSetupChoice,
} = require("../lib/first-run.cjs");

test("setup only shipped to packaged, installed Windows", () => {
  const opts = { platform: "win32", packaged: true, env: {}, resourcesPath: "/fake", exists: (file) => path.basename(file) === "desktop-installed" };
  assert.equal(installedWindows(opts), true);
  assert.equal(installedWindows({ ...opts, platform: "linux" }), false);
  assert.equal(installedWindows({ ...opts, packaged: false }), false);
  assert.equal(installedWindows({ ...opts, exists: () => false }), false);
  assert.equal(installedWindows({ ...opts, env: { PORTABLE_EXECUTABLE_FILE: "portable.exe" } }), false);
});

test("healthy, existing, external, manually configured and portable backends skip setup", () => {
  const opts = { installed: true, config: resolveConfig({ argv: [], env: {} }), connected: false, detected: false };
  assert.equal(canOfferSetup(opts), true);
  for (const override of [{ installed: false }, { connected: true }, { detected: true }]) {
    assert.equal(canOfferSetup({ ...opts, ...override }), false);
  }
  for (const override of [{ consoleUrl: "https://bot.example/pallas/" }, { backendCwd: "/custom" },
    { backendCommand: "uv" }, { localBackendOverride: true }, { autoStartBackend: false }]) {
    assert.equal(canOfferSetup({ ...opts, config: { ...opts.config, ...override } }), false);
  }
});

test("setup IPC requires exact local file URL, owning contents, and top-level frame", () => {
  const loadingUrl = "file:///app.asar/loading.html";
  const mainFrame = { url: loadingUrl };
  const contents = { mainFrame };
  assert.equal(trustedSetupSender({ sender: contents, senderFrame: mainFrame }, contents, loadingUrl), true);
  assert.equal(trustedSetupSender({ sender: {}, senderFrame: mainFrame }, contents, loadingUrl), false);
  assert.equal(trustedSetupSender({ sender: contents, senderFrame: { url: loadingUrl } }, contents, loadingUrl), false);
  for (const url of ["https://example.test/loading.html", "file:///other/loading.html", loadingUrl + "#x"]) {
    mainFrame.url = url;
    assert.equal(trustedSetupSender({ sender: contents, senderFrame: mainFrame }, contents, loadingUrl), false);
  }
});

test("DB validation chooses engine ports, rejects malformed data, and masks secrets", () => {
  assert.deepEqual(validateSetupChoice({ backend: "sqlite", password: 7 }), { backend: "sqlite" });
  const password = ' p"äss ';
  const valid = { backend: "postgresql", host: "[::1]", user: "pallas", name: "db", password };
  assert.deepEqual(validateSetupChoice(valid), { ...valid, host: "::1", port: 5432 });
  assert.equal(validateSetupChoice({ ...valid, backend: "mongodb" }).port, 27017);
  for (const overrides of [{ backend: "other" }, { host: "https://db.test/" }, { host: "host:5432" },
    { port: 65536 }, { port: "0x15" }, { name: "" }, { user: "" }, { password: "\u0000" }, { password: "\uD800" }]) {
    assert.throws(() => validateSetupChoice({ ...valid, ...overrides }));
  }
  assert.equal(scrubSetupLog(`${password} ${encodeURIComponent(password)} ${JSON.stringify(password).slice(1,-1)}`, valid),
    "[已隐藏] [已隐藏] [已隐藏]");
});

test("setup reports the failed step and only exposes known, actionable errors", () => {
  const sync = setupStatus("error", "dependencies", true, "EACCES");
  assert.equal(sync.step, "dependencies");
  assert.equal(sync.reuseConfig, true);
  assert.match(sync.error, /Python/);
  assert.doesNotMatch(sync.error, /EACCES/);
  assert.match(setupStatus("error", "backend", false, "BACKEND_DIR_OCCUPIED").error, /未覆盖/);
  assert.match(setupStatus("error", "backend", false, "SQLITE_UNSUPPORTED").error, /PostgreSQL/);
  assert.equal(setupStatus("running", "backend", false).error, undefined);
});
