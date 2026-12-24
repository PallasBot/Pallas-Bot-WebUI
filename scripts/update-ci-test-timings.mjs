// Refresh weights only from successful reports covering the entire discovery.
// Usage: node scripts/update-ci-test-timings.mjs /tmp/vitest-report.json [...]
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

function key(root, file) {
  const path = relative(root, file).replaceAll("\\", "/");
  if (path.startsWith("../") || path === "..") throw new Error(`Out-of-tree test: ${file}`);
  return path;
}

export function buildFileTimings(root, discovered, reports) {
  const expected = new Set(discovered.map(({ file }) => key(root, file)));
  if (!expected.size) throw new Error("Empty test discovery");
  const measured = new Map();
  for (const report of reports) {
    if (report.success !== true) throw new Error("Cannot use failed test report");
    for (const result of report.testResults) {
      const path = key(root, result.name);
      if (!expected.has(path) || measured.has(path)) throw new Error(`Unexpected or duplicate test: ${path}`);
      const ms = Math.round(result.endTime - result.startTime);
      if (result.status !== "passed" || !Number.isFinite(ms) || ms < 0) {
        throw new Error(`Invalid timing for ${path}`);
      }
      measured.set(path, ms);
    }
  }
  if (measured.size !== expected.size) throw new Error(`Incomplete report: ${measured.size}/${expected.size} files`);
  return Object.fromEntries([...measured].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const reports = process.argv.slice(2).map(file => JSON.parse(readFileSync(file, "utf8")));
  const discovered = JSON.parse(execFileSync(process.execPath, [
    resolve(root, "node_modules/vitest/vitest.mjs"), "list", "--filesOnly", "--json",
  ], { cwd: root, encoding: "utf8" }));
  const fileMs = buildFileTimings(root, discovered, reports);
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  const source = process.env.CI_TEST_TIMING_SOURCE || "Local full-suite Vitest JSON report";
  writeFileSync(new URL("./ci-test-timings.json", import.meta.url),
    JSON.stringify({ source, commit, fileMs }, null, 2) + "\n");
  console.log(`Updated timing snapshot for ${Object.keys(fileMs).length} files; review the diff before committing`);
}
