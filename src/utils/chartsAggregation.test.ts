import { describe, expect, it } from "vitest";
import type { ConsoleDailyStatRow, MessageStatsData, PluginRunStatsData } from "@/api/pallasTypes";
import { aggregateDailyChartRows, chartMessageCounters, chartPluginCounters } from "./chartsAggregation";

describe("dashboard totals across Bot accounts", () => {
  it("sums each day and Bot once, without summing distinct group counts", () => {
    const first: ConsoleDailyStatRow = { date: "2026-12-18", self_id: "10", received: 20, sent: 4, matcher_runs: 8, api_calls: 10, active_groups: 5 };
    const second = { ...first, self_id: "11", received: 40, active_groups: 7 };
    expect(aggregateDailyChartRows([first, second, first])).toEqual([
      { date: "2026-12-18", self_id: "all", received: 60, sent: 8, matcher_runs: 16, api_calls: 20 },
    ]);
  });

  it("adds live counters without counting one Bot twice", () => {
    const first = { self_id: "10", connection_key: "a", received: 20, sent: 10, today_received: 7, today_sent: 3, today_api_calls: 2 };
    const second = { ...first, self_id: "11", connection_key: "b", today_received: 8, today_api_calls: 4 };
    const data: MessageStatsData = { total_received: 40, total_sent: 20, bots: [first, second, { ...first, connection_key: "extra" }] };
    expect(chartMessageCounters(data)).toEqual({ today_received: 15, today_sent: 6, today_api_calls: 6 });
    expect(chartMessageCounters(data, 11)).toEqual(second);
    expect(chartMessageCounters(data, 12)).toBeNull();
  });

  it("adds plugin rank counters and matching time buckets for different Bots", () => {
    const first: PluginRunStatsData["bots"][number] = {
      self_id: "10", connection_key: "a", runs: 12, runs_today: 5, errors: 2, errors_today: 1,
      plugins: [{ name: "ping", runs: 12, runs_today: 5, errors: 2, errors_today: 1 }],
      matcher_runs_by_plugin: [{ plugin: "ping", points: [{ at: 1, total: 5 }, { at: 2, total: 2 }] }],
    };
    const second = { ...first, self_id: "11", connection_key: "b", matcher_runs_by_plugin: [{ plugin: "ping", points: [{ at: 1, total: 3 }] }] };
    const data: PluginRunStatsData = { total_runs: 24, total_errors: 4, total_runs_today: 10, total_errors_today: 2, bots: [first, second] };
    expect(chartPluginCounters(data)).toEqual({
      runs_today: 10, errors_today: 2,
      plugins: [{ name: "ping", runs_today: 10 }],
      matcher_runs_by_plugin: [{ plugin: "ping", points: [{ at: 1, total: 8 }, { at: 2, total: 2 }] }],
    });
  });
});
