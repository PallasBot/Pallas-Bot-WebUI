"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const bootstrap = require("../installer/bootstrap.cjs");

function makeTemp(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function canRun(command, args) {
  const result = spawnSync(command, args, { stdio: "ignore" });
  return !result.error && result.status === 0;
}

const canTar = canRun("tar", ["--version"]);
const canZip = canRun("zip", ["-v"]) && canRun("unzip", ["-v"]);

function createReleaseArchive(workDir, { tag = "v9.9.9", withProject = true } = {}) {
  const rootName = `pallas-bot-${tag}`;
  const root = path.join(workDir, rootName);
  if (withProject) {
    fs.mkdirSync(path.join(root, "pallas", "core", "foundation", "db"), { recursive: true });
    fs.mkdirSync(path.join(root, "config"), { recursive: true });
    fs.writeFileSync(path.join(root, "pyproject.toml"), '[project]\nname = "pallas-bot"\nrequires-python = ">=3.12"\n');
    fs.writeFileSync(path.join(root, "pallas", "__init__.py"), "");
    fs.writeFileSync(path.join(root, "pallas", "core", "foundation", "db", "sqlite_storage.py"), "# sqlite\n");
    fs.writeFileSync(path.join(root, "config", "pallas.example.toml"), "# example\n");
  } else {
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, "hello.txt"), "not a pallas release");
  }
  const archive = path.join(workDir, `${rootName}-${withProject ? "ok" : "bad"}.tar.gz`);
  const result = spawnSync("tar", ["-czf", archive, "-C", workDir, rootName], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return archive;
}

