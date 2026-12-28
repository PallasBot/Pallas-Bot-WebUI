import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const root = resolve(process.cwd());
const pkgPath = resolve(root, "package.json");
const distDir = resolve(root, "dist");
const outPath = resolve(distDir, "console-version.json");

async function runGit(args) {
  try {
    const { stdout } = await execFileAsync("git", args, { cwd: root });
    return stdout.trim();
  } catch {
    return "";
  }
}

export async function resolveConsoleVersionMetadata({
  packageVersion,
  env = process.env,
  runGit: git = runGit,
}) {
  const configuredCommit = String(env.GIT_COMMIT || "").trim();
  const head = await git(["rev-parse", "HEAD"]);
  const commit = head || configuredCommit || "local";
  const explicitVersion = String(env.CONSOLE_VERSION || "").trim();
  const tags = head ? await git(["tag", "--points-at", "HEAD"]) : "";
  const tag = tags.split("\n").find(t => /^v\d+\.\d+\.\d+$/.test(t) && (!explicitVersion || t === explicitVersion));
  const dirty = head && await git(["status", "--porcelain", "--", ".", ":(exclude).bot-compat"]);
  const known = /^[a-f0-9]{40}$/i.test(commit);
  // Published development builds identify their exact source independently of package.json.
  if (/^dev-[0-9a-f]{40}$/.test(explicitVersion)) {
    if (dirty || explicitVersion !== `dev-${commit}`) {
      throw new Error("Development WebUI builds require the matching clean source commit");
    }
    return {
      version: explicitVersion,
      commit,
      channel: "development",
      build_time: env.BUILD_TIME?.trim() || new Date().toISOString(),
    };
  }
  if (/^v\d+\.\d+\.\d+$/.test(explicitVersion) && (!tag || dirty || (configuredCommit && head !== configuredCommit))) {
    throw new Error("Release WebUI builds require the matching clean source commit");
  }
  const channel = dirty ? "modified" : !known ? "unknown" : tag ? "release" : "development";
  const latest = !explicitVersion && !tag && head ? await git(["describe", "--tags", "--abbrev=0", "--match", "v[0-9]*.[0-9]*.[0-9]*"]) : "";
  const base = explicitVersion || tag || (/^v\d+\.\d+\.\d+$/.test(latest) && latest) || packageVersion || "0.0.0";
  const version = channel === "release" ? base : `${base}-dev${known ? `+${commit.slice(0, 7)}` : ""}`;
  return { version, commit, channel, build_time: env.BUILD_TIME?.trim() || new Date().toISOString() };
}

async function main() {
  const pkgRaw = await readFile(pkgPath, "utf8");
  const pkg = JSON.parse(pkgRaw);

  const metadata = await resolveConsoleVersionMetadata({ packageVersion: pkg.version });

  await mkdir(distDir, { recursive: true });
  await writeFile(
    outPath,
    `${JSON.stringify(metadata, null, 2)}\n`,
    "utf8",
  );
  console.log(`[write-console-version] ${outPath}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error("[write-console-version] failed:", err);
    process.exitCode = 1;
  });
}
