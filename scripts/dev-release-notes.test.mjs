import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { renderDevReleaseNotes } from "./dev-release-notes.mjs";

const minBot = "1".repeat(40);

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "webui-dev-notes-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.email=test@example.invalid", "-c", "user.name=Test", ...args],
    { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("init", "--quiet");
  const commit = title => {
    git("commit", "--quiet", "--allow-empty", "-m", title);
    return git("rev-parse", "HEAD");
  };
  return { cwd, git, commit };
}

test("lists only the pushed commits, with ordinary Markdown, links and Bot minimum", t => {
  const { cwd, commit } = fixture(t);
  const before = commit("上一次开发版");
  const first = commit("feat: 优化复读概览");
  const after = commit("fix: 调整任务状态");
  const notes = renderDevReleaseNotes({ before, after, minBot, cwd });
  assert.match(notes, /仅手动安装/);
  assert.match(notes, /## 本次提交/);
  assert.match(notes, /- fix: 调整任务状态/);
  assert.match(notes, /- feat: 优化复读概览/);
  assert.ok(notes.includes("/commit/" + first));
  assert.ok(notes.includes("/compare/" + before + "..." + after));
  assert.ok(notes.includes("PallasBot/Pallas-Bot/commit/" + minBot));
  assert.doesNotMatch(notes, /上一次开发版/);
});

test("zero, missing or unrelated base falls back to only the current commit", t => {
  const { cwd, git, commit } = fixture(t);
  const trunk = commit("旧历史");
  const after = commit("当前提交");
  git("checkout", "--detach", trunk);
  const unrelated = commit("另一分支");
  for (const before of ["0".repeat(40), "2".repeat(40), unrelated, after, undefined]) {
    const notes = renderDevReleaseNotes({ before, after, minBot, cwd });
    assert.match(notes, /- 当前提交/);
    assert.doesNotMatch(notes, /旧历史|另一分支|查看完整变更/);
  }
});

test("keeps a large batch short and displays unusual titles as plain text", t => {
  const { cwd, commit } = fixture(t);
  const before = commit("基线");
  for (let i = 1; i <= 11; i++) commit("变更 " + i);
  const after = commit("文案 <details> @team [示例](javascript:example)");
  const notes = renderDevReleaseNotes({ before, after, minBot, cwd });
  assert.equal(notes.split("\n").filter(line => line.startsWith("- ")).length, 10);
  assert.match(notes, /查看完整变更/);
  assert.doesNotMatch(notes, /变更 1 ·|<details>|@team/);
  assert.ok(notes.includes("&lt;details&gt; &#64;team \\[示例\\]\\(javascript:example\\)"));
});
