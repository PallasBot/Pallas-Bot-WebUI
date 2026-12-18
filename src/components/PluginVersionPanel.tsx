import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpToLine, Filter, RefreshCw, Search } from "lucide-react";
import {
  fetchCommunityPluginStore,
  fetchOfficialExtensions,
  openPluginInstallJobEventSource,
  updateCommunityPluginAsync,
  updateOfficialExtensionAsync,
} from "@/api/consoleApi";
import { axiosErrorDetail } from "@/api/http";
import type { CommunityPluginRow, OfficialExtensionRow } from "@/api/pallasTypes";
import PluginVersionDialog from "@/components/PluginVersionDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pushConsoleToast } from "@/utils/consoleToast";
import { waitForPluginStoreJob } from "@/utils/pluginStoreJobStream";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";

type VersionSource = "official" | "community";
type FilterTab = "all" | "updates" | "locked";

type VersionRow = {
  kind: VersionSource;
  id: string;
  title: string;
  current: string;
  latest: string;
  hasUpdate: boolean | null;
  locked: boolean;
  lockedVersion: string | null;
  updateEnabled: boolean;
  repositoryUrl: string;
  official?: OfficialExtensionRow;
  community?: CommunityPluginRow;
};

function buildRows(official: OfficialExtensionRow[], community: CommunityPluginRow[]): VersionRow[] {
  const rows: VersionRow[] = [];
  for (const row of official) {
    if (!row.pip_installed) continue;
    rows.push({
      kind: "official",
      id: row.package,
      title: row.display_name || row.package,
      current: row.installed_ref || "未确认",
      latest: row.latest_ref || "未确认",
      hasUpdate: row.has_update ?? null,
      locked: Boolean(row.locked),
      lockedVersion: row.locked_version || null,
      updateEnabled: Boolean(row.can_update),
      repositoryUrl: row.repository_url || "",
      official: row,
    });
  }
  for (const row of community) {
    if (!row.local_installed) continue;
    rows.push({
      kind: "community",
      id: row.plugin_id,
      title: row.name || row.plugin_id,
      current: row.installed_version || row.installed_ref || "未确认",
      latest: row.index_version || row.latest_ref || "未确认",
      hasUpdate: row.has_update ?? null,
      locked: Boolean(row.locked),
      lockedVersion: row.locked_version || null,
      updateEnabled: Boolean(row.can_update),
      repositoryUrl: row.repository_url || "",
      community: row,
    });
  }
  return rows;
}

