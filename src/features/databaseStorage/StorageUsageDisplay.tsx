import type { DbStorageUsage } from "@/api/pallasTypes";
import { formatBackupBytes } from "@/utils/dbBackupFormat";
import { storagePercent } from "./storageModel";

export function StorageUsageSummary({ usage, loading, error, unsupported }: {
  usage: DbStorageUsage | null;
  loading: boolean;
  error: boolean;
  unsupported: boolean;
}) {
  const value = usage?.total_bytes != null ? formatBackupBytes(usage.total_bytes)
    : usage?.known_table_bytes != null ? `≥${formatBackupBytes(usage.known_table_bytes)}`
    : "—";
  const note = unsupported ? "当前 Bot 版本不支持" : error ? "占用统计未更新"
    : loading && !usage ? "读取中…" : !usage || value === "—" ? "暂未取得占用" : null;
  return (
    <div className="min-w-0 space-y-1" aria-label="数据库占用">
      <p className="text-xs font-medium text-muted-foreground">数据库占用</p>
      <p className="break-words text-base font-semibold tabular-nums">{value}</p>
      {usage?.sqlite_files ? (
        <p className="break-words text-xs text-muted-foreground">
          主文件 {formatBackupBytes(usage.sqlite_files.database_bytes)} · WAL {formatBackupBytes(usage.sqlite_files.wal_bytes)} · SHM {formatBackupBytes(usage.sqlite_files.shm_bytes)}
        </p>
      ) : usage ? (
        <p className="text-xs text-muted-foreground">Bot 注册{usage.backend === "mongodb" ? "集合" : "表"}及索引{usage.tables_complete ? "" : " · 部分统计"}</p>
      ) : null}
      {usage ? <p className="text-xs text-muted-foreground">采样 {new Date(usage.measured_at * 1000).toLocaleTimeString("zh-CN", { hour12: false })}</p> : null}
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function StorageSize({ bytes, total }: { bytes: number | null; total?: number | null }) {
  if (bytes == null) return <span className="text-xs text-muted-foreground" title="未取得占用">—</span>;
  const share = storagePercent(bytes, total);
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums">
        <span className="font-medium">{formatBackupBytes(bytes)}</span>
        {share ? <span className="text-xs text-muted-foreground">{share.label}</span> : null}
      </div>
      {share ? <div aria-hidden="true" className="h-1 w-full overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${share.value}%` }} /></div> : null}
    </div>
  );
}
