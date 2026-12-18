/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { releaseNotesToSafeHtml } from "../src/utils/releaseNotesHtml";
import { setupReadmeCodeCopyButtons } from "../src/utils/readmeCodeCopy";

vi.mock("@/utils/clipboard", () => ({
  copyTextToClipboard: vi.fn(async () => true),
}));

/** 摘自 Bot `.github/workflows/release.yml` 发版说明片段 */
const BOT_RELEASE_SNIPPET = `
## Docker

\`\`\`bash
docker pull pallasbot/pallas-bot:v4.0.2
\`\`\`

## WebUI

| 方式 | 说明 |
| --- | --- |
| 自动 | 本地尚无 \`data/pb_webui/public\` 时，启动会从本仓库 Release 拉取并解压 |
| 手动 | 将本附件解压到仓库根下的 \`data/pb_webui/\` |
| 控制台 | 「更新」页可检查并应用同名 \`dist.zip\` |

\`\`\`bash
unzip -d data/pb_webui dist.zip
\`\`\`
`;

describe("releaseNotesToSafeHtml", () => {
  it("keeps GFM tables from Bot release notes", () => {
    const html = releaseNotesToSafeHtml(BOT_RELEASE_SNIPPET);
    expect(html).toContain("<table>");
    expect(html).toContain("<th>");
    expect(html).toContain("<td>");
    expect(html).toContain("自动");
    expect(html).toContain("控制台");
  });

  it("keeps fenced command code blocks", () => {
    const html = releaseNotesToSafeHtml(BOT_RELEASE_SNIPPET);
    expect(html).toContain("<pre>");
    expect(html).toContain("<code");
    expect(html).toContain("docker pull pallasbot/pallas-bot:v4.0.2");
    expect(html).toContain("unzip -d data/pb_webui dist.zip");
  });

  it.each(["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"])("renders %s as a GitHub alert", (kind) => {
    const root = document.createElement("div");
    root.innerHTML = releaseNotesToSafeHtml(`> [!${kind}]\n> **内容**\n> 第二行`);
    const alert = root.querySelector(`.readme-alert--${kind.toLowerCase()}`);
    expect(alert?.querySelector(".readme-alert__title")?.textContent)
      .toBe(kind[0] + kind.slice(1).toLowerCase());
    expect(alert?.querySelector("strong")?.textContent).toBe("内容");
    expect(alert?.querySelector("br")).not.toBeNull();
    expect(alert?.textContent).not.toContain(`[!${kind}]`);
  });

  it("keeps release commit links and sanitizes alert contents", () => {
    const root = document.createElement("div");
    root.innerHTML = releaseNotesToSafeHtml(
      "> [!IMPORTANT]\n> 请先更新至 [d937274fec691aea91b8e87b3f64c9b7ac312ee4](https://github.com/PallasBot/Pallas-Bot/commit/d937274fec691aea91b8e87b3f64c9b7ac312ee4) 或更高版本。\n>\n> <script>alert(1)</script><img src=x onerror=alert(1)>[点击](javascript:alert%281%29)\n\n> 普通引用\n\n```md\n> [!NOTE]\n> code\n```",
    );
    const alert = root.querySelector(".readme-alert--important")!;
    const commitLink = alert.querySelector("a.update-page__commit-link");
    expect(commitLink?.textContent).toBe("d937274…");
    expect(commitLink?.getAttribute("target")).toBe("_blank");
    expect(commitLink?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(alert.querySelector("script, img, [onerror], [href^='javascript:']")).toBeNull();
    expect(root.querySelector("blockquote")?.textContent).toContain("普通引用");
    expect(root.querySelector("pre")?.textContent).toContain("> [!NOTE]");
    expect(root.querySelectorAll(".readme-alert")).toHaveLength(1);
  });

  it("fenced blocks can be enhanced with copy buttons after mount", () => {
    const html = releaseNotesToSafeHtml(BOT_RELEASE_SNIPPET);
    const root = document.createElement("div");
    root.innerHTML = html;
    const teardown = setupReadmeCodeCopyButtons(root);
    expect(root.querySelectorAll(".readme-code-block").length).toBe(2);
    const btn = root.querySelector(".readme-code-block__copy");
    expect(btn?.getAttribute("aria-label")).toBe("复制代码");
    expect(btn?.querySelector("svg")).not.toBeNull();
    teardown();
  });
});