function createUvArchive(workDir) {
  const root = path.join(workDir, "uv-src");
  const inner = path.join(root, "uv-x86_64-unknown-linux-gnu");
  fs.mkdirSync(inner, { recursive: true });
  fs.writeFileSync(path.join(inner, "uv"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  const archive = path.join(workDir, "uv.tar.gz");
  const result = spawnSync("tar", ["-czf", archive, "-C", root, "uv-x86_64-unknown-linux-gnu"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return archive;
}

async function startFixtureServer(t, { releaseArchive, uvArchive, releaseDigest, uvDigest, uvWindows = false, releaseApiStatus = 200, releaseTag = "v9.9.9", uvTag = "0.99.0" } = {}) {
  const requests = [];
  let base = "";
  const serveFile = (res, filePath) => {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { "content-type": "application/gzip", "content-length": String(data.length) });
    res.end(data);
  };
  const server = http.createServer((req, res) => {
    requests.push(req.url);
    const pathname = new URL(req.url, base).pathname;
    const releaseMetaPaths = [
      "/repos/PallasBot/Pallas-Bot/releases/latest",
      `/repos/PallasBot/Pallas-Bot/releases/tags/${releaseTag}`,
    ];
    if (releaseMetaPaths.includes(pathname)) {
      if (releaseApiStatus !== 200) {
        res.writeHead(releaseApiStatus, { "content-type": "application/json" });
        res.end(JSON.stringify({ message: "api unavailable" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: releaseTag,
          assets: [
            { name: "dist.zip", browser_download_url: `${base}/files/dist.zip`, digest: null },
            {
              name: `pallas-bot-${releaseTag}.tar.gz`,
              browser_download_url: `${base}/files/pallas-bot-${releaseTag}.tar.gz`,
              digest: releaseDigest ? `sha256:${releaseDigest}` : null,
            },
          ],
        }),
      );
      return;
    }
    if (["/repos/astral-sh/uv/releases/latest", `/repos/astral-sh/uv/releases/tags/${uvTag}`].includes(pathname)) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: uvTag,
          assets: [
            {
              name: uvWindows ? "uv-x86_64-pc-windows-msvc.zip" : "uv-x86_64-unknown-linux-gnu.tar.gz",
              browser_download_url: uvWindows ? `${base}/files/uv.zip` : `${base}/files/uv.tar.gz`,
              digest: uvDigest ? `sha256:${uvDigest}` : null,
            },
          ],
        }),
      );
      return;
    }
    if (pathname === "/PallasBot/Pallas-Bot/releases/latest") {
      res.writeHead(302, { location: `/PallasBot/Pallas-Bot/releases/tag/${releaseTag}` });
      res.end();
      return;
    }
    if (pathname === `/PallasBot/Pallas-Bot/releases/tag/${releaseTag}`) {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html></html>");
      return;
    }
    if (pathname === `/PallasBot/Pallas-Bot/releases/download/${releaseTag}/pallas-bot-${releaseTag}.tar.gz`) {
      serveFile(res, releaseArchive);
      return;
    }
    if (pathname.endsWith(`/pallas-bot-${releaseTag}.tar.gz`)) {
      serveFile(res, releaseArchive);
      return;
    }
    if (pathname === "/files/uv.tar.gz" || pathname === "/files/uv.zip") {
      serveFile(res, uvArchive);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return { base, requests };
}

function installOptions(homeDir, base, extra = {}) {
  return {
    platform: "linux",
    arch: "x64",
    env: {},
    homeDir,
    apiBase: base,
    githubBase: base,
    log: () => {},
    syncProject: async () => {},
    ...extra,
  };
}

test("resolves installer layout paths on each platform", () => {
  const win = bootstrap.resolveLayout({
    platform: "win32",
    env: { APPDATA: path.join("C:", "Users", "u", "AppData", "Roaming"), LOCALAPPDATA: path.join("C:", "Users", "u", "AppData", "Local") },
    homeDir: path.join("C:", "Users", "u"),
  });
  assert.ok(win.backendDir.endsWith(path.join("PallasBot", "backend")));
  assert.ok(win.manifestPath.endsWith(path.join("PallasBot", "install.json")));
  assert.ok(win.settingsPath.endsWith(path.join("pallas-bot-desktop", "settings.json")));
  assert.ok(win.settingsPath.includes("Roaming"));

  const linux = bootstrap.resolveLayout({
    platform: "linux",
    env: { XDG_CONFIG_HOME: "/cfg", XDG_DATA_HOME: "/data" },
    homeDir: "/home/u",
  });
  assert.equal(linux.backendDir, path.join("/data", "PallasBot", "backend"));
  assert.equal(linux.manifestPath, path.join("/cfg", "pallas-bot", "install.json"));
  assert.equal(linux.settingsPath, path.join("/cfg", "pallas-bot-desktop", "settings.json"));

  const mac = bootstrap.resolveLayout({ platform: "darwin", env: {}, homeDir: "/Users/u" });
  assert.equal(mac.manifestPath, path.join("/Users/u", ".config", "pallas-bot", "install.json"));
  assert.ok(mac.settingsPath.endsWith(path.join("pallas-bot-desktop", "settings.json")));
});

test("maps uv release assets for supported platforms", () => {
  assert.deepEqual(bootstrap.uvAssetFor("win32", "x64"), {
    assetName: "uv-x86_64-pc-windows-msvc.zip",
    binaryName: "uv.exe",
  });
  assert.deepEqual(bootstrap.uvAssetFor("win32", "arm64"), {
    assetName: "uv-aarch64-pc-windows-msvc.zip",
    binaryName: "uv.exe",
  });
  assert.equal(bootstrap.uvAssetFor("darwin", "arm64").assetName, "uv-aarch64-apple-darwin.tar.gz");
  assert.equal(bootstrap.uvAssetFor("linux", "amd64").assetName, "uv-x86_64-unknown-linux-gnu.tar.gz");
  assert.throws(() => bootstrap.uvAssetFor("freebsd", "x64"), /不支持/);
});

test("pinned release falls back to direct asset URL when API fails", async () => {
  const info = await bootstrap.resolvePallasRelease({
    version: "9.9.9",
    apiBase: "https://api.example.invalid",
    githubBase: "https://github.example.invalid",
    fetchImpl: async () => ({ ok: false, status: 403 }),
  });
  assert.equal(info.tag, "v9.9.9");
  assert.equal(
    info.url,
    "https://github.example.invalid/PallasBot/Pallas-Bot/releases/download/v9.9.9/pallas-bot-v9.9.9.tar.gz",
  );
});

test("fresh install extracts release, installs uv, writes sqlite config and hooks", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-fresh-");
  const home = path.join(work, "home");
  fs.mkdirSync(home, { recursive: true });
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const releaseDigest = sha256File(releaseArchive);
  const uvDigest = sha256File(uvArchive);
  const server = await startFixtureServer(t, { releaseArchive, uvArchive, releaseDigest, uvDigest });

  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });
  fs.mkdirSync(path.dirname(layout.settingsPath), { recursive: true });
  fs.writeFileSync(
    layout.settingsPath,
    JSON.stringify({ closeToTray: false, consoleUrl: "http://127.0.0.1:7000/pallas/", custom: "keep" }),
  );
  const syncCalls = [];
  const logs = [];
  const result = await bootstrap.runInstall(
    installOptions(home, server.base, {
      env: { PALLAS_BOT_VERSION: "9.9.9" },
      log: (line) => logs.push(line),
      syncProject: async (uvPath, backendDir) => {
        syncCalls.push({ uvPath, backendDir });
        fs.mkdirSync(path.join(backendDir, ".venv"), { recursive: true });
        fs.writeFileSync(path.join(backendDir, ".venv", "pyvenv.cfg"), "home = test\n");
      },
    }),
  );

  assert.equal(result.reusedExisting, false);
  assert.equal(result.version, "v9.9.9");
  assert.equal(result.backendDir, layout.backendDir);
  assert.ok(fs.existsSync(path.join(layout.backendDir, "pyproject.toml")));
  assert.ok(fs.existsSync(path.join(layout.backendDir, "pallas", "__init__.py")));
  assert.ok(fs.existsSync(path.join(layout.backendDir, ".venv", "pyvenv.cfg")));
  const configText = fs.readFileSync(path.join(layout.backendDir, "config", "pallas.toml"), "utf8");
  assert.match(configText, /db_backend = "sqlite"/);
  assert.match(configText, /host = "127\.0\.0\.1"/);
  assert.match(configText, /port = 8088/);
  assert.match(configText, /superusers = \[\]/);

  const expectedUv = path.join(layout.uvDir, "uv");
  assert.equal(result.uvPath, expectedUv);
  assert.ok(fs.existsSync(expectedUv));
  const manifest = JSON.parse(fs.readFileSync(layout.manifestPath, "utf8"));
  assert.deepEqual(manifest, {
    installDir: layout.backendDir,
    command: expectedUv,
    args: ["run", "pallas", "daemon"],
  });
  const settings = JSON.parse(fs.readFileSync(layout.settingsPath, "utf8"));
  assert.equal(settings.consoleUrl, "http://127.0.0.1:7000/pallas/");
  assert.equal(settings.closeToTray, false);
  assert.equal(settings.custom, "keep");
  assert.equal(settings.backendCommand, expectedUv);
  assert.deepEqual(settings.backendArgs, ["run", "pallas", "daemon"]);
  assert.equal(settings.backendCwd, layout.backendDir);
  assert.equal(settings.autoStartBackend, true);
  assert.equal(syncCalls.length, 1);
  assert.deepEqual(syncCalls[0], { uvPath: expectedUv, backendDir: layout.backendDir });
  assert.ok(logs.some((line) => line.includes("SHA-256 校验通过")));
  const leftovers = fs
    .readdirSync(layout.baseDir)
    .filter((name) => name.startsWith(".staging-") || name.startsWith(".uv-staging-"));
  assert.deepEqual(leftovers, []);

  const dataFile = path.join(layout.backendDir, "data", "pallas.sqlite3");
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
  fs.writeFileSync(dataFile, "existing-data");
  const configPath = path.join(layout.backendDir, "config", "pallas.toml");
  fs.writeFileSync(configPath, `${configText}# user edit\n`);

  const requestsBefore = server.requests.length;
  const rerunLogs = [];
  const rerun = await bootstrap.runInstall(
    installOptions(home, server.base, {
      log: (line) => rerunLogs.push(line),
      syncProject: async () => {
        throw new Error("should not sync an existing backend");
      },
    }),
  );
  assert.equal(rerun.reusedExisting, true);
  assert.equal(rerun.version, "");
  assert.equal(server.requests.length, requestsBefore);
  assert.equal(fs.readFileSync(configPath, "utf8"), `${configText}# user edit\n`);
  assert.equal(fs.readFileSync(dataFile, "utf8"), "existing-data");
  assert.ok(rerunLogs.some((line) => line.includes("保留现有文件、配置与数据")));
});

