import { queryKeys } from "@/api/queryKeys";
import { formatLocalDateTime } from "@/utils/localDateTime";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import "@/styles/update-page.css";
import TaskProgressTrack from "@/components/TaskProgressTrack";
import { axiosErrorDetail } from "@/api/http";
import { fetchAiInstallStatus, putPluginConfig } from "@/api/console";
import {
  fetchUpdateChangelog,
  fetchUpdateCheckAll,
  fetchUpdateCheck,
  fetchBotUpdateCheck,
  fetchUpdateApplyJobActive,
  fetchUpdateHistory,
  fetchWebuiAutoUpdateStatus,
  fetchInstances,
  openUpdateApplyJobEventSource,
  postBotGitApply,
  postUpdateApply,
  postWebuiAutoUpdateAck,
  postWebuiAutoUpdateRunOnce,
  type UpdateChangelogTarget,
  type WebuiAutoUpdateStatusData,
} from "@/api/fullConsole";
import { botGitUpdateFailure, BotGitUpdateFailureDetails, type BotGitUpdateFailure } from "@/components/BotGitUpdateFailure";
import BotGitUpdatePanel, { type BotBranchSnapshot } from "@/components/BotGitUpdatePanel";
import DockerImageUpdateGuide, { DOCKER_IMAGE_GUIDE_ID } from "@/components/DockerImageUpdateGuide";
import type { BotGitStatusData, UpdateApplyJobResult, UpdateApplyJobSnapshot, UpdateApplyTargetResult, UpdateCheckAllData } from "@/api/pallasTypes";
import type { HealthResponse } from "@/api/health";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import PluginVersionPanel from "@/components/PluginVersionPanel";
import WebuiVersionDialog from "@/components/WebuiVersionDialog";
import BotUpdateProgressDialog, { completedBotUpdate, updateProgressEvent, type BotUpdateProgress } from "@/components/BotUpdateProgressDialog";
import MiSansUpdateOffer from "@/components/MiSansUpdateOffer";
import DiagnosticLogLink from "@/components/DiagnosticLogLink";
import type { LogDiagnosticTopic } from "@/utils/logDiagnostics";
import { releaseNotesToSafeHtml } from "@/utils/releaseNotesHtml";
import { waitForUpdateApplyJob, type UpdateApplyCompletePayload } from "@/utils/updateApplyJobStream";
import {
  InstallJobFailedError,
  InstallJobStreamCancelledError,
  InstallJobStreamInterruptedError,
} from "@/utils/installJobStream";
import { getActiveJob } from "@/utils/activeJobSession";
import { botStartupVersion, pallasBotVersionLabel, updateCheckCurrentTagLabel } from "@/utils/versionDisplay";
import { isWebuiDevTag } from "@/utils/webuiDevTag";
import { aiRuntimeUpdateOverview, releaseCheckState, type ReleaseCheckState } from "@/utils/updateOverview";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import {
  PALLAS_BOT_DOC,
  PALLAS_BOT_RELEASES,
  PALLAS_BOT_REPO,
  PALLAS_WEBUI_RELEASES,
  PALLAS_WEBUI_REPO,
} from "@/utils/pallasExternalLinks";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import GitMirrorDialog from "@/components/GitMirrorDialog";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import ChangelogTimeline from "@/components/ChangelogTimeline";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ConsoleSwitch from "@/components/ConsoleSwitch";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { pushConsoleToast } from "@/utils/consoleToast";
import { scrollShellMainToElement } from "@/utils/preserveShellScroll";
import { botSelectDropdownLabel } from "@/utils/botDisplay";
import { readPrefs, writePrefs } from "@/theme/applyShellTheme";
import {
  Bot,
  ChevronRight,
  Cpu,
  Clock3,
  Globe,
  GitBranch,
  Package,
  Download,
  ExternalLink,
  LayoutDashboard,
  Play,
  RefreshCw,
  Server,
  Tag,
  Timer,
} from "lucide-react";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { useBotFavorites } from "@/hooks/useBotFavorites";

const PB_WEBUI_PLUGIN = "pb_webui";
const WEBUI_AUTO_ENABLED = "pallas_webui_auto_update_enabled";
const BOT_AUTO_ENABLED = "pallas_bot_auto_update_enabled";
const BOT_UPDATE_TRACK = "pallas_bot_update_track";
const PLUGINS_AUTO_ENABLED = "pallas_plugins_auto_update_enabled";
const PLUGINS_AUTO_POLICY = "pallas_plugins_auto_update_policy";
const PLUGINS_AUTO_SKIP_LOCKED = "pallas_plugins_auto_update_skip_locked";
const PLUGINS_AUTO_BACKUP = "pallas_plugins_auto_update_backup";
const AUTO_NOTIFY_SUPERUSERS = "pallas_auto_update_notify_superusers";
const AUTO_NOTIFY_BOT_ID = "pallas_auto_update_notify_bot_id";
const WEBUI_AUTO_MODE = "pallas_webui_auto_update_schedule_mode";
const WEBUI_AUTO_INTERVAL = "pallas_webui_auto_update_interval_hours";
const WEBUI_AUTO_CRON_HOUR = "pallas_webui_auto_update_cron_hour";
const WEBUI_AUTO_CRON_MINUTE = "pallas_webui_auto_update_cron_minute";
const WEBUI_RELEASES_PAGE = PALLAS_WEBUI_RELEASES;
const BOT_RELEASES_PAGE = PALLAS_BOT_RELEASES;
const PENDING_CHANGELOG_KEY = "pallas.webui.pendingUpdateChangelog";
/** 汇报用牛：0 / 哨兵表示任选当前在线账号 */
const NOTIFY_BOT_ANY = "0";

const UPDATE_PANEL = "update-page__panel flex flex-col overflow-hidden shadow-none";
const UPDATE_PANEL_HD =
  "panel__hd panel__hd--split update-page__panel-hd-nowrap flex-row items-center justify-between space-y-0 border-b px-4 py-3";
const UPDATE_PANEL_BD = "panel__bd update-page__bd update-page__bd--release space-y-0 px-4 pb-4 pt-3";
const UPDATE_STATUS_PILL = "update-page__status-pill";

type ManualApplyKind = "web" | "bot";
type ApplyKind = ManualApplyKind | "auto";

type PendingChangelog = {
  kind: ManualApplyKind;
  tag: string;
};

type ChangelogView = {
  kind: ManualApplyKind;
  tag: string;
  markdown: string;
  changelogUrl: string;
  loading: boolean;
  error: string;
};

