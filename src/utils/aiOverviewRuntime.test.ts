import { describe, expect, it } from "vitest";
import type { LlmProviderRequestHour, LlmTaskStatsHistoryRow } from "@/api/pallasTypes";
import { averageRuntimeLatency, buildRuntimeOverview, runtimeCount } from "./aiOverviewRuntime";
import { daysWithTokenActivity } from "./aiTaskStats";

function row(date: string, hours?: Record<string, LlmProviderRequestHour>): LlmTaskStatsHistoryRow {
  return { date, ai: { source: "bot", day_key: date, by_task: {}, totals: {}, provider_request_hours: hours } };
}

describe("buildRuntimeOverview", () => {
  const history = [
    row("2026-12-14", { "09": { succeeded: 1, failed: 0, total_latency_ms: 600 } }),
    row("2026-12-15"),
    row("2026-12-16", {
      "01": { succeeded: 0, failed: 1, total_latency_ms: 5000 },
      "12": { succeeded: 8, failed: 0, total_latency_ms: 4000 },
    }),
  ];
  it("shows finished requests by Bot hour and leaves unmeasured latency missing", () => {
    const r = buildRuntimeOverview(history, "2026-12-16", "2026-12-16");
    expect(r.buckets).toHaveLength(24);
    expect(r.buckets[1]).toEqual({ label: "01:00", succeeded: 0, failed: 1, latencyMs: 5000 });
    expect(averageRuntimeLatency(r.buckets[2]!)).toBeNull();
    expect(averageRuntimeLatency(r.total)).toBe(1000);
    expect(runtimeCount(r.total)).toBe(9);
  });
  it("does not substitute today in gaps and weights days by request count", () => {
    const r = buildRuntimeOverview(history, "2026-12-14", "2026-12-16");
    expect(r.buckets.map(averageRuntimeLatency)).toEqual([600, null, 1000]);
    expect(averageRuntimeLatency(r.total)).toBe(960);
    expect(r.activeDays).toBe(2);
    const old = buildRuntimeOverview(history, "2026-12-15", "2026-12-15");
    expect(runtimeCount(old.total)).toBe(0);
    expect(averageRuntimeLatency(old.total)).toBeNull();
  });
  it("keeps failed-only dates selectable and groups long ranges without summing averages", () => {
    const failure = row("2026-12-22", { "10": { succeeded: 0, failed: 2, total_latency_ms: 6000 } });
    const r = buildRuntimeOverview([...history, failure], "2026-12-14", "2027-03-03");
    expect(r.buckets.length).toBeLessThanOrEqual(36);
    expect(averageRuntimeLatency(r.buckets[0]!)).toBe(960);
    expect(runtimeCount(r.total)).toBe(12);
    expect(daysWithTokenActivity([failure]).has(failure.date)).toBe(true);
  });
});
