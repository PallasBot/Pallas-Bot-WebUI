import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const appCss = readFileSync(fileURLToPath(new URL("./charts-route.css", import.meta.url)), "utf8");

describe("入站调度标题栏窄屏样式", () => {
  it("标题与操作区允许窄屏安全换行，操作区占满可用宽度", () => {
    const baseRule = appCss.indexOf(".charts-page__ingress-header {\n  display: flex;");
    const mobileRule = appCss.lastIndexOf("@media (max-width: 560px) {\n  .charts-page__ingress-header {");

    expect(baseRule).toBeGreaterThan(-1);
    expect(mobileRule).toBeGreaterThan(baseRule);
    const mobileStyles = appCss.slice(mobileRule, mobileRule + 360);
    expect(mobileStyles).toContain("flex-wrap: wrap;");
    expect(mobileStyles).toContain("flex: 1 1 100%;");
    expect(mobileStyles).toContain("justify-content: flex-start;");
    expect(mobileStyles).toContain("margin-inline-start: auto;");
    expect(appCss).not.toContain("margin: -4px -6px -4px 0;");
  });
});