test("rerunning after an interrupted dependency sync repairs a partial venv", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-resume-");
  const fixtures = path.join(work, "fixtures");
  const home = path.join(work, "home");
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, { releaseArchive, uvArchive });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });
  const configPath = path.join(layout.backendDir, "config", "pallas.toml");
  let calls = 0;

  await assert.rejects(bootstrap.runInstall(installOptions(home, server.base, {
    syncProject: async (_uv, dir) => {
      fs.mkdirSync(path.join(dir, ".venv"), { recursive: true });
      calls++;
      throw new Error("simulated interrupted download");
    },
  })), /simulated interrupted download/);
  assert.equal(fs.existsSync(layout.manifestPath), false);
  assert.equal(fs.existsSync(configPath), false);
  const originalConfig = "# existing safe config on retry\n";
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, originalConfig);
  const priorRequests = server.requests.length;

  await bootstrap.runInstall(installOptions(home, server.base, {
    syncProject: async () => { calls++; },
  }));
  assert.equal(calls, 2);
  assert.equal(server.requests.length, priorRequests);
  assert.equal(fs.readFileSync(configPath, "utf8"), originalConfig);
  assert.equal(fs.existsSync(layout.manifestPath), true);
  assert.equal(fs.existsSync(path.join(layout.baseDir, ".dependency-sync-pending")), false);
});

