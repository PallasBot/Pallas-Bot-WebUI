import { queryKeys } from "@/api/queryKeys";
import { formatLocalDateTime } from "@/utils/localDateTime";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock, RefreshCw, Unlock } from "lucide-react";
import {
  fetchPluginVersionBackups,
  fetchPluginVersionChangelog,
  fetchPluginVersions,
  installCommunityPluginAsync,
  installOfficialExtensionAsync,
  openPluginInstallJobEventSource,
  postPluginVersionLock,
  restoreCommunityPluginBackup,
  updateCommunityPluginAsync,
  updateOfficialExtensionAsync,
} from "@/api/consoleApi";
import { axiosErrorDetail } from "@/api/http";
import type { PluginVersionEntry } from "@/api/pallasTypes";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import VersionDialogFooter from "@/components/VersionDialogFooter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { readmeMarkdownToSafeHtml } from "@/utils/pluginReadme";
import { waitForPluginStoreJob } from "@/utils/pluginStoreJobStream";
import { pushConsoleToast } from "@/utils/consoleToast";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: "official" | "community";
  id: string;
  title: string;
  repositoryUrl?: string | null;
  restartAvailable?: boolean;
  onDone?: () => void | Promise<void>;
};

function compatibilityLabel(entry: PluginVersionEntry): string {
  if (entry.compatibility === "compatible") return "兼容当前 Bot";
  if (entry.compatibility === "incompatible") {
    return entry.min_pallas_version ? `需要 Bot ≥ ${entry.min_pallas_version}` : "与当前 Bot 不兼容";
  }
  if (entry.compatibility === "invalid") return "最低版本声明无效";
  return "未声明最低版本，兼容性未验证";
}

function versionActionLabel(entry: PluginVersionEntry, installed: boolean, currentVersion?: string | null): string {
  if (!installed) return `安装 ${entry.version}`;
  if (entry.downgrade) return `降级至 ${entry.version}`;
  if (currentVersion && entry.version === currentVersion) return `重新安装 ${entry.version}`;
  return `更新至 ${entry.version}`;
}