function readPendingChangelog(): PendingChangelog | null {
  try {
    const raw = sessionStorage.getItem(PENDING_CHANGELOG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingChangelog;
    if (!parsed?.tag || (parsed.kind !== "web" && parsed.kind !== "bot")) return null;
    return { kind: parsed.kind, tag: String(parsed.tag) };
  } catch {
    return null;
  }
}

function writePendingChangelog(draft: PendingChangelog) {
  try {
    sessionStorage.setItem(PENDING_CHANGELOG_KEY, JSON.stringify(draft));
  } catch {
    /* ignore */
  }
}

function clearPendingChangelog() {
  try {
    sessionStorage.removeItem(PENDING_CHANGELOG_KEY);
  } catch {
    /* ignore */
  }
}

function applyKindToTarget(kind: ManualApplyKind): UpdateChangelogTarget {
  return kind === "bot" ? "bot" : "webui";
}

function UpdateFoldSummary({ children }: { children: ReactNode }) {
  return (
    <summary className="update-page__release-fold-summary">
      <ChevronRight className="update-page__release-fold-chevron" aria-hidden strokeWidth={2} />
      <span className="min-w-0">{children}</span>
    </summary>
  );
}

function UpdateReleaseNotesTrigger({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="update-page__release-notes-trigger" onClick={onClick}>
      <ChevronRight className="update-page__release-fold-chevron" aria-hidden strokeWidth={2} />
      <span className="min-w-0">{label}</span>
    </button>
  );
}

type UpdateActionResult = { tone: "ok" | "warn" | "err"; text: string; occurredAt?: number };

function autoUpdateFeedback(done: UpdateApplyCompletePayload): { result: UpdateActionResult; reload: boolean } {
  if (done.result?.activation === "not_scheduled") {
    return { result: { tone: "warn", text: "更新已应用，未安排自动重启；请检查结果后手动重启" }, reload: false };
  }
  const tick = done.result?.tick ?? done.result;
  const state = tick?.result;
  const targets = Object.entries(tick?.targets ?? {});
  const updated = targets.filter(([, target]) => target.result === "applied" || target.result === "partial");
  if (state === "applied" || state === "partial" || updated.length) {
    const targetLabels: Record<string, string> = { webui: "WebUI", bot: "Bot", plugins: "插件" };
    const partial = state === "partial" || state === "failed" ||
      targets.some(([, target]) => ["partial", "failed", "error"].includes(target.result ?? ""));
    const names = updated.map(([kind]) => targetLabels[kind] ?? kind).join("、");
    return {
      result: {
        tone: partial ? "warn" : "ok",
        occurredAt: partial ? Date.now() : undefined,
        text: partial
          ? `部分更新成功${names ? `：${names}` : ""}；请查看各项目的更新结果`
          : (names ? `已更新：${names}` : done.message || "已自动更新"),
      },
      reload: done.result?.activation === "online" || updated.some(([kind]) => kind === "webui"),
    };
  }
  if (state === "up_to_date") return { result: { tone: "ok", text: done.message || "本轮没有可应用的更新" }, reload: false };
  if (state === "skipped") return { result: { tone: "warn", text: done.message || "本轮已跳过：更新未开启或当前不可用" }, reload: false };
  return {
    result: { tone: "err", text: tick?.error || done.result?.last_error || done.message || "自动更新失败，请重试", occurredAt: Date.now() },
    reload: false,
  };
}

const activationLabels: Record<string, string> = {
  waiting: "等待上线", online: "已确认上线", not_scheduled: "未安排重启", manual: "待手动重启",
  failed: "重启失败", timeout: "重启超时", mismatch: "版本不符",
};

type UpdateResultFactsProps = Pick<UpdateApplyJobSnapshot, "kind" | "previous_version" | "target" | "result">;

function UpdateTargetFacts({ result, previous, target, label, showRecoveryRef }: {
  result?: UpdateApplyTargetResult | null;
  previous?: string;
  target?: string;
  label: string;
  showRecoveryRef?: boolean;
}) {
  const version = result?.tag || target || result?.target_commit;
  const from = result?.from_tag || previous;
  const commit = result?.target_commit;
  const recoveryRef = showRecoveryRef === false ? undefined : result?.recovery_ref;
  if (!version && !recoveryRef) return null;
  return (
    <ConsoleMetaRow>
      {version ? <ConsoleMetaItem icon={Tag} label={label} showLabel>
        <code>{from && from !== version ? `${from} → ${version}` : version}</code>
      </ConsoleMetaItem> : null}
      {commit && commit !== version ? <ConsoleMetaItem icon={GitBranch} label="目标提交" showLabel><code>{commit}</code></ConsoleMetaItem> : null}
      {recoveryRef ? <ConsoleMetaItem icon={GitBranch} label="Git 恢复点" showLabel><code>{recoveryRef}</code></ConsoleMetaItem> : null}
    </ConsoleMetaRow>
  );
}

function UpdateResultFacts({ kind, previous_version, target, result, showRecoveryRef }: UpdateResultFactsProps & { showRecoveryRef?: boolean }) {
  if (kind !== "auto") return (
    <UpdateTargetFacts result={result} previous={previous_version} target={target} label={kind === "bot" ? "Bot" : "WebUI"} showRecoveryRef={showRecoveryRef} />
  );

  const targets = result?.tick?.targets ?? result?.targets;
  const bot = targets?.bot;
  const botResult = {
    tag: bot?.tag || result?.tag,
    from_tag: bot?.from_tag || result?.from_tag,
    target_commit: bot?.target_commit || result?.target_commit,
    recovery_ref: bot?.recovery_ref || result?.recovery_ref,
  };
  return <>
    <UpdateTargetFacts result={targets?.webui} label="WebUI" />
    <UpdateTargetFacts result={botResult} previous={previous_version} target={target} label="Bot" showRecoveryRef={showRecoveryRef} />
  </>;
}

function UpdateHistory() {
  const [expanded, setExpanded] = useState(false);
  const history = useQuery({
    queryKey: ["update-job-history"], queryFn: fetchUpdateHistory, enabled: expanded,
    retry: false, refetchInterval: expanded ? 15_000 : false,
  });
  return (
    <details className="min-w-0 border-t border-[var(--surface-divider)] px-1" onToggle={event => setExpanded(event.currentTarget.open)}>
      <summary className="cursor-pointer py-3 font-medium">更新历史</summary>
      {history.isLoading ? <p role="status">正在读取更新记录…</p> : null}
      {history.isError ? <p role="alert">无法读取历史，请确认 Bot 版本支持更新记录，稍后重新展开</p> : null}
      {history.data?.length === 0 ? <p className="muted">暂无更新记录</p> : null}
      <ol className="divide-y divide-[var(--surface-divider)] text-sm [overflow-wrap:anywhere]" aria-label="最近更新记录">
        {history.data?.map(row => {
          const status = { queued: "排队中", running: "执行中", failed: "失败", done: "已完成" }[row.phase];
          const activation = activationLabels[row.activation || ""];
          const failure = botGitUpdateFailure(row.result);
          return (
            <li className="grid min-w-0 gap-1 py-3" key={row.job_id}>
              <div className="flex flex-wrap justify-between gap-1">
                <strong>{{ bot: "Bot", webui: "WebUI", auto: "批量更新" }[row.kind]} · {failure?.title ?? (row.phase === "failed" ? status : activation || status)}</strong>
                <span className="muted">{formatCheckedAt(row.created_at)}</span>
              </div>
              <UpdateResultFacts {...row} showRecoveryRef={!failure} />
              {failure ? <>
                <div>{failure.guidance}</div>
                <BotGitUpdateFailureDetails failure={failure} />
              </> : row.error || !activation ? <div>{row.error || row.message}</div> : null}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function UpdateActionFeedback({ result, topic }: { result: UpdateActionResult | null; topic: LogDiagnosticTopic }) {
  return result ? (
    <div className={`alert alert--${result.tone} m-0`}>
      <p role={result.tone === "err" ? "alert" : "status"}>{result.text}</p>
      {result.occurredAt ? <DiagnosticLogLink topic={topic} at={result.occurredAt} /> : null}
    </div>
  ) : null;
}

function UpdateApplyProgress({
  label,
  percent,
}: {
  label: string;
  percent: number;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="update-page__apply-progress" role="status" aria-live="polite">
      <div className="update-page__apply-progress-head">
        <span className="update-page__apply-progress-label">{label}</span>
        {pct > 0 && <span className="update-page__apply-progress-pct muted">{pct}%</span>}
      </div>
      <TaskProgressTrack label={label} value={pct > 0 ? pct : undefined} />
    </div>
  );
}
function formatCheckedAt(ts?: number | null): string {
  if (ts == null || !Number.isFinite(ts) || ts <= 0) return "—";
  try {
    return formatLocalDateTime(new Date(ts * 1000), "compact");
  } catch {
    return "—";
  }
}

function botDeployLabel(mode?: string | null): string {
  if (mode === "docker") return "Docker";
  if (mode === "release_tag") return "正式版";
  if (mode === "release_tag_dirty") return "正式版 · 有本地改动";
  if (mode === "dev_clone") return "开发克隆";
  return "—";
}

function releaseNotesFoldSummary(
  currentTag: string | null | undefined,
  latestTag: string | null | undefined,
  hasUpdate: boolean | null | undefined,
): string {
  const latest = (latestTag || "").trim();
  const current = (currentTag || "").trim();
  if (hasUpdate && current && latest) return `${current} → ${latest} 版本公告`;
  if (latest) return `「${latest}」版本公告`;
  return "版本公告";
}

const RELEASE_STATES = {
  checking: { label: "检查中", tone: "secondary" },
  failed: { label: "检查失败", tone: "destructive" },
  stale: { label: "上次结果", tone: "warn" },
  available: { label: "有新版本", tone: "warn" },
  current: { label: "已是最新", tone: "success" },
  development: { label: "开发版本", tone: "secondary" },
  unknown: { label: "未确认", tone: "secondary" },
} as const;

function ReleaseStatus({ state, labelOverride }: { state: ReleaseCheckState; labelOverride?: string }) {
  const { label, tone } = RELEASE_STATES[state];
  return <Badge className={UPDATE_STATUS_PILL} variant={tone}>{labelOverride ?? label}</Badge>;
}

function CheckSource({ result }: { result?: { sources?: string[]; elapsed_ms?: number; using_cached_result?: boolean } }) {
  if (!result?.sources?.length && result?.elapsed_ms == null) return null;
  const names = (result.sources ?? []).map(id => id === "github" ? "GitHub" : id === "custom" ? "自定义镜像" : id);
  return <>
    {names.length > 0 ? <ConsoleMetaItem icon={Globe} label={result.using_cached_result ? "上次发布源" : "发布源"}
      title={(result.using_cached_result ? "上次发布源：" : "发布源：") + names.join("、")} showLabel={result.using_cached_result} outline>
      {names.join("、")}
    </ConsoleMetaItem> : null}
    {result.elapsed_ms != null ? <ConsoleMetaItem icon={Timer} label={result.using_cached_result ? "上次检查耗时" : "检查耗时"} showLabel>
      {(result.elapsed_ms / 1000).toFixed(2)} 秒
    </ConsoleMetaItem> : null}
  </>;
}

function VersionPair({
  current, latest, currentLabel = "当前版本", latestLabel = "最新版本",
}: { current: string; latest: string; currentLabel?: string; latestLabel?: string }) {
  return (
    <dl className="update-page__release-summary">
      <div className="update-page__release-stat">
        <dt className="update-page__release-stat-label">{currentLabel}</dt>
        <dd className="update-page__release-stat-value">{current}</dd>
      </div>
      <div className="update-page__release-stat">
        <dt className="update-page__release-stat-label">{latestLabel}</dt>
        <dd className="update-page__release-stat-value">{latest}</dd>
      </div>
    </dl>
  );
}

function VersionSummary({ items }: { items: ReadonlyArray<{
  label: string; shortLabel: string; value?: string | null; note?: string;
}> }) {
  return (
    <dl className="update-page__release-summary update-page__release-summary--triple">
      {items.map(({ label, shortLabel, value, note }) => {
        const shown = value?.trim() || "未取得";
        return (
          <div className="update-page__release-stat" key={label}>
            <dt className="update-page__release-stat-label" title={label} aria-label={label}>
              <span className="update-page__version-label-full">{label}</span>
              <span className="update-page__version-label-short" aria-hidden="true">{shortLabel}</span>
            </dt>
            <dd className="update-page__release-stat-value" title={shown}>
              {shown.length > 10 || note ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="update-page__version-value-trigger" aria-label={`查看完整${label}`}>{shown}</button>
                  </PopoverTrigger>
                  <PopoverContent className="update-page__version-popover" aria-label={label}>
                    <p className="muted text-xs">{label}</p>
                    <p className="mt-1 font-medium">{shown}</p>
                    {note ? <p className="mt-1 muted text-xs">{note}</p> : null}
                  </PopoverContent>
                </Popover>
              ) : shown}
            </dd>
            {note ? <dd className="update-page__release-stat-sub muted" title={note}>{note}</dd> : null}
          </div>
        );
      })}
    </dl>
  );
}

export default function UpdatePage() {
  const qc = useQueryClient();
  const location = useLocation();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const { favorites } = useBotFavorites();
  const jobWatchersRef = useRef(new Set<AbortController>());
  const reloadTimersRef = useRef(new Set<number>());
  const mountedRef = useRef(true);
  const [pageTab, setPageTab] = useState<"system" | "plugins" | "auto">(() => {
    const raw = new URLSearchParams(location.search).get("tab");
    return raw === "plugins" || raw === "auto" ? raw : "system";
  });
  const [focusDockerGuide, setFocusDockerGuide] = useState(false);
  const [dockerOverlayOpen, setDockerOverlayOpen] = useState(false);
  const [branchSnapshot, setBranchSnapshot] = useState<BotBranchSnapshot | null>(null);
  useEffect(() => {
    if (pageTab !== "system" || !focusDockerGuide) return;
    const guide = document.getElementById(DOCKER_IMAGE_GUIDE_ID);
    guide?.focus({ preventScroll: true });
    guide?.scrollIntoView?.({ block: "start", behavior: "instant" });
    setFocusDockerGuide(false);
  }, [pageTab, focusDockerGuide]);

  const [pluginRefreshHost, setPluginRefreshHost] = useState<HTMLDivElement | null>(null);
  const [webuiVersionOpen, setWebuiVersionOpen] = useState(false);
  const [applyKind, setApplyKind] = useState<ApplyKind | null>(null);
  const [applyPercent, setApplyPercent] = useState(0);
  useEffect(() => {
    if (!applyKind) void qc.invalidateQueries({ queryKey: ["update-job-history"] });
  }, [applyKind, qc]);
  const [applyHint, setApplyHint] = useState("");
  const [resumedResult, setResumedResult] = useState<UpdateResultFactsProps | null>(null);
  const [gitFailure, setGitFailure] = useState<BotGitUpdateFailure>();
  const [botProgress, setBotProgress] = useState<BotUpdateProgress | null>(null);
  const busy = applyKind != null;
  const [restartNotice, setRestartNotice] = useState("");
  const [webActionResult, setWebActionResult] = useState<UpdateActionResult | null>(null);
  const [autoActionResult, setAutoActionResult] = useState<UpdateActionResult | null>(null);
  const [err, setErr] = useState("");
  const [botLogAt, setBotLogAt] = useState<{ at: number; message: string } | null>(null);
  const [gitMirrorOpen, setGitMirrorOpen] = useState(false);
  const [changelog, setChangelog] = useState<ChangelogView | null>(null);
  const [showChangelogAfterUpdate, setShowChangelogAfterUpdate] = useState(
    () => readPrefs().showUpdateChangelog,
  );
  const [autoBusy, setAutoBusy] = useState(false);
  const [autoDraft, setAutoDraft] = useState({
    webui_enabled: false,
    bot_enabled: false,
    bot_update_track: "release" as "release" | "branch",
    plugins_enabled: false,
    plugin_policy: "compatible" as "compatible" | "patch" | "notify",
    skip_locked: true,
    backup: true,
    notify_superusers: false,
    notify_bot_id: 0,
    schedule_mode: "interval" as "interval" | "cron",
    interval_hours: 6,
    cron_hour: 4,
    cron_minute: 0,
  });
  const forceNextCheck = useRef(false);
  const q = useQuery({
    queryKey: queryKeys.updateCheckAll,
    queryFn: async ({ queryKey, signal }) => {
      const fresh = forceNextCheck.current;
      forceNextCheck.current = false;
      const prior = fresh ? qc.getQueryData<UpdateCheckAllData>(queryKey) : undefined;
      const cached = prior ?? await fetchUpdateCheckAll("cached");
      if (signal.aborted || (!fresh && !cached.refresh_pending)) return cached;
      if (cached.webui.refresh_pending == null || cached.bot.refresh_pending == null) {
        if (fresh) return fetchUpdateCheckAll("fresh");
        qc.setQueryData(queryKey, cached);
        return fetchUpdateCheckAll();
      }
      let snapshot = {
        ...cached, refresh_pending: true,
        webui: { ...cached.webui, refresh_pending: fresh || cached.webui.refresh_pending },
        bot: { ...cached.bot, refresh_pending: fresh || cached.bot.refresh_pending },
      };
      qc.setQueryData(queryKey, snapshot);
      async function refresh(target: "webui" | "bot") {
        const previous = snapshot[target];
        if (!previous.refresh_pending) return;
        let result;
        try {
          result = await (target === "webui" ? fetchUpdateCheck(fresh) : fetchBotUpdateCheck(fresh));
        } catch {
          result = { ...previous, using_cached_result: Boolean(previous.checked_at), error: "无法获取版本，请稍后重试" };
        }
        if (signal.aborted) return;
        snapshot = { ...snapshot, [target]: { ...result, refresh_pending: false } };
        snapshot.refresh_pending = snapshot.webui.refresh_pending || snapshot.bot.refresh_pending;
        snapshot.checked_at = Math.max(snapshot.webui.checked_at || 0, snapshot.bot.checked_at || 0);
        qc.setQueryData(queryKey, snapshot);
      }
      await Promise.all([refresh("webui"), refresh("bot")]);
      return snapshot;
    },
    retry: false,
  });
  const aiInstallQ = useQuery({ queryKey: queryKeys.aiInstall, queryFn: fetchAiInstallStatus });
  const autoQ = useQuery({
    queryKey: queryKeys.autoUpdate,
    queryFn: fetchWebuiAutoUpdateStatus,
    refetchInterval: 60_000,
  });
  const instQ = useQuery({ queryKey: queryKeys.instances, queryFn: () => fetchInstances() });
  const web = q.data?.webui;
  const bot = q.data?.bot;
  const aiRuntime = aiRuntimeUpdateOverview(aiInstallQ.data || {});

  function schedulePageReload(delayMs: number) {
    const timer = window.setTimeout(() => {
      reloadTimersRef.current.delete(timer);
      if (mountedRef.current) window.location.reload();
    }, delayMs);
    reloadTimersRef.current.add(timer);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      for (const timer of reloadTimersRef.current) window.clearTimeout(timer);
      reloadTimersRef.current.clear();
      for (const watcher of jobWatchersRef.current) watcher.abort();
      jobWatchersRef.current.clear();
    };
  }, []);

  const webCurrentDisplay = updateCheckCurrentTagLabel(web?.current_tag);
  const botCurrentDisplay = pallasBotVersionLabel(undefined, bot);
  const webReleaseNotesHtml = useMemo(() => releaseNotesToSafeHtml(web?.release_notes), [web?.release_notes]);
  const botReleaseNotesHtml = useMemo(() => releaseNotesToSafeHtml(bot?.release_notes), [bot?.release_notes]);
  const webReleaseNotesSummary = releaseNotesFoldSummary(web?.current_tag, web?.latest_tag, web?.has_update);
  const botReleaseNotesSummary = releaseNotesFoldSummary(bot?.current_tag, bot?.latest_tag, bot?.has_update);

  const webCallout = web?.has_update ? "更新完成后页面会自动刷新，不需要重启 Bot" : null;
  const botCallout = useMemo((): { kind: "warn" | "info"; text: string } | null => {
    if (!bot) return null;
    if (bot.deployment_mode === "release_tag_dirty") {
      return {
        kind: "warn",
        text: `更新前会自动 stash ${bot.dirty_file_count ?? 0} 项本地改动；冲突时需 git stash pop；建议插件放 local/plugins/`,
      };
    }
    return null;
  }, [bot]);

  const checkedAtDisplay = formatCheckedAt(q.data?.checked_at);
  const checkingSummary = q.isFetching && (!q.data || Boolean(q.data.refresh_pending));
  const checkingWeb = checkingSummary && web?.refresh_pending !== false;
  const checkingBot = checkingSummary && bot?.refresh_pending !== false;
  const isDocker = bot?.deployment_mode === "docker";
  const botTrack = !isDocker && (bot?.update_track || autoDraft.bot_update_track || "release") === "branch" ? "branch" : "release";
  // Observe data already fetched by AppShell and the version list.
  const health = useQuery<HealthResponse>({ queryKey: queryKeys.health, enabled: false });
  const localGit = useQuery<BotGitStatusData>({ queryKey: ["bot-git-status"], enabled: false });
  const bootVersion = botStartupVersion(health.data);
  const selectedBranch = bot?.update_branch?.trim() || bot?.upstream_ref?.replace(/^origin\//, "") || bot?.current_branch;
  const branchHistory = botTrack === "branch" && branchSnapshot?.branch === selectedBranch ? branchSnapshot : null;
  const localCommit = [branchHistory?.local, localGit.data?.head?.short_sha, localGit.data?.head?.sha, bot?.current_commit]
    .map((commit) => commit?.trim())
    .find((commit) => /^[0-9a-f]{7,40}$/i.test(commit ?? ""))?.slice(0, 7);
  const branchTip = (branchHistory?.tip || bot?.latest_commit)?.slice(0, 7);
  const branchResult = branchHistory?.atTip
    ? { ...bot, has_update: false }
    : branchHistory && branchTip !== bot?.latest_commit?.slice(0, 7)
      ? { ...bot, has_update: undefined }
      : bot;
  const webDevInstalled = isWebuiDevTag(web?.current_tag);
  const webState = webDevInstalled && !checkingWeb && !web?.error && !q.isError ? "development" : releaseCheckState(web, { checking: checkingWeb, failed: q.isError });
  const botState = releaseCheckState(branchResult, { checking: checkingBot, failed: q.isError, development: botTrack === "release", comparisonRef: botTrack === "branch" ? branchTip : undefined, currentRef: botTrack === "branch" ? localCommit : undefined });
  const runtimeFailed = aiInstallQ.isError || Boolean(aiInstallQ.data?.update_check_error);
  const runtimeState: ReleaseCheckState = runtimeFailed ? "failed" : aiInstallQ.isFetching ? "checking"
    : aiRuntime.state === "update_available" ? "available"
    : aiRuntime.state === "current" ? "current" : "unknown";
  const states = [webState, botState, runtimeState];
  const updates = ["WebUI", isDocker ? "Bot 正式版" : "Bot 本体", "媒体服务"].filter((_, index) => states[index] === "available");
  const incomplete = states.includes("failed") || states.includes("stale") || webState === "unknown" || botState === "unknown"
    || (runtimeState === "unknown" && aiRuntime.state !== "external" && aiRuntime.state !== "different");
  const checkingVersions = states.includes("checking");
  const runtimeDifferent = !runtimeFailed && !aiInstallQ.isFetching && aiRuntime.state === "different";
  const webApplyDisabled = busy || checkingWeb || webState !== "available" || !web?.latest_tag;
  const autoReady = Boolean(autoQ.data) && !autoQ.isError;
  const autoTargets = [
    ...(autoDraft.webui_enabled ? ["控制台 WebUI"] : []),
    ...(autoDraft.bot_enabled ? ["Bot 本体"] : []),
    ...(autoDraft.plugins_enabled ? ["已安装插件"] : []),
  ];

  const botDocLinks = useMemo(() => {
    const isDocker = bot?.deployment_mode === "docker";
    const links: { href: string; label: string }[] = [
      { href: PALLAS_BOT_DOC.home, label: "在线文档" },
      { href: PALLAS_BOT_REPO, label: "Pallas-Bot 仓库" },
      { href: PALLAS_BOT_DOC.siteCustomization, label: "站点定制与更新" },
      { href: PALLAS_BOT_DOC.localReadme, label: "local 目录说明" },
    ];
    if (isDocker) links.unshift({ href: PALLAS_BOT_DOC.dockerDeployment, label: "Docker 部署" });
    else links.push({ href: PALLAS_BOT_DOC.deployment, label: "标准部署" });
    links.push({ href: PALLAS_BOT_DOC.faqUpdates, label: "FAQ · 更新与版本" });
    return links;
  }, [bot?.deployment_mode]);

  const notifyBotOptions = useMemo(() => {
    const data = instQ.data;
    const seen = new Set<string>();
    const out: Array<{ id: string; nickname: string }> = [];
    if (data) {
      for (const b of data.nonebot_bots ?? []) {
        const id = String(b.self_id || "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
      }
      for (const cfg of data.db_bot_configs ?? []) {
        const id = String(cfg.account ?? "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ id, nickname: data.bot_profiles?.[id]?.nickname?.trim() || "" });
      }
    }
    const cur = autoDraft.notify_bot_id > 0 ? String(autoDraft.notify_bot_id) : "";
    if (cur && !seen.has(cur)) {
      out.push({ id: cur, nickname: data?.bot_profiles?.[cur]?.nickname?.trim() || "" });
    }
    return out;
  }, [instQ.data, autoDraft.notify_bot_id]);

  const notifyBotSelected = notifyBotOptions.find((b) => b.id === String(autoDraft.notify_bot_id));

  const webDocLinks = useMemo(
    () => [
      { href: (web?.release_url || "").trim() || WEBUI_RELEASES_PAGE, label: "GitHub 发布页" },
      { href: PALLAS_WEBUI_REPO, label: "Pallas-Bot-WebUI 仓库" },
      { href: PALLAS_BOT_DOC.siteCustomization, label: "站点定制与更新" },
      { href: PALLAS_BOT_DOC.faqUpdates, label: "FAQ · 更新与版本" },
    ],
    [web?.release_url],
  );

  useEffect(() => {
    let cancelled = false;
    let watcher: AbortController | null = null;
    const mapKind = (raw: string | undefined): ApplyKind => {
      if (raw === "bot") return "bot";
      if (raw === "webui" || raw === "web") return "web";
      return "auto";
    };
    const resume = async () => {
      const snapshot = await fetchUpdateApplyJobActive().catch(() => null);
      if (cancelled) return;
      const active = snapshot?.job_id && (snapshot.phase === "queued" || snapshot.phase === "running") ? snapshot : null;
      const saved = getActiveJob("update-apply");
      const jobId = active?.job_id || saved?.jobId;
      if (!jobId) return;

      const savedMeta = saved?.jobId === jobId ? saved.meta : undefined;
      const kind = mapKind(active?.kind ?? savedMeta?.kind);
      const savedRestart = savedMeta?.restart;
      const restart = active?.restart ?? (savedRestart === undefined ? undefined : savedRestart === "true");
      const hint = active?.message || "正在恢复更新进度…";
      setApplyKind(kind);
      setApplyPercent(Math.max(1, Number(active?.progress_percent) || 1));
      setApplyHint(hint);
      if (kind === "bot") setBotProgress({ stage: "installing", restart, message: hint });
      const recordResult = (result: UpdateApplyJobResult, snapshot?: UpdateApplyCompletePayload) => {
        setResumedResult({
          kind: kind === "web" ? "webui" : kind,
          previous_version: snapshot?.previous_version || active?.previous_version,
          target: snapshot?.target || active?.target,
          result,
        });
      };
      watcher = new AbortController();
      jobWatchersRef.current.add(watcher);
      try {
        const done = await waitForUpdateApplyJob(
          jobId,
          openUpdateApplyJobEventSource,
          (p) => {
            if (cancelled || watcher?.signal.aborted) return;
            setApplyPercent(p.percent);
            if (p.message) setApplyHint(p.message);
            if (kind === "bot") setBotProgress((prev) => prev && updateProgressEvent(prev, p));
          },
          { kind, ...(restart === undefined ? {} : { restart: String(restart) }) },
          watcher.signal,
        );
        if (cancelled || watcher.signal.aborted) return;
        setApplyPercent(100);
        await Promise.all([
          qc.invalidateQueries({ queryKey: queryKeys.autoUpdate }),
          qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
        ]);
        if (cancelled || watcher.signal.aborted) return;
        if (done.result) recordResult(done.result, done);
        const resultMsg = done.result?.message || done.message || "更新完成";
        if (kind === "web") {
          if (done.result?.tag) queueChangelogAfterUpdate("web", done.result.tag);
          setWebActionResult({ tone: "ok", text: `${resultMsg} · 正在刷新页面以载入新版本…` });
          schedulePageReload(800);
          return;
        }
        if (kind === "auto") {
          const { result, reload } = autoUpdateFeedback(done);
          setAutoActionResult(result);
          if (reload) {
            queueAutoChangelog(done);
            schedulePageReload(1500);
            return;
          }
        } else {
          showBotResult(done, restart);
        }
        setApplyKind(null);
        setApplyPercent(0);
        setApplyHint("");
      } catch (e) {
        if (cancelled || e instanceof InstallJobStreamCancelledError) return;
        if (e instanceof InstallJobStreamInterruptedError) {
          setApplyHint("暂时无法读取进度；更新可能仍在后台进行；重新进入本页可恢复查看");
          setApplyPercent(0);
          if (kind === "bot") reportBotProgressError(e);
          return;
        }
        if (e instanceof InstallJobFailedError && e.result) recordResult(e.result as UpdateApplyJobResult);
        const failure = captureGitUpdateFailure(e);
        if (kind === "bot") reportBotProgressError(e, failure);
        const detail = e instanceof Error ? e.message : (e == null ? "" : axiosErrorDetail(e)) || "更新失败，请重试";
        if (kind === "web") setWebActionResult({ tone: "err", text: detail, occurredAt: Date.now() });
        else if (kind === "auto" && !failure) setAutoActionResult({ tone: "err", text: detail, occurredAt: Date.now() });
        else if (kind === "bot" && !failure) {
          setErr(detail);
          setBotLogAt({ at: Date.now(), message: detail });
          pushConsoleToast(detail, "err");
        }
        setApplyKind(null);
        setApplyPercent(0);
        setApplyHint("");
      } finally {
        if (watcher) jobWatchersRef.current.delete(watcher);
      }
    };
    void resume();
    return () => {
      cancelled = true;
      watcher?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const data = autoQ.data;
    if (!data) return;
    const mode = data.schedule_mode === "cron" ? "cron" : "interval";
    setAutoDraft({
      webui_enabled: Boolean(data.webui?.enabled ?? data.enabled),
      bot_enabled: Boolean(data.bot?.enabled),
      bot_update_track: data.bot?.update_track === "branch" ? "branch" : "release",
      plugins_enabled: Boolean(data.plugins?.enabled),
      plugin_policy:
        data.plugins?.policy === "patch" || data.plugins?.policy === "notify"
          ? data.plugins.policy
          : "compatible",
      skip_locked: data.plugins?.skip_locked !== false,
      backup: data.plugins?.backup !== false,
      notify_superusers: Boolean(data.notify_superusers),
      notify_bot_id: Math.max(0, Math.floor(Number(data.notify_bot_id) || 0)),
      schedule_mode: mode,
      interval_hours: Math.max(1, Math.min(168, Number(data.interval_hours) || 6)),
      cron_hour: Math.max(0, Math.min(23, Number(data.cron_hour) || 0)),
      cron_minute: Math.max(0, Math.min(59, Number(data.cron_minute) || 0)),
    });
  }, [autoQ.data]);

  useEffect(() => {
    if (!autoQ.data?.pending_notice) return;
    void (async () => {
      try {
        await postWebuiAutoUpdateAck();
        await qc.invalidateQueries({ queryKey: queryKeys.autoUpdate });
      } catch {
        /* ignore */
      }
    })();
  }, [autoQ.data?.pending_notice, qc]);

  useEffect(() => {
    const raw = (location.hash || "").replace(/^#/, "").trim();
    if (!raw || q.isLoading) return;
    requestAnimationFrame(() => {
      scrollShellMainToElement(document.getElementById(raw), { smooth: true });
    });
  }, [location.hash, q.isLoading, q.dataUpdatedAt]);

  async function openChangelogDialog(kind: ManualApplyKind, tag: string) {
    setChangelog({
      kind,
      tag,
      markdown: "",
      changelogUrl: "",
      loading: true,
      error: "",
    });
    try {
      const data = await fetchUpdateChangelog(applyKindToTarget(kind));
      setChangelog({
        kind,
        tag,
        markdown: data.markdown || "",
        changelogUrl: (data.changelog_url || "").trim(),
        loading: false,
        error: "",
      });
    } catch (e) {
      setChangelog({
        kind,
        tag,
        markdown: "",
        changelogUrl: "",
        loading: false,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  useEffect(() => {
    const pending = readPendingChangelog();
    if (!pending) return;
    clearPendingChangelog();
    if (!readPrefs().showUpdateChangelog) return;
    void openChangelogDialog(pending.kind, pending.tag);
  }, []);

  function queueChangelogAfterUpdate(kind: ManualApplyKind, tag: string) {
    if (!readPrefs().showUpdateChangelog) return;
    writePendingChangelog({ kind, tag });
  }

  function queueAutoChangelog(done: UpdateApplyCompletePayload) {
    const targets = done.result?.tick?.targets ?? done.result?.targets;
    if (done.result?.activation === "online" && targets?.bot?.tag) queueChangelogAfterUpdate("bot", targets.bot.tag);
    else if (targets?.webui?.tag) queueChangelogAfterUpdate("web", targets.webui.tag);
  }

  function showBotResult(done: UpdateApplyCompletePayload, restart?: boolean) {
    setBotProgress((prev) => prev && completedBotUpdate(prev, done));
    const result = done.result;
    if (result?.activation === "not_scheduled") {
      setErr("文件已更新，但未能安排重启；请检查进程日志后手动重启");
      return;
    }
    if (restart && !result?.restart_scheduled) {
      setErr("文件已更新，未确认重启安排；请检查进程状态后手动重启");
      return;
    }
    if (result?.activation === "online" && result.restart_scheduled) {
      setRestartNotice("");
      pushConsoleToast(result.message || done.message || "已确认新版上线");
    } else {
      setRestartNotice(result?.message || done.message || "文件已更新，请手动重启 Bot");
    }
  }

  function captureGitUpdateFailure(e: unknown) {
    const failure = e instanceof InstallJobFailedError ? botGitUpdateFailure(e.result as UpdateApplyJobResult | null) : undefined;
    if (failure) setGitFailure(failure);
    return failure;
  }

  function reportBotProgressError(e: unknown, failure?: BotGitUpdateFailure) {
    setBotProgress((prev) => {
      if (!prev) return prev;
      if (failure) return { ...prev, gitFailure: failure, stage: "installing", restart: false, outcome: "failed" };
      const result = e instanceof InstallJobFailedError ? e.result : null;
      const interrupted = e instanceof InstallJobStreamInterruptedError;
      const activation = result?.activation;
      const stage = activation === "mismatch" ? "verifying" : result?.restart_scheduled ? "restarting" : prev.stage;
      return { ...prev, stage, restart: result?.restart_scheduled || prev.restart,
        outcome: interrupted || activation === "timeout" || activation === "unconfirmed" ? "uncertain" : "failed",
        message: interrupted ? "更新可能仍在后台进行，重新进入本页可恢复查看" : e instanceof Error ? e.message : axiosErrorDetail(e) };
    });
  }

  async function saveAutoUpdate(patch: Partial<typeof autoDraft>) {
    if (!autoReady || autoBusy || busy) return;
    const next = { ...autoDraft, ...patch };
    const fields: Record<keyof typeof autoDraft, string> = {
      webui_enabled: WEBUI_AUTO_ENABLED,
      bot_enabled: BOT_AUTO_ENABLED,
      bot_update_track: BOT_UPDATE_TRACK,
      plugins_enabled: PLUGINS_AUTO_ENABLED,
      plugin_policy: PLUGINS_AUTO_POLICY,
      skip_locked: PLUGINS_AUTO_SKIP_LOCKED,
      backup: PLUGINS_AUTO_BACKUP,
      notify_superusers: AUTO_NOTIFY_SUPERUSERS,
      notify_bot_id: AUTO_NOTIFY_BOT_ID,
      schedule_mode: WEBUI_AUTO_MODE,
      interval_hours: WEBUI_AUTO_INTERVAL,
      cron_hour: WEBUI_AUTO_CRON_HOUR,
      cron_minute: WEBUI_AUTO_CRON_MINUTE,
    };
    const keys = Object.keys(patch) as (keyof typeof autoDraft)[];
    setAutoBusy(true);
    setErr("");
    try {
      await putPluginConfig(PB_WEBUI_PLUGIN, Object.fromEntries(keys.map((key) => [fields[key], next[key]])));
      setAutoDraft(next);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.autoUpdate }),
        qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
        invalidatePluginCatalogQueries(qc),
      ]);
      const anyOn = next.webui_enabled || next.bot_enabled || next.plugins_enabled;
      pushConsoleToast(
        anyOn
          ? next.schedule_mode === "cron"
            ? `自动更新已保存（每天 ${String(next.cron_hour).padStart(2, "0")}:${String(next.cron_minute).padStart(2, "0")}）`
            : `自动更新已保存（每 ${next.interval_hours} 小时）`
          : "自动更新设置已保存",
        "ok",
      );
    } catch (e) {
      const detail = axiosErrorDetail(e) || (e instanceof Error ? e.message : String(e));
      setErr(detail);
      pushConsoleToast(detail, "err");
    } finally {
      setAutoBusy(false);
    }
  }

  async function runAutoOnce() {
    if (!autoReady || autoBusy || busy || !autoTargets.length) return;
    if (!(await confirm({
      title: "立即检查并应用更新",
      subtitle: `检查这些已开启的项目：${autoTargets.join("、")}；发现可用更新时会立即应用`,
      warnings: autoDraft.bot_enabled || autoDraft.plugins_enabled ? ["更新 Bot 或插件后，Bot 可能重启，连接会短暂中断"] : undefined,
      confirmLabel: "检查并应用",
      confirmVariant: "default",
    })) || !mountedRef.current) return;
    const watcher = new AbortController();
    jobWatchersRef.current.add(watcher);
    setResumedResult(null);
    setGitFailure(undefined);
    setApplyKind("auto");
    setApplyPercent(1);
    setApplyHint("排队中…");
    setErr("");
    setRestartNotice("");
    setAutoActionResult(null);
    try {
      const started = await postWebuiAutoUpdateRunOnce();
      if (!started.job_id) throw new Error("未返回更新任务 ID");
      const done = await waitForUpdateApplyJob(started.job_id, openUpdateApplyJobEventSource, (p) => {
        if (watcher.signal.aborted || !mountedRef.current) return;
        setApplyPercent(p.percent);
        if (p.message) setApplyHint(p.message);
      }, { kind: "auto" }, watcher.signal);
      if (watcher.signal.aborted || !mountedRef.current) return;
      setApplyPercent(100);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.autoUpdate }),
        qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
      ]);
      if (watcher.signal.aborted || !mountedRef.current) return;
      const { result, reload } = autoUpdateFeedback(done);
      setAutoActionResult(result);
      if (reload) {
        queueAutoChangelog(done);
        schedulePageReload(1500);
        return;
      }
      setApplyKind(null);
      setApplyPercent(0);
      setApplyHint("");
    } catch (e) {
      if (e instanceof InstallJobStreamCancelledError || !mountedRef.current) return;
      if (e instanceof InstallJobStreamInterruptedError) {
        setApplyHint("暂时无法读取进度；更新可能仍在后台进行；重新进入本页可恢复查看");
        setApplyPercent(0);
        return;
      }
      const detail = e instanceof Error ? e.message : e == null ? "" : axiosErrorDetail(e);
      if (!captureGitUpdateFailure(e)) {
        setAutoActionResult({ tone: "err", text: detail || "自动更新失败，请重试", occurredAt: Date.now() });
      }
      setApplyKind(null);
      setApplyPercent(0);
      setApplyHint("");
    } finally {
      jobWatchersRef.current.delete(watcher);
    }
  }

  function formatTargetStatus(data: WebuiAutoUpdateStatusData | undefined, kind: "webui" | "bot" | "plugins") {
    const t = data?.[kind];
    if (!t || (!t.last_check_at && !t.last_check_result)) return null;
    const at = formatCheckedAt(t.last_check_at ?? undefined);
    const result = String(t.last_check_result || "").trim();
    const status = result === "partial" ? { label: "部分成功", tone: "warn" as const }
      : result === "applied" ? { label: "已更新", tone: "success" as const }
      : result === "up_to_date" ? { label: "已是最新", tone: "success" as const }
      : result === "failed" ? { label: "失败", tone: "danger" as const }
      : result === "skipped" ? { label: "已跳过", tone: "muted" as const }
      : { label: result || "结果未确认", tone: "muted" as const };
    const reason = result === "skipped" && t.skip_reason
      ? t.skip_reason === "notify_only" ? "仅检查"
        : t.skip_reason === "locked_or_policy" ? "已锁定或不符合策略"
        : t.skip_reason
      : "";
    return (
      <div className="update-page__auto-last-result">
        <Badge variant={status.tone} size="compact">{status.label}</Badge>
        {reason ? <span className="muted text-xs">{reason}</span> : null}
        {at !== "—" ? <time className="muted text-xs">{at}</time> : null}
      </div>
    );
  }

  function formatAutoStatus(data: WebuiAutoUpdateStatusData | undefined): string {
    if (!data) return "尚未检查";
    const at = formatCheckedAt(data.last_run_at ?? data.last_check_at ?? undefined);
    return at === "—" ? "还没执行过自动更新" : `上次执行：${at}`;
  }

  async function applyWeb() {
    if (webApplyDisabled || !web?.latest_tag) return;
    if (
      !(await confirm({
        title: "更新 WebUI",
        subtitle: `将 WebUI 更新到 ${web.latest_tag}？完成后控制台页面会刷新，不会重启 Bot`,
        confirmLabel: "更新",
        confirmVariant: "default",
      }))
    )
      return;
    if (!mountedRef.current) return;
    const watcher = new AbortController();
    jobWatchersRef.current.add(watcher);
    setResumedResult(null);
    setGitFailure(undefined);
    setApplyKind("web");
    setApplyPercent(1);
    setApplyHint("排队中…");
    setErr("");
    setRestartNotice("");
    setWebActionResult(null);
    try {
      const started = await postUpdateApply();
      if (!started.job_id) throw new Error("未返回更新任务 ID");
      const done = await waitForUpdateApplyJob(started.job_id, openUpdateApplyJobEventSource, (p) => {
        if (watcher.signal.aborted || !mountedRef.current) return;
        setApplyPercent(p.percent);
        if (p.message) setApplyHint(p.message);
      }, { kind: "web" }, watcher.signal);
      if (watcher.signal.aborted || !mountedRef.current) return;
      setApplyPercent(100);
      const resultMsg = done.result?.message || done.message || "更新成功";
      queueChangelogAfterUpdate("web", web.latest_tag);
      setWebActionResult({ tone: "ok", text: `${resultMsg} · 正在刷新页面以载入新版本…` });
      schedulePageReload(800);
    } catch (e) {
      if (e instanceof InstallJobStreamCancelledError || !mountedRef.current) return;
      if (e instanceof InstallJobStreamInterruptedError) {
        setApplyHint("暂时无法读取进度；更新可能仍在后台进行；重新进入本页可恢复查看");
        setApplyPercent(0);
        return;
      }
      const detail = e == null ? "" : axiosErrorDetail(e);
      setWebActionResult({ tone: "err", text: detail || "WebUI 更新失败，请重试", occurredAt: Date.now() });
      setApplyKind(null);
      setApplyPercent(0);
      setApplyHint("");
    } finally {
      jobWatchersRef.current.delete(watcher);
    }
  }

  async function applyBotGit(opts: {
    mode: "release" | "commit";
    branch: string;
    ref: string;
    strategy: "safe" | "force";
    restart: boolean;
  }) {
    const watcher = new AbortController();
    jobWatchersRef.current.add(watcher);
    setResumedResult(null);
    setGitFailure(undefined);
    setApplyKind("bot");
    setBotProgress({ stage: "submitting", restart: opts.restart, message: "正在提交更新任务…" });
    setApplyPercent(0);
    setApplyHint("排队中…");
    setErr("");
    setBotLogAt(null);
    setRestartNotice("");
    try {
      const started = await postBotGitApply(opts);
      if (!started.job_id) throw new Error("未返回更新任务 ID");
      setBotProgress((prev) => prev && { ...prev, stage: "installing", message: "已接受更新任务，等待处理…" });
      const done = await waitForUpdateApplyJob(started.job_id, openUpdateApplyJobEventSource, (p) => {
        if (watcher.signal.aborted || !mountedRef.current) return;
        setApplyPercent(p.percent);
        if (p.message) setApplyHint(p.message);
        setBotProgress((prev) => prev && updateProgressEvent(prev, p));
      }, { kind: "bot", restart: String(opts.restart) }, watcher.signal);
      if (watcher.signal.aborted || !mountedRef.current) return;
      setApplyPercent(100);
      showBotResult(done, opts.restart);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.updateCheckAll }),
        qc.invalidateQueries({ queryKey: ["bot-git-status"] }),
        qc.invalidateQueries({ queryKey: ["bot-git-history"] }),
        qc.invalidateQueries({ queryKey: queryKeys.health }),
      ]);
      if (watcher.signal.aborted || !mountedRef.current) return;
      setApplyKind(null);
      setApplyPercent(0);
      setApplyHint("");
    } catch (e) {
      if (e instanceof InstallJobStreamCancelledError || !mountedRef.current) return;
      const failure = captureGitUpdateFailure(e);
      reportBotProgressError(e, failure);
      if (e instanceof InstallJobStreamInterruptedError) {
        setApplyHint("更新仍可能在后台进行，返回本页可续看进度");
        setApplyPercent(0);
        return;
      }
      const detail =
        e instanceof InstallJobFailedError
          ? e.message
          : e instanceof Error
            ? e.message
            : axiosErrorDetail(e);
      if (!failure) {
        setErr(detail);
        setBotLogAt({ at: Date.now(), message: detail });
      }
      setApplyKind(null);
      setApplyPercent(0);
      setApplyHint("");
    } finally {
      jobWatchersRef.current.delete(watcher);
    }
  }

  function openWebChangelog() {
    void openChangelogDialog(
      "web",
      (web?.latest_tag || web?.current_tag || webCurrentDisplay || "—").trim() || "—",
    );
  }

  function openBotChangelog() {
    void openChangelogDialog(
      "bot",
      (bot?.latest_tag || bot?.current_tag || botCurrentDisplay || "—").trim() || "—",
    );
  }

  function setShowChangelogPref(next: boolean) {
    writePrefs({ showUpdateChangelog: next });
    setShowChangelogAfterUpdate(next);
  }

  const targetStatus = {
    webui: formatTargetStatus(autoQ.data, "webui"), bot: formatTargetStatus(autoQ.data, "bot"),
    plugins: formatTargetStatus(autoQ.data, "plugins"),
  };

  const webReleaseHref = (web?.release_url || "").trim() || WEBUI_RELEASES_PAGE;
  const botReleaseHref = (bot?.release_url || "").trim() || BOT_RELEASES_PAGE;

  return (
    <div className="update-page console-hub-page page-viewport">
      {err ? <div className="alert alert--err">
        <p role="alert">{err}</p>
        {botLogAt && botLogAt.message === err ? <DiagnosticLogLink topic="bot" at={botLogAt.at} /> : null}
      </div> : null}
      {gitFailure ? <div className="alert alert--err grid min-w-0 gap-1" role="alert">
        <strong>{gitFailure.title}</strong>
        <p>{gitFailure.guidance}</p>
        <BotGitUpdateFailureDetails failure={gitFailure} />
      </div> : null}
      {restartNotice ? <div className="alert alert--warn" role="status">{restartNotice}</div> : null}

      <PageMasthead
        title="更新"
        responsiveActions
        meta={pageTab === "system" && <>
          {checkingVersions ? <Badge variant="secondary" size="compact">检查中</Badge> : <>
            {updates.length ? <Badge variant="warn" size="compact">{updates.join("、")} 有新版本</Badge> : null}
            {runtimeDifferent ? <Badge variant="outline" size="compact">媒体服务提交不同</Badge> : null}
            {incomplete ? <Badge variant="warn" size="compact">部分版本未确认</Badge> : !updates.length && !runtimeDifferent ?
              <Badge variant="success" size="compact">没有发现新版本</Badge> : null}
          </>}
          {checkedAtDisplay !== "—" && <ConsoleMetaRow>
            <ConsoleMetaItem icon={Clock3} label="上次成功检查" showLabel>{checkedAtDisplay}</ConsoleMetaItem>
          </ConsoleMetaRow>}
        </>}
        actions={
          <div className="flex flex-nowrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="group"
              icon={Server}
              iconMotion="settings"
              onClick={() => setGitMirrorOpen(true)}
            >
              网络与镜像
            </Button>
            {pageTab === "plugins" && <div className="flex" ref={setPluginRefreshHost} />}
            {pageTab !== "plugins" && <Button
              type="button"
              variant="outline"
              size="sm"
              className="group"
              icon={RefreshCw}
              iconMotion="spin"
              iconBusy={q.isFetching || aiInstallQ.isFetching}
              disabled={q.isFetching || aiInstallQ.isFetching || busy}
              onClick={() => {
                forceNextCheck.current = true;
                void Promise.all([
                  q.refetch(),
                  aiInstallQ.refetch(),
                  qc.invalidateQueries({ queryKey: ["bot-git-status"] }),
                  qc.invalidateQueries({ queryKey: ["bot-git-history"] }),
                  qc.invalidateQueries({ queryKey: queryKeys.navNotice.officialExtensions }),
                  qc.invalidateQueries({ queryKey: queryKeys.navNotice.communityStore }),
                  qc.invalidateQueries({ queryKey: ["webui-release-versions"] }),
                ]);
              }}
            >
              {q.isFetching || aiInstallQ.isFetching ? "检查中…" : "检查更新"}
            </Button>}
          </div>
        }
      />

      <SegTabs
        className="update-page__tabs page-pinned"
        value={pageTab}
        onValueChange={(value) => setPageTab(value as typeof pageTab)}
        ariaLabel="更新与版本"
        tone="accent"
        fullOnNarrow
        options={[
          { value: "system", label: "系统更新" },
          { value: "plugins", label: "插件版本" },
          { value: "auto", label: "自动更新" },
        ]}
      />

      {pageTab === "plugins" ? <PluginVersionPanel refreshHost={pluginRefreshHost} /> : (
      <div className="page-viewport__body">
      {pageTab === "system" && q.isError ? <p className="alert alert--err" role="alert">版本检查失败；检查网络与镜像设置后重试</p> : null}
      <div className="update-page__panels">
        {pageTab === "system" ? (
        <>
        <Card id="console-update-webui" className={UPDATE_PANEL}>
          <CardHeader className={UPDATE_PANEL_HD}>
            <div className="update-page__panel-hd-main min-w-0">
              <CardTitle className="panel__title flex min-w-0 flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={LayoutDashboard} />
                控制台
                <ReleaseStatus state={webState} />
              </CardTitle>
              {(web?.sources?.length || web?.elapsed_ms != null) ? <ConsoleMetaRow className="update-page__panel-hd-meta"><CheckSource result={web} /></ConsoleMetaRow> : null}
            </div>
            <div className="update-page__panel-hd-actions">
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={Tag}
                onClick={() => setWebuiVersionOpen(true)}
              >
                选择版本
              </Button>
              <Button asChild type="button" variant="outline" size="sm" className="group">
                <a href={webReleaseHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink
                    className="size-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden
                  />
                  GitHub 发布页
                </a>
              </Button>
            </div>
          </CardHeader>
          <CardContent className={UPDATE_PANEL_BD}>
            <VersionPair current={webCurrentDisplay} latest={web?.latest_tag || (checkingWeb ? "检查中…" : "未取得")} latestLabel={webDevInstalled ? "最新正式版" : undefined} />
            {(web?.has_update || applyKind === "web") ? (
              <div className="update-page__release-actions">
                <div className="update-page__release-primary">
                  {web?.has_update ? (
                    <Button
                      type="button"
                      className="group"
                      icon={Download}
                      iconMotion="down"
                      iconBusy={applyKind === "web"}
                      disabled={webApplyDisabled}
                      onClick={() => void applyWeb()}
                    >
                      {applyKind === "web" ? "处理中…" : "应用 WebUI 更新"}
                    </Button>
                  ) : null}
                    {webCallout && webState === "available" ? <p className="update-page__apply-note">{webCallout}</p> : null}
                </div>
                {applyKind === "web" ? (
                  <UpdateApplyProgress label={applyHint || "正在下载并应用 WebUI 更新…"} percent={applyPercent} />
                ) : null}
                <UpdateActionFeedback result={webActionResult} topic="webui" />
              </div>
            ) : null}

            {web?.error && !checkingWeb ? (
              <p className={cn("alert update-page__release-inline-alert", web.using_cached_result ? "alert--warn" : "alert--err")}>
                {web.using_cached_result ? `刷新失败，显示上次成功检查（${formatCheckedAt(web.checked_at)}）：` : "检查失败："}
                {web.error}
              </p>
            ) : null}

            <details className="update-page__release-fold update-page__release-notes">
              <UpdateFoldSummary>{webReleaseNotesSummary}</UpdateFoldSummary>
              {(web?.release_notes || "").trim() ? (
                <ReadmeMarkdown
                  html={webReleaseNotesHtml}
                  className="update-page__release-notes-body update-page__release-notes-body--md"
                />
              ) : (
                <p className="update-page__release-notes-empty muted">
                  暂无发布说明，见 GitHub{" "}
                  <a className="update-page__link" href={webReleaseHref} target="_blank" rel="noopener noreferrer">
                    发布页面
                  </a>
                </p>
              )}
            </details>

            <UpdateReleaseNotesTrigger label="完整变更日志" onClick={openWebChangelog} />

            <details className="update-page__release-fold update-page__doc-links">
              <UpdateFoldSummary>相关文档</UpdateFoldSummary>
              <ul className="update-page__doc-links-list">
                {webDocLinks.map((link) => (
                  <li key={link.href}>
                    <a className="update-page__link" href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </details>

          </CardContent>
        </Card>

        <Card id="console-update-bot" className={UPDATE_PANEL}>
          <CardHeader className={UPDATE_PANEL_HD}>
            <div className="update-page__panel-hd-main min-w-0">
              <CardTitle className="panel__title flex min-w-0 flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={Bot} />
                {isDocker ? "Bot 本体 · Docker" : "Bot 本体"}
                <ReleaseStatus state={botState} labelOverride={isDocker
                  ? botState === "available" ? "GitHub 有新正式版" : botState === "current" ? "容器内已安装最新正式版" : undefined
                  : botTrack === "branch" && botState === "current" ? "分支已同步" : undefined} />
              </CardTitle>
              {bot && <ConsoleMetaRow className="update-page__panel-hd-meta">
                {!isDocker && <>
                  <ConsoleMetaItem icon={Package} label="安装方式">{botDeployLabel(bot.deployment_mode)}</ConsoleMetaItem>
                  {bot.git_available && bot.current_branch && <ConsoleMetaItem icon={GitBranch} label="分支" outline>{bot.current_branch}</ConsoleMetaItem>}
                  {bot.dirty && (bot.dirty_file_count ?? 0) > 0 && <Badge variant="warn" size="compact">改动 {bot.dirty_file_count} 项</Badge>}
                </>}
                <CheckSource result={bot} />
              </ConsoleMetaRow>}
            </div>
            <div className="update-page__panel-hd-actions">
              <Button asChild type="button" variant="outline" size="sm" className="group">
                <a href={botReleaseHref} target="_blank" rel="noopener noreferrer">
                  <ExternalLink
                    className="size-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden
                  />
                  GitHub 发布页
                </a>
              </Button>
            </div>
          </CardHeader>
          <CardContent className={UPDATE_PANEL_BD}>
            {isDocker ? (
              <VersionSummary items={[
                {
                  label: "Bot 启动版本", shortLabel: "启动版本", value: bootVersion,
                  note: bot?.runtime_version && bootVersion?.replace(/^v/i, "") !== bot.runtime_version.replace(/^v/i, "")
                    ? `容器内已安装 ${bot.runtime_version}` : undefined,
                },
                { label: "当前容器镜像", shortLabel: "当前镜像", value: bot?.image_version },
                { label: "GitHub 最新正式版", shortLabel: "最新正式版", value: bot?.latest_tag },
              ]} />
            ) : botTrack === "branch" ? (
              <VersionSummary items={[
                { label: "Bot 启动版本", shortLabel: "启动版本", value: bootVersion },
                { label: "本地当前提交", shortLabel: "本地提交", value: localCommit },
                { label: "分支最新提交", shortLabel: "分支最新", value: branchTip },
              ]} />
            ) : (
              <VersionPair
                current={botCurrentDisplay !== "—" ? botCurrentDisplay : bootVersion || localCommit || "未取得"}
                currentLabel={botCurrentDisplay !== "—" ? "当前版本" : bootVersion ? "Bot 启动版本" : localCommit ? "本地当前提交" : "当前版本"}
                latest={bot?.latest_tag || (checkingBot ? "检查中…" : "未取得")}
                latestLabel="最新正式版"
              />
            )}

            {isDocker ? <DockerImageUpdateGuide /> : null}

            {isDocker ? (
              <details
                className="update-page__docker-overlay"
                open={dockerOverlayOpen}
                onToggle={(ev) => setDockerOverlayOpen(ev.currentTarget.open)}
              >
                <UpdateFoldSummary>容器内覆盖更新</UpdateFoldSummary>
                <p className="muted">不更新镜像；普通重启保留覆盖，重建容器恢复为镜像版本</p>
                {dockerOverlayOpen ? (
                  <BotGitUpdatePanel
                    expectedDeploymentMode={bot?.deployment_mode}
                    disabled={busy && applyKind !== "bot"}
                    applyBusy={applyKind === "bot"}
                    showApplyProgress={!botProgress}
                    applyPercent={applyPercent}
                    applyHint={applyHint}
                    confirm={confirm}
                    onApply={applyBotGit}
                  />
                ) : null}
              </details>
            ) : (
              <BotGitUpdatePanel
                onBranchSnapshot={setBranchSnapshot}
                expectedDeploymentMode={bot?.deployment_mode}
                disabled={busy && applyKind !== "bot"}
                applyBusy={applyKind === "bot"}
                showApplyProgress={!botProgress}
                applyPercent={applyPercent}
                applyHint={applyHint}
                confirm={confirm}
                onApply={applyBotGit}
              />
            )}

            {bot?.error && !checkingBot ? (
              <p className={cn("alert update-page__release-inline-alert", bot.using_cached_result ? "alert--warn" : "alert--err")}>
                {bot.using_cached_result ? `刷新失败，显示上次成功检查（${formatCheckedAt(bot.checked_at)}）：` : "检查失败："}
                {bot.error}
              </p>
            ) : botCallout ? (
              <div
                className={cn(
                  "update-page__release-callout",
                  botCallout.kind === "warn" ? "alert alert--warn" : "update-page__release-callout--info",
                )}
              >
                {botCallout.text}
              </div>
            ) : null}

            <details className="update-page__release-fold update-page__release-notes">
              <UpdateFoldSummary>{botReleaseNotesSummary}</UpdateFoldSummary>
              {(bot?.release_notes || "").trim() ? (
                <ReadmeMarkdown
                  html={botReleaseNotesHtml}
                  className="update-page__release-notes-body update-page__release-notes-body--md"
                />
              ) : (
                <p className="update-page__release-notes-empty muted">
                  暂无发布说明，见 GitHub{" "}
                  <a className="update-page__link" href={botReleaseHref} target="_blank" rel="noopener noreferrer">
                    发布页面
                  </a>
                </p>
              )}
            </details>

            <UpdateReleaseNotesTrigger label="完整变更日志" onClick={openBotChangelog} />

            <details className="update-page__release-fold update-page__doc-links">
              <UpdateFoldSummary>相关文档</UpdateFoldSummary>
              <ul className="update-page__doc-links-list">
                {botDocLinks.map((link) => (
                  <li key={link.href}>
                    <a className="update-page__link" href={link.href} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </details>

            {bot?.has_update && !isDocker ? (
              <p className="update-page__release-foot muted">
                配置与数据请放在 <code>config/pallas.toml</code>、<code>data/</code>，避免改主仓 <code>src/</code>
              </p>
            ) : null}
          </CardContent>
        </Card>
        <Card id="console-update-ai-runtime" className={UPDATE_PANEL}>
          <CardHeader className={UPDATE_PANEL_HD}>
            <div className="update-page__panel-hd-main min-w-0">
              <CardTitle className="panel__title flex min-w-0 flex-wrap items-center gap-1.5">
                <PanelTitleIcon icon={Cpu} />
                媒体服务（AI Runtime）
                {!runtimeFailed && !aiInstallQ.isFetching && aiRuntime.state === "external"
                  ? <span className="text-xs font-normal text-muted-foreground">外部管理</span>
                  : runtimeDifferent
                    ? <Badge className={UPDATE_STATUS_PILL} variant="outline">{aiRuntime.label}</Badge>
                    : <ReleaseStatus state={runtimeState} labelOverride={runtimeState === "current" && aiInstallQ.data?.deployment === "source" && !aiInstallQ.data.is_managed ? "与上游一致" : undefined} />}
              </CardTitle>
              {aiRuntime.state === "external" ? (
                <p className="update-page__panel-hd-meta muted">Docker / 远端服务由部署环境更新</p>
              ) : null}
            </div>
            <div className="update-page__panel-hd-actions">
              <Button asChild type="button" variant="secondary" size="sm" className="group">
                <Link to="/media?panel=service">前往媒体配置</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className={UPDATE_PANEL_BD}>
            <VersionPair current={aiRuntime.current} latest={aiRuntime.remote}
              currentLabel={aiInstallQ.data?.deployment === "source" ? "当前提交" : undefined}
              latestLabel={aiInstallQ.data?.deployment === "source" ? "上游提交" : undefined} />
            {aiInstallQ.data?.update_check_error ? (
              <p className="update-page__release-foot muted">检查失败：{aiInstallQ.data.update_check_error}</p>
            ) : aiInstallQ.data?.deployment === "source" && !aiInstallQ.data.is_managed ? (
              <p className="update-page__release-foot muted">独立管理{aiRuntime.state === "different" ? " · 本地与上游提交不同，请在源码仓库中核对" : ""}</p>
            ) : aiRuntime.state === "update_available" ? (
              <p className="update-page__release-foot muted">更新会重新安装依赖并启动运行时</p>
            ) : null}
          </CardContent>
        </Card>
        </>
        ) : null}
        {pageTab === "auto" ? (
        <Card id="console-update-auto" className={UPDATE_PANEL}>
          <CardHeader className={UPDATE_PANEL_HD}>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle withIcon><PanelTitleIcon icon={Timer} />自动更新</CardTitle>
                {autoReady && <Badge variant={autoTargets.length ? "success" : "neutral"} size="compact">
                  {autoTargets.length ? "已开启" : "全部关闭"}
                </Badge>}
              </div>
              {autoReady && (isDocker || autoTargets.length > 0) && (
                <ConsoleMetaRow>
                  <ConsoleMetaItem icon={Package} label={isDocker ? "控制台任务" : "更新对象"} showLabel>
                    {autoTargets.join("、") || "无"}
                  </ConsoleMetaItem>
                </ConsoleMetaRow>
              )}
            </div>
          </CardHeader>
          <CardContent className={UPDATE_PANEL_BD}>
            {isDocker ? (
              <section className="update-page__docker-auto" aria-labelledby="update-docker-auto-title">
                <div className="min-w-0">
                  <h3 id="update-docker-auto-title" className="update-page__release-section-title">宿主机镜像定时更新</h3>
                  <p className="muted">宿主机脚本，无需挂载 Docker socket；控制台无法读取任务状态</p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  setFocusDockerGuide(true);
                  setPageTab("system");
                }}>查看宿主机命令</Button>
              </section>
            ) : null}
            <div className="update-page__auto" id="console-update-webui-auto">
              {!autoReady ? <p className="muted" role="status">{autoQ.isError ? "无法读取自动更新设置；重新加载后再修改" : "正在读取自动更新设置…"}</p> : null}
              <div className="update-page__auto-settings">
              <section className="update-page__auto-section" aria-labelledby="update-auto-targets">
                <ConfigSectionHeading id="update-auto-targets" title="更新项目" />
                <div className="update-page__auto-toggles">
                <div className="update-page__auto-row">
                  <div className="update-page__auto-copy min-w-0">
                    <div className="update-page__auto-title">控制台 WebUI</div>
                    <p className="update-page__auto-desc muted">更新控制台资源，不重启 Bot</p>
                    {targetStatus.webui}
                  </div>
                  <ConsoleSwitch
                    checked={autoDraft.webui_enabled}
                    disabled={!autoReady || autoBusy || busy}
                    onCheckedChange={(next) => void saveAutoUpdate({ webui_enabled: next })}
                    ariaLabel="自动更新控制台"
                    showLabel={false}
                  />
                </div>
                <div className="update-page__auto-row">
                  <div className="update-page__auto-copy min-w-0">
                    <div className="update-page__auto-title">{isDocker ? "Bot 本体（容器内覆盖）" : "Bot 本体"}</div>
                    <p className="update-page__auto-desc muted">
                      {isDocker
                        ? "自动应用正式版，不更新镜像；重建容器后恢复镜像版本"
                        : botTrack === "branch"
                        ? "拉取所选分支并重启 Bot"
                        : "仅无本地改动的正式版安装可自动更新并重启"}
                      {autoQ.data?.bot?.auto_apply_eligible === false ? "；本机不会自动应用" : ""}
                    </p>
                    {targetStatus.bot}
                  </div>
                  <ConsoleSwitch
                    checked={autoDraft.bot_enabled}
                    disabled={!autoReady || autoBusy || busy}
                    onCheckedChange={(next) => void saveAutoUpdate({ bot_enabled: next })}
                    ariaLabel="自动更新 Bot"
                    showLabel={false}
                  />
                </div>
                <div className="update-page__auto-row">
                  <div className="update-page__auto-copy min-w-0">
                    <div className="update-page__auto-title">已安装插件</div>
                    <p className="update-page__auto-desc muted">
                      更新官方扩展与社区插件，可能重启 Bot
                    </p>
                    {targetStatus.plugins}
                  </div>
                  <ConsoleSwitch
                    checked={autoDraft.plugins_enabled}
                    disabled={!autoReady || autoBusy || busy}
                    onCheckedChange={(next) => void saveAutoUpdate({ plugins_enabled: next })}
                    ariaLabel="自动更新插件"
                    showLabel={false}
                  />
                </div>
              </div>
              </section>
              <section className="update-page__auto-section" aria-labelledby="update-auto-plugin-policy">
                <ConfigSectionHeading
                  id="update-auto-plugin-policy"
                  title="插件版本策略"
                  description="适用于已开启自动更新的插件"
                />
                <fieldset
                  className="update-page__auto-policy"
                  aria-label="插件自动更新策略"
                  disabled={!autoReady || autoBusy || busy || !autoDraft.plugins_enabled}
                >
                  {([
                    { value: "compatible", label: "兼容更新", description: "更新至最新兼容版本" },
                    { value: "patch", label: "仅补丁", description: "只更新同一主次版本的补丁" },
                    { value: "notify", label: "仅检查", description: "检查新版本，不自动更新" },
                  ] as const).map(({ value, label, description }) => (
                    <label key={value} className="update-page__auto-policy-option">
                      <input
                        type="radio"
                        name="plugin-auto-update-policy"
                        value={value}
                        checked={autoDraft.plugin_policy === value}
                        onChange={() => void saveAutoUpdate({ plugin_policy: value })}
                        aria-label={label}
                        aria-describedby={`plugin-auto-policy-${value}`}
                      />
                      <span className="min-w-0">
                        <strong className="block text-sm font-medium">{label}</strong>
                        <span id={`plugin-auto-policy-${value}`} className="muted block text-xs">{description}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <div className="update-page__auto-toggles">
                  <div className="update-page__auto-row">
                    <div className="update-page__auto-copy min-w-0">
                      <div className="update-page__auto-title">跳过已锁定版本的插件</div>
                      <p className="update-page__auto-desc muted">锁定后仍会检查新版本，但不会参与自动更新</p>
                    </div>
                    <ConsoleSwitch
                      checked={autoDraft.skip_locked}
                      disabled={!autoReady || autoBusy || busy || !autoDraft.plugins_enabled}
                      onCheckedChange={(next) => void saveAutoUpdate({ skip_locked: next })}
                      ariaLabel="自动更新跳过已锁定版本的插件"
                      showLabel={false}
                    />
                  </div>
                  <div className="update-page__auto-row">
                    <div className="update-page__auto-copy min-w-0">
                      <div className="update-page__auto-title">社区插件更新前自动备份</div>
                      <p className="update-page__auto-desc muted">更新前备份插件目录，失败时自动恢复</p>
                    </div>
                    <ConsoleSwitch
                      checked={autoDraft.backup}
                      disabled={!autoReady || autoBusy || busy || !autoDraft.plugins_enabled}
                      onCheckedChange={(next) => void saveAutoUpdate({ backup: next })}
                      ariaLabel="社区插件更新前自动备份"
                      showLabel={false}
                    />
                  </div>
                </div>
              </section>
                <section className="update-page__auto-section" aria-labelledby="update-auto-schedule">
                  <ConfigSectionHeading id="update-auto-schedule" title="执行时间" description="所有已开启的项目共用此日程" />
              <div className="update-page__auto-grid">
                <div className="update-page__auto-field">
                  <span className="update-page__auto-field-label">执行方式</span>
                  <Select
                    value={autoDraft.schedule_mode}
                    disabled={
                      !autoReady || autoBusy ||
                      busy ||
                      !(autoDraft.webui_enabled || autoDraft.bot_enabled || autoDraft.plugins_enabled)
                    }
                    onValueChange={(v) => {
                      const mode = v === "cron" ? "cron" : "interval";
                      void saveAutoUpdate({ schedule_mode: mode });
                    }}
                  >
                    <SelectTrigger className={cn(CHROME_SELECT_TRIGGER, "w-full")} aria-label="执行方式">
                      <SelectValue placeholder="选择调度方式" />
                    </SelectTrigger>
                    <SelectContent align="start">
                      <SelectItem value="interval">每隔几小时</SelectItem>
                      <SelectItem value="cron">每天定时</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {autoDraft.schedule_mode === "interval" ? (
                  <label className="update-page__auto-field">
                    <span className="update-page__auto-field-label">间隔（小时）</span>
                    <Input
                      type="number"
                      min={1}
                      max={168}
                      className="update-page__auto-input"
                      value={String(autoDraft.interval_hours)}
                      disabled={
                        !autoReady || autoBusy ||
                        busy ||
                        !(autoDraft.webui_enabled || autoDraft.bot_enabled || autoDraft.plugins_enabled)
                      }
                      onChange={(e) => {
                        const n = Math.max(1, Math.min(168, Number(e.target.value) || 6));
                        setAutoDraft((prev) => ({ ...prev, interval_hours: n }));
                      }}
                      onBlur={() => {
                        if ((autoQ.data?.interval_hours || 6) === autoDraft.interval_hours) return;
                        void saveAutoUpdate({ interval_hours: autoDraft.interval_hours });
                      }}
                    />
                  </label>
                ) : (
                  <label className="update-page__auto-field">
                    <span className="update-page__auto-field-label">每天时间（Bot 所在时区）</span>
                    <div className="update-page__auto-cron">
                      <Input
                        type="number"
                        min={0}
                        max={23}
                        aria-label="小时"
                        className="update-page__auto-input"
                        value={String(autoDraft.cron_hour)}
                        disabled={
                          !autoReady || autoBusy ||
                          busy ||
                          !(autoDraft.webui_enabled || autoDraft.bot_enabled || autoDraft.plugins_enabled)
                        }
                        onChange={(e) => {
                          const n = Math.max(0, Math.min(23, Number(e.target.value) || 0));
                          setAutoDraft((prev) => ({ ...prev, cron_hour: n }));
                        }}
                        onBlur={() => {
                          if ((autoQ.data?.cron_hour || 0) === autoDraft.cron_hour) return;
                          void saveAutoUpdate({ cron_hour: autoDraft.cron_hour });
                        }}
                      />
                      <span className="muted">:</span>
                      <Input
                        type="number"
                        min={0}
                        max={59}
                        aria-label="分钟"
                        className="update-page__auto-input"
                        value={String(autoDraft.cron_minute)}
                        disabled={
                          !autoReady || autoBusy ||
                          busy ||
                          !(autoDraft.webui_enabled || autoDraft.bot_enabled || autoDraft.plugins_enabled)
                        }
                        onChange={(e) => {
                          const n = Math.max(0, Math.min(59, Number(e.target.value) || 0));
                          setAutoDraft((prev) => ({ ...prev, cron_minute: n }));
                        }}
                        onBlur={() => {
                          if ((autoQ.data?.cron_minute || 0) === autoDraft.cron_minute) return;
                          void saveAutoUpdate({ cron_minute: autoDraft.cron_minute });
                        }}
                      />
                    </div>
                  </label>
                )}
              </div>
                </section>
                <section className="update-page__auto-section" aria-labelledby="update-auto-notifications">
                  <ConfigSectionHeading id="update-auto-notifications" title="更新通知" />
                <div className="update-page__auto-row">
                  <div className="update-page__auto-copy min-w-0">
                    <div className="update-page__auto-title">通知超级管理员</div>
                    <p className="update-page__auto-desc muted">
                      自动更新成功后发送私聊；失败时不发送
                    </p>
                  </div>
                  <ConsoleSwitch
                    checked={autoDraft.notify_superusers}
                    disabled={!autoReady || autoBusy || busy}
                    onCheckedChange={(next) => void saveAutoUpdate({ notify_superusers: next })}
                    ariaLabel="自动更新成功后通知超级管理员"
                    showLabel={false}
                  />
                </div>
                  {autoDraft.notify_superusers ? (
              <div className="update-page__auto-grid">
                <div className="update-page__auto-field">
                  <ChromeField showLabel label="发送通知的 Bot" icon={Bot} className="w-full min-w-0">
                    <BotAccountCombobox
                      value={
                        autoDraft.notify_bot_id > 0 ? String(autoDraft.notify_bot_id) : NOTIFY_BOT_ANY
                      }
                      onValueChange={(v) => {
                        const n =
                          v === NOTIFY_BOT_ANY ? 0 : Math.max(0, Math.floor(Number(v) || 0));
                        setAutoDraft((prev) => ({ ...prev, notify_bot_id: n }));
                        if ((autoQ.data?.notify_bot_id || 0) === n) return;
                        void saveAutoUpdate({ notify_bot_id: n });
                      }}
                      bots={notifyBotOptions}
                      favorites={favorites}
                      leadingOption={{
                        value: NOTIFY_BOT_ANY,
                        label: <ChromeOptionLabel icon={Bot}>任选在线 Bot</ChromeOptionLabel>,
                        keywords: "任选在线 Bot 全部 0",
                      }}
                      placeholder="任选在线 Bot"
                      disabled={autoBusy || busy || !autoDraft.notify_superusers}
                      triggerClassName="h-9 w-full min-w-0 max-w-none flex-1"
                      ariaLabel="发送通知的 Bot"
                      title={
                        notifyBotSelected
                          ? botSelectDropdownLabel(notifyBotSelected.nickname, notifyBotSelected.id)
                          : autoDraft.notify_bot_id > 0
                            ? String(autoDraft.notify_bot_id)
                            : undefined
                      }
                    />
                  </ChromeField>
                  <p className="muted update-page__auto-desc">
                    指定的 Bot 不在线时，本次通知会跳过
                  </p>
                </div>
              </div>
                  ) : null}
                </section>
              </div>
              <div className="update-page__auto-status-row" aria-label="执行自动更新">
                <span className="muted update-page__auto-status">{autoReady && !autoTargets.length ? "开启至少一个项目后，可立即检查并应用" : formatAutoStatus(autoQ.data)}</span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="group"
                  icon={Play}
                  iconMotion="scale"
                  iconBusy={applyKind === "auto"}
                  disabled={!autoReady || autoBusy || busy || !autoTargets.length}
                  onClick={() => void runAutoOnce()}
                >
                  {applyKind === "auto" ? "执行中…" : "立即检查并应用"}
                </Button>
              </div>
              {applyKind === "auto" ? (
                <UpdateApplyProgress label={applyHint || "正在检查并应用自动更新…"} percent={applyPercent} />
              ) : null}
              <UpdateActionFeedback result={autoActionResult} topic="auto" />
            </div>
          </CardContent>
        </Card>
        ) : null}

      {resumedResult ? <div className="grid min-w-0 gap-1 px-1 empty:hidden" role="group" aria-label="恢复的更新结果">
        <UpdateResultFacts {...resumedResult} showRecoveryRef={!gitFailure} />
      </div> : null}
      <UpdateHistory />
      </div>

      </div>
      )}
      <WebuiVersionDialog
        open={webuiVersionOpen}
        onOpenChange={setWebuiVersionOpen}
        onApplied={() => setWebActionResult({ tone: "ok", text: "正在刷新页面以载入新版本…" })}
      />
      <Dialog
        open={changelog != null}
        onOpenChange={(open) => {
          if (!open) setChangelog(null);
        }}
      >
        <DialogContent className="update-page__changelog-dialog gap-0 overflow-hidden bg-card p-0">
          <DialogHeader className="shrink-0 border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] py-3 pl-4 pr-12">
            <DialogTitle>
              {changelog?.kind === "bot" ? "Bot" : "WebUI"} 更新记录
              {changelog?.tag && <span className="ml-2 text-sm font-normal text-muted-foreground">{changelog.tag}</span>}
            </DialogTitle>
            <DialogDescription className="sr-only">按版本查看更新内容</DialogDescription>
          </DialogHeader>
          <div className="update-page__changelog-body min-h-0 flex-1 overflow-auto px-4 py-3">
            {changelog?.loading ? (
              <ConsoleBlockSkeleton lines={5} label="正在加载更新日志…" />
            ) : changelog?.error ? (
              <p role="alert" className="alert alert--err">{changelog.error}</p>
            ) : (changelog?.markdown || "").trim() ? (
              <ChangelogTimeline markdown={changelog?.markdown.replace(/^\s*#\s+changelog\s*(?=\n|$)/i, "") ?? ""} />
            ) : (
              <p className="muted">
                暂无更新日志正文
                {changelog?.changelogUrl ? (
                  <>
                    ，可查看{" "}
                    <a
                      className="update-page__link"
                      href={changelog.changelogUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      CHANGELOG.md
                    </a>
                  </>
                ) : null}
              </p>
            )}
          </div>
          <DialogFooter className="update-page__changelog-footer shrink-0 border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-4 py-2">
            <label className="update-page__changelog-pref mr-auto flex items-center gap-2 text-sm text-muted-foreground">
              <Checkbox
                checked={!showChangelogAfterUpdate}
                onCheckedChange={(v) => setShowChangelogPref(v !== true)}
              />
              <span>更新后不再自动弹出</span>
            </label>
            {changelog?.changelogUrl ? (
              <a
                className="update-page__link self-center text-sm"
                href={changelog.changelogUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                完整记录 ↗
              </a>
            ) : null}
            <Button type="button" size="sm" variant="outline" onClick={() => setChangelog(null)}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GitMirrorDialog open={gitMirrorOpen} onClose={() => setGitMirrorOpen(false)} />
      {confirmDialog}
      <BotUpdateProgressDialog progress={botProgress} onClose={() => {
        const tag = botProgress?.outcome === "done" ? botProgress.tag : undefined;
        setBotProgress(null);
        if (tag && readPrefs().showUpdateChangelog) void openChangelogDialog("bot", tag);
      }} />
      <MiSansUpdateOffer enabled={pageTab === "system" && !botProgress && !busy && !webuiVersionOpen && !changelog && !gitMirrorOpen && !confirmDialog && !dockerOverlayOpen} />
    </div>
  );
}
