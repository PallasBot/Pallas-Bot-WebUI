import { queryKeys } from "@/api/queryKeys";
import { formatLocalDateTime } from "@/utils/localDateTime";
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
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import ConsoleHint from "@/components/ConsoleHint";
import PageMasthead from "@/components/PageMasthead";
import StatusTone from "@/components/StatusTone";
import RefreshIconButton from "@/components/RefreshIconButton";
import CopyIconButton from "@/components/CopyIconButton";
import SegTabs from "@/components/SegTabs";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pushConsoleToast } from "@/utils/consoleToast";
import { querySettled } from "@/utils/querySettled";
import { deploymentNameFromPluginConfig } from "@/utils/deploymentName";
import {
  Activity,
  Bot,
  ChevronDown,
  Clock3,
  Eye,
  EyeOff,
  ExternalLink,
  Flame,
  Globe2,
  HardDrive,
  Library,
  Network,
  Save,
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
    return formatLocalDateTime(new Date(ts * 1000));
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

function sourceState(key: SourceKey, source?: CorpusSourceStatusData) {
  if (!source) return "状态未知";
  if (key === "community" && source.wanted && !source.readable) {
    return source.auto_enroll && !source.enrolled ? "等待自动登记" : "暂不可读";
  }
  if (!source.enabled) return "未启用";
  if (!source.readable) return "暂不可读";
  if (source.writable == null) return "可读取";
  return source.writable ? "可读写" : "只读";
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
  const [communityBusy, setCommunityBusy] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const [err, setErr] = useState("");
  const [connectivityBusy, setConnectivityBusy] = useState(false);
  const [connectivityResult, setConnectivityResult] = useState<CommunityConnectivityCheckData | null>(null);
  const [nameEdit, setNameEdit] = useState<{ value: string; revision?: string | null }>();

  const [showSetup, setShowSetup] = useState(false);
  const needsStats = section === "deploy" || section === "corpus" || section === "federation";
  const needsSetup = section === "federation" && showSetup;
  useEffect(() => {
    if (section !== "federation") setShowSetup(false);
  }, [section]);

  const statsSeed = useMemo(() => {
    const peek = peekCommunityStatsCache();
    if (peek) return peek;
    const home = qc.getQueryState<HomeOverviewData>(queryKeys.homeOverview);
    if (home?.data?.community_stats) return { data: home.data.community_stats, ts: home.dataUpdatedAt };
    return { data: peekHomeOverviewCache()?.community_stats ?? undefined, ts: 0 };
  }, [qc]);

  const statsQ = useQuery({
    queryKey: queryKeys.communityStats,
    queryFn: () => fetchCommunityStats({}),
    enabled: needsStats,
    initialData: statsSeed.data,
    initialDataUpdatedAt: statsSeed.ts,
    staleTime: 60_000,
  });
  const corpusStatusQ = useQuery({
    queryKey: ["corpus-status"],
    queryFn: fetchCorpusStatus,
    enabled: needsStats,
    staleTime: 15_000,
  });
  const federationQ = useQuery({
    queryKey: ["federation-onboarding"],
    queryFn: fetchFederationOnboarding,
    enabled: needsSetup,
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
  const deploymentNameDraft = nameEdit?.value ?? configuredDeploymentName;
  // 默认「全网部署」不依赖 corpus-status；勿挡整页骨架
  const statsUnavailable = statsQ.isFetched && !communityStats;

  const onlineHint = useMemo(() => {
    const sec = communityStats?.online_ttl_sec;
    if (sec == null || !Number.isFinite(sec) || sec < 60) return "近期有上报";
    return `近 ${Math.max(1, Math.round(sec / 60))} 分钟内有上报`;
  }, [communityStats]);

  const pool = communityStats?.corpus;
  const reporting = corpusStatus?.deployment?.community_stats_enabled;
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
  const saveDeploymentName = useMutation({
    mutationFn: () => putPluginConfig("pb_core", { deployment_name: deploymentNameDraft.trim() },
      ...(nameEdit?.revision ? [nameEdit.revision] : [])),
    onSuccess: async () => {
      setNameEdit(undefined);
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

  const fed = corpusStatus?.sources?.fed;
  const visibleSourceKeys = allSourceKeys.filter(key => key !== "fed" || fed?.configured || fed?.enabled);

  const readableSources = (corpusStatus?.merge_order ?? []).filter((key): key is SourceKey => {
    const id = visibleSourceKeys.find(source => source === key);
    const source = id && corpusStatus?.sources?.[id];
    return !!(source?.enabled && source.readable);
  });
  const controlPlane = corpusStatus?.control_plane;
  const federationPoolStats = communityStats?.federation ?? federationOnboarding?.pool_stats;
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
      if (section === "hot") {
        setHotReloadToken((t) => t + 1);
        return;
      }
      await Promise.all([
        qc.fetchQuery({ queryKey: queryKeys.communityStats, queryFn: () => fetchCommunityStats({ bypassCache: true }), staleTime: 0 }),
        corpusStatusQ.refetch(),
        ...(needsSetup ? [federationQ.refetch()] : []),
      ]);
    } catch {
      pushConsoleToast("社区统计刷新失败，稍后重试", "err");
    } finally {
      setRefreshBusy(false);
    }
  }, [corpusStatusQ, federationQ, needsSetup, qc, section]);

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
              busy={refreshBusy || (section === "hot" && (communityBusy || localBusy))}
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
      </div>

      <div key={section} className="page-viewport__body">
      {section === "deploy" ? (
      <section className="community-page__section community-page__section--deploy">
        <Card className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">社区在线概览</h2>
            <ConfigHelpTrigger title="在线统计口径">{onlineHint}的部署计为在线，在线牛牛按部署上报合计，未按 QQ 去重</ConfigHelpTrigger>
          </div>
          {statsUnavailable ? <ConsoleHint>社区统计暂不可用；检测网络与中心地址</ConsoleHint> : null}
          {statsPending ? <ConsoleBlockSkeleton lines={3} label="正在加载社区统计" /> : (
            <div className="grid min-w-0 grid-cols-2 gap-4 rounded-pallas-md bg-muted/40 p-4 md:grid-cols-4">
              <MetricTile icon={Globe2} label="在线部署" value={communityStats?.deployments_online} />
              <MetricTile icon={Bot} label="在线牛牛" value={communityStats?.bots_online_sum} />
              <MetricTile icon={Activity} label="24 小时活跃部署" value={communityStats?.active_recent_24h} />
              <MetricTile icon={HardDrive} label="累计部署" value={communityStats?.deployments_total} />
            </div>
          )}
          <div className="community-workspace__deployment">
            <CommunityDeploymentVersions rows={communityStats?.online_versions} pending={statsPending} unavailable={statsUnavailable} />
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">本机上报</h3>
                {reporting == null ? <span className="text-sm muted">{corpusStatusPending ? "读取中…" : "状态未知"}</span>
                  : <StatusTone ok={reporting} okLabel="已开启" offLabel="已关闭" size="compact" />}
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{reporting === false ? "不发送在线心跳，仍可查看社区统计" : "开启后定期上报在线数；普通心跳不含群号、聊天正文"}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">公开名册会向中心提供 Bot QQ，隐藏 QQ 仅限制公开展示；允许贡献时也可能上报本机热词</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" asChild><Link to="/plugins/pb_stats">上报与隐私</Link></Button>
                <Button variant="ghost" size="sm" disabled={connectivityBusy} onClick={() => void runConnectivityCheck()}>
                  {connectivityBusy ? "检测中…" : "检测连接"}
                </Button>
              </div>
              {err ? <p role="alert" className="text-sm [overflow-wrap:anywhere]">检测失败，稍后重试：{err}</p> : null}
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
                    <dt>检测时上报开关</dt>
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

            </div>
          </div>
          <ConsoleMetaRow>
            {hubCorpusTone != null && <Link className="underline underline-offset-2" to="#community-corpus">中心共享语料：<span>{hubCorpusTone ? "已开放" : "已关闭"}</span></Link>}
            {communityStats?.catalog_bots_online_sum != null && <span>在线部署的名册共 {formatCommunityStatNum(communityStats.catalog_bots_online_sum)} 个账号，含离线账号</span>}
            {statsQ.isRefetchError && <span>更新失败，显示上次成功读取的数据</span>}
            {statsAsOfText && <ConsoleMetaItem icon={Clock3} label="截至" showLabel>{statsAsOfText}</ConsoleMetaItem>}
            {statsUrl && <ConsoleMetaItem icon={ExternalLink} label="来源"><a className="underline underline-offset-2" href={statsUrl} target="_blank" rel="noopener noreferrer">统计来源</a></ConsoleMetaItem>}
          </ConsoleMetaRow>
        </Card>
      </section>
      ) : null}

      {section === "federation" ? (
        <section aria-label="多机协同" className="community-page__section community-workspace__federation">
          <Card className="min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold flex items-center gap-1.5">
                <PanelTitleIcon icon={Network} />本机协同状态
              </h2>
              <Button type="button" variant="outline" size="sm" asChild><Link to="/plugins/pb_core">协同设置</Link></Button>
            </div>
            <div className="community-workspace__federation-body">
              {controlPlane?.enabled === true && (
                <p className="text-sm text-muted-foreground">{controlPlane.bootstrap_refresh_enabled
                  ? "自动更新协同配置，通常无需手填密钥和去重地址"
                  : "多机协同减少重复回复，与共享语料、在线上报独立配置"}</p>
              )}
              {controlPlane && typeof controlPlane.enabled === "boolean" ? (
                <dl className="community-workspace__local-states">
                  <div><dt>多机协同</dt><dd><StatusTone ok={controlPlane.enabled} okLabel="已开启" offLabel="已关闭" size="compact" /></dd></div>
                  {controlPlane.enabled && <>
                    <div><dt>配置更新</dt><dd>{controlPlane.bootstrap_refresh_enabled == null ? "未知" : controlPlane.bootstrap_refresh_enabled ? "自动更新" : "未自动更新"}</dd></div>
                    <div><dt>去重服务地址</dt><dd>{controlPlane.coord_redis_configured == null ? "未知" : controlPlane.coord_redis_configured ? "已配置" : "未配置"}</dd></div>
                    <div><dt>消息去重策略</dt><dd>{controlPlane.federate_ingress_enabled == null ? "未知" : ingressEnabledLabel(controlPlane.federate_ingress_enabled)}</dd></div>
                  </>}
                </dl>
              ) : corpusStatusPending ? <ConsoleBlockSkeleton label="正在读取本机状态" /> : <p className="muted text-sm">暂未取得本机协同状态</p>}
              {controlPlane?.enabled === false ? null : controlPlane?.enabled === true && controlPlane.federate_ingress_enabled === "false" ? (
                <p className="text-xs muted">消息去重已关闭；在协同设置改为自动或开启</p>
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
                  <p className="text-xs muted">用于「牛牛在吗」等命令识别这台部署</p>
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <Input id="federation-deployment-name" value={deploymentNameDraft}
                    onChange={(event) => setNameEdit({ value: event.target.value,
                      revision: nameEdit ? nameEdit.revision : deploymentNameQ.data?.revision })}
                    disabled={!deploymentNameQ.data || saveDeploymentName.isPending} autoComplete="off" />
                  <Button type="submit" size="sm" icon={Save} iconBusy={saveDeploymentName.isPending}
                    disabled={!deploymentNameQ.data || saveDeploymentName.isPending || deploymentNameDraft.trim() === configuredDeploymentName}>
                    {saveDeploymentName.isPending ? "保存中" : "保存"}
                  </Button>
                </div>
              </form>
            </div>
          </Card>
          <Card className="min-w-0 space-y-4 p-4 sm:p-5">
            <h2 className="flex items-center gap-1.5 font-semibold">
              社区协同池
              <ConfigHelpTrigger title="社区协同池统计口径">心跳在线不代表去重服务连通；去重活跃按 Redis 现存消息抢占记录估算，非实时名册</ConfigHelpTrigger>
            </h2>
            <div className="community-workspace__federation-body">
              {!federationPoolStats ? (statsPending ? <ConsoleBlockSkeleton label="正在读取协同池统计" /> : <p className="text-sm muted">暂无协同池统计，稍后刷新重试</p>) : <>
              <dl className="community-workspace__pool-counts">
                <div><dt>登记部署</dt><dd>{formatCommunityStatNum(federationPoolStats?.members_total)}</dd></div>
                <div><dt>心跳在线</dt><dd>{formatCommunityStatNum(federationPoolStats?.members_online)}</dd></div>
                <div><dt>去重活跃（估计）</dt><dd>{formatCommunityStatNum(federationPoolStats.coord_active_deployments)}</dd></div>
              </dl>
              </>}
            </div>
          </Card>
          <Card className="min-w-0">
          <details open={showSetup} onToggle={(event) => setShowSetup(event.currentTarget.open)} className="community-workspace__setup">
            <summary><span>接入与排查</span><ChevronDown className="size-4 muted" aria-hidden /></summary>
            <div className="community-workspace__federation-body p-4">
              {controlPlane && <dl className="community-workspace__local-states">
                <div><dt>本机密钥</dt><dd>{controlPlane.instance_secret_configured == null ? "未知" : controlPlane.instance_secret_configured ? "已配置" : "未配置"}</dd></div>
                <div><dt>中心配置</dt><dd>{controlPlane.bootstrap_valid == null ? "未知" : controlPlane.bootstrap_valid ? "有效" : "未获取或已过期"}</dd></div>
                <div><dt>本机协同池</dt><dd>{controlPlane.federate_id || "—"}</dd></div>
              </dl>}
              {needsSetup && federationQ.isFetching && <p className="muted text-sm">正在读取接入信息…</p>}
              {federationOnboardingUnavailable && <p className="muted text-sm">无法获取中心接入信息，稍后刷新重试</p>}
              {needsSetup && federationOnboarding ? (
                <>
                  <dl className="community-workspace__local-states">
                    <div><dt>中心下发的协同池</dt><dd className="community-page__mono">{federationOnboarding.federate_id || "—"}</dd></div>
                    <div><dt>中心下发服务</dt><dd>{federationOnboarding.bootstrap_enabled == null ? "未上报" : federationOnboarding.bootstrap_enabled ? "已开启" : "已关闭"}</dd></div>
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
          </Card>
        </section>
      ) : null}

      {section === "corpus" ? (
        <div className="grid min-w-0 items-start gap-4 xl:grid-cols-2">
          <Card className="min-w-0 space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold"><PanelTitleIcon icon={HardDrive} />本机接话来源</h2>
              <Button variant="outline" size="sm" asChild><Link to="/plugins/pb_core">语料设置</Link></Button>
            </div>
            {corpusStatusPending ? <ConsoleBlockSkeleton label="正在读取本机接话来源" /> : !corpusStatus ? <ConsoleHint>无法读取本机状态，刷新重试</ConsoleHint> : <>
              <p className="text-sm font-medium">
                {corpusStatus.remote_find_mode === "off" || corpusStatus.composite_active === false
                  ? "当前接话只查本机"
                  : corpusStatus.remote_find_mode === "prefetch"
                    ? "接话先查本机，未命中时在后台预取供下次使用"
                    : `当前可读：${readableSources.map(sourceLabel).join(" → ") || "未知"}`}
              </p>
              <dl className="divide-y divide-[var(--surface-divider)] border-y text-sm">
                {visibleSourceKeys.map((key) => {
                  const source = corpusStatus.sources?.[key];
                  return <div key={key} className="flex flex-wrap items-center gap-2 py-3">
                    <dt>{sourceLabel(key)}</dt>
                    <dd className="text-right">
                      {sourceState(key, source)}
                      {key === "community" && source?.enabled && source.readable && <p className="mt-1 text-xs text-muted-foreground">
                        {source.manual ? "手动配置" : source.auto_enroll ? "自动登记" : "已登记"}
                        {source.writable != null && (source.writable ? " · 允许上传" : " · 不上传")}
                      </p>}
                    </dd>
                  </div>;
                })}
              </dl>
              {communitySource?.wanted && !communitySource.readable ? (
                <p className="text-sm text-muted-foreground">{!communitySource.auto_enroll
                  ? "在「语料设置」检查访问口令，或开启自动获取社区访问口令"
                  : reporting === false ? "自动登记依赖在线统计；在「语料设置」检查手动口令，或启用在线统计"
                  : "自动登记待就绪；持续未接入时检查中心连接"}</p>
              ) : <p className="text-sm text-muted-foreground">共享语料独立配置；允许上传时将本机学习的关键词与短句同步至社区</p>}
              <details className="text-sm">
                <summary className="cursor-pointer py-1 font-medium">查找策略与接口</summary>
                <div className="mt-2 space-y-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                  {corpusStatus.remote_find_mode === "sync" && <div>远端查询：即时查询</div>}
                  <div>合并方式：{mergeStrategyLabel(corpusStatus.merge_strategy)}</div>
                  <div>远端失败：{remoteFailureLabel(corpusStatus.on_remote_failure)}</div>
                  {visibleSourceKeys.map(key => corpusStatus.sources?.[key]?.api_base && <div key={key}>{sourceLabel(key)}：{corpusStatus.sources[key].api_base}</div>)}
                  <ConsoleMetaRow><ConsoleMetaItem icon={Clock3} label="读取时间" showLabel>{formatUnixSec(corpusStatus.as_of)}</ConsoleMetaItem></ConsoleMetaRow>
                </div>
              </details>
            </>}
          </Card>
          <Card className="min-w-0 space-y-4 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <PanelTitleIcon icon={Library} />社区共享池
              <ConfigHelpTrigger title="社区共享池统计口径">在线按部署心跳统计；读取、贡献为获权部署数，非实际用量</ConfigHelpTrigger>
            </h2>
            {statsPending ? <ConsoleBlockSkeleton label="正在读取共享池统计" /> : hubCorpusTone === false ? <ConsoleHint>社区中心未开放共享语料</ConsoleHint>
              : !pool ? <ConsoleHint>暂无共享池统计，稍后刷新重试</ConsoleHint> : <>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3 rounded-pallas-md bg-muted/40 p-4">
                <MetricTile label="触发词" value={pool.contexts_total} />
                <MetricTile label="回复条目" value={pool.answers_total} />
              </div>
              <dl className="grid grid-cols-2 gap-4 text-sm">
                {([
                  ["登记部署", pool.enrollments_total], ["其中在线", pool.enrollments_online],
                  ["允许读取", pool.read_enabled_total], ["允许贡献", pool.contribute_enabled_total],
                ] as const).map(([label, value]) => <div key={label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums [overflow-wrap:anywhere]">{formatCommunityStatNum(value)}</dd>
                </div>)}
              </dl>
              {(pool.enrollments_recent_24h != null || pool.answer_hits_sum != null) && (
                <details className="text-sm">
                  <summary className="cursor-pointer py-1 font-medium">登记与学习明细</summary>
                  {pool.enrollments_recent_24h != null && <p>近 24 小时新增登记：{formatCommunityStatNum(pool.enrollments_recent_24h)}</p>}
                  {pool.answer_hits_sum != null && <p>回复累计学习次数：{formatCommunityStatNum(pool.answer_hits_sum)}</p>}
                </details>
              )}
            </>}
          </Card>
        </div>
      ) : null}

      {section === "hot" ? (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <Card className="min-w-0 space-y-3 p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">社区热词</h2>
              <SegTabs size="toolbar" tone="inset" ariaLabel="共享热词统计范围" fullOnNarrow
                value={hotTab} onValueChange={(v) => setHotTab(v as CommunityHotTab)} options={COMMUNITY_HOT_TAB_OPTIONS} />
            </div>
            <CorpusWordCloud source="community" tab={hotTab} showTabs={false} reloadToken={hotReloadToken} onBusyChange={setCommunityBusy} />
          </Card>
          <Card className="min-w-0 space-y-3 p-3 sm:p-4">
            <h2 className="flex min-h-8 items-center font-semibold">本机热词</h2>
            <CorpusWordCloud source="local" reloadToken={hotReloadToken} onBusyChange={setLocalBusy} />
          </Card>
        </div>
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
        : <p className="text-xs muted">默认隐藏，可直接复制</p>}
      {hint ? <p className="text-xs muted">{hint}</p> : null}
    </div>
  );
}

function MetricTile({ icon: Icon, label, value }: {
  icon?: LucideIcon;
  label: string;
  value?: number;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {Icon && <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden />}{label}
      </div>
      <div className="text-xl font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
        {formatCommunityStatNum(value)}
      </div>
    </div>
  );
}
