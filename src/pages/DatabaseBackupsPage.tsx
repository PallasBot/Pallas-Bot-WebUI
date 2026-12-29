import { pushConsoleToast } from "@/utils/consoleToast";
import { formatLocalDateTime } from "@/utils/localDateTime";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { axiosErrorDetail } from "@/api/http";
import {
  downloadDbBackupRun,
  fetchActiveDbBackupJob,
  fetchDbBackupJob,
  fetchDbBackupRuns,
  fetchDbOverview,
  postDbBackupRestore,
  postDbBackupRunsDelete,
} from "@/api/fullConsole";
import type { DbBackupJobData, DbBackupRunRow, DbOverviewData } from "@/api/pallasTypes";
import BackupDirPicker from "@/components/BackupDirPicker";
import BackupTargetTree from "@/components/BackupTargetTree";
import ConsolePageSkeleton, { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import RefreshIconButton from "@/components/RefreshIconButton";
import PageMasthead from "@/components/PageMasthead";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDbBackup } from "@/hooks/useDbBackup";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { formatBackupBytes, formatBackupElapsed } from "@/utils/dbBackupFormat";
import { ArrowLeft, FolderCheck, FolderOpen, HardDrive, History, Plus } from "lucide-react";
import BtnIco from "@/components/BtnIco";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import "@/styles/event-timeline.css";

type DownloadState = {
  status: "idle" | "downloading" | "done" | "failed";
  progress: number;
  error?: string;
};

type RunViewStatus = "completed" | "in_progress" | "failed";
type RunProgressKind = "backup" | "restore" | null;

const RESTORE_POLL_MS = 1500;

function isMongoOverview(o: DbOverviewData | null): o is Extract<DbOverviewData, { backend: "mongodb" }> {
  return o?.backend === "mongodb";
}

function isPostgresOverview(o: DbOverviewData | null): o is Extract<DbOverviewData, { backend: "postgres" }> {
  return o?.backend === "postgres";
}

function backupBackendLabel(value: string): string {
  if (value === "postgres" || value === "postgresql") return "PostgreSQL";
  if (value === "mongodb") return "MongoDB";
  return value && value !== "unknown" ? value : "后端未知";
}

function formatModifiedAt(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw || "—";
  return formatLocalDateTime(d);
}

