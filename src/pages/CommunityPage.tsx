import "@/styles/console/community-route.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchPluginConfig, putPluginConfig } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchCommunityStats,
  fetchCorpusStatus,
  fetchFederationOnboarding,
  peekCommunityStatsCache,
  peekHomeOverviewCache,
  probeCommunityConnectivity,
} from "@/api/fullConsole";
import type {
  CommunityConnectivityCheckData,
  CommunityHotTab,
  CommunityStatsData,
  CorpusSourceStatusData,
  HomeOverviewData,
} from "@/api/pallasTypes";
import { PALLAS_COMMUNITY_HUB } from "@/utils/pallasExternalLinks";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import { copyTextToClipboard } from "@/utils/clipboard";
import CommunityDeploymentVersions from "./CommunityDeploymentVersions";
import CorpusWordCloud, { COMMUNITY_HOT_TAB_OPTIONS } from "@/components/CorpusWordCloud";
import ConsoleHint from "@/components/ConsoleHint";
import PageMasthead from "@/components/PageMasthead";
import PendingValue from "@/components/PendingValue";
import StatusTone from "@/components/StatusTone";
import RefreshIconButton from "@/components/RefreshIconButton";
import CopyIconButton from "@/components/CopyIconButton";
import SegTabs from "@/components/SegTabs";
import UiButton from "@/components/ui/UiButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pushConsoleToast } from "@/utils/consoleToast";
import { querySettled } from "@/utils/querySettled";
import { deploymentNameFromPluginConfig } from "@/utils/deploymentName";
import type { ReactNode } from "react";
import {
  Activity,
  Bot,
  ChevronDown,
  Eye,
  EyeOff,
  Database,
  ExternalLink,
  Flame,
  Globe2,
  HardDrive,
  Library,
  List,
  Network,
  Save,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import BtnIco from "@/components/BtnIco";
import NoticeDot from "@/components/NoticeDot";
import "./CommunityWorkspace.css";
import { COMMUNITY_FEDERATION_NOTICE } from "@/config/navigationNotices";
import {
  isNavigationNoticeUnseen,
  markNavigationNoticeSeen,
  NAVIGATION_NOTICE_SEEN_EVENT,
} from "@/utils/navigationNotice";

const allSourceKeys = ["local", "fed", "community"] as const;
type SourceKey = (typeof allSourceKeys)[number];

type CommunitySectionId = "deploy" | "federation" | "corpus" | "hot";

const COMMUNITY_SECTIONS: Array<{
  id: CommunitySectionId;
  label: string;
  hash: string;
  icon: LucideIcon;
}> = [
  { id: "deploy", label: "全网部署", hash: "community-deploy", icon: Globe2 },
  { id: "federation", label: "多机协同", hash: "community-federation", icon: Network },
  { id: "corpus", label: "语料", hash: "community-corpus", icon: Library },
  { id: "hot", label: "热词", hash: "community-hot", icon: Flame },
];

/** 旧 hash（本机语料 / 本机热词独立页）仍落到合并后的面板 */
const LEGACY_HASH_TO_SECTION: Record<string, CommunitySectionId> = {
  "community-local": "corpus",
  "community-local-hot": "hot",
};

function communitySectionFromHash(hash: string): CommunitySectionId | null {
  const id = hash.replace(/^#/, "").trim();
  const hit = COMMUNITY_SECTIONS.find((s) => s.hash === id);
  if (hit) return hit.id;
  return LEGACY_HASH_TO_SECTION[id] ?? null;
}

function formatUnixRelative(unix: number | null | undefined): string {
  if (unix == null || !Number.isFinite(unix) || unix <= 0) return "暂无成功记录";
  const sec = Math.max(0, Math.floor(Date.now() / 1000) - Math.floor(unix));
  if (sec < 60) return `${sec} 秒前`;
  if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
  return `${Math.floor(sec / 86400)} 天前`;
}

function shortProbeHost(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url;
  }
}

function formatCommunityStatNum(n: number | undefined | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return Math.floor(n).toLocaleString();
}

/** 中心是否开放共享语料：优先 corpus_enabled；/v1/stats 无该字段时用 corpus 块推断 */
function hubCorpusEnabled(stats: CommunityStatsData): boolean | null {
  if (typeof stats.corpus_enabled === "boolean") return stats.corpus_enabled;
  if (stats.corpus != null) return true;
  return null;
}

function formatUnixSec(ts: number | null | undefined): string {
  if (ts == null || !Number.isFinite(ts) || ts <= 0) return "—";
  try {
    return new Date(ts * 1000).toLocaleString();
  } catch {
    return "—";
  }
}

function sourceLabel(key: SourceKey): string {
  if (key === "local") return "本机";
  if (key === "fed") return "协同语料";
  return "社区共享池";
}

function mergeStrategyLabel(raw: string | undefined): string {
  const s = (raw || "").trim();
  if (!s) return "—";
  const map: Record<string, string> = {
    local_first: "本地优先",
    merge_counts: "合并使用次数",
  };
  return map[s] || s;
}

function remoteFailureLabel(raw: string | undefined): string {
  const s = (raw || "").trim();
  if (!s) return "—";
  const map: Record<string, string> = { local_only: "仅用本机语料" };
  return map[s] || s;
}

const sourceMatrixRows = [
  { key: "enabled", label: "启用" },
  { key: "enrolled", label: "已接入" },
  { key: "readable", label: "可读" },
  { key: "writable", label: "可写" },
  { key: "contribute", label: "允许贡献" },
] as const;

type MatrixRowKey = (typeof sourceMatrixRows)[number]["key"];
const localMatrixNaRows = new Set<MatrixRowKey>(["enrolled", "contribute"]);

function matrixCellState(
  sourceKey: SourceKey,
  source: CorpusSourceStatusData | undefined,
  rowKey: MatrixRowKey,
): "on" | "off" | "na" {
  if (sourceKey === "local" && localMatrixNaRows.has(rowKey)) return "na";
  if (!source) return "na";
  if (rowKey !== "enabled" && source.enabled !== true) return "na";
  return source[rowKey] === true ? "on" : source[rowKey] === false ? "off" : "na";
}

function matrixCellText(state: "on" | "off" | "na"): string {
  if (state === "on") return "是";
  if (state === "off") return "否";
  return "—";
}

function ingressEnabledLabel(raw: string | undefined): string {
  const s = (raw || "auto").trim() || "auto";
  if (s === "true") return "开启";
  if (s === "false") return "关闭";
  return "自动";
}

export default function CommunityPage() {
  const location = useLocation();
  if (location.hash === "#community-gallery") {
    return <Navigate to={{ pathname: "/community", search: location.search, hash: "#community-deploy" }}
      state={location.state} replace />;
  }
  return <CommunityWorkspace />;
}

function CommunityWorkspace() {
  const location = useLocation();
  const qc = useQueryClient();
  const section = communitySectionFromHash(location.hash) ?? "deploy";
  const [hotTab, setHotTab] = useState<CommunityHotTab>("fleet");
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [hotReloadToken, setHotReloadToken] = useState(0);
  const [err, setErr] = useState("");
  const [connectivityBusy, setConnectivityBusy] = useState(false);
  const [connectivityResult, setConnectivityResult] = useState<CommunityConnectivityCheckData | null>(null);
  const [deploymentNameDraft, setDeploymentNameDraft] = useState("");

  const statsSeed = useMemo((): CommunityStatsData | undefined => {
    const peek = peekCommunityStatsCache();
    if (peek) return peek;
    const fromQc = qc.getQueryData<HomeOverviewData>(["home-overview"])?.community_stats;
    if (fromQc) return fromQc;
    return peekHomeOverviewCache()?.community_stats ?? undefined;
  }, [qc]);

  const statsQ = useQuery({
    queryKey: ["community-stats"],
    queryFn: () => fetchCommunityStats({}),
    initialData: statsSeed,
    initialDataUpdatedAt: statsSeed ? Date.now() - 1_000 : undefined,
    staleTime: 30_000,
  });
  const corpusStatusQ = useQuery({
    queryKey: ["corpus-status"],
    queryFn: fetchCorpusStatus,
    staleTime: 15_000,
  });
  const federationQ = useQuery({
    queryKey: ["federation-onboarding"],
    queryFn: fetchFederationOnboarding,
    enabled: section === "federation",
    retry: false,
    staleTime: 60_000,
  });
  const deploymentNameQ = useQuery({
    queryKey: ["plugin-config", "pb_core"],
    queryFn: () => fetchPluginConfig("pb_core"),
    enabled: section === "federation",
  });

  const communityStats = statsQ.data ?? null;
  const statsPending = !querySettled(statsQ);
  const corpusStatus = corpusStatusQ.data ?? null;
  const corpusStatusPending = !querySettled(corpusStatusQ);
  const federationOnboarding = federationQ.data ?? null;
  const federationOnboardingUnavailable = federationQ.isFetched && federationOnboarding == null;
  const configuredDeploymentName = deploymentNameFromPluginConfig(deploymentNameQ.data);
  // 默认「全网部署」不依赖 corpus-status；勿挡整页骨架
  const statsUnavailable = statsQ.isFetched && !communityStats;

  const onlineHint = useMemo(() => {
    const sec = communityStats?.online_ttl_sec;
    if (sec == null || !Number.isFinite(sec) || sec < 60) return "近期有心跳";
    return `近 ${Math.max(1, Math.round(sec / 60))} 分钟有心跳`;
  }, [communityStats]);

  const deploymentsOnlineHint = `${onlineHint}的部署`;
  const botsOnlineHint = useMemo(() => {
    const sum = communityStats?.bots_online_sum;
    const onlineDep = communityStats?.deployments_online;
    if (sum != null && onlineDep != null && onlineDep > 0) {
      const avg = sum / onlineDep;
      return `上报合计（未按 QQ 去重）· 平均每套 ${avg >= 10 ? Math.round(avg) : avg.toFixed(1)} 只`;
    }
    return "上报合计（未按 QQ 去重）";
  }, [communityStats]);

  const corpusPoolValue = useMemo(() => {
    const ctx = formatCommunityStatNum(communityStats?.corpus?.contexts_total);
    const ans = formatCommunityStatNum(communityStats?.corpus?.answers_total);
    if (ctx === "—" && ans === "—") return "—";
    return <span className="flex flex-wrap gap-x-3 gap-y-1">
      <span>{ctx} 触发词</span>
      <span>{ans} 回复</span>
    </span>;
  }, [communityStats]);

  const corpusOnlineEnrollHint = `${onlineHint}且已登记`;

  const corpusTotalEnrollHint = useMemo(() => {
    const recent = communityStats?.corpus?.enrollments_recent_24h;
    if (recent != null && recent > 0) return `近 24 小时新增 ${formatCommunityStatNum(recent)} 套`;
    return "已登记部署数";
  }, [communityStats]);

  const hubCorpusTone = useMemo(
    () => (communityStats ? hubCorpusEnabled(communityStats) : null),
    [communityStats],
  );

  const statsAsOfText = communityStats?.as_of?.trim();
  const statsUrl = (communityStats?.stats_url || "").trim();
  const communityHubUrl = (federationOnboarding?.stats_primary_url || PALLAS_COMMUNITY_HUB).trim() || PALLAS_COMMUNITY_HUB;

  const federationSecret = (federationOnboarding?.instance_secret || "").trim();
  const federationCoordDisplay = useMemo(() => {
    const c = federationOnboarding?.coord;
    if (!c) return "";
    const display = (c.redis_url_display || "").trim();
    if (display) return display;
    const host = (c.host || "").trim();
    if (!host) return "";
    const port = c.port != null ? `:${c.port}` : "";
    const db = c.db != null ? `/${c.db}` : "";
    return `redis://${host}${port}${db}`;
  }, [federationOnboarding]);
  const federationCoordEndpoint = useMemo(() => {
    const c = federationOnboarding?.coord;
    if (!c) return "";
    const host = (c.host || "").trim();
    if (!host) return "";
    const port = c.port != null ? String(c.port) : "";
    const db = c.db != null ? `/${c.db}` : "";
    return port ? `${host}:${port}${db}` : `${host}${db}`;
  }, [federationOnboarding]);
  const federationCoordActiveLabel = useMemo(() => {
    const n = federationOnboarding?.pool_stats?.coord_active_deployments
      ?? communityStats?.federation?.coord_active_deployments;
    if (n == null) return "—";
    return formatCommunityStatNum(n);
  }, [communityStats, federationOnboarding]);

  useEffect(() => {
    if (deploymentNameQ.isFetched) setDeploymentNameDraft(configuredDeploymentName);
  }, [configuredDeploymentName, deploymentNameQ.isFetched]);

  const saveDeploymentName = useMutation({
    mutationFn: () => putPluginConfig("pb_core", { deployment_name: deploymentNameDraft.trim() }),
    onSuccess: async () => {
      pushConsoleToast("部署显示名已保存", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-config", "pb_core"] }),
        qc.invalidateQueries({ queryKey: ["corpus-status"] }),
        qc.invalidateQueries({ queryKey: ["federation-onboarding"] }),
        invalidatePluginCatalogQueries(qc),
      ]);
    },
    onError: (e) => {
      pushConsoleToast(axiosErrorDetail(e) || (e instanceof Error ? e.message : "保存失败"), "err");
    },
  });

  async function copyFederationSecret(): Promise<boolean> {
    if (!federationSecret) {
      pushConsoleToast("中心未提供入池密钥", "err");
      return false;
    }
    if (!(await copyTextToClipboard(federationSecret))) {
      pushConsoleToast("复制失败", "err");
      return false;
    }
    pushConsoleToast("已复制入池密钥", "ok");
    return true;
  }

  async function copyCoordAddress(): Promise<boolean> {
    const text = federationCoordDisplay || federationCoordEndpoint;
    if (!text) {
      pushConsoleToast("暂无去重服务器地址", "err");
      return false;
    }
    if (!(await copyTextToClipboard(text))) {
      pushConsoleToast("复制失败", "err");
      return false;
    }
    pushConsoleToast("已复制去重服务器地址（不含密码）", "ok");
    return true;
  }

  const fedSourceVisible = (fed: CorpusSourceStatusData | undefined) => !!(fed?.configured || fed?.enabled);
  const visibleSourceKeys = useMemo((): SourceKey[] => {
    const keys: SourceKey[] = ["local"];
    if (fedSourceVisible(corpusStatus?.sources?.fed)) keys.push("fed");
    keys.push("community");
    return keys;
  }, [corpusStatus]);

  const sourceApiEntries = useMemo(() => {
    return visibleSourceKeys
      .map((key) => ({ key, url: (corpusStatus?.sources?.[key]?.api_base || "").trim() }))
      .filter((row) => row.url);
  }, [corpusStatus, visibleSourceKeys]);

  const mergeOrderSteps = useMemo(() => {
    const order = corpusStatus?.merge_order;
    if (!Array.isArray(order) || !order.length) return [] as Array<"local" | "fed" | "community">;
    const allowed = new Set(["local", "fed", "community"]);
    const visible = new Set(visibleSourceKeys);
    return order.filter((s): s is "local" | "fed" | "community" => allowed.has(s) && visible.has(s as SourceKey));
  }, [corpusStatus, visibleSourceKeys]);

  const corpusSummaryFlow = mergeOrderSteps.map((k) => sourceLabel(k)).join(" → ");

  const corpusMultiSourceBadge = useMemo(() => {
    if (!corpusStatus) return { label: "状态未知", ok: false };
    const community = corpusStatus.sources?.community;
    if (corpusStatus.composite_active) {
      if (community?.wanted && !community?.readable) return { label: "多源接话 · 共享池待接入", ok: false };
      return { label: "多源接话已开启", ok: true };
    }
    if (community?.wanted) return { label: "共享池待接入", ok: false };
    const mode = String(corpusStatus.remote_find_mode || "").trim();
    if (mode === "prefetch" || mode === "sync") return { label: "本机未命中时查询共享池", ok: true };
    return { label: "多源接话已关闭", ok: false };
  }, [corpusStatus]);

  const controlPlane = corpusStatus?.control_plane;
  const federationPoolStats = federationOnboarding?.pool_stats ?? communityStats?.federation ?? null;
  const federationNeedsSetup = controlPlane?.enabled === true && controlPlane.federate_ingress_enabled !== "false"
    && !(controlPlane.federate_id && controlPlane.coord_redis_configured === true);
  const communitySource = corpusStatus?.sources?.community;
  const [navigationNoticeSeenRev, setNavigationNoticeSeenRev] = useState(0);
  const federationNoticeUnseen = useMemo(
    () => isNavigationNoticeUnseen(COMMUNITY_FEDERATION_NOTICE.key, COMMUNITY_FEDERATION_NOTICE.revision),
    [navigationNoticeSeenRev],
  );

  useEffect(() => {
    const onSeen = () => setNavigationNoticeSeenRev((n) => n + 1);
    window.addEventListener(NAVIGATION_NOTICE_SEEN_EVENT, onSeen);
    return () => window.removeEventListener(NAVIGATION_NOTICE_SEEN_EVENT, onSeen);
  }, []);

  useEffect(() => {
    if (section === "federation") {
      markNavigationNoticeSeen(COMMUNITY_FEDERATION_NOTICE.key, COMMUNITY_FEDERATION_NOTICE.revision);
    }
  }, [section]);

  const refresh = useCallback(async () => {
    setRefreshBusy(true);
    try {
      await Promise.all([
        qc.fetchQuery({ queryKey: ["community-stats"], queryFn: () => fetchCommunityStats({ bypassCache: true }), staleTime: 0 }),
        corpusStatusQ.refetch(),
        ...(section === "federation" ? [federationQ.refetch()] : []),
      ]);
      setHotReloadToken((t) => t + 1);
    } finally {
      setRefreshBusy(false);
    }
  }, [corpusStatusQ, federationQ, qc, section]);

  async function runConnectivityCheck() {
    if (connectivityBusy) return;
    setConnectivityBusy(true);
    setErr("");
    try {
      setConnectivityResult(await probeCommunityConnectivity());
    } catch (e) {
      setConnectivityResult(null);
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setConnectivityBusy(false);
    }
  }

  return (
    <div className="community-page console-hub-page page-viewport">
      <PageMasthead
        title="统计与语料"
        className="community-workspace__masthead"
        responsiveActions
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button type="button" variant="outline" size="sm" asChild className="group">
              <a href={communityHubUrl} target="_blank" rel="noopener noreferrer" aria-label="社区主站" title="社区主站">
                <BtnIco icon={ExternalLink} motion="external" />
                <span className="hidden sm:inline">社区主站</span>
              </a>
            </Button>
            <RefreshIconButton
              busy={refreshBusy}
              label="刷新"
              showLabel
              onClick={() => void refresh()}
            />
          </div>
        }
      />

      <div className="community-workspace__toolbar">
        <nav className="seg-tabs--routes community-workspace__nav" aria-label="统计与语料分区">
          {COMMUNITY_SECTIONS.map(({ id, label, hash, icon: Icon }) => (
            <Link key={id}
              to={{ pathname: location.pathname, search: location.search, hash: `#${hash}` }}
              aria-current={section === id ? "page" : undefined}
              className="console-route-link community-workspace__nav-link">
              <Icon className="size-4 shrink-0" aria-hidden />
              <span>{label}</span>
              {id === "federation" && federationNoticeUnseen ? <NoticeDot title={COMMUNITY_FEDERATION_NOTICE.label} /> : null}
            </Link>
          ))}
        </nav>
        {section === "hot" ? (
          <SegTabs size="toolbar" tone="inset" ariaLabel="社区热词统计范围" fullOnNarrow
            value={hotTab} onValueChange={(v) => setHotTab(v as CommunityHotTab)} options={COMMUNITY_HOT_TAB_OPTIONS} />
        ) : null}
      </div>

      <div className="page-viewport__body">
      {err ? <p className="alert alert--err community-page__alert">{err}</p> : null}

      {statsUnavailable ? (
        <ConsoleHint className="community-page__alert">
          <span>
            社区统计暂不可用；检测网络与中心地址
          </span>
          <UiButton
            variant="ghost"
            size="sm"
            className="community-page__alert-probe-btn"
            disabled={connectivityBusy}
            onClick={() => void runConnectivityCheck()}
          >
            {connectivityBusy ? "检测中…" : "连通检测"}
          </UiButton>
          <Link className="community-page__inline-link" to="/community-stats-config">
            在线统计设置
          </Link>
        </ConsoleHint>
      ) : null}

      {section === "deploy" ? (
      <section className="community-page__section community-page__section--deploy">
        <div className="panel community-page__panel">
          <div className="panel__hd panel__hd--split community-page__panel-hd community-page__deploy-panel-hd">
            <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
              <PanelTitleIcon icon={Globe2} />
              全网部署
            </h2>
            <div className="row-actions community-page__hd-actions community-page__deploy-hd-actions">
              <UiButton
                variant="ghost"
                size="sm"
                className="community-page__deploy-probe-btn"
                disabled={connectivityBusy}
                onClick={() => void runConnectivityCheck()}
              >
                {connectivityBusy ? "检测中…" : "连通检测"}
              </UiButton>
              <Link to="/community-stats-config" className="btn community-page__deploy-settings-btn">
                在线统计设置
              </Link>
            </div>
          </div>
          <div className="panel__bd">
            {connectivityResult ? (
              <div className={`community-page__probe-card ${connectivityResult.summary.any_ok ? "is-ok" : "is-bad"}`}>
                <p className="community-page__probe-hint">{connectivityResult.summary.hint}</p>
                <ul className="community-page__probe-list">
                  {connectivityResult.probes.map((row) => (
                    <li key={row.url} className="community-page__probe-row">
                      <span className={`badge ${row.ok ? "badge--ok" : "badge--warn"}`}>{row.ok ? "可达" : "失败"}</span>
                      <code className="community-page__mono community-page__probe-url">{shortProbeHost(row.url)}</code>
                      <span className="muted community-page__probe-meta">
                        {row.ok ? (row.latency_ms != null ? `${row.latency_ms} ms` : "—") : row.error || (row.http_status != null ? `HTTP ${row.http_status}` : "失败")}
                      </span>
                    </li>
                  ))}
                </ul>
                <dl className="home-dl community-page__detail-dl community-page__probe-reporting">
                  <dt>上报开关</dt>
                  <dd>{connectivityResult.reporting.enabled ? "已开启" : "已关闭"}</dd>
                  <dt>上报地址</dt>
                  <dd className="community-page__mono">{connectivityResult.reporting.endpoint || "—"}</dd>
                  <dt>最近成功入口</dt>
                  <dd className="community-page__mono">{connectivityResult.reporting.active_heartbeat_endpoint || "—"}</dd>
                  <dt>上次成功上报</dt>
                  <dd>{formatUnixRelative(connectivityResult.reporting.last_heartbeat_ok_unix)}</dd>
                </dl>
              </div>
            ) : null}

            <div className="community-page__kpi-bar home-kpi-bar community-page__deploy-grid">
              <MetricTile
                icon={Globe2}
                label="在线部署"
                value={statsPending ? <PendingValue pending /> : formatCommunityStatNum(communityStats?.deployments_online)}
                hint={deploymentsOnlineHint}
              />
              <MetricTile
                icon={Bot}
                label="在线牛牛"
                value={statsPending ? <PendingValue pending /> : formatCommunityStatNum(communityStats?.bots_online_sum)}
                hint={botsOnlineHint}
              />
              <MetricTile
                icon={Activity}
                label="近 24 小时活跃"
                value={statsPending ? <PendingValue pending /> : formatCommunityStatNum(communityStats?.active_recent_24h)}
                hint="有心跳的部署数"
              />
            </div>

            <p className="mt-3 text-xs text-muted-foreground">普通心跳不含群号、聊天正文；公开名册会向中心提供 Bot QQ，隐藏 QQ 仅限制公开展示；允许贡献时也可能上报本机热词</p>

            <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <CommunityDeploymentVersions
                rows={communityStats?.online_versions}
                pending={statsPending}
                unavailable={statsQ.isError && !communityStats}
              />
              <section aria-label="统计快照" className="min-w-0 rounded-pallas-md border p-3 sm:px-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="text-sm font-semibold">统计快照</h3>
                  {statsAsOfText && <span className="text-xs tabular-nums text-muted-foreground [overflow-wrap:anywhere]">截至 {statsAsOfText}</span>}
                </div>
                <dl className="mt-2 divide-y divide-[var(--surface-divider)] text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                    <dt className="text-muted-foreground">累计部署</dt>
                    <dd className="font-medium tabular-nums">
                      {statsPending ? <PendingValue pending /> : communityStats?.deployments_total == null ? "—" : `${formatCommunityStatNum(communityStats.deployments_total)} 套`}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                    <dt className="text-muted-foreground">在线部署名册 <span className="text-xs">（账号总数）</span></dt>
                    <dd className="font-medium tabular-nums">
                      {statsPending ? <PendingValue pending /> : communityStats?.catalog_bots_online_sum == null ? "—" : `${formatCommunityStatNum(communityStats.catalog_bots_online_sum)} 只牛牛`}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2">
                    <dt className="text-muted-foreground">中心共享语料</dt>
                    <dd>
                      {statsPending ? <StatusTone pending pendingLabel="加载中" okLabel="已开放" offLabel="已关闭" />
                        : hubCorpusTone == null ? "—"
                        : <StatusTone ok={hubCorpusTone} pendingLabel="加载中" okLabel="已开放" offLabel="已关闭" />}
                    </dd>
                  </div>
                </dl>
                {statsUrl || communityStats?.deployments_online_sharded != null || communityStats?.shard_workers_online_sum != null ? (
                  <details className="border-t border-t-[var(--surface-divider)] pt-2 text-xs text-muted-foreground">
                    <summary className="cursor-pointer rounded-sm py-1 font-medium outline-offset-2">统计明细</summary>
                    <dl className="space-y-2 pt-1">
                      {statsUrl ? <div><dt className="font-medium">来源</dt><dd><a className="community-page__ext-link [overflow-wrap:anywhere]" href={statsUrl} target="_blank" rel="noopener noreferrer">{statsUrl}</a></dd></div> : null}
                      {communityStats?.deployments_online_sharded != null && (
                        <div className="flex justify-between gap-2"><dt>在线分片部署</dt><dd>{formatCommunityStatNum(communityStats.deployments_online_sharded)} 套</dd></div>
                      )}
                      {communityStats?.shard_workers_online_sum != null && (
                        <div className="flex justify-between gap-2"><dt>在线工作进程</dt><dd>{formatCommunityStatNum(communityStats.shard_workers_online_sum)} 个</dd></div>
                      )}
                    </dl>
                  </details>
                ) : null}
              </section>
            </div>
          </div>
        </div>
      </section>
      ) : null}

      {section === "federation" ? (
        <section aria-label="多机协同" className="community-page__section community-workspace__federation">
          <div className="panel community-page__panel">
            <div className="panel__hd panel__hd--split community-page__panel-hd">
              <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
                <PanelTitleIcon icon={Network} />本机协同状态
              </h2>
              <Button type="button" variant="outline" size="sm" asChild><Link to="/plugins/pb_core">协同设置</Link></Button>
            </div>
            <div className="panel__bd community-workspace__federation-body">
              {controlPlane ? (
                <dl className="community-workspace__local-states">
                  <div><dt>多机协同</dt><dd>{typeof controlPlane.enabled === "boolean" ? <StatusTone ok={controlPlane.enabled} okLabel="已开启" offLabel="已关闭" size="compact" /> : <span className="muted">未上报</span>}</dd></div>
                  <div><dt>本机密钥</dt><dd>{typeof controlPlane.instance_secret_configured === "boolean" ? <StatusTone ok={controlPlane.instance_secret_configured} okLabel="已配置" offLabel="未配置" size="compact" /> : <span className="muted">未上报</span>}</dd></div>
                  <div><dt>中心配置</dt><dd>{typeof controlPlane.bootstrap_valid === "boolean" ? <StatusTone ok={controlPlane.bootstrap_valid} okLabel="有效" offLabel="待获取或已过期" size="compact" /> : <span className="muted">未上报</span>}</dd></div>
                  <div><dt>消息去重设置</dt><dd>{controlPlane.federate_ingress_enabled == null ? "未上报" : ingressEnabledLabel(controlPlane.federate_ingress_enabled)}</dd></div>
                  {controlPlane.federate_id ? (
                    <div><dt>协同池 ID</dt><dd className="community-page__mono">{controlPlane.federate_id}</dd></div>
                  ) : null}
                </dl>
              ) : <p className="muted text-sm">{corpusStatusQ.isFetching ? "读取本机状态…" : "本机协同状态不可用"}</p>}
              {controlPlane?.enabled === false ? (
                <p className="text-xs muted">按需在「协同设置」启用多机协同</p>
              ) : controlPlane?.enabled === true && controlPlane.federate_ingress_enabled === "false" ? (
                <p className="text-xs muted">消息去重已关闭；如需协同，在「协同设置」改为自动或开启</p>
              ) : federationNeedsSetup ? (
                <p className="text-xs muted">
                  {controlPlane.instance_secret_configured === false && federationOnboarding
                    ? federationSecret
                      ? "公开池支持自动领取配置；持续未就绪时检查中心连接"
                      : "中心未公开密钥；向维护者获取实例密钥，在「协同设置」填写"
                    : "协同池或 Redis 地址尚未确认；在「协同设置」检查中心配置"}
                </p>
              ) : null}
              <form className="community-workspace__deployment-name" onSubmit={(event) => {
                event.preventDefault();
                if (deploymentNameQ.data && !saveDeploymentName.isPending && deploymentNameDraft.trim() !== configuredDeploymentName) {
                  saveDeploymentName.mutate();
                }
              }}>
                <div>
                  <label htmlFor="federation-deployment-name" className="text-sm font-semibold">部署显示名</label>
                  <p className="text-xs muted">用于识别不同部署</p>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <Input id="federation-deployment-name" value={deploymentNameDraft}
                    onChange={(event) => setDeploymentNameDraft(event.target.value)}
                    disabled={!deploymentNameQ.data || saveDeploymentName.isPending} autoComplete="off" />
                  <Button type="submit" size="sm" icon={Save} iconBusy={saveDeploymentName.isPending}
                    disabled={!deploymentNameQ.data || saveDeploymentName.isPending || deploymentNameDraft.trim() === configuredDeploymentName}>
                    {saveDeploymentName.isPending ? "保存中" : "保存"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
          <div className="panel community-page__panel">
            <div className="panel__hd community-page__panel-hd">
              <h2 className="panel__title community-page__section-title">联邦池状态</h2>
            </div>
            <div className="panel__bd community-workspace__federation-body">
              <dl className="community-workspace__pool-counts">
                <div><dt>累计登记</dt><dd>{formatCommunityStatNum(federationPoolStats?.members_total)}</dd></div>
                <div><dt>心跳在线</dt><dd>{formatCommunityStatNum(federationPoolStats?.members_online)}</dd></div>
                <div><dt>去重活跃（估计）</dt><dd>{federationCoordActiveLabel}</dd></div>
              </dl>
              <p className="text-xs muted">心跳在线不代表去重服务连通；去重活跃按 Redis 现存消息抢占记录估算，非实时名册</p>
            </div>
          </div>
          <details className="panel community-page__panel community-workspace__setup">
            <summary><span>接入与排查</span><ChevronDown className="size-4 muted" aria-hidden /></summary>
            <div className="panel__bd community-workspace__federation-body">
              <p className="text-sm">同池部署直连协调 Redis，通常按能力与权限分配普通命令；诊断命令可分别响应，群消息不经社区中心转发</p>
              {federationOnboardingUnavailable ? <p className="muted text-sm">中心接入信息不可用；在协同设置中检查或手动配置</p> : null}
              {federationOnboarding ? (
                <>
                  <dl className="community-workspace__local-states">
                    <div><dt>中心协同池 ID</dt><dd className="community-page__mono">{federationOnboarding.federate_id || "—"}</dd></div>
                    <div><dt>中心配置下发</dt><dd>{federationOnboarding.bootstrap_enabled == null ? "未上报" : federationOnboarding.bootstrap_enabled ? "已开启" : "已关闭"}</dd></div>
                  </dl>
                  {federationSecret ? (
                    <FederationSecretField key={federationSecret} label={federationOnboarding.instance_secret_label || "入池密钥"}
                      secret={federationSecret} hint={federationOnboarding.instance_secret_hint ?? undefined} onCopy={copyFederationSecret} />
                  ) : null}
                  <div className="community-workspace__credential">
                    <div className="community-workspace__credential-heading">
                      <h3 className="text-sm font-semibold">去重服务器</h3>
                      {federationCoordDisplay || federationCoordEndpoint ? <CopyIconButton label="复制去重服务器地址" onClick={copyCoordAddress} /> : null}
                    </div>
                    <code className="community-page__mono break-all text-sm">{federationCoordDisplay || federationCoordEndpoint || "—"}</code>
                    {federationOnboarding.coord_redis_hint ? <p className="text-xs muted">{federationOnboarding.coord_redis_hint}</p> : null}
                  </div>
                  {federationOnboarding.summary || federationOnboarding.ingress_note || federationOnboarding.steps?.length ? (
                    <details className="min-w-0 text-xs muted">
                      <summary className="cursor-pointer">中心原始接入说明（可能包含旧版路径）</summary>
                      {federationOnboarding.summary ? <p className="mt-2">{federationOnboarding.summary}</p> : null}
                      {federationOnboarding.ingress_note ? <p className="mt-2">{federationOnboarding.ingress_note}</p> : null}
                      {federationOnboarding.steps?.length ? (
                        <ol className="community-workspace__setup-steps">
                          {federationOnboarding.steps.map((step) => (
                            <li key={step.order}><strong>{step.title}</strong><p className="text-xs muted">{step.detail}</p></li>
                          ))}
                        </ol>
                      ) : null}
                    </details>
                  ) : null}
                </>
              ) : null}
            </div>
          </details>
        </section>
      ) : null}

      {section === "corpus" ? (
        <>
          <section className="community-page__section community-page__section--local">
            <div className="panel community-page__panel">
              <div className="panel__hd panel__hd--split community-page__panel-hd">
                <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
                  <PanelTitleIcon icon={HardDrive} />
                  接话来源
                </h2>
                <div className="row-actions community-page__hd-actions">
                  <Link to="/plugins/pb_core" className="btn">
                    语料设置
                  </Link>
                </div>
              </div>
              {corpusStatusPending && !corpusStatus ? (
                <div className="panel__bd muted community-page__empty">
                  <PendingValue pending narrow={false} />
                </div>
              ) : corpusStatus ? (
                <div className="panel__bd community-page__local-bd">
                  <div className="community-page__corpus-board">
                    <div className="community-page__corpus-summary">
                      <div className="community-page__corpus-summary-main">
                        <span className={corpusMultiSourceBadge.ok ? "text-sm font-semibold text-emerald-700 dark:text-emerald-400" : "text-sm font-semibold"}>
                          {corpusMultiSourceBadge.label}
                        </span>
                        {corpusSummaryFlow ? <span className="community-page__corpus-summary-flow">查询顺序：{corpusSummaryFlow}</span> : null}
                      </div>
                      <div className="community-page__corpus-summary-meta">
                        <span>{mergeStrategyLabel(corpusStatus.merge_strategy)}</span>
                        <span className="community-page__corpus-summary-sep">·</span>
                        <span>远端失败：{remoteFailureLabel(corpusStatus.on_remote_failure)}</span>
                        <span className="community-page__corpus-summary-sep">·</span>
                        <span>更新于 {formatUnixSec(corpusStatus.as_of)}</span>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-pallas-lg border border-[var(--foundation-panel-edge)] divide-y divide-[var(--surface-divider)]" aria-label="语料来源状态">
                      {visibleSourceKeys.map((key) => {
                        const source = corpusStatus.sources?.[key];
                        const endpoint = sourceApiEntries.find((entry) => entry.key === key)?.url;
                        return (
                          <article key={key} className="grid min-w-0 gap-2 px-3 py-2.5 sm:grid-cols-[minmax(7rem,1fr)_minmax(0,3fr)] sm:items-center sm:px-4">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <h3 className="text-sm font-semibold">{sourceLabel(key)}</h3>
                              <span className={source?.enabled === true ? "text-xs text-emerald-700 dark:text-emerald-400" : "text-xs text-muted-foreground"}>
                                {source?.enabled === true ? "已启用" : source?.enabled === false ? "未启用" : "状态未知"}
                              </span>
                            </div>
                            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                              {sourceMatrixRows.filter((row) => row.key !== "enabled" && !(key === "local" && localMatrixNaRows.has(row.key))).map((row) => {
                                const state = matrixCellState(key, source, row.key);
                                return (
                                  <div key={row.key} className="flex items-baseline gap-1.5">
                                    <dt className="text-muted-foreground">{row.label}</dt>
                                    <dd className={state === "on" ? "font-medium text-foreground" : "text-muted-foreground"}>{matrixCellText(state)}</dd>
                                  </div>
                                );
                              })}
                            </dl>
                            {endpoint ? (
                              <details className="min-w-0 text-xs text-muted-foreground sm:col-start-2">
                                <summary className="cursor-pointer">接口地址</summary>
                                <code className="mt-1 block [overflow-wrap:anywhere]">{endpoint}</code>
                              </details>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>

                    {communitySource && !communitySource.readable ? (
                      <p className="text-xs muted">
                        {communitySource.wanted === false
                          ? "共享语料默认关闭；按需在「语料设置」启用，贡献权限单独配置"
                          : communitySource.wanted === true
                            ? communitySource.auto_enroll
                              ? corpusStatus.deployment?.community_stats_enabled === false
                                ? "自动登记依赖在线统计；在「语料设置」检查手动口令，或启用在线统计"
                                : "自动登记待就绪；持续未接入时检查中心连接"
                              : "在「语料设置」检查访问口令，或开启自动获取社区访问口令"
                            : "共享语料访问状态待确认"}
                      </p>
                    ) : null}
                    {communitySource?.readable ? <p className="text-xs muted">共享语料读取与贡献独立；自动贡献遵循本机和中心权限</p> : null}
                    <div className="community-page__corpus-meta-bar">
                      <span className="community-page__corpus-meta-item">
                        <span className="community-page__corpus-meta-k">多机协同</span>
                        <span className={`community-page__corpus-meta-v ${controlPlane?.enabled ? "is-ok" : "is-off"}`}>
                          {controlPlane?.enabled === true ? "已开启" : controlPlane?.enabled === false ? "已关闭" : "未上报"}
                        </span>
                      </span>
                      <span className="community-page__corpus-meta-item">
                        <span className="community-page__corpus-meta-k">在线统计</span>
                        <span className={`community-page__corpus-meta-v ${corpusStatus.deployment?.community_stats_enabled ? "is-ok" : "is-off"}`}>
                          {corpusStatus.deployment?.community_stats_enabled === true ? "已开启" : corpusStatus.deployment?.community_stats_enabled === false ? "已关闭" : "未上报"}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="panel__bd muted community-page__empty">无法读取本机语料状态</div>
              )}
            </div>
          </section>
          <section className="community-page__section community-page__section--corpus">
            <div className="panel community-page__panel">
              <div className="panel__hd panel__hd--split community-page__panel-hd">
                <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
                  <PanelTitleIcon icon={Library} />
                  共享池统计
                </h2>
                <div className="row-actions community-page__hd-actions">
                  <Link to="/corpus-config" className="btn">
                    共享语料设置
                  </Link>
                </div>
              </div>
              <div className="panel__bd space-y-3">
                <p className="text-xs text-muted-foreground">仅统计社区共享池，不含本机和协同语料；保存匿名关键词与短句，不含 QQ、群号字段</p>
                <div className="community-page__kpi-bar home-kpi-bar community-page__corpus-grid">
                  <MetricTile
                    icon={List}
                    label="语料规模"
                    value={statsPending ? <PendingValue pending /> : corpusPoolValue}
                  />
                  <MetricTile
                    icon={Globe2}
                    label="在线接入"
                    value={
                      statsPending ? (
                        <PendingValue pending />
                      ) : (
                        formatCommunityStatNum(communityStats?.corpus?.enrollments_online)
                      )
                    }
                    hint={corpusOnlineEnrollHint}
                  />
                  <MetricTile
                    icon={Users}
                    label="累计接入"
                    value={
                      statsPending ? (
                        <PendingValue pending />
                      ) : (
                        formatCommunityStatNum(communityStats?.corpus?.enrollments_total)
                      )
                    }
                    hint={corpusTotalEnrollHint}
                  />
                  <MetricTile
                    icon={Activity}
                    label="允许贡献"
                    value={
                      statsPending ? (
                        <PendingValue pending />
                      ) : (
                        formatCommunityStatNum(communityStats?.corpus?.contribute_enabled_total)
                      )
                    }
                    hint="已登记且获准上传的部署数"
                  />
                  <MetricTile
                    icon={Sparkles}
                    label="回复被引用"
                    value={
                      statsPending ? (
                        <PendingValue pending />
                      ) : (
                        formatCommunityStatNum(communityStats?.corpus?.answer_hits_sum)
                      )
                    }
                    hint="累计次数"
                  />
                  <MetricTile
                    icon={Database}
                    label="允许读取"
                    value={
                      statsPending ? (
                        <PendingValue pending />
                      ) : (
                        formatCommunityStatNum(communityStats?.corpus?.read_enabled_total)
                      )
                    }
                    hint="已登记且获准读取的部署数"
                  />
                </div>
              </div>
            </div>
          </section>

        </>
      ) : null}

      {section === "hot" ? (
        <>
          <section className="community-page__section community-page__section--hot">
            <div className="panel community-page__panel">
              <div className="panel__hd panel__hd--split community-page__panel-hd">
                <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
                  <PanelTitleIcon icon={Flame} />
                  社区热词
                </h2>
              </div>
              <div className="panel__bd">
                <CorpusWordCloud
                  source="community"
                  tab={hotTab}
                  onTabChange={setHotTab}
                  showTabs={false}
                  reloadToken={hotReloadToken}
                />
              </div>
            </div>
          </section>

          <section className="community-page__section community-page__section--local-hot">
            <div className="panel community-page__panel">
              <div className="panel__hd panel__hd--split community-page__panel-hd">
                <h2 className="panel__title community-page__section-title flex items-center gap-1.5">
                  <PanelTitleIcon icon={Flame} />
                  本机热词
                </h2>
              </div>
              <div className="panel__bd">
                <CorpusWordCloud source="local" reloadToken={hotReloadToken} />
              </div>
            </div>
          </section>
        </>
      ) : null}
      </div>
    </div>
  );
}

function FederationSecretField({ label, secret, hint, onCopy }: {
  label: string;
  secret: string;
  hint?: string;
  onCopy: () => Promise<boolean>;
}) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="community-workspace__credential">
      <div className="community-workspace__credential-heading">
        <h3 className="text-sm font-semibold">{label}</h3>
        <div className="flex items-center gap-1">
          <Button type="button" variant="ghost" size="sm" icon={revealed ? EyeOff : Eye}
            onClick={() => setRevealed((value) => !value)}>{revealed ? "隐藏密钥" : "显示密钥"}</Button>
          <CopyIconButton label="复制入池密钥" onClick={onCopy} />
        </div>
      </div>
      {revealed
        ? <code className="community-page__mono break-all text-sm">{secret}</code>
        : <p className="text-xs muted">密钥已隐藏</p>}
      {hint ? <p className="text-xs muted">{hint}</p> : null}
    </div>
  );
}

function MetricTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon?: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: string;
}) {
  return (
    <div className="metric-tile">
      <div className="metric-tile__head">
        {Icon ? <Icon className="metric-tile__ico" size={14} strokeWidth={2} aria-hidden /> : null}
        <span className="metric-tile__label">{label}</span>
      </div>
      <div className="metric-tile__value-slot">
        <span className="metric-tile__value metric-tile__value--inline">{value}</span>
        {hint ? <span className="community-page__kpi-hint muted">{hint}</span> : null}
      </div>
    </div>
  );
}
