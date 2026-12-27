import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const chartsPage = readFileSync(resolve(process.cwd(), "src/pages/ChartsPage.tsx"), "utf8");
const appStyles = readFileSync(resolve(process.cwd(), "src/styles/console/charts-route.css"), "utf8");
const selectStyles = readFileSync(resolve(process.cwd(), "src/components/ui/select.tsx"), "utf8");
const controlStyles = readFileSync(resolve(process.cwd(), "src/styles/console/control-foundation.css"), "utf8");

describe("入站调度看板布局", () => {
  it("让近期压力在趋势图下方独占整行", () => {
    expect(chartsPage).toMatch(/<section[^>]*className="[^"]*charts-page__ingress-pressure-panel[^"]*"[^>]*aria-label="近期压力"/);
    expect(appStyles).toContain(".charts-page__ingress-pressure-panel { grid-column: 1 / -1; }");
  });

  it("让时间范围选择器使用共享控制台边框与紧凑控件规格", () => {
    expect(chartsPage).toContain('import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";');
    expect(chartsPage).toContain('charts-page__ingress-actions console-control-row console-control-row--compact');
    expect(chartsPage).toMatch(/<SelectTrigger[^>]+className="charts-page__ingress-window[^"]*"[^>]+aria-label="入站历史时间范围"/);
    expect(selectStyles).toContain("border-[var(--control-edge)]");
    expect(controlStyles).toContain("--console-row-control-height: var(--console-compact-row-height, 36px);");
  });
});
