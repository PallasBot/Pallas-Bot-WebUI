import type {
  ConsoleDailyStatRow,
  MessageStatsData,
  PluginMatcherNamedSeries,
  PluginRunStatsData,
} from "@/api/pallasTypes";

/** API rows are keyed by day + Bot. Only additive counters can be combined. */
export function aggregateDailyChartRows(rows: readonly ConsoleDailyStatRow[]): ConsoleDailyStatRow[] {
  const byDate = new Map<string, ConsoleDailyStatRow>();
  const seen = new Set<string>();
  for (const row of rows) {
    const key = `${row.date}:${row.self_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const total = byDate.get(row.date) ?? {
      date: row.date, self_id: "all", received: 0, sent: 0, matcher_runs: 0, api_calls: 0,
    };
    total.received += row.received;
    total.sent += row.sent;
    total.matcher_runs += row.matcher_runs;
    total.api_calls = (total.api_calls ?? 0) + (row.api_calls ?? 0);
    byDate.set(row.date, total);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function uniqueAccounts<T extends { self_id: string }>(rows: readonly T[] = []): T[] {
  const ids = new Set<string>();
  return rows.filter((row) => {
    if (!row.self_id || ids.has(row.self_id)) return false;
    ids.add(row.self_id);
    return true;
  });
}

function sumAvailable(values: (number | undefined)[]): number | undefined {
  const present = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return present.length ? present.reduce((sum, value) => sum + value, 0) : undefined;
}

export function chartMessageCounters(data?: MessageStatsData, account?: number | null) {
  if (!data) return null;
  const bots = uniqueAccounts(data.bots);
  if (account != null) return bots.find((row) => row.self_id === String(account)) ?? null;
  return {
    today_received: sumAvailable(bots.map((row) => row.today_received)) ?? data.today_received,
    today_sent: sumAvailable(bots.map((row) => row.today_sent)) ?? data.today_sent,
    today_api_calls: sumAvailable(bots.map((row) => row.today_api_calls)),
  };
}

export function chartPluginCounters(data?: PluginRunStatsData, account?: number | null) {
  if (!data) return null;
  const bots = uniqueAccounts(data.bots);
  if (account != null) return bots.find((row) => row.self_id === String(account)) ?? null;
  const byPlugin = new Map<string, { name: string; runs_today: number }>();
  const buckets = new Map<string, Map<number, number>>();
  for (const bot of bots) {
    for (const { name, runs_today } of bot.plugins ?? []) {
      const count = byPlugin.get(name)?.runs_today ?? 0;
      byPlugin.set(name, { name, runs_today: count + (runs_today || 0) });
    }
    for (const { plugin, points } of bot.matcher_runs_by_plugin ?? []) {
      if (!buckets.has(plugin)) buckets.set(plugin, new Map());
      const byTime = buckets.get(plugin)!;
      for (const { at, total } of points) byTime.set(at, (byTime.get(at) ?? 0) + total);
    }
  }
  const matcher_runs_by_plugin: PluginMatcherNamedSeries[] = [...buckets].map(([plugin, byTime]) => ({
    plugin,
    points: [...byTime].sort(([a], [b]) => a - b).map(([at, total]) => ({ at, total })),
  }));
  return {
    runs_today: sumAvailable(bots.map((row) => row.runs_today)) ?? data.total_runs_today,
    errors_today: sumAvailable(bots.map((row) => row.errors_today)) ?? data.total_errors_today,
    plugins: [...byPlugin.values()],
    matcher_runs_by_plugin,
  };
}