export default function DatabaseBackupsPage() {
  const location = useLocation();
  const returnState = location.state?.databaseReturn as { hash?: string; search?: string } | undefined;
  const returnTo = {
    pathname: "/database",
    hash: typeof returnState?.hash === "string" && returnState.hash.startsWith("#") ? returnState.hash : "",
    search: typeof returnState?.search === "string" && returnState.search.startsWith("?") ? returnState.search : "",
  };
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [pageErr, setPageErr] = useState("");
  const [pageReady, setPageReady] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [listBusy, setListBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [runs, setRuns] = useState<DbBackupRunRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [overview, setOverview] = useState<DbOverviewData | null>(null);
  const [dirPickerOpen, setDirPickerOpen] = useState(false);
  const [downloadStates, setDownloadStates] = useState<Record<string, DownloadState>>({});
  const [restoreJob, setRestoreJob] = useState<DbBackupJobData | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreFailedPaths, setRestoreFailedPaths] = useState<Record<string, string>>({});
  const restorePollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastCompletedRestoreRef = useRef<string | null>(null);

  const backup = useDbBackup({
    onCompleted: async () => {
      await loadRuns();
    },
  });

  const err = pageErr || backup.err;

  const totalBytes = useMemo(() => runs.reduce((s, r) => s + (r.size_bytes ?? 0), 0), [runs]);
  const runsPager = useConsoleLocalPager(runs.length, "backup-history");
  const visibleRuns = slicePage(runs, runsPager.page, runsPager.pageSize);
  const selectionLabel = runs.length > visibleRuns.length ? "全选本页" : "全选";
  const allSelected = visibleRuns.length > 0 && visibleRuns.every(row => selected.has(row.path));
  const someSelected = visibleRuns.some(row => selected.has(row.path));
  const selectedCount = selected.size;
  const selectedBytes = useMemo(
    () => runs.filter((r) => selected.has(r.path)).reduce((s, r) => s + (r.size_bytes ?? 0), 0),
    [runs, selected],
  );

  const connectionHint = backup.backupInfo?.connection
    ? `${backup.backupInfo.connection.host}:${backup.backupInfo.connection.port} · ${backup.backupInfo.connection.database}`
    : "—";

  const restoreToolReady = backup.backupInfo?.restore_tool_available === true;
  const restoreToolName = backup.backupInfo?.restore_tool_name ?? "恢复工具";
  const anyJobBusy = backup.busy || restoreBusy;

  const pgTableOptions = isPostgresOverview(overview) ? overview.tables.map((t) => t.table) : [];
  const mongoCollectionOptions = isMongoOverview(overview) ? overview.collections.map((c) => c.name) : [];
  const targetOptions =
    backup.backupInfo?.backend === "postgres"
      ? pgTableOptions
      : backup.backupInfo?.backend === "mongodb"
        ? mongoCollectionOptions
        : [];

  const selectedTargets =
    backup.backupInfo?.backend === "postgres"
      ? backup.selectedPgTables
      : backup.backupInfo?.backend === "mongodb"
        ? backup.selectedMongoCollections
        : [];

  const setSelectedTargets = (values: string[]) => {
    if (backup.backupInfo?.backend === "postgres") backup.setSelectedPgTables(values);
    else if (backup.backupInfo?.backend === "mongodb") backup.setSelectedMongoCollections(values);
  };

  const allTargetsSelected =
    targetOptions.length > 0 && targetOptions.every((name) => selectedTargets.includes(name));

  const stopRestorePollTimer = useCallback(() => {
    if (restorePollRef.current != null) {
      clearInterval(restorePollRef.current);
      restorePollRef.current = null;
    }
  }, []);

  const loadRuns = useCallback(async (outputParent = backup.outputParent) => {
    setListBusy(true);
    setPageErr("");
    try {
      const parent = outputParent.trim();
      const data = await fetchDbBackupRuns(parent || null);
      const nextRuns = data.runs ?? [];
      setRuns(nextRuns);
      const valid = new Set(nextRuns.map((r) => r.path));
      setSelected((prev) => new Set([...prev].filter((p) => valid.has(p))));
    } catch (e) {
      setPageErr(axiosErrorDetail(e));
      setRuns([]);
    } finally {
      setListBusy(false);
      setPageReady(true);
    }
  }, [backup.outputParent]);

  const loadAll = useCallback(async () => {
    await backup.loadInfo();
    try {
      const ov = await fetchDbOverview();
      setOverview(ov);
      if (backup.targetMode === "selected") {
        const opts =
          backup.backupInfo?.backend === "postgres"
            ? ov && isPostgresOverview(ov)
              ? ov.tables.map((t) => t.table)
              : []
            : ov && isMongoOverview(ov)
              ? ov.collections.map((c) => c.name)
              : [];
        if (!selectedTargets.length && opts.length) setSelectedTargets([...opts]);
      }
    } catch (e) {
      setPageErr(axiosErrorDetail(e));
    }
    await loadRuns();
  }, [backup, loadRuns, selectedTargets.length]);

  useEffect(() => {
    void loadAll();
    void backup.resumeActive();
    void resumeRestoreJob();
    return () => stopRestorePollTimer();
  }, []);

  async function pollRestoreJobOnce(jobId: string) {
    const next = await fetchDbBackupJob(jobId);
    setRestoreJob(next);
    if (next.status === "completed") {
      setRestoreBusy(false);
      stopRestorePollTimer();
      if (lastCompletedRestoreRef.current !== jobId) {
        lastCompletedRestoreRef.current = jobId;
        pushConsoleToast(next.result?.message || "数据库恢复已完成");
      }
      setRestoreFailedPaths((prev) => {
        const failed = { ...prev };
        delete failed[next.output_dir];
        return failed;
      });
    } else if (next.status === "failed") {
      setRestoreBusy(false);
      stopRestorePollTimer();
      const message = next.error || "恢复失败";
      setRestoreFailedPaths((prev) => ({ ...prev, [next.output_dir]: message }));
      setPageErr(message);
    }
  }

  function startRestorePollTimer(jobId: string) {
    stopRestorePollTimer();
    restorePollRef.current = setInterval(() => {
      void pollRestoreJobOnce(jobId).catch((e) => {
        setPageErr(axiosErrorDetail(e));
        setRestoreBusy(false);
        stopRestorePollTimer();
      });
    }, RESTORE_POLL_MS);
  }

  async function resumeRestoreJob() {
    try {
      const active = await fetchActiveDbBackupJob();
      if (!active?.job_id || active.job_kind !== "restore") return;
      setRestoreJob(active);
      if (active.status === "queued" || active.status === "running") {
        setRestoreBusy(true);
        startRestorePollTimer(active.job_id);
        void pollRestoreJobOnce(active.job_id);
      }
    } catch {
      /* ignore */
    }
  }

  function runProgressKind(row: DbBackupRunRow): RunProgressKind {
    const path = row.path.trim();
    const backupDir = backup.busy ? backup.job?.output_dir?.trim() : "";
    if (backupDir && path === backupDir) return "backup";
    const restoreDir = restoreBusy ? restoreJob?.output_dir?.trim() : "";
    if (restoreDir && path === restoreDir) return "restore";
    return null;
  }

  function runStatus(row: DbBackupRunRow): RunViewStatus {
    if (runProgressKind(row)) return "in_progress";
    if (restoreFailedPaths[row.path]) return "failed";
    return "completed";
  }

  function renderRunStatus(row: DbBackupRunRow) {
    const status = runStatus(row);
    // The file listing only confirms that recognizable backup artifacts were found.
    if (status === "completed") return <span className="text-xs text-muted-foreground">已收录</span>;
    const label = status === "failed" ? "恢复失败"
      : runProgressKind(row) === "restore" ? "恢复中" : "备份中";
    return <Badge variant={status === "failed" ? "danger" : "pending"} size="compact" className="database-backups-page__status-badge">{label}</Badge>;
  }

  function downloadState(path: string): DownloadState {
    return downloadStates[path] || { status: "idle", progress: 0 };
  }

  function toggleRow(path: string, checked: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(path);
      else next.delete(path);
      return next;
    });
  }

  function toggleSelectAll(checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous);
      for (const run of visibleRuns) {
        if (checked) next.add(run.path);
        else next.delete(run.path);
      }
      return next;
    });
  }

  function toggleAllTargets(checked: boolean) {
    if (!checked) setSelectedTargets([]);
    else setSelectedTargets([...targetOptions]);
  }

  async function startBackup() {
    if (backup.targetMode === "selected" && !selectedTargets.length) {
      setPageErr(`请至少选择一个${backup.backupInfo?.backend === "postgres" ? "表" : "集合"}`);
      return;
    }
    setPageErr("");
    await backup.runBackup();
  }

  async function deleteSelected() {
    const paths = [...selected];
    if (!paths.length) return;
    if (
      !(await confirm({
        title: "删除备份",
        subtitle: `确定删除 ${paths.length} 个备份（合计约 ${formatBackupBytes(selectedBytes)}）？`,
        warnings: ["此操作不可恢复"],
        confirmLabel: "删除",
      }))
    )
      return;
    setDeleting(true);
    setPageErr("");
    try {
      const parent = backup.outputParent.trim();
      const result = await postDbBackupRunsDelete({ paths, output_parent: parent || null });
      pushConsoleToast(`已删除 ${result.count} 个备份目录`);
      setSelected(new Set());
      await loadRuns();
    } catch (e) {
      setPageErr(axiosErrorDetail(e));
    } finally {
      setDeleting(false);
    }
  }

  async function downloadRun(row: DbBackupRunRow) {
    if (runStatus(row) !== "completed") return;
    setDownloadStates((s) => ({ ...s, [row.path]: { status: "downloading", progress: 0 } }));
    setPageErr("");
    try {
      const blob = await downloadDbBackupRun({
        path: row.path,
        outputParent: backup.outputParent.trim() || null,
        onProgress: (percent) => {
          setDownloadStates((s) => ({ ...s, [row.path]: { status: "downloading", progress: percent } }));
        },
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${row.name}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDownloadStates((s) => ({ ...s, [row.path]: { status: "done", progress: 100 } }));
      pushConsoleToast(`已开始下载 ${row.name}.zip`);
    } catch (e) {
      const message = axiosErrorDetail(e);
      setDownloadStates((s) => ({ ...s, [row.path]: { status: "failed", progress: 0, error: message } }));
      setPageErr(message);
    }
  }

  async function restoreRun(row: DbBackupRunRow) {
    if (runStatus(row) !== "completed") return;
    if (!restoreToolReady) {
      setPageErr(`未检测到 ${restoreToolName}，无法从控制台恢复`);
      return;
    }
    if (
      !(await confirm({
        title: "恢复数据库",
        subtitle: `确定用备份「${row.name}」覆盖当前数据库？`,
        warnings: ["此操作不可撤销", "若已有备份或恢复任务在运行，请等待完成后再操作"],
        confirmLabel: "恢复",
      }))
    )
      return;
    setRestoreBusy(true);
    setRestoreJob(null);
    setPageErr("");
    setRestoreFailedPaths((prev) => {
      const failed = { ...prev };
      delete failed[row.path];
      return failed;
    });
    try {
      const parent = backup.outputParent.trim();
      const started = await postDbBackupRestore({ path: row.path, output_parent: parent || null });
      setRestoreJob(started);
      startRestorePollTimer(started.job_id);
      await pollRestoreJobOnce(started.job_id);
    } catch (e) {
      setPageErr(axiosErrorDetail(e));
      setRestoreBusy(false);
      stopRestorePollTimer();
    }
  }

  return (
    <div className="database-backups-page page-viewport">
      <PageMasthead
        title="备份管理"
        responsiveActions
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <Button asChild variant="outline" size="sm" className="group">
              <Link to={returnTo}>
                <BtnIco icon={ArrowLeft} motion="back" />
                返回数据库
              </Link>
            </Button>
            <RefreshIconButton busy={listBusy} showLabel onClick={loadRuns} />
          </div>
        }
      />

      <div className="page-viewport__body">
      {err ? <div className="alert alert--err" role="alert">{err}</div> : null}
      {pageReady || runs.length ? (
        <>
          <Card className="database-backups-page__panel min-w-0">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-3 sm:px-5">
              <CardTitle withIcon>
                <PanelTitleIcon icon={HardDrive} />
                备份目录
              </CardTitle>
              <Button type="button" size="sm" variant={createOpen ? "outline" : "default"}
                icon={createOpen ? undefined : Plus} aria-expanded={createOpen} aria-controls="backup-create"
                onClick={() => setCreateOpen(!createOpen)}>
                {createOpen ? "收起设置" : "创建备份"}
              </Button>
            </CardHeader>
            <CardContent className="p-3 pt-0 sm:px-5">
              {backup.backupInfo && !backup.backupInfo.tool_available ? (
                <div className="alert alert--err database-backups-page__tool-alert">
                  <p style={{ margin: "0 0 8px" }}>
                    未检测到 <strong>{backup.backupInfo.tool_name}</strong>，无法从 WebUI 备份
                    {backup.backupInfo.tool_download_url ? (
                      <>
                        {" "}
                        请安装{" "}
                        <a href={backup.backupInfo.tool_download_url} target="_blank" rel="noopener noreferrer">
                          {backup.backupInfo.tool_download_label || backup.backupInfo.tool_name}
                        </a>
                      </>
                    ) : (
                      <> 请安装 {backup.backupInfo.tool_download_label || backup.backupInfo.tool_name}</>
                    )}
                    并加入 PATH
                  </p>
                  {backup.backupInfo.tool_install_hint ? (
                    <p className="muted" style={{ margin: 0, fontSize: "0.92em" }}>
                      {backup.backupInfo.tool_install_hint}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {backup.backupInfo?.restore_tool_name && !backup.backupInfo.restore_tool_available ? (
                <div className="alert alert--warn database-backups-page__tool-alert">
                  未检测到 <strong>{backup.backupInfo.restore_tool_name}</strong>，历史备份可下载但无法从控制台恢复
                </div>
              ) : null}

              <div className="database-backups-page__form">
                <div className="prefs-form-field">
                  <p className="mb-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {backup.backendLabel} · {connectionHint} {backup.backupInfo?.tool_name && `· ${backup.backupInfo.tool_name}`}
                  </p>
                  <div className="database-backups-page__dir-row">
                    <Input
                      aria-label="备份父目录"
                      placeholder="留空使用默认目录"
                      value={backup.outputParent}
                      disabled={listBusy || deleting || backup.busy}
                      onChange={(e) => backup.setOutputParent(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      icon={FolderOpen}
                      disabled={listBusy || deleting || backup.busy}
                      onClick={() => setDirPickerOpen(true)}
                    >
                      浏览…
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="shrink-0"
                      icon={FolderCheck}
                      disabled={listBusy || deleting || backup.busy}
                        onClick={() => void loadRuns()}
                    >
                      {listBusy ? "刷新中…" : "应用目录"}
                    </Button>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">每次备份存入独立子目录</p>
                </div>
              </div>
              <div id="backup-create" hidden={!createOpen} className="border-t pt-3">
                <div className="prefs-form-field">
                  <label className="prefs-form-field__label" htmlFor="backup-label">目录后缀（可选）</label>
                  <Input
                    id="backup-label"
                    placeholder="例如 before_upgrade"
                    value={backup.label}
                    disabled={backup.busy}
                    onChange={(e) => backup.setLabel(e.target.value)}
                  />
                </div>
                <div className="prefs-form-field">
                  <label className="prefs-form-field__label">备份范围</label>
                  <Select
                    value={backup.targetMode}
                    disabled={backup.busy}
                    onValueChange={(v) => backup.setTargetMode(v as "all" | "selected")}
                  >
                    <SelectTrigger className="w-full" aria-label="备份范围">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value="all">
                        {backup.backupInfo?.backend === "mongodb" ? "整库 / 预设关键集合" : "整库"}
                      </SelectItem>
                      <SelectItem value="selected">
                        指定{backup.backupInfo?.backend === "postgres" ? "表" : "集合"}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {backup.backupInfo?.backend === "mongodb" && backup.targetMode === "all" ? (
                  <div className="prefs-form-field">
                    <label className="prefs-form-field__label">MongoDB 预设</label>
                    <Select
                      value={backup.scope}
                      disabled={backup.busy}
                      onValueChange={(v) => backup.setScope(v as "full" | "important")}
                    >
                      <SelectTrigger className="w-full" aria-label="MongoDB 预设">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="start">
                        {backup.scopeOptions.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                {backup.backupInfo?.backend === "postgres" ? (
                  <div className="prefs-form-field">
                    <label className="prefs-form-field__label">PostgreSQL 格式</label>
                    <Select
                      value={backup.pgFormat}
                      disabled={backup.busy}
                      onValueChange={(v) => backup.setPgFormat(v as "custom" | "plain" | "directory")}
                    >
                      <SelectTrigger className="w-full" aria-label="PostgreSQL 格式">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent align="start">
                        <SelectItem value="custom">custom（.dump，推荐）</SelectItem>
                        <SelectItem value="plain">plain SQL（.sql）</SelectItem>
                        <SelectItem value="directory">directory（目录格式）</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                {backup.targetMode === "selected" && targetOptions.length ? (
                  <div className="prefs-form-field database-backups-page__targets">
                    <div className="database-backups-page__targets-hd">
                      <label className="prefs-form-field__label">
                        选择{backup.backupInfo?.backend === "postgres" ? "表" : "集合"}
                      </label>
                      <Label htmlFor="backup-targets-all" className="database-backups-page__targets-all">
                        <Checkbox id="backup-targets-all"
                          checked={allTargetsSelected || (targetOptions.some(name => selectedTargets.includes(name)) ? "indeterminate" : false)}
                          disabled={backup.busy} onCheckedChange={checked => toggleAllTargets(checked === true)} />
                        全选
                      </Label>
                    </div>
                    <BackupTargetTree
                      value={selectedTargets}
                      options={targetOptions}
                      backend={backup.backupInfo?.backend ?? null}
                      disabled={backup.busy}
                      onChange={setSelectedTargets}
                    />
                  </div>
                ) : null}
                <div className="flex justify-end pt-2">
                  <Button type="button" size="sm" disabled={anyJobBusy || !backup.toolReady} onClick={() => void startBackup()}>
                    {backup.busy ? "备份中…" : "开始备份"}
                  </Button>
                </div>
              </div>
              {backup.busy ? (
                <div className="database-backup-progress" role="status" aria-live="polite">
                  <div className="database-backup-progress__head">
                    <span className="database-backup-progress__label">{backup.progressComplete ? "备份完成" : "备份进行中"}</span>
                    <span className="database-backup-progress__elapsed muted">
                      已用时 {formatBackupElapsed(backup.elapsedSec)} · 已写入 {formatBackupBytes(backup.jobSizeBytes)}
                    </span>
                  </div>
                  <div className="database-backup-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100}>
                    <span className={`database-backup-progress__fill${backup.progressComplete ? " database-backup-progress__fill--done" : ""}`} />
                  </div>
                  <p className="muted database-backup-progress__hint">{backup.progressHint()}</p>
                </div>
              ) : null}

              {restoreBusy ? (
                <div className="database-backup-progress" role="status" aria-live="polite">
                  <div className="database-backup-progress__head">
                    <span className="database-backup-progress__label">正在恢复数据库</span>
                    <span className="database-backup-progress__elapsed muted [overflow-wrap:anywhere]">{restoreJob?.output_dir || "—"}</span>
                  </div>
                  <div className="database-backup-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100}>
                    <span className="database-backup-progress__fill" />
                  </div>
                  <p className="muted database-backup-progress__hint">正在将备份写回数据库，请勿关闭页面或再次发起恢复</p>
                </div>
              ) : null}

              {backup.result ? (
                <div className="database-backups-page__result [overflow-wrap:anywhere]">
                  <p style={{ margin: "0 0 8px" }}>
                    <strong>输出目录</strong> {backup.result.output_dir}
                  </p>
                  {backup.result.artifacts.map((art, i) => (
                    <p key={i} className="muted" style={{ margin: "0 0 4px", wordBreak: "break-all" }}>
                      产物：{art}
                    </p>
                  ))}
                  <p className="muted" style={{ margin: "8px 0 0" }}>
                    大小：{formatBackupBytes(backup.result.size_bytes)}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="database-backups-page__panel min-w-0">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-3 sm:px-5">
              <div className="min-w-0 space-y-1">
                <CardTitle withIcon>
                  <PanelTitleIcon icon={History} />
                  历史备份
                </CardTitle>
                {runs.length ? <p className="text-xs tabular-nums text-muted-foreground">{runs.length} 项 · {formatBackupBytes(totalBytes)}</p> : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={deleting || anyJobBusy || selectedCount === 0}
                aria-label={deleting ? "删除中" : `删除所选 ${selectedCount} 个备份`}
                onClick={() => void deleteSelected()}
              >
                <span className="database-backups-page__delete-label">{deleting ? "删除中…" : "删除所选"}</span>
                {!deleting && selectedCount > 0 ? (
                  <span className="database-backups-page__delete-count">（{selectedCount}）</span>
                ) : null}
              </Button>
            </CardHeader>
            <CardContent className="p-3 pt-0 sm:px-5">
              {listBusy && !runs.length ? (
                <ConsoleBlockSkeleton lines={3} label="正在扫描备份" />
              ) : !runs.length ? (
                !pageErr ? <p className="muted database-backups-page__empty">暂无历史备份</p> : null
              ) : (
                <div className="database-backups-page__runs">
                  <div className="database-backups-page__mobile-toolbar">
                    <Label htmlFor="backup-select-all" className="database-backups-page__mobile-select-all">
                      <Checkbox id="backup-select-all" checked={allSelected || (someSelected ? "indeterminate" : false)} disabled={deleting}
                        onCheckedChange={checked => toggleSelectAll(checked === true)} />
                      {selectionLabel}
                    </Label>
                    <span className="muted database-backups-page__mobile-count">
                      已选 {selectedCount} 项
                    </span>
                  </div>
                  <ul className="database-backups-page__cards event-timeline" aria-label="备份列表">
                    {visibleRuns.map((row) => (
                      <li key={row.path} data-tone={runStatus(row) === "failed" ? "error" : "info"}
                        className={`database-backups-page__card${selected.has(row.path) ? " is-selected" : ""}`}>
                        <div className="database-backups-page__card-hd">
                          <Checkbox
                            checked={selected.has(row.path)}
                            aria-label={`选择 ${row.name}`}
                            disabled={deleting}
                            onCheckedChange={checked => toggleRow(row.path, checked === true)}
                          />
                          <div className="database-backups-page__card-main">
                            <div className="database-backups-page__card-name database-backups-page__path-hover" title={row.path}>
                              {row.name}
                            </div>
                            <div className="database-backups-page__card-meta">
                              <span className="event-tag">{backupBackendLabel(row.backend)}</span>
                              <span className="database-backups-page__card-time">修改于 {formatModifiedAt(row.modified_at)}</span>
                            </div>
                          </div>
                          <div className="database-backups-page__card-size">{formatBackupBytes(row.size_bytes)}</div>
                        </div>
                        <div className="database-backups-page__card-actions">
                          {renderRunStatus(row)}
                          <div className="database-backups-page__row-btns">
                            <Button type="button" size="sm" disabled={runStatus(row) !== "completed" || anyJobBusy || !restoreToolReady} onClick={() => void restoreRun(row)}>
                              {restoreBusy && restoreJob?.output_dir === row.path ? "恢复中…" : "恢复"}
                            </Button>
                            <Button type="button" size="sm" variant="outline" disabled={runStatus(row) !== "completed" || downloadState(row.path).status === "downloading"} onClick={() => void downloadRun(row)}>
                              {downloadState(row.path).status === "downloading" ? "下载中…" : "下载"}
                            </Button>
                          </div>
                        </div>
                        {downloadState(row.path).status === "downloading" ? (
                          <div className="database-backups-page__download-progress">
                            <div className="database-backup-progress__bar" role="progressbar" aria-valuenow={downloadState(row.path).progress} aria-valuemin={0} aria-valuemax={100}>
                              <span className="database-backup-progress__fill" style={{ width: `${Math.max(downloadState(row.path).progress, 8)}%` }} />
                            </div>
                          </div>
                        ) : null}
                        {downloadState(row.path).status === "failed" ? (
                          <div className="database-backups-page__download-error muted">{downloadState(row.path).error}</div>
                        ) : null}
                        {restoreFailedPaths[row.path] ? (
                          <div className="database-backups-page__download-error muted">{restoreFailedPaths[row.path]}</div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {runsPager.showPager && <ConsolePagerBar {...runsPager} unit="项" />}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <ConsolePageSkeleton panels={2} />
      )}

      </div>
      <BackupDirPicker
        open={dirPickerOpen}
        initialPath={backup.outputParent}
        onClose={() => setDirPickerOpen(false)}
        onSelect={(path) => {
          backup.setOutputParent(path);
          setDirPickerOpen(false);
          void loadRuns(path);
        }}
      />
      {confirmDialog}
    </div>
  );
}