test("simulates Windows bootstrap path, ZIP fallback and uv invocation in Linux", {
  skip: process.platform !== "linux" || !canTar || !canZip,
}, async (t) => {
  const work = makeTemp(t, "pallas-install-win-fixture-");
  const home = path.join(work, "含空格的 '测试目录'");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = path.join(fixtures, "uv.zip");
  fs.writeFileSync(path.join(fixtures, "uv.exe"), "fixture executable");
  assert.equal(spawnSync("zip", ["-q", uvArchive, "uv.exe"], { cwd: fixtures }).status, 0);
  const server = await startFixtureServer(t, {
    releaseArchive, uvArchive, releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive), uvWindows: true,
  });
  const env = { LOCALAPPDATA: path.join(home, "Local"), APPDATA: path.join(home, "Roaming") };
  const layout = bootstrap.resolveLayout({ platform: "win32", homeDir: home, env });
  const commands = [];

  const result = await bootstrap.runInstall(installOptions(home, server.base, {
    platform: "win32",
    env,
    syncProject: undefined,
    runProcess: async (exe, args, opts) => {
      commands.push([exe, args]);
      if (exe === "tar" && args[1].endsWith(".zip")) {
        throw Error("the fixture Windows tar cannot expand ZIP files");
      }
      if (exe === "powershell.exe") {
        const match = /^Expand-Archive -LiteralPath '((?:[^']|'')*)' -DestinationPath '((?:[^']|'')*)' -Force$/.exec(args[3]);
        assert.ok(match, "PowerShell literal paths are escaped");
        return bootstrap.runProcess("unzip", ["-q", match[1].replace(/''/g, "'"), "-d", match[2].replace(/''/g, "'")]);
      }
      if (exe.endsWith("uv.exe")) {
        assert.deepEqual(args, ["sync", "--extra", "perf"]);
        assert.equal(opts.cwd, layout.backendDir);
        return { code: 0 };
      }
      return bootstrap.runProcess(exe, args, opts);
    },
  }));
  assert.equal(result.uvPath, path.join(layout.uvDir, "uv.exe"));
  assert.equal(commands.filter(([exe]) => exe === "powershell.exe").length, 1);
  assert.equal(fs.existsSync(layout.settingsPath), true);
  assert.equal(fs.existsSync(layout.manifestPath), true);
});

test("refuses a non-empty directory that is not a Pallas-Bot backend", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-conflict-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
  });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });
  fs.mkdirSync(layout.backendDir, { recursive: true });
  fs.writeFileSync(path.join(layout.backendDir, "user-file.txt"), "keep me");

  await assert.rejects(
    bootstrap.runInstall(installOptions(home, server.base)),
    /拒绝覆盖/,
  );
  assert.equal(fs.readFileSync(path.join(layout.backendDir, "user-file.txt"), "utf8"), "keep me");
  assert.equal(server.requests.length, 0);
});

test("rejects a digest mismatch and removes partial backend files", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-digest-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: "0".repeat(64),
    uvDigest: sha256File(uvArchive),
  });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });

  await assert.rejects(
    bootstrap.runInstall(installOptions(home, server.base)),
    /SHA-256 校验失败/,
  );
  assert.equal(fs.existsSync(layout.backendDir), false);
  assert.equal(fs.existsSync(layout.manifestPath), false);
  const leftovers = fs
    .readdirSync(layout.baseDir)
    .filter((name) => name.startsWith(".staging-") || name.startsWith(".uv-staging-"));
  assert.deepEqual(leftovers, []);
});

