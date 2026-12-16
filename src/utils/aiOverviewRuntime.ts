import type { LlmTaskStatsHistoryRow } from "@/api/pallasTypes";

const DAY_MS = 86_400_000;
export type RuntimeBucket = { label: string; succeeded: number; failed: number; latencyMs: number };

function emptyBucket(label: string): RuntimeBucket {
  return { label, succeeded: 0, failed: 0, latencyMs: 0 };
}

function safeNumber(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : 0;
}

export function runtimeCount(bucket: RuntimeBucket): number {
  return bucket.succeeded + bucket.failed;
}

export function averageRuntimeLatency(bucket: RuntimeBucket): number | null {
  const count = runtimeCount(bucket);
  return count > 0 ? bucket.latencyMs / count : null;
}

export function buildRuntimeOverview(
  rows: LlmTaskStatsHistoryRow[] | undefined,
  start: string,
  end: string,
) {
  const hourly = start === end;
  const startMs = Date.parse(start);
  const endMs = Date.parse(end);
  const days = Math.round((endMs - startMs) / DAY_MS) + 1;
  const daysPerBucket = Math.max(1, Math.ceil(days / 36));
  const shortDay = (i: number) => new Date(startMs + i * DAY_MS).toISOString().slice(5, 10).replace("-", "/");
  const buckets = Array.from(
    { length: hourly ? 24 : Math.ceil(days / daysPerBucket) },
    (_, i) => {
      if (hourly) return emptyBucket(`${String(i).padStart(2, "0")}:00`);
      const first = i * daysPerBucket;
      const last = Math.min(days - 1, first + daysPerBucket - 1);
      return emptyBucket(first === last ? shortDay(first) : `${shortDay(first)}–${shortDay(last)}`);
    },
  );
  const activeDays = new Set<string>();
  for (const row of rows ?? []) {
    if (row.date < start || row.date > end) continue;
    const dayIndex = Math.floor((Date.parse(row.date) - startMs) / DAY_MS / daysPerBucket);
    for (const [key, hour] of Object.entries(row.ai?.provider_request_hours ?? {})) {
      if (!/^(?:[01]\d|2[0-3])$/.test(key) || !hour) continue;
      const bucket = buckets[hourly ? Number(key) : dayIndex];
      const succeeded = safeNumber(hour.succeeded);
      const failed = safeNumber(hour.failed);
      if (!bucket || succeeded + failed === 0) continue;
      activeDays.add(row.date);
      bucket.succeeded += succeeded;
      bucket.failed += failed;
      bucket.latencyMs += safeNumber(hour.total_latency_ms);
    }
  }
  const total = buckets.reduce((acc, bucket) => {
    acc.succeeded += bucket.succeeded;
    acc.failed += bucket.failed;
    acc.latencyMs += bucket.latencyMs;
    return acc;
  }, emptyBucket(""));
  return { buckets, total, hourly, daysPerBucket, activeDays: activeDays.size };
}
