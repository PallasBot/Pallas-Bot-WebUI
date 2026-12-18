import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const content = (name: string) => readFileSync(resolve(process.cwd(), `src/pages/ai/${name}.tsx`), "utf8");
const costs = content("AiCostContent");
const tokenUsage = content("AiTokenContent");
const model = content("useAiStatisticsModel");
const detailCards = content("AiStatisticsDetailCards");
const calls = content("AiCallsContent");
const distribution = readFileSync(
  resolve(process.cwd(), "src/components/ai/AiUsageDistribution.tsx"),
  "utf8",
);
const compact = (value: string) => value.replace(/\s+/g, " ").trim();

describe("AI 观测明细布局", () => {
  it("模型和图片费用分别按维度切换，跟随当前币种", () => {
    expect(compact(costs)).toContain('ariaLabel="模型费用分组" value={costDimension}');
    expect(compact(costs)).toContain('ariaLabel="图片生成费用分组" value={imageCostDimension}');
    expect(compact(costs)).toContain('rows={billedTokenRows} kind="token" currency={selectedCurrency}');
    expect(compact(costs)).toContain('rows={billedImageRows} kind="image" currency={selectedCurrency}');
  });

  it("用一张用量分布卡切指标和维度，保留图片生成用量两列布局", () => {
    const imageUsage = tokenUsage.split("<StatsSectionLabel>图片生成用量</StatsSectionLabel>")[1] ?? "";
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

  it("按任务用途合并费用，并展示每百万 Token 的平均费用", () => {
    expect(detailCards).toContain("每百万 Token 平均");
    expect(model).toContain("groupBilledTokensByTaskPurpose(billing.tokenTaskRows)");
    expect(costs).toContain('showUnitCost={costDimension === "task"}');
  });

  it("在窄屏使用单列明细，保留用量占比条", () => {
    expect(detailCards).toContain("const totalVolume = rows.reduce(");
    expect(detailCards).toContain('className="divide-y divide-[var(--surface-divider)] sm:hidden"');
    expect(detailCards).toContain('className="hidden overflow-x-auto sm:block"');
    expect(detailCards).toContain("value={share}");
  });

  it("将最近错误作为最近任务面板内的提示", () => {
    expect(compact(calls)).toContain(
      'import ConsoleHint from "@/components/ConsoleHint";',
    );
    expect(calls).toContain(
      "stickerVisionData.recent.length || stickerVisionData.recent_error ? (",
    );
    expect(calls).toContain(
      '<ConsoleHint className="mb-3 border-rose-300/70 bg-rose-50/70 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">',
    );
  });
});