test("rejects a release archive without Pallas-Bot project files", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-invalid-release-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures, { withProject: false });
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
  });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });

  await assert.rejects(
    bootstrap.runInstall(installOptions(home, server.base)),
    /缺少 pyproject\.toml 与 pallas\/ 目录/,
  );
  assert.equal(fs.existsSync(layout.backendDir), false);
  assert.equal(fs.existsSync(layout.manifestPath), false);
});

test("rejects a release without single-host SQLite support", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-no-sqlite-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const archiveWork = path.join(fixtures, "old-release");
  fs.mkdirSync(path.join(archiveWork, "pallas-bot-v9.9.8", "pallas"), { recursive: true });
  fs.writeFileSync(path.join(archiveWork, "pallas-bot-v9.9.8", "pyproject.toml"), '[project]\nname = "pallas-bot"\n');
  fs.writeFileSync(path.join(archiveWork, "pallas-bot-v9.9.8", "pallas", "__init__.py"), "");
  const releaseArchive = path.join(fixtures, "old-release.tar.gz");
  const tarResult = spawnSync("tar", ["-czf", releaseArchive, "-C", archiveWork, "pallas-bot-v9.9.8"], { encoding: "utf8" });
  assert.equal(tarResult.status, 0, tarResult.stderr);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
    releaseTag: "v9.9.8",
  });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });

  await assert.rejects(
    bootstrap.runInstall(installOptions(home, server.base)),
    /尚未包含单机 SQLite 后端/,
  );
  assert.equal(fs.existsSync(layout.backendDir), false);

  const pgResult = await bootstrap.runInstall(
    installOptions(home, server.base, {
      env: {
        PALLAS_DB_BACKEND: "postgresql",
        PALLAS_DB_HOST: "db.internal",
        PALLAS_DB_PORT: "5432",
        PALLAS_DB_USER: "pallas",
        PALLAS_DB_NAME: "PallasBot",
      },
    }),
  );
  assert.equal(fs.existsSync(path.join(pgResult.backendDir, "config", "pallas.toml")), true);
  const configText = fs.readFileSync(path.join(pgResult.backendDir, "config", "pallas.toml"), "utf8");
  assert.match(configText, /db_backend = "postgresql"/);
});

test("validates database selection fields and defaults to sqlite", () => {
  assert.deepEqual(bootstrap.readDbChoice({ env: {} }), { backend: "sqlite" });
  assert.throws(
    () => bootstrap.readDbChoice({ env: { PALLAS_DB_BACKEND: "postgresql" } }),
    /PostgreSQL 用户名/,
  );
  assert.throws(
    () =>
      bootstrap.readDbChoice({
        env: { PALLAS_DB_BACKEND: "postgresql", PALLAS_DB_USER: "u", PALLAS_DB_PORT: "abc" },
      }),
    /端口无效/,
  );
  assert.throws(
    () => bootstrap.readDbChoice({ env: { PALLAS_DB_BACKEND: "oracle" } }),
    /不支持的数据库后端/,
  );
});

test("reads Windows Unicode INI and preserves exact database password", (t) => {
  const work = makeTemp(t, "pallas-install-unicode-");
  const iniPath = path.join(work, "数据库.ini");
  const password = "  密码=测试  ";
  const ini = `[db]\r\nbackend=mongodb\r\nhost=127.0.0.1\r\nuser=牛牛\r\npassword=${password}\r\nname=测试库\r\n`;
  fs.writeFileSync(iniPath, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(ini, "utf16le")]));
  const selected = bootstrap.readDbChoice({ env: { PALLAS_DB_CONFIG: iniPath } });
  assert.equal(selected.backend, "mongodb");
  assert.equal(selected.port, 27017);
  assert.equal(selected.user, "牛牛");
  assert.equal(selected.name, "测试库");
  assert.equal(selected.password, password);
  assert.equal(fs.existsSync(iniPath), false);
});

