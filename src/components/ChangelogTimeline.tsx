import { useMemo } from "react";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import { releaseNotesToSafeHtml } from "@/utils/releaseNotesHtml";
import "@/styles/event-timeline.css";

const sections = new Map([
  ["Added", ["新增", "success"]],
  ["Fixed", ["修复", "info"]],
  ["Changed", ["调整", "neutral"]],
  ["Removed", ["移除", "error"]],
  ["更新公告", ["更新公告", "info"]],
  ["提交明细", ["提交明细", "neutral"]],
]);

// Group only top-level release headings after Markdown rendering and sanitization.
export function groupReleases(root: HTMLElement) {
  const timeline = document.createElement("div");
  timeline.className = "event-timeline changelog-timeline";
  let release: HTMLDetailsElement | undefined;
  for (const node of Array.from(root.childNodes)) {
    const text = node.textContent?.trim() ?? "";
    const version = node.nodeName === "H2" && /^(\[[^\]]+\]|v?\d+\.\d+(?:\.\d+)?(?:-[\w.]+)?|\d{4}-\d{2}-\d{2}|未知日期|Unreleased)(?:\s+[-–—]\s+(.+))?$/i.exec(text);
    if (version) {
      if (!release) node.before(timeline);
      release = document.createElement("details");
      release.open = !timeline.childElementCount;
      const summary = document.createElement("summary");
      const title = version[1].replace(/^\[|\]$/g, "");
      const link = node instanceof HTMLElement && node.querySelector("a");
      if (link) summary.append(link);
      else summary.textContent = title.toLowerCase() === "unreleased" ? "未发布" : title;
      if (version[2]) {
        const date = document.createElement("span");
        date.textContent = version[2];
        summary.append(date);
      }
      release.append(summary);
      timeline.append(release);
      node.remove();
    } else if (release) {
      if (node.nodeName === "P" && /^…（已截断|^…（仅展示最近/.test(text)) break;
      const section = node.nodeName === "H3" && sections.get(text);
      if (section && node instanceof HTMLElement) {
        node.classList.add("event-tag");
        node.dataset.tone = section[1];
        node.textContent = section[0];
      }
      release.append(node);
    }
  }
}

export default function ChangelogTimeline({ markdown }: { markdown: string }) {
  const html = useMemo(() => releaseNotesToSafeHtml(markdown), [markdown]);
  return <ReadmeMarkdown html={html} enhance={groupReleases}
    className="update-page__release-notes-body update-page__release-notes-body--md update-page__release-notes-body--dialog" />;
}
