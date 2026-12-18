// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { readmeMarkdownToSafeHtml } from "./pluginReadme";
import "./releaseNotesHtml"; // The release renderer must not change README relative links.

function render(markdown: string, repositoryUrl?: string) {
  const root = document.createElement("div");
  root.innerHTML = readmeMarkdownToSafeHtml(markdown, repositoryUrl);
  return root;
}

describe("GitHub README alerts", () => {
  it.each(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"])("renders %s as a distinct alert", (kind) => {
    const root = render(`> [!${kind}]\n> **内容**\n> 第二行`);
    const alert = root.querySelector(`.readme-alert--${kind.toLowerCase()}`);
    expect(alert?.querySelector(".readme-alert__title")?.textContent).toBe(kind[0] + kind.slice(1).toLowerCase());
    expect(alert?.querySelector("strong")?.textContent).toBe("内容");
    expect(alert?.querySelector("br")).not.toBeNull();
    expect(alert?.textContent).not.toContain(`[!${kind}]`);
  });

  it("keeps links, separate paragraphs, lists, code and nested quotes", () => {
    const root = render("> [!TIP]\n> [文档][ref]\n>\n> - 项目\n>\n> ```sh\n> echo hello\n> ```\n>\n> > 嵌套引用\n\n[ref]: docs/install.md",
      "https://github.com/PallasBot/example");
    const alert = root.querySelector(".readme-alert")!;
    expect(alert.querySelector("a")?.getAttribute("href")).toBe("https://github.com/PallasBot/example/blob/main/docs/install.md");
    expect(alert.querySelector("li")?.textContent).toBe("项目");
    expect(alert.querySelector("pre > code")?.textContent).toBe("echo hello\n");
    expect(alert.querySelector("blockquote")?.textContent).toContain("嵌套引用");
  });

  it("does not transform code, nested alerts, escaped markers, inline markers or normal quotes", () => {
    const root = render([
      "```md\n> [!WARNING]\n> code\n```",
      "> \\[!NOTE]\n> escaped",
      "> [!CAUTION] inline",
      "> normal\n> [!WARNING]",
      "> > [!NOTE]\n> > nested",
      "- list\n  > [!NOTE]\n  > nested list",
      "> [!UNKNOWN]\n> other",
    ].join("\n\n"));
    expect(root.querySelector(".readme-alert")).toBeNull();
    expect(root.querySelector("pre")?.textContent).toContain("> [!WARNING]");
    expect(root.querySelectorAll("blockquote").length).toBeGreaterThan(4);
  });

  it("preserves the sanitizer for untrusted alert content", () => {
    const root = render("> [!CAUTION]\n> <img src=x onerror=alert(1)> [点击](javascript:alert%281%29)\n> <script>alert(1)</script>");
    const alert = root.querySelector(".readme-alert")!;
    expect(alert.querySelector("script")).toBeNull();
    expect(alert.querySelector("img")?.hasAttribute("onerror")).toBe(false);
    expect(alert.querySelector("a")?.hasAttribute("href")).toBe(false);
  });
});