export default function PluginVersionPanel() {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchHint, setBatchHint] = useState("");
  const [error, setError] = useState("");
  const [dialogRow, setDialogRow] = useState<VersionRow | null>(null);
  const mountedRef = useRef(true);
  const watchersRef = useRef(new Set<AbortController>());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const watcher of watchersRef.current) watcher.abort();
      watchersRef.current.clear();
    };
  }, []);

  const officialQ = useQuery({
    queryKey: ["plugin-versions-official"],
    queryFn: () => fetchOfficialExtensions(),
    staleTime: 30_000,
  });
  const communityQ = useQuery({
    queryKey: ["plugin-versions-community"],
    queryFn: () => fetchCommunityPluginStore({ skipAssets: true }),
    staleTime: 30_000,
  });

  const rows = useMemo(
    () => buildRows(officialQ.data ?? [], communityQ.data?.plugins ?? []),
    [officialQ.data, communityQ.data],
  );
  const counts = useMemo(
    () => ({
      all: rows.length,
      updates: rows.filter((row) => row.hasUpdate === true).length,
      locked: rows.filter((row) => row.locked).length,
    }),
    [rows],
  );
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (tab === "updates" && row.hasUpdate !== true) return false;
      if (tab === "locked" && !row.locked) return false;
      if (!keyword) return true;
      return `${row.title} ${row.id}`.toLowerCase().includes(keyword);
    });
  }, [rows, search, tab]);
  const eligibleForBatch = useMemo(
    () => rows.filter((row) => row.hasUpdate === true && !row.locked && row.updateEnabled),
    [rows],
  );

  async function refreshAll() {
    await Promise.all([
      officialQ.refetch(),
      communityQ.refetch(),
      qc.invalidateQueries({ queryKey: ["plugin-version-catalog"] }),
    ]);
  }

  async function runRowUpdate(row: VersionRow, batch = false): Promise<boolean> {
    if (busyKey || batchBusy || !row.updateEnabled || row.locked) return false;
    const key = `${row.kind}:${row.id}`;
    if (batch) {
      setBatchHint(`正在更新 ${row.title}…`);
    } else {
      setBusyKey(key);
    }
    setError("");
    const watcher = new AbortController();
    watchersRef.current.add(watcher);
    try {
      const job = row.kind === "official"
        ? await updateOfficialExtensionAsync(row.id, { restart: false })
        : await updateCommunityPluginAsync(row.id, {
            restart: false,
            repositoryUrl: row.repositoryUrl,
            backup: true,
          });
      const done = await waitForPluginStoreJob(
        job.job_id,
        openPluginInstallJobEventSource,
        undefined,
        { kind: row.kind, target: row.id, action: "update" },
        watcher.signal,
      );
      if (!mountedRef.current) return false;
      pushConsoleToast(done.result?.message || done.message || `${row.title} 已更新`, "ok");
      if (!batch) await refreshAll();
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;
      const detail = axiosErrorDetail(err) || `${row.title} 更新失败`;
      setError(detail);
      if (!batch) pushConsoleToast(detail, "err");
      return false;
    } finally {
      watchersRef.current.delete(watcher);
      if (mountedRef.current) {
        if (!batch) setBusyKey("");
      }
    }
  }

  async function runBatchUpdate() {
    if (batchBusy || busyKey || !eligibleForBatch.length) return;
    const ok = await confirm({
      title: "批量更新插件",
      subtitle: `将更新 ${eligibleForBatch.length} 个可更新的未锁定插件；已锁定或兼容性未确认的版本不会参与`,
      warnings: ["更新插件后可能需要重启 Bot，连接会短暂中断"],
      confirmLabel: "全部更新",
    });
    if (!ok || !mountedRef.current) return;
    setBatchBusy(true);
    setError("");
    let succeeded = 0;
    try {
      for (const row of eligibleForBatch) {
        if (!mountedRef.current) break;
        if (await runRowUpdate(row, true)) succeeded += 1;
      }
      await refreshAll();
      const failed = eligibleForBatch.length - succeeded;
      pushConsoleToast(
        failed
          ? `批量更新完成：成功 ${succeeded} 项，失败 ${failed} 项`
          : `批量更新完成（${succeeded} 项）`,
        failed ? "err" : "ok",
      );
    } finally {
      if (mountedRef.current) {
        setBatchBusy(false);
        setBatchHint("");
      }
    }
  }

  const loading = officialQ.isLoading || communityQ.isLoading;
  const dialogRestartAvailable = Boolean(
    dialogRow?.official?.restart_available ?? dialogRow?.community?.restart_available ?? true,
  );

  return (
    <>
    <div className="plugin-version-panel flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="插件版本筛选">
          {(
            [
              ["all", "全部"],
              ["updates", "可更新"],
              ["locked", "已锁定"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={tab === value ? "default" : "outline"}
              onClick={() => setTab(value)}
            >
              {label} {counts[value]}
            </Button>
          ))}
        </div>
        <div className="relative ml-auto min-w-[12rem] flex-1 sm:flex-none">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="h-9 pl-8"
            placeholder="搜索已安装插件"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          icon={RefreshCw}
          iconMotion="spin"
          iconBusy={loading}
          disabled={loading || batchBusy || Boolean(busyKey)}
          onClick={() => void refreshAll()}
        >
          刷新
        </Button>
        <Button
          type="button"
          size="sm"
          icon={ArrowUpToLine}
          iconMotion="up"
          disabled={!eligibleForBatch.length || batchBusy || Boolean(busyKey)}
          onClick={() => void runBatchUpdate()}
        >
          {batchBusy ? "批量更新中…" : `全部更新（${eligibleForBatch.length}）`}
        </Button>
      </div>

      <p className="muted text-xs">
        仅已安装插件；锁定或未声明兼容的版本不会进入批量更新，社区插件切换前自动备份
      </p>
      {batchHint ? <p className="muted text-sm" role="status">{batchHint}</p> : null}
      {error ? <p className="alert alert--err">{error}</p> : null}
      {officialQ.isError || communityQ.isError ? (
        <p className="alert alert--err">插件版本列表加载失败</p>
      ) : null}

      {loading && !rows.length ? (
        <p className="muted" role="status">正在读取已安装插件…</p>
      ) : !filtered.length ? (
        <div className="rounded-md border px-4 py-8 text-center text-sm text-muted-foreground">
          <Filter className="mx-auto mb-2 size-5 opacity-60" />
          没有符合条件的插件
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filtered.map((row) => {
            const key = `${row.kind}:${row.id}`;
            const busy = busyKey === key;
            const statusText = row.locked
              ? "已锁定"
              : row.hasUpdate === true
                ? "可更新"
                : row.hasUpdate === false
                  ? "已是最新"
                  : "版本未确认";
            return (
              <div
                key={key}
                className="flex flex-col gap-2 rounded-md border px-3 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <strong className="truncate">{row.title}</strong>
                    <Badge variant="outline">{row.kind === "official" ? "官方" : "社区"}</Badge>
                    {row.locked ? <Badge variant="secondary">已锁定 {row.lockedVersion || ""}</Badge> : null}
                    <span className="text-xs text-muted-foreground">{statusText}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>当前 {row.current}</span>
                    <span>可用 {row.latest}</span>
                    {row.community?.min_pallas_version ? <span>最低 Bot {row.community.min_pallas_version}</span> : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={batchBusy || busy}
                    onClick={() => setDialogRow(row)}
                  >
                    版本
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    icon={ArrowUpToLine}
                    iconMotion="up"
                    disabled={row.hasUpdate !== true || row.locked || !row.updateEnabled || batchBusy || busy}
                    onClick={() => void runRowUpdate(row)}
                  >
                    {busy ? "更新中…" : "更新"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dialogRow ? (
        <PluginVersionDialog
          open={Boolean(dialogRow)}
          onOpenChange={(next) => {
            if (!next) setDialogRow(null);
          }}
          kind={dialogRow.kind}
          id={dialogRow.id}
          title={dialogRow.title}
          repositoryUrl={dialogRow.repositoryUrl}
          restartAvailable={dialogRestartAvailable}
          onDone={refreshAll}
        />
      ) : null}
    </div>
    {confirmDialog}
    </>
  );
}
