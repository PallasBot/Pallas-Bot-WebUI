import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const WEBUI = "https://github.com/PallasBot/Pallas-Bot-WebUI";
const BOT = "https://github.com/PallasBot/Pallas-Bot";
const SHA = /^[0-9a-f]{40}$/;
const LIMIT = 10;

function titleMarkdown(value) {
  return value.replace(/[\\`*_{}\[\]()!#~|]/g, "\\$&").replace(/[&<>"'@]/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "@": "&#64;",
  })[char]);
}

export function renderDevReleaseNotes({ before, after, minBot, cwd = process.cwd() }) {
  if (!SHA.test(after ?? "") || !SHA.test(minBot ?? "")) throw new Error("Expected full WebUI and Bot commit SHAs");
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
  let hasRange = false;
  if (SHA.test(before ?? "") && before !== after && !/^0+$/.test(before)) {
    try {
      git("merge-base", "--is-ancestor", before, after);
      hasRange = true;
    } catch (error) {
      if (![1, 128].includes(error.status)) throw error;
      // 刚创建或重写分支时没有可靠的上一版本，只描述当前提交。
    }
  }
  const revisions = hasRange ? before + ".." + after : after;
  const rows = git("log", "--first-parent", "-n", String(hasRange ? LIMIT + 1 : 1), "--format=%H%x09%s", revisions)
    .split("\n").filter(Boolean);
  const formatCommit = ([url, sha]) => "[`" + sha.slice(0, 7) + "`](" + url + "/commit/" + sha + ")";
  const notes = [
    "WebUI 开发版 " + formatCommit([WEBUI, after]) + "，仅手动安装，不会替代正式版。",
    "",
    "## 本次提交",
    "",
    ...rows.slice(0, LIMIT).map(row => {
      const sha = row.slice(0, 40);
      const title = row.slice(41).trim() || "未填写提交说明";
      return "- " + titleMarkdown(title) + " · " + formatCommit([WEBUI, sha]);
    }),
    "",
  ];
  if (hasRange) notes.push("[查看完整变更](" + WEBUI + "/compare/" + before + "..." + after + ")", "");
  notes.push("> [!NOTE]", "> 安装要求：Bot 至少为 " + formatCommit([BOT, minBot]) + "。", "");
  return notes.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { before } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const manifest = JSON.parse(readFileSync(process.argv[2], "utf8"));
  process.stdout.write(renderDevReleaseNotes({ before, after: process.env.GITHUB_SHA, minBot: manifest.requires.bot.min_commit }));
}