export default function PluginVersionDialog({
  open,
  onOpenChange,
  kind,
  id,
  title,
  repositoryUrl,
  restartAvailable = false,
  onDone,
}: Props) {
  const [selectedVersion, setSelectedVersion] = useState("");
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [compatibleOnly, setCompatibleOnly] = useState(true);
  const [lockVersion, setLockVersion] = useState(false);
  const [allowIncompatible, setAllowIncompatible] = useState(false);
  const [restart, setRestart] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const [changelog, setChangelog] = useState("");
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogError, setChangelogError] = useState("");

  const catalogQ = useQuery({
    queryKey: queryKeys.pluginVersion(kind, id, repositoryUrl || "", refreshNonce),
    queryFn: () => fetchPluginVersions(kind, id, { repositoryUrl, refresh: refreshNonce > 0 }),
    enabled: open,
    staleTime: 30_000,
    retry: 1,
  });
  const backupQ = useQuery({
    queryKey: ["plugin-version-backups", kind, id],
    queryFn: () => fetchPluginVersionBackups(id),
    enabled: open && kind === "community",
    retry: 1,
  });
  const catalog = catalogQ.data;
  const versions = useMemo(() => catalog?.versions ?? [], [catalog]);
  const visibleVersions = useMemo(
    () =>
      versions.filter(
        (entry) =>
          !compatibleOnly || (entry.compatibility !== "incompatible" && entry.compatibility !== "invalid"),
      ),
    [versions, compatibleOnly],
  );
  const selectedEntry = versions.find((entry) => entry.version === selectedVersion) || null;
  const currentEntry = versions.find((entry) => entry.installed) || null;
  const installed = Boolean(catalog?.installed);
  const currentVersion = catalog?.current_version || null;
  const locked = Boolean(catalog?.lock?.version);

  useEffect(() => {
    if (!open) {
      setSelectedVersion("");
      setCompatibleOnly(true);
      setRestart(false);
      setError("");
      setHint("");
      setPercent(0);
      setChangelog("");
      setChangelogError("");
    }
  }, [open]);

  useEffect(() => {
    if (!catalog || selectedVersion) return;
    const preferred = installed
      ? versions.find((entry) => entry.installed) || versions[0]
      : versions.find((entry) => entry.recommended) || versions[0];
    if (preferred) setSelectedVersion(preferred.version);
  }, [catalog, installed, selectedVersion, versions]);

  useEffect(() => {
    if (!open || !selectedEntry) return;
    let cancelled = false;
    setChangelog("");
    setChangelogError("");
    setChangelogLoading(true);
    fetchPluginVersionChangelog(kind, id, selectedEntry.version, repositoryUrl)
      .then((data) => {
        if (!cancelled) setChangelog(data.markdown || "");
      })
      .catch((err) => {
        if (!cancelled) setChangelogError(axiosErrorDetail(err) || "该版本暂无更新日志");
      })
      .finally(() => {
        if (!cancelled) setChangelogLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, kind, id, repositoryUrl, selectedEntry]);

  function chooseVersion(entry: PluginVersionEntry) {
    setSelectedVersion(entry.version);
    setLockVersion(Boolean(entry.downgrade));
    setAllowIncompatible(false);
    setError("");
  }

  async function runAction() {
    if (!selectedEntry || busy || !catalog) return;
    if (selectedEntry.compatibility === "incompatible" && !allowIncompatible) return;
    setBusy(true);
    setPercent(1);
    setHint("排队中…");
    setError("");
    try {
      const common = {
        version: selectedEntry.version,
        lockVersion,
        allowIncompatible,
        restart,
      };
      const job = kind === "official"
        ? installed
          ? await updateOfficialExtensionAsync(id, common)
          : await installOfficialExtensionAsync(id, common)
        : installed
          ? await updateCommunityPluginAsync(id, {
              ...common,
              repositoryUrl: repositoryUrl || undefined,
              ref: selectedEntry.tag || selectedEntry.ref || undefined,
              backup: true,
            })
          : await installCommunityPluginAsync(id, {
              ...common,
              repositoryUrl: repositoryUrl || undefined,
              ref: selectedEntry.tag || selectedEntry.ref || undefined,
            });
      const done = await waitForPluginStoreJob(
        job.job_id,
        openPluginInstallJobEventSource,
        (progress) => {
          setPercent(progress.percent);
          setHint(progress.message || "正在处理…");
        },
        { kind, target: id, action: installed ? "update" : "install" },
      );
      setPercent(100);
      const message = done.result?.message || done.message || "操作完成";
      pushConsoleToast(message, "ok");
      await onDone?.();
      onOpenChange(false);
    } catch (err) {
      const detail = axiosErrorDetail(err) || (err instanceof Error ? err.message : "操作失败");
      setError(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setBusy(false);
      setPercent(0);
      setHint("");
    }
  }

  async function toggleCurrentLock() {
    if (!currentVersion || lockBusy) return;
    setLockBusy(true);
    try {
      await postPluginVersionLock({
        kind,
        target: id,
        version: currentVersion,
        ref: currentEntry?.tag || currentEntry?.ref || catalog?.current_ref || null,
        locked: !locked,
      });
      setRefreshNonce((value) => value + 1);
      await onDone?.();
      pushConsoleToast(locked ? "已解除版本锁定" : `已锁定 ${currentVersion}`, "ok");
    } catch (err) {
      pushConsoleToast(axiosErrorDetail(err) || "修改锁定失败", "err");
    } finally {
      setLockBusy(false);
    }
  }

  async function restoreBackup(backupId: string) {
    if (busy) return;
    setBusy(true);
    setHint("正在恢复备份…");
    setError("");
    try {
      const result = await restoreCommunityPluginBackup(id, backupId, { restart });
      pushConsoleToast(result.message || "已恢复备份", "ok");
      await onDone?.();
      setRefreshNonce((value) => value + 1);
      onOpenChange(false);
    } catch (err) {
      const detail = axiosErrorDetail(err) || "恢复备份失败";
      setError(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setBusy(false);
      setHint("");
    }
  }

  const canSubmit =
    Boolean(selectedEntry) &&
    !busy &&
    (selectedEntry?.compatibility !== "incompatible" || allowIncompatible);
  const changelogHtml = changelog ? readmeMarkdownToSafeHtml(changelog, repositoryUrl || undefined) : "";

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="version-select-dialog flex max-h-[min(860px,calc(100dvh-24px))] w-[min(760px,calc(100vw-24px))] max-w-[min(760px,calc(100vw-24px))] flex-col gap-0 overflow-hidden bg-card p-0">
        <DialogHeader className="shrink-0 border-b border-b-[var(--surface-divider)] px-4 py-3 text-left">
          <DialogTitle>{title} · 版本选择</DialogTitle>
          <DialogDescription>
            {catalog
              ? `当前${installed ? `已安装 ${currentVersion || catalog.current_ref || "未知"}` : "未安装"} · Pallas-Bot ${catalog.bot_version}${locked ? ` · 已锁定 ${catalog.lock?.version}` : ""}`
              : "读取可用版本与兼容性"}
          </DialogDescription>
        </DialogHeader>

        <div className="version-select-dialog__body flex min-h-0 flex-1 flex-col gap-3 overflow-auto overscroll-contain px-4 py-3">
          {catalogQ.isLoading ? <ConsoleBlockSkeleton lines={4} label="读取插件版本列表" /> : null}
          {catalogQ.isError ? (
            <p className="alert alert--err">{axiosErrorDetail(catalogQ.error) || "版本列表加载失败"}</p>
          ) : null}
          {catalog?.error ? <p className="alert alert--warn">{catalog.error}</p> : null}
          {catalog ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={compatibleOnly}
                    onCheckedChange={(value) => setCompatibleOnly(value === true)}
                  />
                  仅显示兼容版本
                </label>
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={RefreshCw}
                    disabled={catalogQ.isFetching}
                    onClick={() => setRefreshNonce((value) => value + 1)}
                  >
                    刷新
                  </Button>
                  {installed && currentVersion ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      icon={locked ? Unlock : Lock}
                      disabled={lockBusy}
                      onClick={() => void toggleCurrentLock()}
                    >
                      {locked ? "解除锁定" : "锁定当前版本"}
                    </Button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="插件版本">
                {visibleVersions.map((entry) => {
                  const selected = entry.version === selectedVersion;
                  return (
                    <button
                      key={`${entry.version}-${entry.tag || entry.commit || ""}`}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`flex w-full flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors ${
                        selected
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/50 hover:bg-muted/40"
                      }`}
                      onClick={() => chooseVersion(entry)}
                    >
                      <span className="flex flex-wrap items-center gap-1.5">
                        <strong>{entry.version}</strong>
                        {entry.latest ? <Badge variant="secondary">最新</Badge> : null}
                        {entry.recommended ? <Badge>推荐</Badge> : null}
                        {entry.installed ? <Badge variant="outline">当前</Badge> : null}
                        {entry.locked ? <Badge variant="outline">已锁定</Badge> : null}
                        <span className="ml-auto text-xs text-muted-foreground">
                          {entry.published_at ? entry.published_at.slice(0, 10) : entry.commit ? entry.commit.slice(0, 8) : ""}
                        </span>
                      </span>
                      <span
                        className={`text-xs ${
                          entry.compatibility === "compatible"
                            ? "text-muted-foreground"
                            : entry.compatibility === "incompatible" || entry.compatibility === "invalid"
                              ? "text-destructive"
                              : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {compatibilityLabel(entry)}
                      </span>
                    </button>
                  );
                })}
                {!visibleVersions.length ? (
                  <p className="muted text-sm">没有符合筛选条件的版本</p>
                ) : null}
              </div>

              {selectedEntry ? (
                <div className="rounded-md border p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <strong>{selectedEntry.version} 更新内容</strong>
                    {selectedEntry.downgrade ? <Badge variant="destructive">降级</Badge> : null}
                  </div>
                  {selectedEntry.downgrade ? (
                    <p className="alert alert--warn mb-2 text-sm">
                      降级不会回退插件配置和数据库；旧版本可能无法读取新版数据
                    </p>
                  ) : null}
                  {changelogLoading ? <p className="muted text-sm">正在加载更新日志…</p> : null}
                  {changelogError ? <p className="muted text-sm">{changelogError}</p> : null}
                  {changelogHtml ? (
                    <ReadmeMarkdown html={changelogHtml} className="max-h-56 overflow-auto text-sm" />
                  ) : null}
                  {selectedEntry.compatibility === "incompatible" ? (
                    <label className="mt-3 flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={allowIncompatible}
                        onCheckedChange={(value) => setAllowIncompatible(value === true)}
                      />
                      我确认兼容风险，仍要选择此版本
                    </label>
                  ) : null}
                </div>
              ) : null}

              {kind === "community" && (backupQ.data?.backups?.length ?? 0) > 0 ? (
                <details className="rounded-md border px-3 py-2 text-sm">
                  <summary className="cursor-pointer">本地备份（{backupQ.data?.backups.length}）</summary>
                  <div className="mt-2 flex flex-col gap-1.5">
                    {backupQ.data?.backups.map((backup) => (
                      <div key={backup.backup_id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">
                          {backup.version || "未知版本"} · {formatLocalDateTime(new Date(backup.created_at * 1000))}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void restoreBackup(backup.backup_id)}
                        >
                          恢复
                        </Button>
                      </div>
                    ))}
                  </div>
                </details>
              ) : null}
            </>
          ) : null}
          {error ? <p className="alert alert--err">{error}</p> : null}
          {busy ? (
            <div className="text-sm" role="status">
              <div className="mb-1 flex justify-between">
                <span>{hint || "处理中…"}</span>
                <span>{percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full bg-primary transition-[width] duration-200 ease-out" style={{ width: `${percent}%` }} />
              </div>
            </div>
          ) : null}
        </div>

        <VersionDialogFooter details={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <Checkbox
                checked={lockVersion}
                disabled={!selectedEntry}
                onCheckedChange={(value) => setLockVersion(value === true)}
              />
              {selectedEntry?.downgrade ? "安装后锁定此版本" : "锁定此版本"}
            </label>
            <label className="flex items-center gap-2">
              <Checkbox
                checked={restart}
                disabled={!restartAvailable || busy}
                onCheckedChange={(value) => setRestart(value === true)}
              />
              完成后重启 Bot
            </label>
          </div>
        }>
          <Button type="button" variant="outline" className="shrink-0" disabled={busy} onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            type="button"
            disabled={!canSubmit}
            className="h-auto min-w-0 whitespace-normal break-all"
            icon={RefreshCw}
            iconMotion="spin"
            iconBusy={busy}
            onClick={() => void runAction()}
          >
            {busy
              ? "处理中…"
              : selectedEntry
                ? versionActionLabel(selectedEntry, installed, currentVersion)
                : "选择版本"}
          </Button>
        </VersionDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
