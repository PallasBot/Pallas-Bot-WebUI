import { describe, expect, it } from "vitest";
import type { DbStorageUsage } from "@/api/pallasTypes";
import { buildStorageRows, isSqlOverview, normalizeStorageBackend, storagePercent } from "./storageModel";

const usage: DbStorageUsage = {
  backend: "sqlite", scope: "sqlite_files", total_bytes: 8192, known_table_bytes: 2048, measured_at: 1,
  tables_complete: false, tables: [{ name: "llm_memory_entry", size_bytes: 2048 }, { name: "message", size_bytes: null }],
  sqlite_files: { database_bytes: 4096, wal_bytes: 4096, shm_bytes: 0 },
};

describe("database usage display model", () => {
  it("combines measured tables with existing counts, without adding browsing or fabricated counts", () => {
    const overview = { backend: "sqlite" as const, tables: [{ table: "message", count: 12, count_estimated: true }] };
    expect(isSqlOverview(overview)).toBe(true);
    const rows = buildStorageRows(overview, [{ name: "message", browseable: false }, { name: "bot_config", count: 1, browseable: true }], usage);
    expect(rows).toEqual([
      { name: "llm_memory_entry", count: null, document: null, countEstimated: false, browseable: false, sizeBytes: 2048 },
      { name: "message", count: 12, document: null, countEstimated: true, browseable: false, sizeBytes: null },
      { name: "bot_config", count: 1, document: null, countEstimated: false, browseable: true, sizeBytes: null },
    ]);
    expect(buildStorageRows(overview, [], null)).toHaveLength(1);
  });
  it("keeps zero separate from unavailable and computes shares against table bytes only", () => {
    expect(storagePercent(null, 2048)).toBeNull();
    expect(storagePercent(0, 2048)).toEqual({ value: 0, label: "0.0%" });
    expect(storagePercent(2048, usage.known_table_bytes)).toEqual({ value: 100, label: "100.0%" });
    expect(storagePercent(1, 2048)?.label).toBe("<0.1%");
    expect(storagePercent(0, 0)).toBeNull();
    expect(normalizeStorageBackend("postgres")).toBe("postgresql");
  });
});
