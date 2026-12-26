import type { DbOverviewData, DbStorageUsage, DbTablesData } from "@/api/pallasTypes";

export interface StorageRow {
  name: string;
  document: string | null;
  count: number | null;
  countEstimated: boolean;
  browseable: boolean;
  sizeBytes: number | null;
}

export function isMongoOverview(overview: DbOverviewData | null): overview is Extract<DbOverviewData, { backend: "mongodb" }> {
  return overview?.backend === "mongodb" && "collections" in overview;
}

export function isSqlOverview(overview: DbOverviewData | null): overview is Extract<DbOverviewData, { backend: "postgres" | "sqlite" }> {
  return (overview?.backend === "postgres" || overview?.backend === "sqlite") && "tables" in overview;
}

export function normalizeStorageBackend(backend: string | undefined): string | undefined {
  if (backend === "postgres" || backend === "pg") return "postgresql";
  if (backend === "mongo") return "mongodb";
  return backend;
}

export function buildStorageRows(overview: DbOverviewData | null, meta: DbTablesData["tables"], usage: DbStorageUsage | null): StorageRow[] {
  const rows = new Map<string, StorageRow>();
  if (isMongoOverview(overview)) {
    for (const entry of overview.collections) rows.set(entry.name, {
      name: entry.name, document: entry.document, count: entry.count, countEstimated: Boolean(entry.count_estimated),
      browseable: false, sizeBytes: null,
    });
  } else if (isSqlOverview(overview)) {
    for (const entry of overview.tables) rows.set(entry.table, {
      name: entry.table, document: null, count: entry.count, countEstimated: Boolean(entry.count_estimated),
      browseable: false, sizeBytes: null,
    });
  }
  for (const entry of meta) {
    const previous = rows.get(entry.name);
    rows.set(entry.name, {
      name: entry.name, document: previous?.document ?? null, count: entry.count ?? previous?.count ?? null,
      countEstimated: entry.count_estimated ?? previous?.countEstimated ?? false,
      browseable: Boolean(entry.browseable), sizeBytes: null,
    });
  }
  for (const table of usage?.tables ?? []) {
    const previous = rows.get(table.name);
    rows.set(table.name, {
      name: table.name, document: previous?.document ?? null, count: previous?.count ?? null,
      countEstimated: previous?.countEstimated ?? false, browseable: previous?.browseable ?? false,
      sizeBytes: table.size_bytes,
    });
  }
  return [...rows.values()].sort((a, b) => (b.sizeBytes ?? -1) - (a.sizeBytes ?? -1));
}

export function storagePercent(bytes: number | null, total: number | null | undefined): { value: number; label: string } | null {
  if (bytes == null || total == null || total <= 0 || bytes < 0) return null;
  const value = Math.min(100, bytes / total * 100);
  return { value, label: value > 0 && value < 0.1 ? "<0.1%" : `${value.toFixed(1)}%` };
}
