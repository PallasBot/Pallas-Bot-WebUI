import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const page = readFileSync(
  resolve(process.cwd(), "src/pages/ai/AiStatisticsPage.tsx"),
  "utf8",
);
const distribution = readFileSync(
  resolve(process.cwd(), "src/components/ai/AiUsageDistribution.tsx"),
  "utf8",
);
const compact = (value: string) => value.replace(/\s+/g, " ").trim();

describe("AI 观测明细布局", () => {
  it("让 Token 和画画的三张明细表按两列换行", () => {
    const tokenDetails = page.match(
      /<StatsSectionLabel>Token 明细<\/StatsSectionLabel>[\s\S]*?<\/div>\n\n            \{hasDrawInRange/,
    )?.[0];
    const imageDetails = page.match(
      /<StatsSectionLabel>画画明细<\/StatsSectionLabel>[\s\S]*?<\/div>\n            \) : null}/,
    )?.[0];

    expect(compact(tokenDetails)).toContain(
      'className="console-panel-grid grid-cols-1 lg:grid-cols-2"',
    );
    expect(compact(imageDetails)).toContain(
      'className="console-panel-grid grid-cols-1 lg:grid-cols-2"',
    );
  });

  it("用一张用量分布卡切指标和维度，保留画画用量两列布局", () => {
    const imageUsage = page.match(
      /<StatsSectionLabel>画画用量<\/StatsSectionLabel>[\s\S]*?\{activeTab === "cost"/,
    )?.[0];
    const tokenUsage = page.match(
      /activeTab === "token"[\s\S]*?\{activeTab === "cost"/,
    )?.[0];

    expect(compact(imageUsage)).toContain(
      'className="console-panel-grid grid-cols-1 lg:grid-cols-2"',
    );
    expect(compact(imageUsage)).toContain(
      'title="按模型" rows={rangeImageModelRows} emptyText="暂无模型数据" className="lg:col-span-2"',
    );
    expect(compact(tokenUsage)).toContain('<AiUsageDistribution history={historyRows} start={start} end={end}');
    expect(compact(tokenUsage)).toContain("by_task: rangeTokenTaskRows, by_model: rangeTokenModelRows, by_provider: rangeTokenProviderRows");
    expect(distribution).toContain('ariaLabel="用量分布指标"');
    expect(distribution).toContain('ariaLabel="用量分布维度"');
    expect(distribution).toContain("<UsageShareBar");
  });

  it("让费用按任务通栏展示单位成本，补充 Token 用量排行", () => {
    expect(page).toContain("每百万 Token");
    expect(compact(page)).toContain(
      'title="按任务" rows={rangeTaskCostDisplayRows} kind="token" currency={costCurrency} showUnitCost className="lg:col-span-2"',
    );
  });

  it("用量占比条丰富明细，并让费用按任务占满第二行", () => {
    expect(compact(page)).toContain("const totalVolume = rows.reduce(");
    expect(compact(page)).toContain(
      'const volume = kind === "token"',
    );
    expect(page).toContain(
      'import AiProgressBar from "@/components/ai/AiProgressBar";',
    );
    expect(page).toContain("value={share}");
    expect(page).toContain(
      'title="按模型"\n                  rows={rangeCost.tokenModelRows}\n                  kind="token"\n                  currency={costCurrency}',
    );
    expect(compact(page)).toContain(
      'title="按任务" rows={rangeTaskCostDisplayRows} kind="token" currency={costCurrency} showUnitCost className="lg:col-span-2"',
    );
    expect(compact(page)).toContain(
      'title="按模型" rows={rangeCost.imageModelRows} kind="image" currency={costCurrency} className="lg:col-span-2"',
    );
  });

  it("将最近错误作为最近任务面板内的提示", () => {
    expect(compact(page)).toContain(
      'import ConsoleHint from "@/components/ConsoleHint";',
    );
    expect(page).toContain(
      "stickerVisionData.recent.length || stickerVisionData.recent_error ? (",
    );
    expect(page).toContain(
      '<ConsoleHint className="mb-3 border-rose-300/70 bg-rose-50/70 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">',
    );
  });
});
