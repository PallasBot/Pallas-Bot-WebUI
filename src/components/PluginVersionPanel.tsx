import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import { ArrowUpToLine, BadgeCheck, Filter, Package, RefreshCw, Search, Tags, Users } from "lucide-react";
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
import PluginIcon from "@/components/PluginIcon";
import SegTabs from "@/components/SegTabs";
import ChromeTools, { CHROME_SEARCH_INPUT, CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import { publicPluginImageKey } from "@/utils/pluginAssetCache";
import { pluginThumbnailUrl } from "@/utils/pluginIconUrl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

function safeIcon(row: VersionRow): string | null {
  const source = row.official ?? row.community;
  // Reuse metadata already returned by the current list requests. Only trusted
  // same-origin public thumbnails, no remote assets or extra catalog requests.
  for (const image of [source?.icon, source?.avatar, source?.cover]) {
    if (image && publicPluginImageKey(pluginThumbnailUrl(image))) return image;
  }
  return null;
}

export default function PluginVersionPanel({ footer, refreshHost }: { footer?: ReactNode; refreshHost: HTMLElement | null }) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [tab, setTab] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<"all" | VersionSource>("all");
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
  const sourceRows = useMemo(() => source === "all" ? rows : rows.filter((row) => row.kind === source), [rows, source]);
  const counts = useMemo(
    () => ({
      all: sourceRows.length,
      updates: sourceRows.filter((row) => row.hasUpdate === true).length,
      locked: sourceRows.filter((row) => row.locked).length,
    }),
    [sourceRows],
  );
  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return sourceRows.filter((row) => {
      if (tab === "updates" && row.hasUpdate !== true) return false;
      if (tab === "locked" && !row.locked) return false;
      if (!keyword) return true;
      return `${row.title} ${row.id}`.toLowerCase().includes(keyword);
    });
  }, [sourceRows, search, tab]);
  const pager = useConsoleLocalPager(filtered.length, JSON.stringify([source, tab, search.trim()]));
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
      subtitle: `将更新 ${eligibleForBatch.length} 个可更新的未锁定插件`,
      warnings: ["批量更新范围为全部类型，不受当前筛选影响", "服务会检查已声明的最低 Bot 版本；未声明的兼容性未验证", "更新插件后可能需要重启 Bot，连接会短暂中断"],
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
    {refreshHost ? createPortal(
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="刷新插件版本"
            title="刷新插件版本"
            className="group"
            icon={RefreshCw}
            iconMotion="spin"
            iconBusy={officialQ.isFetching || communityQ.isFetching}
            disabled={officialQ.isFetching || communityQ.isFetching || batchBusy || Boolean(busyKey)}
            onClick={() => void refreshAll()}
          >
            {officialQ.isFetching || communityQ.isFetching ? "刷新中…" : "刷新"}
          </Button>,
      refreshHost) : null}
    <div className="plugin-version-panel page-viewport min-w-0">
      <ChromeTools className="plugin-version-panel__toolbar border-[var(--foundation-panel-edge)]" wrapOnNarrow>
        <div className="plugin-version-panel__search">
          <form role="search" autoComplete="off" name="plugin-version-filter" onSubmit={(event) => event.preventDefault()} className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              name="installed-plugin-search"
              autoComplete="off"
              aria-label="搜索已安装插件"
              className={CHROME_SEARCH_INPUT}
              placeholder="搜索插件"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </form>
          <Select value={source} onValueChange={(value) => setSource(value as "all" | VersionSource)}>
            <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="插件类型">
              <Package className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <SelectValue>{source === "official" ? "官方扩展" : source === "community" ? "社区插件" : "全部类型"}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end" className="min-w-[9rem]">
              <SelectItem value="all">全部类型</SelectItem>
              <SelectItem value="official"><span className="flex items-center gap-1.5"><BadgeCheck className="size-4" aria-hidden />官方扩展</span></SelectItem>
              <SelectItem value="community"><span className="flex items-center gap-1.5"><Users className="size-4" aria-hidden />社区插件</span></SelectItem>
            </SelectContent>
          </Select>
        </div>
        <SegTabs
          className="plugin-version-panel__filters"
          size="toolbar"
          tone="inset"
          fullOnNarrow
          ariaLabel="插件版本筛选"
          value={tab}
          onValueChange={(value) => setTab(value as FilterTab)}
          options={[
            { value: "all", label: `全部 ${counts.all}` },
            { value: "updates", label: `有更新 ${counts.updates}` },
            { value: "locked", label: `已锁定 ${counts.locked}` },
          ]}
        />
        <Button
          type="button"
          size="sm"
          className="plugin-version-panel__batch"
          icon={ArrowUpToLine}
          iconMotion="up"
          disabled={!eligibleForBatch.length || batchBusy || Boolean(busyKey)}
          onClick={() => void runBatchUpdate()}
        >
          {batchBusy ? "更新中…" : `全部更新（${eligibleForBatch.length}）`}
        </Button>
      </ChromeTools>

      <div className="page-viewport__body plugin-version-panel__body">
        {batchHint ? <p className="muted text-sm" role="status">{batchHint}</p> : null}
        {error ? <p className="alert alert--err" role="alert">{error}</p> : null}
        {officialQ.isError || communityQ.isError ? (
          <p className="alert alert--err" role="alert">插件版本列表加载失败</p>
        ) : null}
        <section className="plugin-version-panel__list rounded-pallas-lg border border-[var(--foundation-panel-edge)] bg-card" aria-labelledby="installed-plugin-versions">
          <header className="plugin-version-panel__list-header">
            <div className="min-w-0">
              <h2 id="installed-plugin-versions" className="flex items-center gap-1.5 text-sm font-semibold">
                <Tags aria-hidden className="size-4 text-muted-foreground" />
                已安装插件
              </h2>
              <p className="muted mt-1 text-xs">锁定版本不参与批量更新；兼容性以版本详情及服务端检查为准</p>
            </div>
            <span className="muted shrink-0 text-xs tabular-nums">{filtered.length} / {sourceRows.length} 项</span>
          </header>
          {loading && !rows.length ? (
            <ConsoleBlockSkeleton lines={5} label="读取已安装插件" className="mx-4 my-3" />
          ) : !filtered.length ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              <Filter className="mx-auto mb-2 size-5 opacity-60" aria-hidden />
              没有符合条件的插件
            </div>
          ) : (
            <ul className="divide-y divide-[var(--surface-divider)]" aria-label="已安装插件版本">
              {slicePage(filtered, pager.page, pager.pageSize).map((row) => {
                const key = `${row.kind}:${row.id}`;
                const busy = busyKey === key;
                const status = row.hasUpdate === true
                  ? (row.locked ? { text: "有新版本", tone: "warn" as const }
                    : row.updateEnabled ? { text: "可更新", tone: "info" as const }
                    : { text: "更新受限", tone: "warn" as const })
                  : row.hasUpdate === false ? { text: "已是最新", tone: "success" as const }
                    : { text: "版本未确认", tone: "muted" as const };
                const minimum = row.community?.min_pallas_version;
                return (
                  <li key={key} className="plugin-version-panel__row">
                    <div className="plugin-version-panel__identity">
                      <PluginIcon pluginId={row.id} label={row.title} iconUrl={safeIcon(row)} size="lg" loading="lazy" verifyLocalPng />
                      <div className="min-w-0">
                        <strong className="block break-all text-sm font-semibold">{row.title}</strong>
                        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                          <Badge variant="outline" size="compact">{row.kind === "official" ? "官方" : "社区"}</Badge>
                          <Badge variant={status.tone} size="compact">{status.text}</Badge>
                          {row.locked ? <Badge variant="secondary" size="compact">已锁定</Badge> : null}
                        </div>
                      </div>
                    </div>
                    <div className="plugin-version-panel__details min-w-0">
                      <dl className="plugin-version-panel__versions">
                        <div className="min-w-0">
                          <dt className="muted text-xs">当前版本</dt>
                          <dd className="break-all font-mono text-sm tabular-nums">{row.current}</dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="muted text-xs">可用版本</dt>
                          <dd className="break-all font-mono text-sm tabular-nums">{row.latest}</dd>
                        </div>
                      </dl>
                      <p className="muted mt-1 text-xs [overflow-wrap:anywhere]">
                        {minimum ? `最低 Bot ≥ ${minimum}` : "兼容性见版本详情"}
                        {row.lockedVersion ? ` · 锁定 ${row.lockedVersion}` : ""}
                      </p>
                    </div>
                    <div className="plugin-version-panel__actions">
                      <Button type="button" size="sm" variant="outline"
                        aria-label={`选择版本：${row.title}`}
                        disabled={batchBusy || Boolean(busyKey)}
                        onClick={() => setDialogRow(row)}>
                        版本
                      </Button>
                      <Button type="button" size="sm" icon={ArrowUpToLine} iconMotion="up"
                        aria-label={`更新：${row.title}`}
                        disabled={row.hasUpdate !== true || row.locked || !row.updateEnabled || batchBusy || Boolean(busyKey)}
                        onClick={() => void runRowUpdate(row)}>
                        {busy ? "更新中…" : "更新"}
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {filtered.length > 20 && <div className="border-t px-4 py-3"><ConsolePagerBar {...pager} unit="项" embedded /></div>}
        </section>
        {footer}
      </div>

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
