import { formatLocalDateTime } from "@/utils/localDateTime";
import "@/styles/console/home-route.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import { Bot, MessagesSquare, Puzzle, Zap, Activity, Package, Server, Timer, CalendarClock } from "lucide-react";
import "@/styles/home-page.css";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import {
  fetchCommunityStats,
  fetchFriendList,
  fetchGroupList,
  fetchHomeOverview,
  fetchMessageStats,
  fetchPluginRunStats,
  fetchRequestOverview,
  fetchSystem,
  fetchSystemRuntime,
  fetchUpdateCheckAll,
  fetchWebuiAutoUpdateStatus,
  peekHomeOverviewCache,
  peekInstancesCache,
  peekPluginsCache,
} from "@/api/fullConsole";
import { pendingAutoUpdateItems, pendingAutoUpdateLabel } from "@/utils/autoUpdateNotice";
import type { BotConfigPublic, InstancesData } from "@/api/pallasTypes";
import { accountHasNonebotBot } from "@/utils/botConnection";
import QQAccountAvatar from "@/components/QQAccountAvatar";
import { qqAvatarCache } from "@/utils/qqAvatarCache";
import { mergeProtocolDisplayAccounts } from "@/utils/protocolDisplayAccounts";
import { protocolBackendDisplayName } from "@/utils/protocolUi";
import { pluginCountsAsLoadedInCatalog } from "@/utils/pluginLoadRoleLabel";
import {
  withVersionVPrefix,
  displayVersionWithoutSha,
} from "@/utils/versionDisplay";
import { shortenWebuiDevTag } from "@/utils/webuiDevTag";
import { copyTextToClipboard } from "@/utils/clipboard";
import { Button } from "@/components/ui/button";
import { dashboardVersionDisplay } from "@/utils/dashboardVersionDisplay";
import { botStartupVersion } from "@/utils/versionDisplay";
import type { HealthResponse } from "@/api/health";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useBotFavorites } from "@/hooks/useBotFavorites";
import { readSavedHomeAccount, writeSavedHomeAccount } from "@/utils/chartsPageHelpers";
import RefreshIconButton from "@/components/RefreshIconButton";
import ConsolePageSkeleton, { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import PendingValue from "@/components/PendingValue";
import StatusTone from "@/components/StatusTone";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { querySettled } from "@/utils/querySettled";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function DashboardVersionValue({ label, value, display = value, suffix, detail, commit, copyValue = value }: {
  label: string;
  value: string;
  display?: string;
  suffix?: string;
  detail?: string;
  commit?: string | null;
  copyValue?: string;
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  if (value === "—") return <span className="home-ver-dl__val">{value}</span>;
  return (
    <Popover onOpenChange={open => { if (open) setCopyState("idle"); }}>
      <PopoverTrigger asChild>
        <button type="button" className="home-ver-dl__trigger"
          title={[value, detail, commit].filter(Boolean).join(" · ")}
          aria-label={`${label}：${value}${suffix ? `，${suffix}` : ""}，完整版本信息`}>
          <span className="home-ver-dl__val">{display}</span>
          {suffix && (
            <span className={cn(badgeVariants({ variant: "outline", size: "compact" }), "home-ver-dl__suffix")}>
              <span className="home-ver-dl__suffix-text">{suffix}</span>
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[calc(100vw-2rem)]">
        <div className="mb-2 text-sm font-semibold">{label}</div>
        <div className="select-all break-all font-mono text-sm">{value}</div>
        {detail && <p className="mt-2 text-xs text-muted-foreground">{detail}</p>}
        {commit && <div className="mt-2 select-all break-all font-mono text-xs text-muted-foreground">{commit}</div>}
        <Button type="button" variant="outline" size="sm" className="mt-3"
          onClick={async () => setCopyState(await copyTextToClipboard(copyValue) ? "copied" : "failed")}>
          复制完整版本
        </Button>
        <span className="ml-2 text-xs" role="status">{copyState === "copied" ? "已复制" : copyState === "failed" ? "复制失败" : ""}</span>
      </PopoverContent>
    </Popover>
  );
}

function ConsoleVersion({ server }: { server?: { version?: string; commit?: string; build_time?: string } }) {
  const build = typeof __WEBUI_BUILD__ === "undefined" ? undefined : __WEBUI_BUILD__;
  const channel = build?.channel ?? "unknown";
  const status = { release: "正式", development: "开发", modified: "修改", unknown: "未知" }[channel];
  const commit = build && channel !== "unknown" ? build.commit : undefined;
  const version = withVersionVPrefix(build?.version ?? __WEBUI_VERSION__);
  const compact = shortenWebuiDevTag(version);
  const short = channel === "release" || compact !== version ? "" : commit?.slice(0, 7);
  const different = build && !build.serving && (
    (server?.commit && /^[a-f0-9]{40}$/i.test(server.commit) && commit && server.commit !== commit) ||
    (server?.build_time && Date.parse(server.build_time) > Date.parse(build.build_time)) ||
    (server?.version && withVersionVPrefix(server.version) !== version)
  );
  const time = build ? `构建时间：${formatLocalDateTime(new Date(build.build_time))}` : "";
  return (
    <DashboardVersionValue label="控制台资源" value={version}
      display={compact.replace(/-dev(?:\+[a-f0-9]{7})?$/i, "")}
      suffix={[short, status].filter(Boolean).join(" · ")}
      detail={[time, different && "服务器资源已变化，请刷新页面。"].filter(Boolean).join("。")}
      commit={commit}
      copyValue={[version, status, commit, time].filter(Boolean).join("\n")}
    />
  );
}

/** 首屏后资源轮询；overview 已带一份快照 */
const HOME_SYSTEM_POLL_MS = 30_000;
const HOME_RUNTIME_POLL_MS = 3_000;
const HOME_THROUGHPUT_POLL_MS = 5 * 60 * 1000;
const HOME_UPDATE_STALE_MS = 10 * 60 * 1000;
const HOME_CONN_DURATION_TICK_MS = 1000;
const RESOURCE_WARN_PCT = 90;
/** 仪表盘只展示数量；过大列表拖慢首屏，截断时 UI 显示 N+ */
const HOME_SOCIAL_LIST_LIMIT = 300;

/** shadcn Card + hub home 旧度量（圆角/描边/阴影/内边距由 home-page.css 扣） */
const HOME_PANEL = "home-panel flex h-full flex-col shadow-none";
const HOME_PANEL_HD =
  "home-panel__hd flex-row items-center justify-between space-y-0 border-b p-0";
const HOME_PANEL_BD = "home-panel__bd p-0";
const HOME_PANEL_TITLE = "home-panel__title leading-tight tracking-[-0.015em]";
const HOME_PANEL_TAG = "home-panel__tag";

function MetricTile({
  icon: Icon,
  label,
  children,
}: {
  icon?: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="metric-tile">
      <div className="metric-tile__head">
        {Icon ? (
          <Icon className="metric-tile__ico" size={14} strokeWidth={2} aria-hidden />
        ) : null}
        <span className="metric-tile__label">{label}</span>
      </div>
      <div className="metric-tile__value-slot">{children}</div>
    </div>
  );
}

function fmtBytes(n: number | null | undefined): string {
  if (n == null || n <= 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u += 1;
  }
  const decimals = u === 0 ? 0 : u >= 3 ? 2 : 1;
  return `${v.toFixed(decimals)} ${units[u]}`;
}

function pct(n: number | null | undefined, digits = 1): string {
  if (n == null || Number.isNaN(n)) return "—";
  return `${n.toFixed(digits)}%`;
}

function osFamilyLabel(platform: string | null | undefined): string {
  if (!platform) return "—";
  const p = platform.toLowerCase();
  if (p.includes("windows") || p.startsWith("win")) return "Windows";
  if (p.includes("linux")) return "Linux";
  if (p.includes("darwin") || p.includes("mac")) return "macOS";
  const head = platform.split("-")[0]?.trim();
  return head || platform;
}

function barPct(
  direct: number | null | undefined,
  used: number | null | undefined,
  total: number | null | undefined,
): number | null {
  if (direct != null && !Number.isNaN(direct)) return Math.min(100, Math.max(0, direct));
  if (used != null && total != null && total > 0) return Math.min(100, Math.max(0, (used / total) * 100));
  return null;
}

function usedBarShare(bytes: number | null | undefined, total: number | null | undefined, usedPct: number | null): number | null {
  if (bytes == null || total == null || usedPct == null || !Number.isFinite(bytes) ||
      !Number.isFinite(total) || !Number.isFinite(usedPct) || bytes <= 0 || total <= 0 || usedPct <= 0) return null;
  const pct = bytes / total * 100;
  return pct <= usedPct ? pct / usedPct * 100 : null;
}

function gpuUtilBarPct(util: number | null | undefined): number | null {
  return barPct(util ?? null, null, null);
}

function gpuMemBarPct(used: number, total: number): number | null {
  return barPct(null, used, total);
}

function uptimeDisplayParts(boot: number | null | undefined, nowSec: number, slotCount = 7) {
  if (boot == null) return null;
  let s = Math.max(0, nowSec - boot);
  const d = Math.floor(s / 86400);
  s %= 86400;
  const h = Math.floor(s / 3600);
  s %= 3600;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const dayRemSec = h * 3600 + m * 60 + sec;
  const slots = Math.max(1, Math.floor(slotCount) || 7);
  const slotSec = 86400 / slots;
  const dayHourFills = Array.from({ length: slots }, (_, i) => {
    const slotStart = i * slotSec;
    const slotEnd = slotStart + slotSec;
    if (dayRemSec >= slotEnd) return 100;
    if (dayRemSec <= slotStart) return 0;
    return Math.min(100, ((dayRemSec - slotStart) / slotSec) * 100);
  });
  if (d > 0) {
    return {
      value: String(d),
      unit: "天",
      remainder: h > 0 ? `${h} 小时` : m > 0 ? `${m} 分` : undefined,
      dayHourFills,
    };
  }
  if (h > 0) {
    return { value: String(h), unit: "小时", remainder: m > 0 ? `${m} 分` : undefined, dayHourFills };
  }
  return { value: String(m), unit: "分", dayHourFills };
}

function formatBootAt(boot: number): string {
  const d = new Date(boot * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatZhConnDuration(totalSec: number): string {
  if (!Number.isFinite(totalSec) || totalSec < 0) return "—";
  const sec = Math.floor(totalSec);
  if (sec < 60) return `${sec} 秒`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} 分钟`;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h < 48) return mm ? `${h} 小时 ${mm} 分` : `${h} 小时`;
  const d = Math.floor(h / 24);
  const hh = h % 24;
  return hh ? `${d} 天 ${hh} 小时` : `${d} 天`;
}

function ConnSessionLine({
  connected,
  anchorUnix,
  dateDisplay,
}: {
  connected: boolean;
  anchorUnix: number | null;
  dateDisplay: string;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!connected || anchorUnix == null) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), HOME_CONN_DURATION_TICK_MS);
    return () => window.clearInterval(id);
  }, [connected, anchorUnix]);
  if (!connected || anchorUnix == null || dateDisplay === "—") return null;
  const duration = formatZhConnDuration(Math.max(0, Math.floor(nowMs / 1000) - anchorUnix));
  return (
    <div className="home-acct__session muted">
      <ConsoleMetaRow>
        <ConsoleMetaItem icon={Timer} label="连接时长" showLabel>{duration}</ConsoleMetaItem>
        <ConsoleMetaItem icon={CalendarClock} label="连接于">{dateDisplay}</ConsoleMetaItem>
      </ConsoleMetaRow>
    </div>
  );
}

function formatMatcherErrorAt(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  try {
    return formatLocalDateTime(new Date(sec * 1000));
  } catch {
    return String(sec);
  }
}

function tempDisplay(c: number | null | undefined): string {
  if (c == null || Number.isNaN(c)) return "—";
  return `${Math.round(c)}°C`;
}

function gpuNameShort(name: string, maxLen = 28): string {
  const t = name.trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen - 1)}…`;
}

export default function HomePage() {
  const queryClient = useQueryClient();
  const forceOverviewFetch = useRef(false);
  const overviewPeek = peekHomeOverviewCache();
  const overviewQ = useQuery({
    queryKey: ["home-overview"],
    queryFn: async () => {
      const overview = await fetchHomeOverview({ bypassCache: forceOverviewFetch.current });
      if (overview.system) queryClient.setQueryData(["home-system"], overview.system);
      if (overview.message_stats) queryClient.setQueryData(["home-throughput"], overview.message_stats);
      return overview;
    },
    initialData: overviewPeek ?? undefined,
    initialDataUpdatedAt: overviewPeek ? Date.now() - 1_000 : undefined,
  });
  const overviewSettled = querySettled(overviewQ);

  const versionsQ = useQuery({
    queryKey: ["update-check-all"],
    queryFn: () => fetchUpdateCheckAll(),
    enabled: overviewSettled,
    staleTime: HOME_UPDATE_STALE_MS,
  });
  const autoUpdateQ = useQuery({
    queryKey: ["webui-auto-update-status"],
    queryFn: fetchWebuiAutoUpdateStatus,
    enabled: overviewSettled,
    staleTime: HOME_UPDATE_STALE_MS,
    refetchInterval: 60_000,
  });
  const systemQ = useQuery({
    queryKey: ["home-system"],
    queryFn: fetchSystem,
    initialData: overviewPeek?.system ?? undefined,
    enabled: overviewSettled,
    refetchInterval: HOME_SYSTEM_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: HOME_SYSTEM_POLL_MS,
  });
  const runtimeQ = useQuery({
    queryKey: ["home-runtime"],
    queryFn: ({ signal }) => fetchSystemRuntime(signal),
    refetchInterval: (query) => query.state.data === null ? false : HOME_RUNTIME_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: (query) => query.state.data === null ? HOME_SYSTEM_POLL_MS : HOME_RUNTIME_POLL_MS,
    refetchOnWindowFocus: true,
  });
  const communityQ = useQuery({
    queryKey: ["community-stats"],
    queryFn: () => fetchCommunityStats(),
    enabled: overviewSettled,
    refetchInterval: HOME_SYSTEM_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: HOME_SYSTEM_POLL_MS,
  });

  const [selectedAccount, setSelectedAccount] = useState<number | null>(() => readSavedHomeAccount());
  const [accountPickerOpen, setAccountPickerOpen] = useState(false);
  const accountPickerRoot = useRef<HTMLDivElement | null>(null);
  const { favorites, toggleFavorite } = useBotFavorites();

  useEffect(() => {
    if (!accountPickerOpen) return;
    function onDocDown(ev: MouseEvent) {
      const root = accountPickerRoot.current;
      const t = ev.target;
      if (!(t instanceof Node)) return;
      if (root?.contains(t)) return;
      setAccountPickerOpen(false);
    }
    document.addEventListener("mousedown", onDocDown, true);
    return () => document.removeEventListener("mousedown", onDocDown, true);
  }, [accountPickerOpen]);

  const health = overviewQ.data?.health;
  const currentHealth = useQuery<HealthResponse>({ queryKey: ["health"], enabled: false });
  const system = systemQ.data ?? overviewQ.data?.system;
  const bots = overviewQ.data?.bots ?? [];
  const plugins = overviewQ.data?.plugins ?? [];
  const instances = (overviewQ.data?.instances ?? undefined) as InstancesData | undefined;
  const stats = overviewQ.data?.message_stats;
  const pluginRunStats = overviewQ.data?.plugin_run_stats;
  const communityStats = communityQ.data ?? overviewQ.data?.community_stats;
  const botUpdate = versionsQ.data?.bot;
  const webUpdate = versionsQ.data?.webui;
  const autoUpdateNotice = pendingAutoUpdateLabel(autoUpdateQ.data?.pending_notice);

  const throughputQ = useQuery({
    queryKey: ["home-throughput"],
    initialData: stats ?? undefined,
    queryFn: () => fetchMessageStats(undefined, { includeHistory: false }),
    enabled: overviewSettled,
    refetchInterval: HOME_THROUGHPUT_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: HOME_THROUGHPUT_POLL_MS,
  });

  const selectedConnected = selectedAccount != null && accountHasNonebotBot(bots, selectedAccount);
  const accountStatsQ = useQuery({
    queryKey: ["home-account-stats", selectedAccount],
    queryFn: async () => {
      const acc = selectedAccount!;
      return fetchPluginRunStats(acc, undefined, { includeHistory: false });
    },
    enabled: overviewSettled && selectedConnected,
  });

  const socialQ = useQuery({
    queryKey: ["home-social", selectedAccount, HOME_SOCIAL_LIST_LIMIT],
    queryFn: async () => {
      const acc = selectedAccount!;
      const [fl, gl, ov] = await Promise.all([
        fetchFriendList(acc, HOME_SOCIAL_LIST_LIMIT),
        fetchGroupList(acc, HOME_SOCIAL_LIST_LIMIT),
        fetchRequestOverview({ selfId: acc }),
      ]);
      return { fl, gl, ov };
    },
    staleTime: 30_000,
    enabled: overviewSettled && selectedConnected,
  });

  const sortedDbBots = useMemo(() => {
    const rows = [...(instances?.db_bot_configs ?? [])] as BotConfigPublic[];
    rows.sort((a, b) => {
      const fa = favorites.has(a.account) ? 1 : 0;
      const fb = favorites.has(b.account) ? 1 : 0;
      if (fa !== fb) return fb - fa;
      const ca = accountHasNonebotBot(instances?.nonebot_bots, a.account) ? 1 : 0;
      const cb = accountHasNonebotBot(instances?.nonebot_bots, b.account) ? 1 : 0;
      if (ca !== cb) return cb - ca;
      const na = (instances?.bot_profiles?.[String(a.account)]?.nickname?.trim() || "").toLowerCase();
      const nb = (instances?.bot_profiles?.[String(b.account)]?.nickname?.trim() || "").toLowerCase();
      const cmp = na.localeCompare(nb, "zh-CN");
      if (cmp !== 0) return cmp;
      return a.account - b.account;
    });
    return rows;
  }, [favorites, instances]);

  useEffect(() => {
    // overview 未返回前 sortedDbBots 为空，勿清空与数据看板共用的已选账号
    if (overviewQ.isPending && !overviewQ.data) return;
    if (!sortedDbBots.length) {
      setSelectedAccount(null);
      writeSavedHomeAccount(null);
      return;
    }
    if (selectedAccount != null && sortedDbBots.some((r) => r.account === selectedAccount)) return;
    const saved = readSavedHomeAccount();
    if (saved != null && sortedDbBots.some((r) => r.account === saved)) {
      setSelectedAccount(saved);
      return;
    }
    setSelectedAccount(sortedDbBots[0]!.account);
    writeSavedHomeAccount(sortedDbBots[0]!.account);
  }, [overviewQ.data, overviewQ.isPending, sortedDbBots, selectedAccount]);

  const dbNick = (account: number) => instances?.bot_profiles?.[String(account)]?.nickname?.trim() || "";

  const selectedBotConfig = useMemo(() => {
    if (selectedAccount == null) return null;
    return sortedDbBots.find((r) => r.account === selectedAccount) ?? null;
  }, [selectedAccount, sortedDbBots]);

  const selectedAdmins = selectedBotConfig?.admins?.map((id) => String(id)) ?? [];
  const selectedAdminsLabel =
    !overviewSettled
      ? null
      : !selectedAdmins.length
        ? "未配置管理员"
        : selectedAdmins.length > 2 || selectedAdmins.join(" · ").length > 28
          ? `管理员 · ${selectedAdmins.length}`
          : `管理员 · ${selectedAdmins.join(" · ")}`;
  const selectedAdminsTitle =
    !overviewSettled
      ? "管理员加载中"
      : selectedAdmins.length
        ? `管理员 · ${selectedAdmins.join(" · ")}`
        : "未配置管理员";

  const clusterStats = throughputQ.data ?? stats;
  const pluginRunStatsScoped = selectedConnected ? accountStatsQ.data : undefined;
  const pluginRunMain = pluginRunStatsScoped ?? pluginRunStats;

  const scopedBotStatsRow = useMemo(() => {
    if (selectedAccount == null) return null;
    const st = clusterStats;
    if (!st?.bots?.length) return null;
    return st.bots.find((b) => b.self_id === String(selectedAccount)) ?? null;
  }, [selectedAccount, clusterStats]);

  const scopedPluginRunRow = useMemo(() => {
    if (selectedAccount == null || !pluginRunMain?.bots?.length) return null;
    return pluginRunMain.bots.find((b) => b.self_id === String(selectedAccount)) ?? null;
  }, [pluginRunMain, selectedAccount]);

  const scopedMatcherErrorLog = scopedPluginRunRow?.matcher_error_log ?? [];

  const runtime = runtimeQ.data ? { ...system?.runtime, ...runtimeQ.data } : system?.runtime;
  const dockerMetrics = runtime?.docker;
  const isDocker = dockerMetrics !== undefined
    ? dockerMetrics !== null
    : botUpdate?.deployment_mode === "docker" && Boolean(botUpdate.image_version);
  const environmentClass = cn("home-card--ver overflow-hidden", isDocker && "home-card--docker");
  const dockerImageVersion = dockerMetrics?.image_version ?? botUpdate?.image_version;
  const dockerRuntimeVersion = dockerMetrics?.runtime_version ?? botUpdate?.runtime_version;
  const displayCpuPercent = isDocker ? dockerMetrics?.cpu_percent : runtime?.cpu_percent;
  const displayMemoryPercent = isDocker ? dockerMetrics?.memory_percent : runtime?.memory?.percent;
  const displayBootTime = runtime?.boot_time;
  const botStartedAt = runtime?.bot?.started_at;
  const containerStartedAt = botStartedAt == null && isDocker ? dockerMetrics?.started_at : null;
  const cpuDockerHint = isDocker
    ? [
        dockerMetrics?.cpu_used_cores != null ? `已用 ${dockerMetrics.cpu_used_cores} 核` : "用量未知",
        dockerMetrics?.cpu_limit_cores != null ? `限额 ${dockerMetrics.cpu_limit_cores} 核`
          : dockerMetrics?.cpu_unlimited ? "未设限额" : "限额未知",
      ].join(" · ")
    : undefined;

  const selectedNonebotRuntimeBot = useMemo(() => {
    if (selectedAccount == null) return null;
    const sid = String(selectedAccount);
    return instances?.nonebot_bots?.find((b) => String(b.self_id) === sid) ?? null;
  }, [instances, selectedAccount]);

  const selectedConnAnchorUnix = (() => {
    const ts = selectedNonebotRuntimeBot?.connected_at_unix;
    if (ts == null || !Number.isFinite(Number(ts)) || Number(ts) <= 0) return null;
    return Math.floor(Number(ts));
  })();

  const selectedConnDateDisplay = (() => {
    if (!selectedConnected || selectedConnAnchorUnix == null) return "—";
    try {
      return formatLocalDateTime(new Date(selectedConnAnchorUnix * 1000));
    } catch {
      return "—";
    }
  })();

  const accountAdapterDisplay = (() => {
    if (selectedAccount == null) return "—";
    const sid = String(selectedAccount);
    const pluginAccounts = instances?.pallas_protocol?.accounts ?? instances?.napcat?.accounts ?? [];
    const row = mergeProtocolDisplayAccounts(instances, pluginAccounts).find((a) => {
      const qq = String(a.qq ?? "").trim();
      const id = String(a.id ?? "").trim();
      return qq === sid || id === sid;
    });
    if (row) {
      const name = protocolBackendDisplayName(row as Record<string, unknown>).trim();
      if (name) return name;
    }
    const fromProfile = String(instances?.bot_profiles?.[sid]?.adapter ?? "").trim();
    if (fromProfile) return fromProfile;
    const fromBot = String(
      instances?.nonebot_bots?.find((b) => String(b.self_id ?? "").trim() === sid)?.adapter ?? "",
    ).trim();
    if (fromBot && fromBot !== "未连接") return fromBot;
    return "—";
  })();

  const clusterTodayApiCalls = useMemo(() => {
    const rows = clusterStats?.bots;
    if (!rows?.length) return null;
    let sum = 0;
    let any = false;
    for (const b of rows) {
      const n = b.today_api_calls;
      if (n == null || !Number.isFinite(Number(n))) continue;
      sum += Number(n);
      any = true;
    }
    return any ? sum : null;
  }, [clusterStats]);

  const clusterTodayPluginRuns = useMemo(() => {
    const rows = pluginRunStats?.bots;
    if (!rows?.length) return null;
    let sum = 0;
    let any = false;
    for (const b of rows) {
      const n = b.runs_today;
      if (n == null || !Number.isFinite(Number(n))) continue;
      sum += Number(n);
      any = true;
    }
    return any ? sum : null;
  }, [pluginRunStats]);

  const kpiPluginLoadedDisplay = plugins.length
    ? String(plugins.filter(pluginCountsAsLoadedInCatalog).length)
    : system?.plugin_count == null
      ? "—"
      : String(system.plugin_count);
  const kpiPluginTotalDisplay = plugins.length
    ? String(plugins.length)
    : system?.plugin_count == null
      ? "—"
      : String(system.plugin_count);

  const accountStatsBusy = overviewQ.isFetching || accountStatsQ.isFetching;
  const accountTodayApiCallsDisplay = (() => {
    const n = scopedBotStatsRow?.today_api_calls;
    if (n == null || !Number.isFinite(Number(n))) {
      return accountStatsBusy ? <PendingValue pending /> : "—";
    }
    return String(Math.floor(Number(n)));
  })();
  const accountTodayRxDisplay = scopedBotStatsRow
    ? String(scopedBotStatsRow.today_received ?? "—")
    : accountStatsBusy
      ? <PendingValue pending />
      : "—";
  const accountTodayTxDisplay = scopedBotStatsRow
    ? String(scopedBotStatsRow.today_sent ?? "—")
    : accountStatsBusy
      ? <PendingValue pending />
      : "—";

  const accountSocialPending =
    selectedConnected && (!overviewSettled || socialQ.isPending || socialQ.isFetching);

  const scopedReqRow = useMemo(() => {
    if (!selectedConnected || !socialQ.data?.ov?.bots?.length) return null;
    return socialQ.data.ov.bots.find((b) => b.self_id === String(selectedAccount)) ?? null;
  }, [selectedConnected, selectedAccount, socialQ.data]);

  const friendPendingLine = (() => {
    if (accountSocialPending || !scopedReqRow) return "—";
    const n =
      (scopedReqRow.pending_friend_requests?.length ?? 0) +
      (scopedReqRow.doubt_friend_requests?.length ?? 0);
    return `${n}条待同意`;
  })();
  const groupPendingLine = !accountSocialPending && scopedReqRow
    ? `${scopedReqRow.pending_group_requests?.length ?? 0}条待同意`
    : "—";

  const perfSampled = (() => {
    const r = runtime;
    if (isDocker) return true;
    if (!r) return false;
    const gpuOk = Boolean(r.gpu?.available && (r.gpu.devices?.length ?? 0) > 0);
    return (
      Boolean(r.cpu_model) ||
      r.cpu_percent != null ||
      (Array.isArray(r.cpu_per_core) && r.cpu_per_core.length > 0) ||
      (Array.isArray(r.cpu_load_avg) && r.cpu_load_avg.length >= 3) ||
      r.memory?.percent != null ||
      (r.memory?.available != null && r.memory?.available >= 0) ||
      (r.memory?.used != null && r.memory?.total != null) ||
      r.disk?.percent != null ||
      (r.disk?.used != null && r.disk?.total != null) ||
      r.boot_time != null ||
      r.bot?.started_at != null ||
      r.bot?.memory_uss != null ||
      r.bot?.disk?.bytes != null ||
      gpuOk
    );
  })();

  const cpuPerCorePercents = (() => {
    const raw = isDocker ? undefined : runtime?.cpu_per_core;
    if (!Array.isArray(raw) || raw.length === 0) return [] as number[];
    return raw.map((x) => {
      const n = typeof x === "number" ? x : Number(x);
      if (!Number.isFinite(n)) return 0;
      return Math.min(100, Math.max(0, n));
    });
  })();

  const memHint = (() => {
    if (isDocker) return [
      dockerMetrics?.memory_used != null ? `占用 ${fmtBytes(dockerMetrics.memory_used)}` : "用量未知",
      dockerMetrics?.memory_limit != null ? `限额 ${fmtBytes(dockerMetrics.memory_limit)}`
        : dockerMetrics?.memory_unlimited ? "未设限额" : "限额未知",
    ].join(" / ");
    const m = runtime?.memory;
    if (!m) return undefined;
    const parts: string[] = [];
    if (m.used != null && m.total != null && m.total > 0) {
      parts.push(`已用 ${fmtBytes(m.used)} / 共 ${fmtBytes(m.total)}`);
    } else if (m.total != null && m.total > 0) {
      parts.push(`共 ${fmtBytes(m.total)}`);
    }
    if (m.available != null) parts.push(`可用 ${fmtBytes(m.available)}`);
    else if (m.free != null && m.free > 0) parts.push(`空闲 ${fmtBytes(m.free)}`);
    return parts.length ? parts.join(" · ") : undefined;
  })();

  const diskHint = runtime?.disk
    ? `${fmtBytes(runtime.disk.used)} / ${fmtBytes(runtime.disk.total)} · 可用 ${fmtBytes(runtime.disk.free)}`
    : undefined;

  const uptimeNowSec =
    typeof runtime?.sampled_at === "number" && Number.isFinite(runtime.sampled_at)
      ? runtime.sampled_at
      : typeof system?.server_time === "number" && Number.isFinite(system.server_time)
      ? system.server_time
      : Date.now() / 1000;
  const uptimeParts = uptimeDisplayParts(
    displayBootTime ?? null,
    uptimeNowSec,
    cpuPerCorePercents.length || 7,
  );
  const uptimeHint = (() => {
    const boot = displayBootTime;
    if (boot == null) return undefined;
    const parts: string[] = [];
    if (uptimeParts?.remainder) parts.push(uptimeParts.remainder);
    parts.push(`启动于 ${formatBootAt(boot)}`);
    return parts.join(" · ");
  })();

  const cpuBarPct = barPct(displayCpuPercent ?? null, null, null);
  const memBarPct = barPct(displayMemoryPercent ?? null, isDocker ? dockerMetrics?.memory_used ?? null : runtime?.memory?.used ?? null, isDocker ? dockerMetrics?.memory_limit ?? null : runtime?.memory?.total ?? null);
  const diskBarPct = barPct(runtime?.disk?.percent ?? null, runtime?.disk?.used ?? null, runtime?.disk?.total ?? null);
  // The child segment is a percentage of the existing used fill, not a
  // second independent percentage of total capacity.
  const botMemory = runtime?.bot?.memory_uss;
  const botDisk = runtime?.bot?.disk;
  const botMemoryShare = !isDocker ? usedBarShare(botMemory, runtime?.memory?.total, memBarPct) : null;
  const botDiskShare = !isDocker && botDisk?.allocated && botDisk.same_disk && botDisk.complete
    ? usedBarShare(botDisk.bytes, runtime?.disk?.total, diskBarPct) : null;
  const memResourceWarn = (memBarPct ?? 0) >= RESOURCE_WARN_PCT;
  const diskResourceWarn = (diskBarPct ?? 0) >= RESOURCE_WARN_PCT;
  const sysResourceWarn = diskResourceWarn || memResourceWarn;

  const gpuDevices = runtime?.gpu?.available ? runtime.gpu.devices ?? [] : [];

  const runningBotVersion = botStartupVersion(currentHealth.data) ?? botStartupVersion(health);
  const knownCheckoutVersion = botUpdate?.current_tag?.trim() || botUpdate?.current_commit?.slice(0, 7);
  const botVersion = runningBotVersion
    ? dashboardVersionDisplay(runningBotVersion)
    : dashboardVersionDisplay(knownCheckoutVersion, {
      commit: botUpdate?.current_commit,
      development: botUpdate?.development_build,
      dirty: botUpdate?.dirty,
    });
  const autoUpdateDetails = pendingAutoUpdateItems(autoUpdateQ.data?.pending_notice)
    .map(item => pendingAutoUpdateLabel(item)).filter(Boolean).join("；");
  const bothUpdates = Boolean(botUpdate?.has_update && webUpdate?.has_update);

  async function refreshAll(force = false) {
    forceOverviewFetch.current = force;
    try {
      const [overviewResult] = await Promise.all([
        overviewQ.refetch(),
        runtimeQ.data !== null && runtimeQ.refetch(),
        versionsQ.refetch(),
        communityQ.refetch(),
        selectedConnected && accountStatsQ.refetch(),
        selectedConnected && socialQ.refetch(),
      ]);
      if (force && overviewResult.isSuccess) {
        if (overviewResult.data.compact) {
          await Promise.all(["instances", "plugins", "plugins-catalog", "plugin-row"].map(
            (key) => queryClient.invalidateQueries({ queryKey: [key] }),
          ));
          return;
        }
        const refreshedInstances = overviewResult.data.instances ? peekInstancesCache() : null;
        const refreshedPlugins = peekPluginsCache();
        if (refreshedInstances) queryClient.setQueryData(["instances"], refreshedInstances);
        if (refreshedPlugins) {
          queryClient.setQueryData(["plugins"], refreshedPlugins);
          queryClient.setQueryData(["plugins-catalog"], refreshedPlugins);
          await queryClient.invalidateQueries({ queryKey: ["plugin-row"] });
        }
      }
    } finally {
      forceOverviewFetch.current = false;
    }
  }

  const pageReady = Boolean(overviewQ.data || runtimeQ.data);
  const overviewRefreshing = overviewQ.isFetching && Boolean(overviewQ.data);
  const versionMetaPending = versionsQ.isFetching;

  return (
    <div className="home-page console-hub-page" aria-busy={overviewQ.isFetching && !overviewQ.data || undefined}>
      {overviewQ.error ? (
        <div className="alert alert--err">{overviewQ.error instanceof Error ? overviewQ.error.message : String(overviewQ.error)}</div>
      ) : null}

      {!pageReady ? (
        <ConsolePageSkeleton panels={3} />
      ) : (
        <div className={overviewRefreshing ? "home-body home-page__body--syncing" : "home-body"}>
          {overviewRefreshing ? (
            <p className="home-sync visually-hidden" role="status" aria-live="polite">
              正在加载概况…
            </p>
          ) : null}
          <div className="home-kpi-head">
            <div className="home-kpi-bar">
              <MetricTile icon={Bot} label="在线 Bot">
                <span className="metric-tile__value metric-tile__value--inline">
                  {overviewQ.data ? String(bots.length) : "—"}
                  <span className="metric-tile__sep"> / </span>
                  {overviewQ.data ? String(sortedDbBots.length || bots.length) : "—"}
                </span>
              </MetricTile>
              <MetricTile icon={MessagesSquare} label="消息 收 / 发">
                <span className="metric-tile__value metric-tile__value--inline">
                  {clusterStats ? String(clusterStats.total_received) : "—"}
                  <span className="metric-tile__sep"> / </span>
                  {clusterStats ? String(clusterStats.total_sent) : "—"}
                </span>
              </MetricTile>
              <MetricTile icon={Zap} label="API 调用 / 插件执行">
                <span className="metric-tile__value metric-tile__value--inline">
                  {clusterTodayApiCalls == null ? "—" : String(Math.floor(clusterTodayApiCalls))}
                  <span className="metric-tile__sep"> / </span>
                  {clusterTodayPluginRuns == null ? "—" : String(Math.floor(clusterTodayPluginRuns))}
                </span>
              </MetricTile>
              <MetricTile icon={Puzzle} label="已加载插件">
                <span className="metric-tile__value metric-tile__value--inline">
                  {kpiPluginLoadedDisplay}
                  <span className="metric-tile__sep"> / </span>
                  {kpiPluginTotalDisplay}
                </span>
              </MetricTile>
            </div>
            <div className="home-kpi-head__side">
              <Link className="home-kpi-community" to="/community" title="社区统计与语料">
                社区
                <span className="home-kpi-community__val">
                  {communityStats?.deployments_online != null ? (
                    communityStats.deployments_online.toLocaleString()
                  ) : !querySettled(communityQ) ? (
                    <PendingValue pending />
                  ) : (
                    "—"
                  )}
                </span>
                <span className="home-kpi-community__hint muted">安装</span>
                <span className="home-kpi-community__sep muted">·</span>
                <span className="home-kpi-community__val">
                  {communityStats?.bots_online_sum != null ? (
                    communityStats.bots_online_sum.toLocaleString()
                  ) : !querySettled(communityQ) ? (
                    <PendingValue pending />
                  ) : (
                    "—"
                  )}
                </span>
                <span className="home-kpi-community__hint muted">牛牛</span>
              </Link>
              <Link
                className="home-kpi-community home-kpi-quick"
                to={selectedAccount != null ? `/charts?self_id=${selectedAccount}` : "/charts"}
                title="数据看板"
              >
                <span>数据看板</span>
              </Link>
            </div>
          </div>

          <div className="home-grid">
            {!overviewQ.data ? (
              <Card className={cn(HOME_PANEL, "home-card--acct")} style={{ gridArea: "acct" }}>
                <CardHeader className={HOME_PANEL_HD}>
                  <CardTitle className={HOME_PANEL_TITLE}>Bot 账号</CardTitle>
                </CardHeader>
                <CardContent className={HOME_PANEL_BD}>
                  {overviewQ.isPending ? <ConsoleBlockSkeleton lines={6} /> : (
                    <p className="muted">概况加载失败</p>
                  )}
                </CardContent>
              </Card>
            ) : (
            <Card
              className={cn(HOME_PANEL, "home-card--acct overflow-visible")}
              style={{ gridArea: "acct" }}
            >
              <CardHeader className={cn(HOME_PANEL_HD, "home-acct__hd items-start")}>
                <div className="home-acct__hd-left">
                  <div className="home-acct__avatar">
                    {selectedAccount != null ? (
                      <QQAccountAvatar
                        account={selectedAccount}
                        alt=""
                        width={44}
                        height={44}
                      />
                    ) : null}
                  </div>
                  <div ref={accountPickerRoot} className="home-acct__title-wrap">
                    <CardTitle className="home-acct__title">
                      <span className="home-acct__name">
                        {selectedAccount != null ? dbNick(selectedAccount) || "BOT" : "BOT"}
                      </span>
                      {sortedDbBots.length > 1 ? (
                        <button
                          type="button"
                          className="home-acct__caret"
                          aria-expanded={accountPickerOpen}
                          aria-haspopup="listbox"
                          aria-label="切换账号"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setAccountPickerOpen((v) => !v);
                          }}
                        >
                          <span className="home-acct__caret-ico" aria-hidden="true" />
                        </button>
                      ) : null}
                      {selectedAccount != null ? (
                        <button
                          type="button"
                          className="home-acct__fav"
                          aria-pressed={favorites.has(selectedAccount)}
                          title={favorites.has(selectedAccount) ? "取消收藏" : "收藏该 Bot"}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            toggleFavorite(selectedAccount);
                          }}
                        >
                          ★
                        </button>
                      ) : null}
                    </CardTitle>
                    <p className="home-acct__qq muted">QQ {selectedAccount ?? "—"}</p>
                    {accountPickerOpen && sortedDbBots.length > 1 ? (
                      <div className="home-acct-picker" role="listbox" aria-label="选择 Bot 账号">
                        {sortedDbBots.map((c) => (
                          <button
                            key={c.account}
                            type="button"
                            className={`home-acct-picker__item${c.account === selectedAccount ? " is-active" : ""}`}
                            role="option"
                            aria-selected={c.account === selectedAccount}
                            onClick={() => {
                              setSelectedAccount(c.account);
                              writeSavedHomeAccount(c.account);
                              setAccountPickerOpen(false);
                            }}
                          >
                            <QQAccountAvatar
                              account={c.account}
                              alt=""
                              width={32}
                              height={32}
                              className="home-acct-picker__avatar"
                            />
                            <span className="home-acct-picker__text">
                              <span className="home-acct-picker__name">{dbNick(c.account) || "BOT"}</span>
                              <span className="home-acct-picker__qq muted">{c.account}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="home-acct__hd-actions">
                  {selectedAccount != null ? (
                    <StatusTone
                      className="home-acct__conn"
                      presentation="outline"
                      pending={!overviewSettled}
                      ok={selectedConnected}
                      pendingLabel="探测中"
                      okLabel="已连接"
                      offLabel="未连接"
                    />
                  ) : null}
                  <RefreshIconButton
                    embedded
                    showLabel={false}
                    busy={overviewRefreshing}
                    label="刷新账号信息与头像"
                    onClick={() => {
                      if (selectedAccount != null) qqAvatarCache.refresh(String(selectedAccount));
                      void refreshAll(true);
                    }}
                  />
                </div>
              </CardHeader>
              {selectedAccount != null ? (
                <CardContent className={cn(HOME_PANEL_BD, "home-acct__bd flex flex-1 flex-col")}>
                  <div className="home-acct-meta">
                    <Badge variant="outline" className="home-acct-meta__tag">
                      <span>协议 · {accountAdapterDisplay}</span>
                    </Badge>
                    <Badge variant="outline" className="home-acct-meta__tag" title={selectedAdminsTitle}>
                      {selectedAdminsLabel == null ? (
                        <PendingValue pending narrow />
                      ) : (
                        <span>{selectedAdminsLabel}</span>
                      )}
                    </Badge>
                  </div>
                  <div className="home-acct-grid">
                      <div className="home-acct-tile">
                        <span className="home-acct-tile__label">好友</span>
                        <span className="home-acct-tile__value">
                          {accountSocialPending ? (
                            <PendingValue pending />
                          ) : selectedConnected && socialQ.data?.fl != null ? (
                            `${socialQ.data.fl.friends?.length ?? 0}${socialQ.data.fl.truncated ? "+" : ""}`
                          ) : (
                            "—"
                          )}
                        </span>
                      </div>
                      <div className="home-acct-tile">
                        <span className="home-acct-tile__label">群聊</span>
                        <span className="home-acct-tile__value">
                          {accountSocialPending ? (
                            <PendingValue pending />
                          ) : selectedConnected && socialQ.data?.gl != null ? (
                            `${socialQ.data.gl.groups?.length ?? 0}${socialQ.data.gl.truncated ? "+" : ""}`
                          ) : (
                            "—"
                          )}
                        </span>
                      </div>
                      <div className="home-acct-tile home-acct-tile--sub">
                        <span className="home-acct-tile__label">今日 API 调用</span>
                        <span className="home-acct-tile__value">{accountTodayApiCallsDisplay}</span>
                      </div>
                      <div className="home-acct-tile home-acct-tile--sub">
                        <span className="home-acct-tile__label">今日消息收发</span>
                        <span className="home-acct-tile__value home-acct-tile__value--duo">
                          <span>{accountTodayRxDisplay}</span>
                          <span className="home-acct-tile__sep">/</span>
                          <span>{accountTodayTxDisplay}</span>
                        </span>
                      </div>
                    </div>
                    {accountSocialPending || friendPendingLine !== "—" || groupPendingLine !== "—" ? (
                      <div className="home-acct-pending-row">
                        {accountSocialPending ? (
                          <span
                            className="home-acct-pending-pill home-acct-pending-pill--friend"
                            aria-busy="true"
                          >
                            好友申请 · <PendingValue pending narrow />
                          </span>
                        ) : friendPendingLine !== "—" ? (
                          <Link
                            className="home-acct-pending-pill home-acct-pending-pill--friend"
                            to={{
                              pathname: "/friends-groups",
                              search: selectedAccount != null ? `?self_id=${selectedAccount}` : "",
                              hash: "#friends-groups-friend-requests",
                            }}
                          >
                            好友申请 · {friendPendingLine}
                          </Link>
                        ) : null}
                        {accountSocialPending ? (
                          <span
                            className="home-acct-pending-pill home-acct-pending-pill--group"
                            aria-busy="true"
                          >
                            入群邀请 · <PendingValue pending narrow />
                          </span>
                        ) : groupPendingLine !== "—" ? (
                          <Link
                            className="home-acct-pending-pill home-acct-pending-pill--group"
                            to={{
                              pathname: "/friends-groups",
                              search: selectedAccount != null ? `?self_id=${selectedAccount}` : "",
                              hash: "#friends-groups-group-requests",
                            }}
                          >
                            入群邀请 · {groupPendingLine}
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  <div className="home-acct__foot">
                    {scopedMatcherErrorLog.length ? (
                      <details className="home-acct-matcher">
                        <summary className="home-acct-matcher__toggle">
                          Matcher 异常 <strong>{scopedPluginRunRow?.errors_today ?? 0}</strong> · 点击展开
                        </summary>
                        <ul className="home-acct-matcher__list">
                          {scopedMatcherErrorLog.map((it, idx) => (
                            <li key={`${it.at}-${idx}-${it.plugin}`} className="home-acct-matcher__item">
                              <div className="home-acct-matcher__head">
                                <span>{formatMatcherErrorAt(it.at)}</span>
                                <span className="home-acct-matcher__plugin">{it.plugin}</span>
                                <span>{it.exc_type}</span>
                              </div>
                              <div className="home-acct-matcher__msg">{it.message}</div>
                              <pre className="home-acct-matcher__tb">{it.traceback}</pre>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                      <div
                        className={`home-acct-matcher__plain${(scopedPluginRunRow?.errors_today ?? 0) > 0 ? " home-acct-matcher__plain--warn" : ""}`}
                      >
                        Matcher 异常{" "}
                        <strong>
                          {scopedPluginRunRow == null ? "—" : String(scopedPluginRunRow.errors_today ?? 0)}
                        </strong>
                      </div>
                    )}
                    <ConnSessionLine
                      connected={selectedConnected}
                      anchorUnix={selectedConnAnchorUnix}
                      dateDisplay={selectedConnDateDisplay}
                    />
                  </div>
                </CardContent>
              ) : sortedDbBots.length ? (
                <CardContent className={cn(HOME_PANEL_BD, "flex min-h-[120px] flex-1 items-center justify-center")}>
                  <p className="muted">请选择一个 Bot 账号</p>
                </CardContent>
              ) : (
                <CardContent className={cn(HOME_PANEL_BD, "flex min-h-[120px] flex-1 items-center justify-center")}>
                  <p className="muted">数据库中暂无牛牛账号记录，请先添加账号配置后刷新</p>
                </CardContent>
              )}
            </Card>
            )}

            <Card
              className={cn(
                HOME_PANEL,
                "home-card--sys overflow-hidden",
                isDocker && "home-card--docker",
                sysResourceWarn && "home-card--resource-warn",
              )}
              style={{ gridArea: "sys" }}
            >
              <CardHeader className={HOME_PANEL_HD}>
                <CardTitle className={cn(HOME_PANEL_TITLE, "flex items-center gap-1.5")}>
                  <PanelTitleIcon icon={Activity} />
                  {isDocker ? "容器性能" : "系统性能"}
                </CardTitle>
                <span className={HOME_PANEL_TAG}>{runtimeQ.isError ? "采样异常" : isDocker ? "Docker" : "节点采样"}</span>
              </CardHeader>
              <CardContent className={HOME_PANEL_BD}>
                {!perfSampled ? (
                  <p className="muted" style={{ margin: 0 }}>
                    {runtimeQ.isPending ? "正在采样" : "当前未上报 CPU/内存/磁盘/GPU 等指标"}
                  </p>
                ) : (
                  <div className="home-sys-grid">
                    <div className="home-sys-card">
                      <div className="home-sys-card__head">
                        <span className="home-sys-card__label">CPU</span>
                        <span className="home-sys-card__value">{pct(displayCpuPercent ?? null)}</span>
                      </div>
                      <div className="home-sys-card__viz">
                        {cpuPerCorePercents.length ? (
                          <div className="home-sys-card__cores" role="img" aria-label={`${cpuPerCorePercents.length} 核心`}>
                            {cpuPerCorePercents.map((p, i) => (
                              <div key={i} className="home-sys-card__core" title={`核心 ${i}：${p.toFixed(1)}%`}>
                                <span className="home-sys-card__core-fill" style={{ height: `${Math.min(100, Math.max(0, p))}%` }} />
                              </div>
                            ))}
                          </div>
                        ) : cpuBarPct != null ? (
                          <div className="home-sys-card__bar">
                            <span style={{ width: `${cpuBarPct}%` }} />
                          </div>
                        ) : null}
                      </div>
                      {isDocker ? (
                        <p className="home-sys-card__hint">{cpuDockerHint}</p>
                      ) : runtime?.cpu_model ? (
                        <p className="home-sys-card__hint" title={runtime.cpu_model}>
                          {runtime.cpu_model}
                        </p>
                      ) : null}
                    </div>
                    <div className="home-sys-card home-sys-card--uptime">
                      <div className="home-sys-card__head">
                        <span className="home-sys-card__label">系统运行时长</span>
                        {uptimeParts ? (
                          <span className="home-sys-card__value home-uptime-value">
                            <span className="home-uptime-value__num">{uptimeParts.value}</span>
                            <span className="home-uptime-value__unit">{uptimeParts.unit}</span>
                          </span>
                        ) : (
                          <span className="home-sys-card__value">—</span>
                        )}
                      </div>
                      <div className="home-sys-card__viz">
                        {uptimeParts?.dayHourFills.length ? (
                          <div className="home-uptime-hours" role="img" aria-label={`已运行 ${uptimeParts.value} ${uptimeParts.unit}`}>
                            {uptimeParts.dayHourFills.map((fill, i) => {
                              const n = uptimeParts.dayHourFills.length;
                              const startH = (i * 24) / n;
                              const endH = ((i + 1) * 24) / n;
                              const fmt = (h: number) => {
                                const whole = Math.floor(h);
                                const mins = Math.round((h - whole) * 60);
                                return mins ? `${whole}:${String(mins).padStart(2, "0")}` : `${whole}`;
                              };
                              return (
                                <div
                                  key={i}
                                  className="home-uptime-hours__slot"
                                  title={`今日 ${fmt(startH)}–${fmt(endH)}`}
                                >
                                  <span className="home-uptime-hours__fill" style={{ height: `${fill}%` }} />
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                      {uptimeHint ? (
                        <p className="home-sys-card__hint" title={uptimeHint}>
                          {uptimeHint}
                        </p>
                      ) : null}
                      <p className="home-sys-card__bot-detail"
                        title={botStartedAt != null ? `Bot 主进程启动于 ${formatBootAt(botStartedAt)}` : containerStartedAt != null ? `容器启动于 ${formatBootAt(containerStartedAt)}` : "Bot 主进程启动时间未上报"}>
                        {containerStartedAt != null ? "容器运行" : "Bot 运行"} <strong>{botStartedAt != null ? formatZhConnDuration(uptimeNowSec - botStartedAt) : containerStartedAt != null ? formatZhConnDuration(uptimeNowSec - containerStartedAt) : "—"}</strong>
                      </p>
                    </div>
                    <div className={`home-sys-card${memResourceWarn ? " home-sys-card--warn" : ""}`}>
                      <div className="home-sys-card__head">
                        <span className="home-sys-card__label">内存</span>
                        <span className="home-sys-card__value">{pct(displayMemoryPercent ?? null, 2)}</span>
                      </div>
                      <div className="home-sys-card__viz">
                        {memBarPct != null ? (
                          <div className="home-sys-card__bar" role="img"
                            aria-label={`内存已用 ${memBarPct.toFixed(2)}%${botMemoryShare != null ? `，其中 Bot 主进程占 ${pct(botMemoryShare * memBarPct / 100, 2)} 总内存` : ""}`}>
                            <span style={{ width: `${memBarPct}%` }}>
                              {botMemoryShare != null ? <span className="home-sys-card__bot-fill" style={{ width: `${botMemoryShare}%` }} /> : null}
                            </span>
                          </div>
                        ) : null}
                      </div>
                      {memHint ? (
                        <p className="home-sys-card__hint" title={memHint}>
                          {memHint}
                        </p>
                      ) : null}
                      <p className="home-sys-card__bot-detail"
                        title="Bot 主进程独占物理内存（USS），不含共享页及独立 AI、Redis、协议端等进程">
                        {botMemoryShare != null ? <span className="home-sys-card__bot-key" aria-hidden="true" /> : null}
                        Bot 独占 <strong>{botMemory != null ? fmtBytes(botMemory) : "—"}</strong>
                      </p>
                    </div>
                    <div className={`home-sys-card${diskResourceWarn ? " home-sys-card--warn" : ""}`}>
                      <div className="home-sys-card__head">
                        <span className="home-sys-card__label">{isDocker ? "可见文件系统" : "磁盘"}</span>
                        <span className="home-sys-card__value">{pct(runtime?.disk?.percent ?? null)}</span>
                      </div>
                      <div className="home-sys-card__viz">
                        {diskBarPct != null ? (
                          <div className="home-sys-card__bar" role="img"
                            aria-label={`磁盘已用 ${diskBarPct.toFixed(2)}%${botDiskShare != null ? `，其中 Bot 数据占 ${pct(botDiskShare * diskBarPct / 100, 2)} 总容量` : ""}`}>
                            <span style={{ width: `${diskBarPct}%` }}>
                              {botDiskShare != null ? <span className="home-sys-card__bot-fill" style={{ width: `${botDiskShare}%` }} /> : null}
                            </span>
                          </div>
                        ) : null}
                      </div>
                      {diskHint ? (
                        <p className="home-sys-card__hint" title={diskHint}>
                          {diskHint}
                        </p>
                      ) : null}
                      <p className="home-sys-card__bot-detail"
                        title={`Bot 本地 data 目录的文件占用估算，不含远端数据库及安装依赖；不跟随链接或跨挂载设备${botDisk?.sampled_at ? `；采样于 ${formatBootAt(botDisk.sampled_at)}` : ""}`}>
                        {botDiskShare != null ? <span className="home-sys-card__bot-key" aria-hidden="true" /> : null}
                        Bot 数据 <strong>{botDisk?.bytes != null ? fmtBytes(botDisk.bytes) : botDisk?.pending ? "采样中" : "—"}</strong>
                        {botDisk?.bytes != null && !botDisk.allocated ? " · 文件大小" : ""}
                        {botDisk?.bytes != null && !botDisk.complete ? " · 部分" : ""}
                      </p>
                    </div>
                    {gpuDevices.map((dev) => {
                      const utilPct = gpuUtilBarPct(dev.utilization_gpu);
                      const memPct =
                        gpuMemBarPct(dev.memory_used, dev.memory_total)
                        ?? barPct(dev.utilization_memory ?? null, null, null);
                      const memLabel =
                        dev.memory_total > 0
                          ? pct((dev.memory_used / dev.memory_total) * 100)
                          : pct(dev.utilization_memory);
                      const gpuFoot = `${fmtBytes(dev.memory_used)} / ${fmtBytes(dev.memory_total)}${
                        dev.temperature != null ? ` · ${tempDisplay(dev.temperature)}` : ""
                      }`;
                      return (
                        <div key={dev.index} className="home-sys-card home-sys-card--gpu">
                          <div className="home-sys-card__head">
                            <span className="home-sys-card__label">{isDocker ? "可见 GPU" : "GPU"} {dev.index}</span>
                          </div>
                          <p className="home-sys-card__hint" title={dev.name || undefined}>
                            {gpuNameShort(dev.name || "", 36)}
                          </p>
                          <div className="home-sys-card__gpu-metrics">
                            <div className="home-sys-card__gpu-metric">
                              <div className="home-sys-card__row home-sys-card__row--sub">
                                <span className="home-sys-card__label">利用率</span>
                                <span className="home-sys-card__value home-sys-card__value--sm">
                                  {pct(dev.utilization_gpu)}
                                </span>
                              </div>
                              {utilPct != null ? (
                                <div className="home-sys-card__bar">
                                  <span style={{ width: `${utilPct}%` }} />
                                </div>
                              ) : null}
                            </div>
                            <div className="home-sys-card__gpu-metric">
                              <div className="home-sys-card__row home-sys-card__row--sub">
                                <span className="home-sys-card__label">显存</span>
                                <span className="home-sys-card__value home-sys-card__value--sm">{memLabel}</span>
                              </div>
                              {memPct != null ? (
                                <div className="home-sys-card__bar">
                                  <span style={{ width: `${memPct}%` }} />
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <p className="home-sys-card__hint" title={gpuFoot}>
                            {gpuFoot}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className={cn(HOME_PANEL, environmentClass, "home-card--versions")} style={{ gridArea: "verL" }}>
              <CardHeader className={HOME_PANEL_HD}>
                <CardTitle className={cn(HOME_PANEL_TITLE, "flex shrink-0 items-center gap-1.5")}>
                  <PanelTitleIcon icon={Package} />
                  版本
                </CardTitle>
                <div className="home-ver-dl__statuses">
                  {autoUpdateNotice && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" className="badge badge--ok home-ver-dl__status-trigger"
                          title={autoUpdateDetails || autoUpdateNotice} aria-label={autoUpdateDetails || autoUpdateNotice}>
                          已自动更新
                        </button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="max-w-[calc(100vw-2rem)]">
                        <p className="break-all text-sm">{autoUpdateDetails || autoUpdateNotice}</p>
                        <Link className="mt-3 inline-block text-sm underline underline-offset-4" to="/update#console-update-auto">
                          自动更新详情
                        </Link>
                      </PopoverContent>
                    </Popover>
                  )}
                  {botUpdate?.has_update && (
                    <Link className="home-ver-dl__link" to="/update#console-update-bot"
                      title="Pallas-Bot 有更新" aria-label="Pallas-Bot 有更新">
                      <span className="badge badge--warn">{bothUpdates ? "Bot 有更新" : "有更新"}</span>
                    </Link>
                  )}
                  {webUpdate?.has_update && (
                    <Link className="home-ver-dl__link" to="/update#console-update-webui"
                      title="控制台资源有更新" aria-label="控制台资源有更新">
                      <span className="badge badge--warn">{bothUpdates ? "控制台有更新" : "有更新"}</span>
                    </Link>
                  )}
                </div>
              </CardHeader>
              <CardContent className={HOME_PANEL_BD}>
                  <dl className="home-ver-dl">
                    <div className="home-ver-dl__row">
                      <dt>消息框架</dt>
                      <dd>
                        {(() => {
                          const s = (health?.nonebot2 ?? "").trim();
                          const x = displayVersionWithoutSha(s);
                          const label = x || s || "—";
                          return (
                            <span className="home-ver-dl__val" title={label === "—" ? undefined : label}>
                              {label}
                            </span>
                          );
                        })()}
                        <span className="home-ver-dl__meta">
                          <Badge variant="outline" size="compact">Nonebot</Badge>
                        </span>
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>Pallas-Bot</dt>
                      <dd>
                        {versionMetaPending && !botUpdate && botVersion.raw === "—" ? (
                          <PendingValue pending />
                        ) : (
                          <DashboardVersionValue label="Pallas-Bot" value={botVersion.raw}
                            display={botVersion.version}
                            suffix={[botVersion.hash, botVersion.dirty ? "修改" : botVersion.development ? "开发" : ""].filter(Boolean).join(" · ")}
                            detail={runningBotVersion ? (botVersion.dirty ? "启动时工作区有修改" : "Bot 启动时上报") : knownCheckoutVersion ? "未取得启动版本，显示本地工作区" : undefined}
                            commit={runningBotVersion ? undefined : botUpdate?.current_commit}
                          />
                        )}
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>控制台资源</dt>
                      <dd>
                        <ConsoleVersion server={health?.console} />
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>Python</dt>
                      <dd>
                        {(() => {
                          const label = runtime?.python?.trim() || "—";
                          return (
                            <span
                              className="home-ver-dl__val"
                              title={label === "—" ? undefined : label}
                            >
                              {label}
                            </span>
                          );
                        })()}
                      </dd>
                    </div>
                  {isDocker && (
                    <>
                      {([
                        ["镜像版本", dockerImageVersion],
                        ["容器内已安装", dockerRuntimeVersion],
                      ] as const).map(([label, value]) => {
                        const formatted = label === "容器内已安装" ? dashboardVersionDisplay(value) : null;
                        return (
                          <div key={label} className="home-ver-dl__row">
                            <dt>{label}</dt>
                            <dd><DashboardVersionValue label={label} value={value || "—"}
                              display={formatted?.version}
                              suffix={formatted ? [formatted.hash, formatted.dirty ? "修改" : formatted.development ? "开发" : ""].filter(Boolean).join(" · ") : undefined}
                            /></dd>
                          </div>
                        );
                      })}
                    </>
                  )}
                  </dl>
              </CardContent>
            </Card>

            <Card className={cn(HOME_PANEL, environmentClass)} style={{ gridArea: "verR" }}>
              <CardHeader className={HOME_PANEL_HD}>
                <CardTitle className={cn(HOME_PANEL_TITLE, "flex items-center gap-1.5")}>
                  <PanelTitleIcon icon={Server} />
                  {isDocker ? "容器环境" : "环境"}
                </CardTitle>
                {health?.ok ? (
                  <StatusTone presentation="outline" ok okLabel="API 已连接" />
                ) : null}
              </CardHeader>
              <CardContent className={HOME_PANEL_BD}>
                  <dl className="home-ver-dl">
                    <div className="home-ver-dl__row">
                      <dt>服务时间</dt>
                      <dd>
                        <span className="home-ver-dl__val home-ver-dl__val--mono">
                          {system?.server_time != null ? (
                            formatLocalDateTime(new Date(system.server_time * 1000))
                          ) : systemQ.isFetching && !system ? (
                            <PendingValue pending narrow={false} />
                          ) : (
                            "—"
                          )}
                        </span>
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>{isDocker ? "容器内监听" : "监听地址"}</dt>
                      <dd>
                        <span className="home-ver-dl__val home-ver-dl__val--mono">
                          {(() => {
                            const d = system?.nonebot2_driver;
                            if (!d?.host && d?.port == null) {
                              return systemQ.isFetching && !system ? (
                                <PendingValue pending narrow={false} />
                              ) : (
                                "—"
                              );
                            }
                            const host = (d.host ?? "0.0.0.0").trim() || "0.0.0.0";
                            return `${host}:${d.port ?? "—"}`;
                          })()}
                        </span>
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>系统</dt>
                      <dd>
                        <span className="home-ver-dl__val">
                          {dockerMetrics?.os ? (
                            dockerMetrics.os
                          ) : runtime?.platform ? (
                            osFamilyLabel(runtime.platform)
                          ) : systemQ.isFetching && !system ? (
                            <PendingValue pending narrow={false} />
                          ) : (
                            osFamilyLabel(undefined)
                          )}
                        </span>
                      </dd>
                    </div>
                    <div className="home-ver-dl__row">
                      <dt>{isDocker ? "容器主机名" : "主机"}</dt>
                      <dd>
                        <span className="home-ver-dl__val">
                          {runtime?.hostname?.trim() ? (
                            runtime.hostname.trim()
                          ) : systemQ.isFetching && !system ? (
                            <PendingValue pending narrow={false} />
                          ) : (
                            "—"
                          )}
                        </span>
                      </dd>
                    </div>
                  {isDocker && (
                    <>
                      {[
                        ["架构", dockerMetrics?.architecture],
                      ].map(([label, value]) => (
                        <div key={label} className="home-ver-dl__row">
                          <dt>{label}</dt>
                          <dd><span className="home-ver-dl__val" title={value ?? undefined}>{value || "—"}</span></dd>
                        </div>
                      ))}
                    </>
                  )}
                  </dl>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