test("writes PostgreSQL config from installer database selection file", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-pg-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
  });
  const iniPath = path.join(work, "db-choice.ini");
  const password = 'p"a\\ss';
  fs.writeFileSync(
    iniPath,
    [
      "[db]",
      "backend=postgresql",
      "host=db.internal",
      "port=5433",
      "user=pallas",
      `password=${password}`,
      "name=botdb",
      "",
    ].join("\r\n"),
  );

  const result = await bootstrap.runInstall(
    installOptions(home, server.base, { env: { PALLAS_DB_CONFIG: iniPath } }),
  );
  const configText = fs.readFileSync(path.join(result.backendDir, "config", "pallas.toml"), "utf8");
  assert.match(configText, /db_backend = "postgresql"/);
  assert.match(configText, /\[bootstrap\.postgres\]/);
  assert.match(configText, /host = "db\.internal"/);
  assert.match(configText, /port = 5433/);
  assert.match(configText, /user = "pallas"/);
  assert.ok(configText.includes(`password = ${JSON.stringify(password)}`));
  assert.match(configText, /db = "botdb"/);
  assert.equal(fs.existsSync(iniPath), false);
});

test("writes MongoDB config from database environment variables", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-mongo-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
  });

  const result = await bootstrap.runInstall(
    installOptions(home, server.base, {
      env: {
        PALLAS_DB_BACKEND: "mongodb",
        PALLAS_DB_HOST: "mongo.local",
        PALLAS_DB_PORT: "27018",
        PALLAS_DB_NAME: "botdb",
      },
    }),
  );
  const configText = fs.readFileSync(path.join(result.backendDir, "config", "pallas.toml"), "utf8");
  assert.match(configText, /db_backend = "mongodb"/);
  assert.match(configText, /\[bootstrap\.mongo\]/);
  assert.match(configText, /host = "mongo\.local"/);
  assert.match(configText, /port = 27018/);
  assert.match(configText, /db = "botdb"/);
  assert.doesNotMatch(configText, /\[bootstrap\.postgres\]/);
});

test("backs up unreadable settings.json and writes a fresh configuration", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-settings-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
  });
  const layout = bootstrap.resolveLayout({ platform: "linux", env: {}, homeDir: home });
  fs.mkdirSync(path.dirname(layout.settingsPath), { recursive: true });
  fs.writeFileSync(layout.settingsPath, "{not-json");

  const result = await bootstrap.runInstall(installOptions(home, server.base));
  const backups = fs
    .readdirSync(path.dirname(layout.settingsPath))
    .filter((name) => name.startsWith("settings.json.invalid-"));
  assert.equal(backups.length, 1);
  assert.equal(fs.readFileSync(path.join(path.dirname(layout.settingsPath), backups[0]), "utf8"), "{not-json");
  const settings = JSON.parse(fs.readFileSync(layout.settingsPath, "utf8"));
  assert.equal(settings.consoleUrl, bootstrap.DEFAULT_CONSOLE_URL);
  assert.equal(settings.backendCommand, result.uvPath);
  assert.equal(settings.backendCwd, layout.backendDir);
});

test("falls back to latest release redirect and direct download when GitHub API fails", { skip: !canTar }, async (t) => {
  const work = makeTemp(t, "pallas-install-fallback-");
  const home = path.join(work, "home");
  const fixtures = path.join(work, "fixtures");
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(fixtures, { recursive: true });
  const releaseArchive = createReleaseArchive(fixtures);
  const uvArchive = createUvArchive(fixtures);
  const server = await startFixtureServer(t, {
    releaseArchive,
    uvArchive,
    releaseDigest: sha256File(releaseArchive),
    uvDigest: sha256File(uvArchive),
    releaseApiStatus: 403,
  });
  const logs = [];
  const result = await bootstrap.runInstall(
    installOptions(home, server.base, { log: (line) => logs.push(line) }),
  );
  assert.equal(result.reusedExisting, false);
  assert.equal(result.version, "v9.9.9");
  assert.ok(fs.existsSync(path.join(result.backendDir, "pyproject.toml")));
  assert.ok(server.requests.includes("/PallasBot/Pallas-Bot/releases/latest"));
  assert.ok(logs.some((line) => line.includes("将尝试直接下载")));
  assert.ok(logs.some((line) => line.includes("跳过下载完整性校验")));
});

test("runProcess streams output and reports nonzero exits", async () => {
  const lines = [];
  await bootstrap.runProcess(process.execPath, ["-e", "console.log('hello world')"], {
    log: (line) => lines.push(line),
    streamOutput: true,
  });
  assert.ok(lines.includes("hello world"));
  await assert.rejects(
    bootstrap.runProcess(process.execPath, ["-e", "console.error('boom'); process.exit(3)"], {}),
    (error) => /exit 3/.test(error.message) && /boom/.test(error.message),
  );
});
