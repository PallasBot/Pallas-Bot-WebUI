import { groupUsageByTaskPurpose } from "./aiUsageDistribution";
import { describe, expect, it } from "vitest";
import type { LlmTaskStatsHistoryRow, LlmTokenMetricsSlice } from "@/api/pallasTypes";
import { aggregateOverviewCosts, aggregateUsageCost, aggregateUsageRequests } from "./aiUsageDistribution";

const day = (date: string, tokens: Partial<LlmTokenMetricsSlice>): LlmTaskStatsHistoryRow => ({
  date,
  ai: {
    source: "test",
    day_key: date,
    totals: { task_ok: 300, task_fail: 20 },
    by_task: { llm_chat: { task_ok: 300 } },
    provider_stats: { OpenAI: { requests: 400 } },
    tokens: { source: "ledger", day_key: date, total_tokens: 20, prompt_tokens: 18, completion_tokens: 2, by_task: {}, ...tokens },
  },
});

const start = "2026-12-14";
const end = "2026-12-15";

describe("usage metric classification", () => {
  it("aggregates only ledger counts in the selected dates and dimension", () => {
    const rows = [
      day("2026-12-13", { by_task: { llm_chat: { requests: 99 } } }),
      day(start, { by_task: { llm_chat: { requests: 4 }, other: { requests: 2 } }, by_provider: { OpenAI: { requests: 6 } } }),
      day(end, { by_task: { llm_chat: { requests: 2 }, old: { total_tokens: 25 }, invalid: { requests: -1 } }, by_provider: { Other: { requests: 2 } } }),
    ];
    expect(aggregateUsageRequests(rows, start, end, "by_task")).toEqual([{ key: "llm_chat", value: 6 }, { key: "other", value: 2 }]);
    expect(aggregateUsageRequests(rows, start, end, "by_provider")).toEqual([{ key: "OpenAI", value: 6 }, { key: "Other", value: 2 }]);
    expect(aggregateUsageRequests(rows, start, end, "by_model")).toEqual([]);
  });

  it("does not mix currencies or treat groups without costs as free", () => {
    const rows = [
      day("2026-12-13", { cost_currency: "CNY", by_model: { paid: { cost_total: 99 } } }),
      day(start, { cost_currency: "CNY", by_model: { paid: { cost_total: 2.5 }, freeOrUnknown: { requests: 1 }, odd: { cost_total: 0 } } }),
      day(end, { cost_currency: "usd", by_model: { paid: { requests: 2 }, foreign: { cost_total: 2 } } }),
      day(end, { by_model: { legacy: { cost_total: 1 } } }),
    ];
    const result = aggregateUsageCost(rows, start, end, "by_model");
    expect(result.currencies).toHaveLength(3);
    expect(result.currencies).toContainEqual({ currency: "CNY", rows: [{ key: "paid", value: 2.5 }] });
    expect(result.currencies).toContainEqual({ currency: "USD", rows: [{ key: "foreign", value: 2 }] });
    expect(result.currencies).toContainEqual({ currency: "", rows: [{ key: "legacy", value: 1 }] });
    expect(result.groupsWithoutCost).toBe(1);
  });

  it("distinguishes an entirely unpriced range from absence of data", () => {
    const rows = [day(start, { by_task: { llm_chat: { total_tokens: 9, cost_total: 0 } } })];
    expect(aggregateUsageCost(rows, start, end, "by_task")).toEqual({ currencies: [], groupsWithoutCost: 1 });
    expect(aggregateUsageCost(undefined, start, end, "by_task")).toEqual({ currencies: [], groupsWithoutCost: 0 });
  });
});

it("groups recorded work by role and does not turn legacy route labels into reply tasks", () => {
  expect(groupUsageByTaskPurpose([
    { key: "llm_chat", value: 12 },
    { key: "drunk", value: 3 },
    { key: "memory_session_summary", value: 5 },
    { key: "memory_tool_summary", value: 1 },
    { key: "turn_decision", value: 9 },
    { key: "plain_llm_chat", value: 2 },
  ])).toEqual([
    { key: "对话回复", value: 15 },
    { key: "回复决策", value: 9 },
    { key: "会话摘要", value: 5 },
    { key: "其他模型任务", value: 2 },
    { key: "工具结果摘要", value: 1 },
  ]);
});

it("keeps overview costs separate by currency and within the displayed dates", () => {
  const rows = [
    day("2026-12-13", { cost_currency: "CNY", cost_total: 99 }),
    day(start, { cost_currency: "cny", cost_total: 2 }),
    day(end, { cost_currency: "CNY", cost_total: 3 }),
    day(end, { cost_currency: "USD", cost_total: 4 }),
    day(end, { cost_total: 1 }),
  ];
  expect(aggregateOverviewCosts(rows, start, end)).toEqual([
    { key: "CNY", value: 5 }, { key: "USD", value: 4 }, { key: "币种未标注", value: 1 },
  ]);
});
