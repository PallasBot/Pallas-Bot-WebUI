import { describe, expect, it } from "vitest";
import type { LlmTaskStatsHistoryRow, LlmTokenMetricsSlice } from "@/api/pallasTypes";
import { aggregateGroupUsage, aggregateOverviewCosts, aggregateUsageCost, aggregateUsageRequests, groupUsageByTaskPurpose, historyForBillingCurrency } from "./aiUsageDistribution";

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

describe("group usage", () => {
  const largeId = "999999999999999997";
  const nearbyId = "999999999999999998";
  it("keeps group IDs intact, totals over the selected dates and reads tasks only from that group", () => {
    const rows = [
      day("2026-12-13", { by_group: { outside: { total_tokens: 250 } } }),
      day(start, {
        total_tokens: 25,
        by_group: { [largeId]: { total_tokens: 12 }, [nearbyId]: { total_tokens: 8 } },
        by_group_task: {
          [largeId]: { llm_chat: { total_tokens: 12 } },
          [nearbyId]: { memory_session_summary: { total_tokens: 8 } },
          orphan: { llm_chat: { total_tokens: 20 } },
        },
      }),
      day(end, {
        total_tokens: 9,
        by_group: { [largeId]: { total_tokens: 9 } },
        by_group_task: { [largeId]: { llm_chat: { total_tokens: 4 }, turn_decision: { total_tokens: 5 } } },
      }),
    ];
    const result = aggregateGroupUsage(rows, start, end, "token");
    expect(result.hasUnsplitHistory).toBe(false);
    expect(result.buckets[0]).toEqual({
      currency: "",
      groups: [{ key: largeId, value: 21 }, { key: nearbyId, value: 8 }],
      unassigned: 5,
      tasksByGroup: new Map([
        [largeId, [{ key: "llm_chat", value: 16 }, { key: "turn_decision", value: 5 }]],
        [nearbyId, [{ key: "memory_session_summary", value: 8 }]],
      ]),
    });
  });

  it("does not invent request counts or group attribution from historical snapshots", () => {
    const rows = [
      day(start, { source: "bot", by_group: {}, by_task: { llm_chat: { total_tokens: 20 } } }),
      day(start, { by_task: { llm_chat: { requests: 12 } } }),
      day(end, { by_group: {}, by_task: { llm_chat: { requests: 4 } } }),
    ];
    const { buckets, hasUnsplitHistory } = aggregateGroupUsage(rows, start, end, "requests");
    expect(hasUnsplitHistory).toBe(true);
    expect(buckets[0]).toEqual({ currency: "", groups: [], tasksByGroup: new Map(), unassigned: 4 });
    expect(aggregateGroupUsage(undefined, start, end, "requests")).toEqual({ buckets: [], hasUnsplitHistory: false });
  });

  it("keeps currency groups and their task details separate and ignores floating-point residue", () => {
    const rows = [
      day(start, {
        cost_currency: "CNY", cost_total: 0.3,
        by_group: { [largeId]: { cost_total: 0.1 }, [nearbyId]: { cost_total: 0.2 } },
        by_group_task: { [largeId]: { llm_chat: { cost_total: 0.1 } } },
      }),
      day(end, {
        cost_currency: "usd", cost_total: 0.95,
        by_group: { [largeId]: { cost_total: 0.7 } },
        by_group_task: { [largeId]: { turn_decision: { cost_total: 0.7 } } },
      }),
      day(end, { cost_total: 0.05, by_group: {} }),
    ];
    const { buckets } = aggregateGroupUsage(rows, start, end, "cost");
    expect(buckets).toHaveLength(3);
    expect(buckets.find(({ currency }) => currency === "CNY")?.unassigned).toBe(0);
    expect(buckets.find(({ currency }) => currency === "USD")?.unassigned).toBe(0.25);
    expect(buckets.find(({ currency }) => currency === "币种未标注")?.unassigned).toBe(0.05);
    expect(buckets.find(({ currency }) => currency === "USD")?.tasksByGroup.get(largeId)).toEqual([
      { key: "turn_decision", value: 0.7 },
    ]);
  });
});

it("partitions same-day charges and token denominators by actual model currency", () => {
  const cny = { cost_total: 1.5, total_tokens: 12, prompt_tokens: 8, completion_tokens: 4 };
  const usd = { cost_total: 2, total_tokens: 8, prompt_tokens: 6, completion_tokens: 2 };
  const parts = { CNY: cny, USD: usd };
  const rows = [day(start, {
    by_currency: parts,
    by_model: { a: { by_currency: { CNY: cny } }, b: { by_currency: { USD: usd } } },
    by_group: { "42": { by_currency: parts } },
    by_group_task: { "42": { llm_chat: { by_currency: parts } } },
  })];
  expect(aggregateOverviewCosts(rows, start, end)).toEqual([{ key: "USD", value: 2 }, { key: "CNY", value: 1.5 }]);
  expect(aggregateUsageCost(rows, start, end, "by_model").currencies).toEqual([
    { currency: "CNY", rows: [{ key: "a", value: 1.5 }] },
    { currency: "USD", rows: [{ key: "b", value: 2 }] },
  ]);
  const selected = historyForBillingCurrency(rows, "USD")?.[0]?.ai?.tokens;
  expect(selected?.total_tokens).toBe(8);
  expect(selected?.by_model).not.toHaveProperty("a");
  expect(selected?.by_model?.b?.cost_total).toBe(2);
  expect(aggregateGroupUsage(rows, start, end, "cost").buckets.map(({ currency, groups }) => ({ currency, groups }))).toEqual([
    { currency: "CNY", groups: [{ key: "42", value: 1.5 }] },
    { currency: "USD", groups: [{ key: "42", value: 2 }] },
  ]);
});
