import { useCallback, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Boxes,
  ChartColumn,
  CheckCircle2,
  ChevronDown,
  CircleOff,
  Cloud,
  Coins,
  Database,
  Gauge,
  Download,
  Filter,
  ImageIcon,
  Library,
  LineChart,
  MessageCircle,
  Search,
  Send,
  Wifi,
  WifiOff,
  Wrench,
  XCircle,
} from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ConsoleHint from "@/components/ConsoleHint";
import AiProgressBar from "@/components/ai/AiProgressBar";
import AiRuntimeTrend, { formatRuntimeLatency } from "@/components/ai/AiRuntimeTrend";
import ToolReliability from "@/components/ai/ToolReliability";
import { averageRuntimeLatency, buildRuntimeOverview, runtimeCount } from "@/utils/aiOverviewRuntime";
import {
  fetchConversationKernelKnowledgeSources,
  fetchLlmTaskStats,
} from "@/api/fullConsole";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import ShareDistribution from "@/components/ai/ShareDistribution";
import UsageShareBar from "@/components/ai/UsageShareBar";
import { aggregateOverviewCosts, aggregateUsageRequests, groupBilledTokensByTaskPurpose, groupUsageByTaskPurpose, historyForBillingCurrency } from "@/utils/aiUsageDistribution";
import AiUsageDistribution, { type UsageDimension, type UsageMetric } from "@/components/ai/AiUsageDistribution";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import DateModeFilter from "@/components/DateModeFilter";
import IconStatCard from "@/components/IconStatCard";
import SegTabs from "@/components/SegTabs";
import ObservationDetailGroup from "@/components/ai/ObservationDetailGroup";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import { TabsContent } from "@/components/ui/tabs";
import StateBlock from "@/components/StateBlock";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  addDaysIso,
  aggregateHistoryAiOutcomes,
  aggregateHistoryDimensionRows,
  aggregateHistoryGates,
  aggregateHistoryImages,
  aggregateHistoryImageRows,
  aggregateHistoryRag,
  aggregateHistorySpeak,
  aggregateHistoryTokenRows,
  aggregateHistoryTokens,
  aggregateHistoryTools,
  buildPersistenceHint,
  buildRangeCostSummary,
  dailyAiSuccessTrend,
  dailyCostTrend,
  dailyFieldToTrendPoints,
  dailyProviderTokenSeries,
  dailyRagTrend,
  dailyTokenIoTrend,
  dailyTokenTrend,
  formatCompactNumber,
  hourTokenRows,
  hourlyTokenIoTrendSeries,
  padDailyTrendPoints,
  ragDocumentRows,
  speakTriggerTotal,
  summarizeKnowledgeInventory,
  summarizeTaskStats,
  todayIso,
  toolCallTotal,
  type DimensionRow,
  type ImageRow,
  type TokenBucket,
  type TokenRow,
} from "@/utils/aiTaskStats";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { fetchLlmUsageLedgerCsv } from "@/api/consoleApi";
import { fixedChartPalette } from "@/utils/chartTheme";
import { countShareRows } from "@/utils/shareDistribution";
import { pushConsoleToast } from "@/utils/consoleToast";
import {
  aiBillingExportFilename,
  aiBillingHasData,
  buildAiBillingCsv,
  downloadBlobFile,
  downloadCsvFile,
  type AiBillingExportData,
} from "@/utils/aiStatsExport";
import type { LlmStickerVisionStats } from "@/api/pallasTypes";
import type { NamedSeriesInput } from "@/utils/namedSeriesTrend";

const TAB_STORAGE_KEY = "pallas.ai-statistics.active-tab";
const EMPTY_STICKER_VISION: LlmStickerVisionStats = {
  requests: 0,
  selected: 0,
  failed: 0,
  skipped: 0,
  no_match: 0,
  sent: 0,
  delivery_failed: 0,
  candidate_total: 0,
  avg_duration_ms: null,
  recent_error: null,
  recent: [],
};
const TAB_OPTIONS = [
  { value: "token", label: "用量", icon: <ChartColumn className="size-4 shrink-0 max-[360px]:hidden" aria-hidden /> },
  { value: "cost", label: "费用", icon: <Coins className="size-4 shrink-0 max-[360px]:hidden" aria-hidden /> },
  { value: "rag", label: "检索", icon: <Search className="size-4 shrink-0 max-[360px]:hidden" aria-hidden /> },
  { value: "calls", label: "调用", icon: <Activity className="size-4 shrink-0 max-[360px]:hidden" aria-hidden /> },
] as const;


type StatsTab = (typeof TAB_OPTIONS)[number]["value"];

function readStoredTab(): StatsTab {
  try {
    const raw = sessionStorage.getItem(TAB_STORAGE_KEY);
    if (raw && TAB_OPTIONS.some((opt) => opt.value === raw))
      return raw as StatsTab;
  } catch {
    /* ignore */
  }
  return "token";
}

function RangeMetricCard({
  label,
  data,
  loading,
}: {
  label: string;
  data: TokenBucket;
  loading: boolean;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 p-3 sm:p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-xl font-semibold tabular-nums sm:text-2xl">
          {loading ? "…" : formatCompactNumber(data.totalTokens)}
        </div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            {AI_TOKEN_METRIC_LABELS.prompt}{" "}
            {loading ? "…" : formatCompactNumber(data.promptTokens)}
          </span>
          <span>
            {AI_TOKEN_METRIC_LABELS.completion}{" "}
            {loading ? "…" : formatCompactNumber(data.completionTokens)}
          </span>
          <span>
            {AI_TOKEN_METRIC_LABELS.cacheRead}{" "}
            {loading ? "…" : formatCompactNumber(data.cacheReadTokens)}
          </span>
          {loading || data.cacheWriteTokens > 0 ? (
            <span>
              {AI_TOKEN_METRIC_LABELS.cacheWrite}{" "}
              {loading ? "…" : formatCompactNumber(data.cacheWriteTokens)}
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function cacheHitRateFromBucket(bucket: TokenBucket): number {
  const denom = bucket.promptTokens + bucket.cacheReadTokens;
  if (denom <= 0) return 0;
  return Math.round((1000 * bucket.cacheReadTokens) / denom) / 10;
}

function formatCostAmount(value: number): string {
  if (value >= 0.0001) return value.toFixed(4);
  if (value > 0) return "<0.0001";
  return "—";
}

function formatTokenUnitCost(row: TokenRow): string {
  if (row.totalTokens <= 0 || row.costTotal <= 0) return "—";
  const costPerMillion = (row.costTotal * 1_000_000) / row.totalTokens;
  return costPerMillion >= 1 ? costPerMillion.toFixed(2) : formatCostAmount(costPerMillion);
}

function CostDetailTable({
  title,
  rows,
  kind,
  currency,
  showUnitCost = false,
  className,
}: {
  title: string;
  rows: Array<TokenRow | ImageRow>;
  kind: "token" | "image";
  currency: string;
  showUnitCost?: boolean;
  className?: string;
}) {

  const totalVolume = rows.reduce(
    (total, row) =>
      total +
      (kind === "token"
        ? (row as TokenRow).totalTokens
        : (row as ImageRow).imageCount),
    0,
  );
  const palette = fixedChartPalette(Math.max(rows.length, 8));
  return (
    <Card className={className}>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>只显示金额大于 0 的记录{currency ? ` · ${currency}` : ""}</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {rows.length ? <>
          <ul className="divide-y divide-pallas-border/60 sm:hidden">
            {rows.map((row, i) => {
              const volume = kind === "token" ? (row as TokenRow).totalTokens : (row as ImageRow).imageCount;
              const share = totalVolume > 0 ? 100 * volume / totalVolume : 0;
              return (
                <li key={`${row.key}-${i}`} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-all text-sm font-medium">{row.key}</span>
                    <span className="shrink-0 text-right text-sm font-medium tabular-nums">{formatCostAmount(row.costTotal)}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                    <span>{formatCompactNumber(volume)} {kind === "token" ? "Token" : "张"}</span>
                    {kind === "token" && showUnitCost ? <span>每百万 Token 平均 {formatTokenUnitCost(row as TokenRow)}</span> : null}
                  </div>
                  <AiProgressBar value={share} color={palette[i % palette.length]} ariaLabel={`${row.key} 用量占比`} />
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
          <table
            className={`w-full ${showUnitCost ? "min-w-[31rem]" : "min-w-[22rem]"} text-left text-sm`}
          >
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-2 pr-3 font-medium">名称</th>
                {kind === "token" ? (
                  <th className="pb-2 pr-3 font-medium">Token</th>
                ) : (
                  <th className="pb-2 pr-3 font-medium">张数</th>
                )}
                <th className="pb-2 font-medium">
                  费用{currency ? ` (${currency})` : ""}
                </th>
                {kind === "token" && showUnitCost ? (
                  <th className="pb-2 pl-3 font-medium">
                    每百万 Token 平均费用{currency ? ` (${currency})` : ""}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const volume =
                  kind === "token"
                    ? (row as TokenRow).totalTokens
                    : (row as ImageRow).imageCount;
                const share =
                  totalVolume > 0
                    ? Math.round((volume / totalVolume) * 1000) / 10
                    : 0;
                return (
                  <tr key={`${row.key}-${i}`} className="border-t border-pallas-border/60">
                    <td className="py-2 pr-3">
                      <div
                        className="truncate font-mono text-xs"
                        title={row.key}
                      >
                        {row.key}
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <AiProgressBar
                          className="min-w-0 flex-1"
                          value={share}
                          color={palette[i % palette.length]}
                          ariaLabel={`${row.key} 用量占比`}
                        />
                        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                          {share.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {formatCompactNumber(volume)}
                    </td>
                    <td className="py-2 tabular-nums">
                      {formatCostAmount(row.costTotal)}
                    </td>
                    {kind === "token" && showUnitCost ? (
                      <td className="py-2 pl-3 tabular-nums">
                        {formatTokenUnitCost(row as TokenRow)}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></> : <p className="text-sm text-muted-foreground">这个分组没有费用记录。</p>}
      </CardContent>
    </Card>
  );
}

function DrawBreakdownTable({
  title,
  rows,
  emptyText,
  className,
}: {
  title: string;
  rows: ImageRow[];
  emptyText: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle className="flex items-center gap-1.5 text-base">
          <PanelTitleIcon icon={Boxes} />
          {title}
        </CardTitle>
        <CardDescription>按维度查看出图结果</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[16rem] table-fixed text-sm">
              <colgroup>
                <col className="w-[40%]" />
                <col className="w-[20%]" />
                <col className="w-[20%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-2 text-left font-medium">名称</th>
                  <th className="pb-2 pr-2 text-right font-medium">成功</th>
                  <th className="pb-2 pr-2 text-right font-medium">失败</th>
                  <th className="pb-2 text-right font-medium">张数</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const attempts = row.okCount + row.failCount;
                  const okRate =
                    attempts > 0
                      ? Math.round((1000 * row.okCount) / attempts) / 10
                      : null;
                  return (
                    <tr key={row.key} className="border-t border-pallas-border/60">
                      <td className="max-w-0 py-2 pr-2">
                        <div
                          className="truncate font-mono text-xs"
                          title={row.key}
                        >
                          {row.key}
                        </div>
                        {okRate != null ? (
                          <div className="mt-1 flex items-center gap-2">
                            <AiProgressBar
                              className="min-w-0 flex-1"
                              value={okRate}
                              fillClassName={okRateBarClass(okRate)}
                              ariaLabel={`${row.key} 成功率`}
                            />
                            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                              {okRate.toFixed(1)}%
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.okCount}
                      </td>
                      <td
                        className={`py-2 pr-2 text-right tabular-nums ${
                          row.failCount > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {row.failCount}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {row.imageCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}

function okRateBarClass(okRate: number): string {
  if (okRate >= 80) return "bg-emerald-500/80";
  if (okRate >= 60) return "bg-amber-500/80";
  return "bg-rose-500/80";
}

function formatCallLatency(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  if (ms >= 10_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

function callLatencyClass(ms: number | null): string | undefined {
  if (ms == null || !Number.isFinite(ms)) return undefined;
  if (ms >= 10_000) return "text-rose-600 dark:text-rose-400";
  if (ms >= 3_000) return "text-amber-600 dark:text-amber-400";
  return "text-muted-foreground";
}

function CallBreakdownTable({
  title,
  nameHeader,
  rows,
  emptyText,
  limit = 12,
  icon: Icon = Database,
}: {
  title: string;
  nameHeader: string;
  rows: DimensionRow[];
  emptyText: string;
  limit?: number;
  icon?: typeof Database;
}) {
  const shown = rows.slice(0, limit);
  return (
    <Card>
      <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
        <CardTitle className="flex items-center gap-1.5 text-base">
          <PanelTitleIcon icon={Icon} />
          {title}
        </CardTitle>
        <CardDescription>按请求次数排序，耗时为平均值</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-6">
        {shown.length ? (
          <>
          <ul className="divide-y divide-pallas-border/60 sm:hidden">
            {shown.map((row) => (
              <li key={row.key} className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-all text-sm font-medium">{row.key}</span>
                  <span className="shrink-0 text-sm tabular-nums">{formatCompactNumber(row.requests)} 次</span>
                </div>
                <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
                  <span>成功 {row.succeeded} · 失败 {row.failed}</span>
                  <span>平均耗时 {formatCallLatency(row.avgLatencyMs)}</span>
                </div>
                {row.requests > 0 ? <AiProgressBar value={100 * row.succeeded / row.requests}
                  fillClassName={okRateBarClass(100 * row.succeeded / row.requests)} ariaLabel={`${row.key} 成功率`} /> : null}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[20rem] table-fixed text-sm">
              <colgroup>
                <col className="w-[36%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[14%]" />
                <col className="w-[22%]" />
              </colgroup>
              <thead className="text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 pr-2 text-left font-medium">
                    {nameHeader}
                  </th>
                  <th className="pb-2 pr-2 text-right font-medium">次数</th>
                  <th className="pb-2 pr-2 text-right font-medium">成功</th>
                  <th className="pb-2 pr-2 text-right font-medium">失败</th>
                  <th className="pb-2 text-right font-medium">平均耗时</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => {
                  const okRate =
                    row.requests > 0
                      ? Math.round((1000 * row.succeeded) / row.requests) / 10
                      : null;
                  return (
                    <tr key={row.key} className="border-t border-pallas-border/60">
                      <td className="max-w-0 py-2 pr-2">
                        <div
                          className="truncate font-mono text-xs"
                          title={row.key}
                        >
                          {row.key}
                        </div>
                        {okRate != null ? (
                          <div className="mt-1 flex items-center gap-2">
                            <AiProgressBar
                              className="min-w-0 flex-1"
                              value={okRate}
                              fillClassName={okRateBarClass(okRate)}
                              ariaLabel={`${row.key} 成功率`}
                            />
                            <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                              {okRate.toFixed(1)}%
                            </span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.requests}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">
                        {row.succeeded}
                      </td>
                      <td
                        className={`py-2 pr-2 text-right tabular-nums ${
                          row.failed > 0
                            ? "text-rose-600 dark:text-rose-400"
                            : ""
                        }`}
                      >
                        {row.failed}
                      </td>
                      <td
                        className={`py-2 text-right tabular-nums ${callLatencyClass(row.avgLatencyMs) ?? ""}`}
                      >
                        {formatCallLatency(row.avgLatencyMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default function AiStatisticsPage({ view }: { view: "overview" | "usage" }) {
  const qc = useQueryClient();
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState(todayIso());
  const [usageTab, setUsageTab] = useState<StatsTab>(readStoredTab);
  const location = useLocation();
  const usageLink = aiWorkspaceLink("/ai/statistics", location.pathname, location.search);
  const activeTab = view === "overview" ? "overview" : usageTab;
  const [requestedCurrency, setRequestedCurrency] = useState("");
  const [costDimension, setCostDimension] = useState("provider");
  const [imageCostDimension, setImageCostDimension] = useState("gateway");
  const [callDimension, setCallDimension] = useState("provider");
  const [usageMetric, setUsageMetric] = useState<UsageMetric>("token");
  const [tokenDimension, setTokenDimension] = useState<UsageDimension>("by_task");

  /** 查询窗口至少覆盖近 90 天，便于日历禁空日与 7d/30d。 */
  const queryStart = useMemo(() => {
    const floor = addDaysIso(todayIso(), -89);
    return start < floor ? start : floor;
  }, [start]);
  const queryEnd = useMemo(() => {
    const today = todayIso();
    return end > today ? end : today;
  }, [end]);

  const taskStatsQ = useQuery({
    queryKey: ["llm-task-stats", queryStart, queryEnd],
    queryFn: () => fetchLlmTaskStats({ start: queryStart, end: queryEnd }),
  });

  const knowledgeSourcesQ = useQuery({
    queryKey: ["conversation-kernel-knowledge-sources"],
    queryFn: fetchConversationKernelKnowledgeSources,
  });

  const summary = useMemo(
    () => summarizeTaskStats(taskStatsQ.data),
    [taskStatsQ.data],
  );
  const historyRows = taskStatsQ.data?.history?.rows;
  const knowledgeInventory = useMemo(
    () => summarizeKnowledgeInventory(knowledgeSourcesQ.data?.items || []),
    [knowledgeSourcesQ.data?.items],
  );

  const selectedRange = useMemo(
    () => aggregateHistoryTokens(historyRows, start, end),
    [end, historyRows, start],
  );
  const selectedImages = useMemo(
    () => aggregateHistoryImages(historyRows, start, end),
    [end, historyRows, start],
  );
  const selectedRag = useMemo(
    () => aggregateHistoryRag(historyRows, start, end),
    [end, historyRows, start],
  );
  const selectedMemoryRag = useMemo(
    () => aggregateHistoryRag(historyRows, start, end, "memory_rag"),
    [end, historyRows, start],
  );
  const selectedGates = useMemo(
    () => aggregateHistoryGates(historyRows, start, end),
    [end, historyRows, start],
  );
  const selectedSpeak = useMemo(
    () => aggregateHistorySpeak(historyRows, start, end),
    [end, historyRows, start],
  );
  const selectedTools = useMemo(
    () => aggregateHistoryTools(historyRows, start, end),
    [end, historyRows, start],
  );
  const taskRequestGroups = useMemo(
    () => groupUsageByTaskPurpose(aggregateUsageRequests(historyRows, start, end, "by_task")),
    [end, historyRows, start],
  );
  const selectedRagDocs = useMemo(
    () => ragDocumentRows(selectedRag.byDocument),
    [selectedRag.byDocument],
  );
  const selectedOutcomes = useMemo(
    () => aggregateHistoryAiOutcomes(historyRows, start, end, false),
    [end, historyRows, start],
  );
  const rangeTokenProviderRows = useMemo(
    () => aggregateHistoryTokenRows(historyRows, start, end, "by_provider"),
    [end, historyRows, start],
  );
  const rangeTokenModelRows = useMemo(
    () => aggregateHistoryTokenRows(historyRows, start, end, "by_model"),
    [end, historyRows, start],
  );
  const rangeTokenTaskRows = useMemo(
    () => aggregateHistoryTokenRows(historyRows, start, end, "by_task"),
    [end, historyRows, start],
  );
  const runtime = useMemo(
    () => buildRuntimeOverview(historyRows, start, end),
    [end, historyRows, start],
  );
  const runtimeRequests = runtimeCount(runtime.total);
  const avgRuntime = averageRuntimeLatency(runtime.total);
  const runtimeGranularity = runtime.hourly ? "按小时（Bot 本地时间）" :
    runtime.daysPerBucket === 1 ? "按日" : `每 ${runtime.daysPerBucket} 天合并`;
  const providerTokenShare = useMemo(
    () => rangeTokenProviderRows.map(({ key, totalTokens }) => ({ key, value: totalTokens })),
    [rangeTokenProviderRows],
  );
  const stickerVision = taskStatsQ.data?.ai?.sticker_vision;
  const stickerLabel = taskStatsQ.data?.ai?.sticker_label;
  const stickerVisionData = stickerVision ?? EMPTY_STICKER_VISION;
  const stickerVisionTokens = taskStatsQ.data?.ai?.tokens?.by_task?.sticker_vision;
  const stickerVisionCurrency = taskStatsQ.data?.ai?.tokens?.cost_currency;

  const rangeCacheHitRate = useMemo(
    () => cacheHitRateFromBucket(selectedRange),
    [selectedRange],
  );
  const aiOk = selectedOutcomes.ok;
  const aiFail = selectedOutcomes.fail;
  const aiTotal = aiOk + aiFail;
  const aiSuccessRate = aiTotal > 0 ? (aiOk / aiTotal) * 100 : null;

  const tokenTrendSeries = useMemo((): NamedSeriesInput[] => {
    const dailyIo = dailyTokenIoTrend(historyRows, start, end);
    if (dailyIo.length >= 2 || (start !== end && dailyIo.length >= 1)) {
      const prompt = padDailyTrendPoints(
        dailyFieldToTrendPoints(
          dailyIo.map((p) => ({ date: p.date, value: p.promptTokens })),
        ),
        start,
        end,
      );
      const completion = padDailyTrendPoints(
        dailyFieldToTrendPoints(
          dailyIo.map((p) => ({ date: p.date, value: p.completionTokens })),
        ),
        start,
        end,
      );
      if (prompt.length >= 2) {
        return [
          {
            id: "prompt",
            label: AI_TOKEN_METRIC_LABELS.prompt,
            axis: "left",
            points: prompt,
          },
          {
            id: "completion",
            label: AI_TOKEN_METRIC_LABELS.completion,
            axis: "right",
            points: completion,
          },
        ];
      }
    }
    // 单日：按小时输入 / 输出，缺小时补 0
    const day = start === end ? start : dailyIo[0]?.date || start;
    const histRow = (historyRows ?? []).find(
      (r) => String(r.date || "").slice(0, 10) === day,
    );
    const liveHourRows =
      day === todayIso()
        ? hourTokenRows(taskStatsQ.data?.ai?.tokens?.by_hour)
        : [];
    const histSeries = hourlyTokenIoTrendSeries(
      hourTokenRows(histRow?.ai?.tokens?.by_hour),
      day,
    );
    const liveSeries = hourlyTokenIoTrendSeries(
      liveHourRows,
      day,
      new Date().getHours(),
    );
    const series = histSeries[0]?.points.length >= 2 ? histSeries : liveSeries;
    if (series[0]?.points.length >= 2) return series as NamedSeriesInput[];
    return [];
  }, [end, historyRows, start, taskStatsQ.data?.ai?.tokens?.by_hour]);

  const tokenHourIoSeries = useMemo(() => {
    const hour =
      start === end && start === todayIso() ? new Date().getHours() : undefined;
    return hourlyTokenIoTrendSeries(
      summary.tokenHourRows,
      todayIso(),
      hour,
    ) as NamedSeriesInput[];
  }, [start, end, summary.tokenHourRows]);

  const tokenTrendIsHourly = useMemo(() => {
    const daily = dailyTokenTrend(historyRows, start, end);
    return daily.length < 2 && start === end;
  }, [end, historyRows, start]);

  const ragTrendSeries = useMemo((): NamedSeriesInput[] => {
    const knowledgeRaw = dailyRagTrend(historyRows, start, end, "rag");
    const memoryRaw = dailyRagTrend(historyRows, start, end, "memory_rag");
    const hasAny =
      knowledgeRaw.some((p) => p.queries > 0) ||
      memoryRaw.some((p) => p.queries > 0);
    if (!hasAny || start === end) {
      return [
        { id: "knowledge", label: "知识库检索", points: [] },
        { id: "memory", label: "记忆检索", points: [] },
      ];
    }
    const series = (id: string, label: string, rows: typeof knowledgeRaw): NamedSeriesInput => ({
      id,
      label,
      points: padDailyTrendPoints(
        dailyFieldToTrendPoints(rows.map((row) => ({ date: row.date, value: row.queries }))),
        start, end,
      ),
    });
    return [series("knowledge", "知识库检索", knowledgeRaw), series("memory", "记忆检索", memoryRaw)];
  }, [end, historyRows, start]);

  const ragTrendEmptyText =
    start === end ? "选择多天查看趋势" : "所选日期没有检索记录";

  const callsSuccessTrendSeries = useMemo((): NamedSeriesInput[] => {
    const daily = dailyAiSuccessTrend(historyRows, start, end, false);
    if (start === end) return [];
    const sampled = daily.filter((p) => p.total > 0);
    if (sampled.length < 2) return [];
    return [{
      id: "success-rate",
      label: "AI 任务成功率",
      points: dailyFieldToTrendPoints(sampled.map((p) => ({ date: p.date, value: p.successRate }))),
    }];
  }, [end, historyRows, start]);

  const providerStackSeries = useMemo((): NamedSeriesInput[] => {
    if (start === end) return [];
    return dailyProviderTokenSeries(
      historyRows,
      start,
      end,
      8,
    ) as NamedSeriesInput[];
  }, [end, historyRows, start]);

  const gateShareRows = useMemo(
    () =>
      countShareRows([
        { key: "放行", count: selectedGates.proceed },
        { key: "跳过", count: selectedGates.skip },
        { key: "延后", count: selectedGates.defer },
      ]),
    [selectedGates.defer, selectedGates.proceed, selectedGates.skip],
  );

  const speakShareRows = useMemo(
    () =>
      countShareRows([
        { key: "别名提及", count: selectedSpeak.mention },
        { key: "氛围插嘴", count: selectedSpeak.ambient },
        { key: "续聊", count: selectedSpeak.followup },
        { key: "未触发", count: selectedSpeak.skip },
      ]),
    [
      selectedSpeak.ambient,
      selectedSpeak.followup,
      selectedSpeak.mention,
      selectedSpeak.skip,
    ],
  );

  const toolShareRows = useMemo(
    () =>
      countShareRows([
        { key: "调用成功", count: selectedTools.callOk },
        { key: "调用失败", count: selectedTools.callFail },
      ]),
    [selectedTools.callFail, selectedTools.callOk],
  );

  const toolSessionShareRows = useMemo(
    () =>
      countShareRows([
        { key: "有工具调用", count: selectedTools.sessionCalled },
        { key: "未调工具", count: selectedTools.sessionNoCall },
      ]),
    [selectedTools.sessionCalled, selectedTools.sessionNoCall],
  );

  const speakTriggered = speakTriggerTotal(selectedSpeak);
  const toolCalls = toolCallTotal(selectedTools);
  const toolCallSuccessRate =
    toolCalls > 0 ? (selectedTools.callOk / toolCalls) * 100 : null;
  const toolSessionTotal =
    selectedTools.sessionCalled + selectedTools.sessionNoCall;

  const aiOutcomeShareRows = useMemo(
    () =>
      countShareRows([
        { key: "成功", count: aiOk },
        { key: "失败", count: aiFail },
      ]),
    [aiFail, aiOk],
  );

  const knowledgeRagShareRows = useMemo(
    () =>
      countShareRows([
        { key: "命中", count: selectedRag.hitCount },
        { key: "未命中", count: selectedRag.missCount },
        { key: "跳过", count: selectedRag.skipCount },
      ]),
    [selectedRag.hitCount, selectedRag.missCount, selectedRag.skipCount],
  );

  const memoryRagShareRows = useMemo(
    () =>
      countShareRows([
        { key: "命中", count: selectedMemoryRag.hitCount },
        { key: "未命中", count: selectedMemoryRag.missCount },
      ]),
    [selectedMemoryRag.hitCount, selectedMemoryRag.missCount],
  );

  const cacheShareRows = useMemo(
    () =>
      countShareRows([
        {
          key: AI_TOKEN_METRIC_LABELS.cacheRead,
          count: selectedRange.cacheReadTokens,
        },
        {
          key: AI_TOKEN_METRIC_LABELS.uncachedPrompt,
          count: Math.max(0, selectedRange.promptTokens),
        },
      ]),
    [selectedRange.cacheReadTokens, selectedRange.promptTokens],
  );

  const rangeCost = useMemo(
    () => buildRangeCostSummary(historyRows, start, end),
    [end, historyRows, start],
  );

  const rangeImageGatewayRows = useMemo(
    () => aggregateHistoryImageRows(historyRows, start, end, "by_gateway"),
    [end, historyRows, start],
  );
  const rangeImageProviderRows = useMemo(
    () => aggregateHistoryImageRows(historyRows, start, end, "by_provider"),
    [end, historyRows, start],
  );
  const rangeImageModelRows = useMemo(
    () => aggregateHistoryImageRows(historyRows, start, end, "by_model"),
    [end, historyRows, start],
  );
  const rangeProviderRows = useMemo(
    () =>
      aggregateHistoryDimensionRows(historyRows, start, end, "provider_stats"),
    [end, historyRows, start],
  );
  const rangeModelRows = useMemo(
    () => aggregateHistoryDimensionRows(historyRows, start, end, "model_stats"),
    [end, historyRows, start],
  );

  const range7 = useMemo(() => {
    const endDay = todayIso();
    return aggregateHistoryTokens(historyRows, addDaysIso(endDay, -6), endDay);
  }, [historyRows]);

  const range30 = useMemo(() => {
    const endDay = todayIso();
    return aggregateHistoryTokens(historyRows, addDaysIso(endDay, -29), endDay);
  }, [historyRows]);

  const dateFilter = useMemo(
    () => (
      <DateModeFilter
        size="toolbar"
        className="ai-observation-statistics-date-filter"
        start={start}
        end={end}
        onStartChange={setStart}
        onEndChange={setEnd}
      />
    ),
    [end, start],
  );

  const onRefresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["llm-task-stats"] });
    void qc.invalidateQueries({
      queryKey: ["conversation-kernel-knowledge-sources"],
    });
  }, [qc]);

  const onExportBilling = useCallback(() => {
    const data: AiBillingExportData = {
      start,
      end,
      historyRows,
      rangeTokens: selectedRange,
      rangeImages: selectedImages,
      rangeCost,
    };
    if (!aiBillingHasData(data)) {
      pushConsoleToast("所选日期没有可导出的用量记录", "warn");
      return;
    }
    const { csv, rowCount } = buildAiBillingCsv(data);
    downloadCsvFile(aiBillingExportFilename(start, end), csv);
    pushConsoleToast(`已导出用量汇总 ${rowCount} 行`, "ok");
  }, [end, historyRows, rangeCost, selectedImages, selectedRange, start]);

  const [detailExporting, setDetailExporting] = useState(false);
  const onExportUsageDetail = useCallback(async () => {
    if (detailExporting) return;
    setDetailExporting(true);
    try {
      const { blob, rows } = await fetchLlmUsageLedgerCsv({ start, end });
      if (rows === 0) {
        pushConsoleToast("区间内暂无调用明细记录", "warn");
        return;
      }
      downloadBlobFile(`pallas-ai-usage-detail_${start}_${end}.csv`, blob);
      pushConsoleToast(
        rows > 0 ? `已导出调用明细 ${rows} 条` : "已开始下载调用明细",
        "ok",
      );
    } catch (e) {
      pushConsoleToast(e instanceof Error && e.message ? e.message : "导出调用明细失败", "err");
    } finally {
      setDetailExporting(false);
    }
  }, [detailExporting, end, start]);

  const exportButton = useMemo(
    () => (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            icon={Download}
            iconMotion="down"
            iconBusy={detailExporting}
            disabled={taskStatsQ.isLoading}
          >
            导出
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-0 w-max">
          <DropdownMenuItem id="export-range-summary" textValue="区间汇总（CSV）" onSelect={() => onExportBilling()}>
            区间汇总（CSV）
          </DropdownMenuItem>
          <DropdownMenuItem id="export-usage-detail" textValue="调用明细（CSV）" onSelect={() => void onExportUsageDetail()}>
            调用明细（CSV）
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    [detailExporting, onExportBilling, onExportUsageDetail, taskStatsQ.isLoading],
  );

  // trailing 引用需稳定（useMemo），否则 setSlots 每次渲染都触发会造成死循环
  useRegisterAiObservationChrome({
    middle: dateFilter,
    trailing: exportButton,
    onRefresh,
  });

  const onTabChange = useCallback((value: string) => {
    const next = TAB_OPTIONS.some((opt) => opt.value === value)
      ? (value as StatsTab)
      : "token";
    setUsageTab(next);
    try {
      sessionStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const hint = buildPersistenceHint(taskStatsQ.data?.persistence);
  const loading = taskStatsQ.isLoading;
  const rangeLabel = `${start}${start !== end ? ` ~ ${end}` : ""}`;
  const costGroups = useMemo(() => aggregateOverviewCosts(historyRows, start, end), [historyRows, start, end]);
  const formattedCosts = costGroups.map(({key, value}) => `${formatCostAmount(value)} ${key}`).join(" · ");
  const selectedCurrency = costGroups.find((row) => row.key === requestedCurrency)?.key
    ?? costGroups[0]?.key ?? "";
  const billingHistory = useMemo(
    () => selectedCurrency ? historyForBillingCurrency(historyRows, selectedCurrency) : historyRows,
    [historyRows, selectedCurrency],
  );
  const billing = useMemo(() => buildRangeCostSummary(billingHistory, start, end), [billingHistory, start, end]);
  const billingTrend = useMemo((): NamedSeriesInput[] => {
    if (start === end) return [];
    const daily = dailyCostTrend(billingHistory, start, end);
    return [
      { id: "token", label: "Token 费用", points: padDailyTrendPoints(dailyFieldToTrendPoints(daily.map((p) => ({ date: p.date, value: p.tokenCost }))), start, end) },
      { id: "image", label: "图片生成费用", points: padDailyTrendPoints(dailyFieldToTrendPoints(daily.map((p) => ({ date: p.date, value: p.imageCost }))), start, end) },
    ];
  }, [billingHistory, start, end]);
  const billedTokenRows = costDimension === "task"
    ? groupBilledTokensByTaskPurpose(billing.tokenTaskRows)
    : costDimension === "model" ? billing.tokenModelRows : billing.tokenProviderRows;
  const billedImageRows = imageCostDimension === "model" ? billing.imageModelRows
    : imageCostDimension === "provider" ? billing.imageProviderRows : billing.imageGatewayRows;
  const knowledgeQueries = selectedRag.hitCount + selectedRag.missCount;
  const memoryQueries = selectedMemoryRag.hitCount + selectedMemoryRag.missCount;
  const hasDrawInRange = rangeCost.hasImages;
  const imageCostGroups = useMemo(
    () => aggregateOverviewCosts(historyRows?.map((row) => ({ ...row, ai: row.ai ? { ...row.ai, tokens: undefined } : row.ai })), start, end),
    [historyRows, start, end],
  );
  const classifiedRequests = taskRequestGroups.reduce((sum, row) => sum + row.value, 0);

  const content = (
      <StateBlock loading={loading} error={taskStatsQ.error}>
        {activeTab === "overview" ? (
          <div className="space-y-3">
            <ObservationMetricBand
              title="区间速览"
              description={rangeLabel}
              metrics={[
                { label: "已分类模型请求", value: classifiedRequests > 0 ? formatCompactNumber(classifiedRequests) : "—", hint: "按请求账本；不是已完成任务数" },
                { label: AI_TOKEN_METRIC_LABELS.total, value: selectedRange.totalTokens > 0 ? formatCompactNumber(selectedRange.totalTokens) : "—", hint: "输入与输出合计" },
                { label: "已记录费用", value: costGroups.length === 1 ? formatCostAmount(costGroups[0]!.value) : costGroups.length > 1 ? "按币种分列" : "—",
                  hint: formattedCosts || "暂无正费用记录" },
                { label: "任务成功率", value: aiSuccessRate == null ? "—" : `${aiSuccessRate.toFixed(1)}%`,
                  hint: aiSuccessRate == null ? "本区间暂无结果" : `成功 ${aiOk} · 失败 ${aiFail}，不是请求成功率` },
              ]}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatsSectionLabel>Token 趋势与请求分布</StatsSectionLabel>
              <Link to={usageLink} className="console-route-link inline-flex min-h-8 items-center px-2 text-sm">查看用量明细 →</Link>
            </div>
            <div className="console-panel-grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={LineChart} />
                    {tokenTrendIsHourly
                      ? `小时趋势（${AI_TOKEN_METRIC_LABELS.ioPair}）`
                      : `日趋势（${AI_TOKEN_METRIC_LABELS.ioPair}）`}
                  </CardTitle>
                  <CardDescription>
                    {tokenTrendIsHourly
                      ? "仅 1 天时按小时展示，缺小时补 0；扩大日期可看日趋势"
                      : "按日展示当前区间，缺日补 0"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
                  <ChartsNamedSeriesTrend
                    series={tokenTrendSeries}
                    emptyText={
                      tokenTrendIsHourly
                        ? "暂无按小时数据，请扩大日期查看日趋势"
                        : "暂无 token 日趋势"
                    }
                    showSummary={false}
                    axisUnit=""
                    compact
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Boxes} />
                    模型请求按任务
                  </CardTitle>
                  <CardDescription>
                    同一条回复可能发出多次请求；这里按请求用途分组，不按点名或主动接话归类。
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 p-3 pt-0 sm:p-6 sm:pt-0">
                  <UsageShareBar
                    rows={taskRequestGroups}
                    groupLabel="任务组"
                    totalLabel="按任务记录的模型请求"
                    labelFor={(key) => key}
                    formatValue={(count) => `${formatCompactNumber(count)} 次`}
                    emptyText="当前区间没有可按任务拆分的模型请求记录。"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-pallas-border/60 pt-3 text-sm">
                    <span><span className="font-medium">工具调用</span><span className="ml-2 text-xs text-muted-foreground">单独统计，不计入模型请求</span></span>
                    <span className="font-medium tabular-nums">{toolCalls > 0 ? `${formatCompactNumber(toolCalls)} 次` : "暂无记录"}</span>
                  </div>
                </CardContent>
              </Card>
            </div>

            <ToolReliability rows={historyRows} start={start} end={end} />
            <StatsSectionLabel>请求与响应效率</StatsSectionLabel>
            <div className="console-panel-grid grid-cols-1 lg:grid-cols-2 lg:gap-y-0">
              <Card className="lg:row-span-2 lg:grid lg:grid-rows-subgrid">
                <CardHeader className="p-3 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={ChartColumn} />
                      模型请求结果
                    </CardTitle>
                    {runtimeRequests > 0 && <span className="text-sm font-semibold tabular-nums">
                      失败率 {((runtime.total.failed / runtimeRequests) * 100).toFixed(1)}%
                    </span>}
                  </div>
                  <CardDescription>
                    {runtimeGranularity} · {runtimeRequests > 0
                      ? `已采样 ${formatCompactNumber(runtimeRequests)} 次请求，失败 ${formatCompactNumber(runtime.total.failed)} 次`
                      : "按提供方记录成功和失败，和 Token 账本分开统计"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0"><AiRuntimeTrend key={rangeLabel} buckets={runtime.buckets} metric="results" /></CardContent>
              </Card>
              <Card className="lg:row-span-2 lg:grid lg:grid-rows-subgrid">
                <CardHeader className="p-3 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={Gauge} />
                      平均请求耗时
                    </CardTitle>
                    {avgRuntime != null && <span className="text-sm font-semibold tabular-nums">{formatRuntimeLatency(avgRuntime)}</span>}
                  </div>
                  <CardDescription>
                    {runtimeGranularity} · 整段耗时，含失败和重试，非首字延迟
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0"><AiRuntimeTrend key={rangeLabel} buckets={runtime.buckets} metric="latency" /></CardContent>
              </Card>
            </div>

            <StatsSectionLabel>缓存与提供方</StatsSectionLabel>
            <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
              <Card>
                <CardHeader className="p-3 sm:p-5">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Activity} />
                    输入缓存
                  </CardTitle>
                  <CardDescription>缓存读取占全部输入 Token 的比例，不是请求命中率。</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <ShareDistribution
                    rows={cacheShareRows}
                    emptyText="当前区间没有输入 Token 记录。"
                    prefer="donut"
                    centerTitle="缓存读取占比"
                    centerValue={`${rangeCacheHitRate.toFixed(1)}%`}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-3 sm:p-5">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Cloud} />
                    提供方用量
                  </CardTitle>
                  <CardDescription>按提供方拆分已归属的 Token，用来看消耗集中在哪里。</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <UsageShareBar rows={providerTokenShare} groupLabel="提供方" totalLabel="已归属 Token"
                    labelFor={(key) => key} formatValue={formatCompactNumber}
                    emptyText="当前区间没有可按提供方拆分的 Token 记录。" />
                </CardContent>
              </Card>
            </div>
            <ObservationDetailGroup title="对话诊断" description={`AI 结果、门控、发言感知与记忆 · 门控放行 ${formatCompactNumber(selectedGates.proceed)}`}>
              <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={CheckCircle2} />
                      AI 结果
                    </CardTitle>
                    <CardDescription>成功与失败次数占比</CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6">
                    <ShareDistribution
                      rows={aiOutcomeShareRows}
                      emptyText="暂无调用结果"
                      prefer="donut"
                      centerTitle="成功率"
                      centerValue={
                        aiSuccessRate != null
                          ? `${aiSuccessRate.toFixed(1)}%`
                          : "—"
                      }
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={Filter} />
                      门控结果
                    </CardTitle>
                    <CardDescription>放行、跳过与延后占比</CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6">
                    <ShareDistribution
                      rows={gateShareRows}
                      emptyText="暂无门控数据"
                      prefer="donut"
                      centerTitle="放行"
                      centerValue={formatCompactNumber(selectedGates.proceed)}
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={MessageCircle} />
                      发言感知
                    </CardTitle>
                    <CardDescription>
                      非 @ 时别名提及 / 氛围插嘴 / 续聊触发与未触发占比
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6">
                    <ShareDistribution
                      rows={speakShareRows}
                      emptyText="暂无发言感知数据"
                      prefer="donut"
                      centerTitle="触发"
                      centerValue={formatCompactNumber(speakTriggered)}
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="space-y-1 p-3 sm:p-4">
                    <div className="text-xs text-muted-foreground">记忆命中</div>
                    <div className="text-xl font-semibold tabular-nums sm:text-2xl">
                      {loading
                        ? "…"
                        : formatCompactNumber(selectedMemoryRag.hitCount)}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      命中率 {selectedMemoryRag.hitRate.toFixed(1)}%
                    </div>
                  </CardContent>
                </Card>
              </div>
            </ObservationDetailGroup>
            <ObservationDetailGroup title="固定周期对照" description="按日历统计近 7 天和近 30 天的 Token，不随上方筛选日期变化">
              <div className="console-panel-grid grid-cols-1 sm:grid-cols-2">
                <RangeMetricCard
                  label="近 7 天"
                  data={range7}
                  loading={loading}
                />
                <RangeMetricCard
                  label="近 30 天"
                  data={range30}
                  loading={loading}
                />
              </div>
            </ObservationDetailGroup>
          </div>
        ) : null}

        {activeTab === "token" ? (
          <TabsContent value="token" className="m-0 space-y-3">
            <ObservationMetricBand
              title="Token 用量"
              description={`${rangeLabel} · 按区间汇总`}
              metrics={[
                { label: AI_TOKEN_METRIC_LABELS.total, value: formatCompactNumber(selectedRange.totalTokens) },
                { label: AI_TOKEN_METRIC_LABELS.prompt, value: formatCompactNumber(selectedRange.promptTokens) },
                { label: AI_TOKEN_METRIC_LABELS.completion, value: formatCompactNumber(selectedRange.completionTokens) },
                { label: AI_TOKEN_METRIC_LABELS.cacheRead, value: formatCompactNumber(selectedRange.cacheReadTokens) },
                ...(selectedRange.cacheWriteTokens > 0
                  ? [{ label: AI_TOKEN_METRIC_LABELS.cacheWrite, value: formatCompactNumber(selectedRange.cacheWriteTokens) }]
                  : []),
              ]}
            />

            <AiUsageDistribution
              history={historyRows}
              start={start}
              end={end}
              tokensByDimension={{ by_task: rangeTokenTaskRows, by_model: rangeTokenModelRows, by_provider: rangeTokenProviderRows }}
              metric={usageMetric}
              onMetricChange={setUsageMetric}
              dimension={tokenDimension}
              onDimensionChange={setTokenDimension}
              loading={taskStatsQ.isLoading}
              error={taskStatsQ.isError || (!historyRows && Boolean(taskStatsQ.data?.error))}
            />

            <ObservationDetailGroup title="缓存详情" description={`${AI_TOKEN_METRIC_LABELS.cacheHitRate} ${rangeCacheHitRate.toFixed(1)}%`}>
              <Card>
                <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Coins} />
                    {AI_TOKEN_METRIC_LABELS.cacheHitShare}
                  </CardTitle>
                  <CardDescription>
                    {AI_TOKEN_METRIC_LABELS.cacheRead} ·{" "}
                    {AI_TOKEN_METRIC_LABELS.uncachedPrompt}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 sm:p-6">
                  <ShareDistribution
                    rows={cacheShareRows}
                    emptyText="暂无缓存数据"
                    prefer="donut"
                    centerTitle="命中率"
                    centerValue={`${rangeCacheHitRate.toFixed(1)}%`}
                  />
                </CardContent>
              </Card>
            </ObservationDetailGroup>

            {start !== end ? (
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Cloud} />
                    服务商用量趋势
                  </CardTitle>
                  <CardDescription>
                    按日比较各服务商的 Token 用量，没有记录的日期按 0 显示。
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
                  <ChartsNamedSeriesTrend
                    series={providerStackSeries}
                    emptyText="所选日期没有服务商用量记录"
                    showSummary={false}
                    axisUnit=""
                    stacked
                    maxSeries={8}
                  />
                </CardContent>
              </Card>
            ) : null}

            {summary.tokenHourRows.length ? (
              <Card>
                <CardHeader className="p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={LineChart} />
                    今日小时趋势
                  </CardTitle>
                  <CardDescription>
                    今日实时的 {AI_TOKEN_METRIC_LABELS.ioPair}，不随历史区间切换
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
                  <ChartsNamedSeriesTrend
                    series={tokenHourIoSeries}
                    emptyText="暂无按小时数据"
                    showSummary={false}
                    axisUnit=""
                  />
                </CardContent>
              </Card>
            ) : null}

            {hasDrawInRange ? (
              <div className="space-y-3">
                <StatsSectionLabel>图片生成用量</StatsSectionLabel>
                <div className="console-panel-grid grid-cols-2 lg:grid-cols-4">
                  <IconStatCard
                    title="出图成功"
                    value={
                      loading
                        ? "…"
                        : formatCompactNumber(selectedImages.okCount)
                    }
                    icon={CheckCircle2}
                    subtitle={
                      selectedImages.okCount + selectedImages.failCount > 0
                        ? `成功率 ${(
                            (selectedImages.okCount /
                              (selectedImages.okCount +
                                selectedImages.failCount)) *
                            100
                          ).toFixed(1)}% · ${rangeLabel}`
                        : rangeLabel
                    }
                  />
                  <IconStatCard
                    title="出图失败"
                    value={
                      loading
                        ? "…"
                        : formatCompactNumber(selectedImages.failCount)
                    }
                    icon={XCircle}
                    subtitle={
                      selectedImages.okCount + selectedImages.failCount > 0
                        ? `占比 ${(
                            (selectedImages.failCount /
                              (selectedImages.okCount +
                                selectedImages.failCount)) *
                            100
                          ).toFixed(1)}%`
                        : "暂无数据"
                    }
                    valueClassName={
                      selectedImages.failCount > 0
                        ? "text-rose-600 dark:text-rose-400"
                        : undefined
                    }
                  />
                  <IconStatCard
                    title="出图张数"
                    value={
                      loading
                        ? "…"
                        : formatCompactNumber(selectedImages.imageCount)
                    }
                    icon={ImageIcon}
                    subtitle="当前区间生成张数"
                  />
                  <IconStatCard
                    title="图片生成费用"
                    value={imageCostGroups.length > 1 ? "按币种分别统计" : formatCostAmount(imageCostGroups[0]?.value ?? 0)}
                    icon={Coins}
                    subtitle={imageCostGroups.length > 1
                      ? imageCostGroups.map(({ key, value }) => `${formatCostAmount(value)} ${key}`).join(" · ")
                      : imageCostGroups[0]?.key ?? "没有费用记录"}
                  />
                </div>
                <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
                  <DrawBreakdownTable
                    title="按网关"
                    rows={rangeImageGatewayRows}
                    emptyText="暂无网关数据"
                  />
                  <DrawBreakdownTable
                    title="按服务商"
                    rows={rangeImageProviderRows}
                    emptyText="暂无服务商 数据"
                  />
                  <DrawBreakdownTable
                    title="按模型"
                    rows={rangeImageModelRows}
                    emptyText="暂无模型数据"
                    className="lg:col-span-2"
                  />
                </div>
              </div>
            ) : null}
          </TabsContent>
        ) : null}

        {activeTab === "cost" ? (
          <TabsContent value="cost" className="m-0 space-y-3">
            {costGroups.length > 1 ? (
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
                  <p className="text-xs text-muted-foreground">按币种查看，不跨币种合计。</p>
                  <label className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    币种
                    <select className="h-8 max-w-44 rounded-md border border-pallas-border bg-background px-2"
                      value={selectedCurrency} onChange={(event) => setRequestedCurrency(event.target.value)}>
                      {costGroups.map(({ key }) => <option key={key}>{key}</option>)}
                    </select>
                  </label>
                </CardContent>
              </Card>
            ) : null}
            <ObservationMetricBand
              title="费用汇总"
              description={`${rangeLabel}${selectedCurrency ? ` · ${selectedCurrency}` : ""} · 按已记录的费用统计，不等同于服务商账单`}
              metrics={[
                { label: "已记录费用", value: formatCostAmount(billing.totalCost), hint: !selectedCurrency ? "所选日期没有费用记录" : undefined },
                { label: "Token 费用", value: formatCostAmount(billing.tokenCost), hint: billing.tokenCost <= 0 ? "没有记录到正费用" : undefined },
                ...(hasDrawInRange ? [{ label: "图片生成费用", value: formatCostAmount(billing.imageCost) }] : []),
              ]}
            />

            {start !== end && selectedCurrency ? (
              <Card>
                <CardHeader className="p-3 sm:p-4">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={LineChart} />
                    每日费用
                  </CardTitle>
                  <CardDescription>没有费用记录的日期按 0 显示。</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
                  <ChartsNamedSeriesTrend series={billingTrend} emptyText="所选日期没有费用记录" showSummary={false} axisUnit="" maxSlots={billingTrend[0]?.points.length} dayOnly />
                </CardContent>
              </Card>
            ) : null}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatsSectionLabel>模型费用明细</StatsSectionLabel>
                <SegTabs ariaLabel="模型费用分组" value={costDimension} onValueChange={setCostDimension} tone="inset" size="toolbar"
                  options={[{ value: "provider", label: "按服务商" }, { value: "model", label: "按模型" }, { value: "task", label: "按任务" }]} />
              </div>
              <CostDetailTable title="模型费用" rows={billedTokenRows} kind="token"
                currency={selectedCurrency} showUnitCost={costDimension === "task"} />
            </div>

            {hasDrawInRange ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatsSectionLabel>图片生成费用明细</StatsSectionLabel>
                  <SegTabs ariaLabel="图片生成费用分组" value={imageCostDimension} onValueChange={setImageCostDimension} tone="inset" size="toolbar"
                    options={[{ value: "gateway", label: "按网关" }, { value: "provider", label: "按服务商" }, { value: "model", label: "按模型" }]} />
                </div>
                <CostDetailTable title="图片生成费用" rows={billedImageRows} kind="image" currency={selectedCurrency} />
              </div>
            ) : null}
          </TabsContent>
        ) : null}

        {activeTab === "rag" ? (
          <TabsContent value="rag" className="m-0 space-y-3">
            <ObservationMetricBand
              title="检索概况"
              description={`${rangeLabel} · 命中率只统计实际发起的检索，不包括跳过`}
              metrics={[
                { label: "知识库检索", value: formatCompactNumber(knowledgeQueries), hint: `命中 ${selectedRag.hitCount} · 未命中 ${selectedRag.missCount}` },
                { label: "记忆检索", value: formatCompactNumber(memoryQueries), hint: `命中 ${selectedMemoryRag.hitCount} · 未命中 ${selectedMemoryRag.missCount}` },
                { label: "跳过知识库检索", value: formatCompactNumber(selectedRag.skipCount), hint: "未执行检索的记录" },
              ]}
            />

            <StatsSectionLabel>检索结果</StatsSectionLabel>
            <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
              <Card>
                <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Library} />
                    知识库检索
                  </CardTitle>
                  <CardDescription>命中、未命中与跳过占比</CardDescription>
                </CardHeader>
                <CardContent className="p-3 sm:p-6">
                  <ShareDistribution
                    rows={knowledgeRagShareRows}
                    emptyText="暂无知识库检索"
                    prefer="donut"
                    centerTitle="命中率"
                    centerValue={knowledgeQueries > 0 ? `${selectedRag.hitRate.toFixed(1)}%` : "—"}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Library} />
                    记忆检索
                  </CardTitle>
                  <CardDescription>命中与未命中占比</CardDescription>
                </CardHeader>
                <CardContent className="p-3 sm:p-6">
                  <ShareDistribution
                    rows={memoryRagShareRows}
                    emptyText="暂无记忆检索"
                    prefer="donut"
                    centerTitle="命中率"
                    centerValue={memoryQueries > 0 ? `${selectedMemoryRag.hitRate.toFixed(1)}%` : "—"}
                  />
                </CardContent>
              </Card>
            </div>

            <StatsSectionLabel>命中明细</StatsSectionLabel>
            <div className="space-y-3">
              <Card>
                <CardHeader className="p-3 sm:p-4">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={Library} />
                    命中最多的文档
                  </CardTitle>
                  <CardDescription>按命中次数排序，最多显示 8 篇。</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
                  {selectedRagDocs.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="text-xs text-muted-foreground">
                          <tr>
                            <th className="py-1.5 pr-3 font-medium">文档</th>
                            <th className="py-1.5 font-medium">次数</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedRagDocs.slice(0, 8).map((row) => (
                            <tr
                              key={row.key}
                              className="border-t border-pallas-border/60"
                            >
                              <td
                                className="max-w-[14rem] truncate py-1.5 pr-3"
                                title={row.key}
                              >
                                {row.key}
                              </td>
                              <td className="py-1.5 tabular-nums">
                                {row.hitCount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      暂无文档命中
                    </p>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-3 sm:p-4">
                  <CardTitle className="flex items-center gap-1.5 text-base">
                    <PanelTitleIcon icon={LineChart} />
                    每日检索次数
                  </CardTitle>
                  <CardDescription>
                    不含跳过。没有检索记录的日期按 0 显示。
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
                  <ChartsNamedSeriesTrend
                    series={ragTrendSeries}
                    maxSlots={ragTrendSeries[0]?.points.length}
                    dayOnly
                    compact
                    emptyText={ragTrendEmptyText}
                    showSummary={false}
                    axisUnit="次"
                  />
                </CardContent>
              </Card>
            </div>
            <ObservationDetailGroup title="当前知识库" description="展示当前知识源及片段数量，不随日期筛选变化。">
            <div className="console-panel-grid grid-cols-1 lg:grid-cols-3">
              <Card>
                <CardContent className="space-y-1 p-3 sm:p-4">
                  <div className="text-xs text-muted-foreground">
                    知识源数量
                  </div>
                  <div className="text-xl font-semibold tabular-nums sm:text-2xl">
                    {knowledgeSourcesQ.isLoading
                      ? "…"
                      : knowledgeSourcesQ.isError ? "—"
                      : formatCompactNumber(knowledgeInventory.sourceCount)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    当前列出的知识源
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-1 p-3 sm:p-4">
                  <div className="text-xs text-muted-foreground">
                    知识片段总量
                  </div>
                  <div className="text-xl font-semibold tabular-nums sm:text-2xl">
                    {knowledgeSourcesQ.isLoading
                      ? "…"
                      : knowledgeSourcesQ.isError ? "—"
                      : formatCompactNumber(knowledgeInventory.chunkCount)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    当前已记录的片段数
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-3 sm:p-4 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    片段最多的知识源
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
                  {knowledgeInventory.topSources.length ? (
                    <ul className="space-y-1 text-sm">
                      {knowledgeInventory.topSources.slice(0, 4).map((row) => (
                        <li
                          key={row.id}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="min-w-0 truncate" title={row.title}>
                            {row.title}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {row.chunkCount}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">{knowledgeSourcesQ.isLoading ? "正在读取知识源…" : knowledgeSourcesQ.isError ? "无法读取知识源，请刷新后重试。" : "当前没有知识源。"}</p>
                  )}
                </CardContent>
              </Card>
            </div>
            </ObservationDetailGroup>
          </TabsContent>
        ) : null}

        {activeTab === "calls" ? (
          <TabsContent value="calls" className="m-0 space-y-3">
            <ObservationMetricBand
              title="所选日期的调用情况"
              description={`${rangeLabel} · AI 任务与工具执行分别统计`}
              metrics={[
                { label: "成功的 AI 任务", value: formatCompactNumber(aiOk), hint: aiOk + aiFail > 0 ? `成功率 ${(100 * aiOk / (aiOk + aiFail)).toFixed(1)}%` : "所选日期没有任务记录" },
                { label: "失败的 AI 任务", value: formatCompactNumber(aiFail) },
                { label: "工具执行次数", value: formatCompactNumber(toolCalls), hint: `成功 ${selectedTools.callOk} · 失败 ${selectedTools.callFail}` },
                { label: "发起工具调用的会话", value: formatCompactNumber(selectedTools.sessionCalled), hint: `具备工具能力的会话共 ${toolSessionTotal} 次` },
              ]}
            />

            <StatsSectionLabel>成功率趋势</StatsSectionLabel>
            <Card>
              <CardHeader className="p-3 sm:p-6">
                <CardTitle className="flex items-center gap-1.5 text-base">
                  <PanelTitleIcon icon={LineChart} />
                  每日 AI 任务成功率
                </CardTitle>
                <CardDescription>
                  {start === end
                    ? "此处只展示多日趋势"
                    : "只展示有任务记录的日期"}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
                <ChartsNamedSeriesTrend
                  series={callsSuccessTrendSeries}
                  emptyText={
                    start === end
                      ? "选择多天查看趋势"
                      : "至少需要两天有任务记录才能绘制趋势"
                  }
                  showSummary={false}
                  axisUnit="%"
                  maxSlots={callsSuccessTrendSeries[0]?.points.length}
                  dayOnly
                  fixedAxisMax={100}
                  keepZeroSeries
                />
              </CardContent>
            </Card>

            <ObservationDetailGroup title="工具诊断" description="工具执行成功率，以及会话是否发起工具调用">
              <ToolReliability rows={historyRows} start={start} end={end} />
              <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={Wrench} />
                      工具调用
                    </CardTitle>
                    <CardDescription>单次工具执行成功与失败</CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6">
                    <ShareDistribution
                      rows={toolShareRows}
                      emptyText="暂无工具调用"
                      prefer="donut"
                      centerTitle="成功率"
                      centerValue={
                        toolCallSuccessRate != null
                          ? `${toolCallSuccessRate.toFixed(1)}%`
                          : "—"
                      }
                    />
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={Wrench} />
                      工具会话
                    </CardTitle>
                    <CardDescription>
                      开启工具能力的对话里，是否实际发起了工具调用
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-6">
                    <ShareDistribution
                      rows={toolSessionShareRows}
                      emptyText="暂无工具会话"
                      prefer="donut"
                      centerTitle="有调用"
                      centerValue={formatCompactNumber(
                        selectedTools.sessionCalled,
                      )}
                    />
                  </CardContent>
                </Card>
              </div>
            </ObservationDetailGroup>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatsSectionLabel>模型请求明细</StatsSectionLabel>
              <SegTabs ariaLabel="模型请求分组" value={callDimension} onValueChange={setCallDimension} tone="inset" size="toolbar"
                options={[{ value: "provider", label: "按服务商" }, { value: "model", label: "按模型" }]} />
            </div>
            <CallBreakdownTable title={callDimension === "model" ? "模型请求" : "服务商请求"}
              nameHeader={callDimension === "model" ? "模型" : "服务商"}
              rows={callDimension === "model" ? rangeModelRows : rangeProviderRows}
              emptyText="所选日期没有请求明细"
              icon={callDimension === "model" ? Boxes : Cloud} />
            {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
            <ObservationDetailGroup title="回复触发情况" description="查看所选日期内触发回复和跳过的记录。">
              <div className="console-panel-grid grid-cols-2">
                <IconStatCard title="触发回复" value={formatCompactNumber(speakTriggered)} icon={MessageCircle}
                  subtitle={`提及 ${selectedSpeak.mention} · 主动接话 ${selectedSpeak.ambient} · 续聊 ${selectedSpeak.followup}`} />
                <IconStatCard title="跳过回复" value={formatCompactNumber(selectedSpeak.skip)} icon={MessageCircle}
                  subtitle="包括命令、旁观、噪声等情况" />
              </div>
            </ObservationDetailGroup>
            <ObservationDetailGroup title="今日实时记录" description="显示今天的 Bot、AI 和表情任务记录，不随日期筛选变化。">
            <div className="console-panel-grid grid-cols-2 lg:grid-cols-4">
              <IconStatCard
                title="统计服务"
                value={
                  summary.reachable == null
                    ? "…"
                    : summary.reachable
                      ? "正常"
                      : "不可用"
                }
                icon={summary.reachable ? Wifi : WifiOff}
                subtitle={
                  summary.reachable == null
                    ? "正在读取…"
                    : summary.reachable
                      ? "可读取用量与任务数据"
                      : "暂时无法读取实时统计"
                }
                valueClassName={
                  summary.reachable == null
                    ? undefined
                    : summary.reachable
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                }
              />
              <IconStatCard
                title="Bot 提交与回调"
                value={loading ? "…" : formatCompactNumber(summary.botOk)}
                icon={Send}
                subtitle="成功提交与成功回调事件相加，不是任务完成数"
              />
              <IconStatCard
                title="AI 成功记录"
                value={loading ? "…" : formatCompactNumber(summary.aiOk)}
                icon={CheckCircle2}
                subtitle={
                  summary.aiOk + summary.aiFail > 0
                    ? `成功率 ${((summary.aiOk / (summary.aiOk + summary.aiFail)) * 100).toFixed(1)}%`
                    : "暂无数据"
                }
              />
              <IconStatCard
                title="AI 失败记录"
                value={loading ? "…" : formatCompactNumber(summary.aiFail)}
                icon={XCircle}
                subtitle={
                  summary.aiOk + summary.aiFail > 0
                    ? `占比 ${((summary.aiFail / (summary.aiOk + summary.aiFail)) * 100).toFixed(1)}%`
                    : "暂无数据"
                }
                valueClassName={
                  summary.aiFail > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : undefined
                }
              />
            </div>

            {stickerLabel ? (
              <>
                <StatsSectionLabel>表情标签</StatsSectionLabel>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-base font-semibold">
                      <PanelTitleIcon icon={ImageIcon} />
                      表情语义标签
                    </div>
                    <p className="text-sm text-muted-foreground">
                      对候选表情图建立语义标签的当日状态；缓存命中不消耗模型调用。
                    </p>
                  </div>
                  <div className="console-panel-grid grid-cols-2 lg:grid-cols-4">
                    <IconStatCard
                      title="入队"
                      value={formatCompactNumber(stickerLabel.submitted ?? 0)}
                      icon={ImageIcon}
                      subtitle={`待处理 ${stickerLabel.pending ?? 0}`}
                    />
                    <IconStatCard
                      title="已标注"
                      value={formatCompactNumber(stickerLabel.labeled ?? 0)}
                      icon={CheckCircle2}
                      subtitle={`成功建立语义标签`}
                    />
                    <IconStatCard
                      title="失败"
                      value={formatCompactNumber((stickerLabel.failed ?? 0) + (stickerLabel.timeout ?? 0) + (stickerLabel.parse_error ?? 0))}
                      icon={XCircle}
                      subtitle={`超时 ${stickerLabel.timeout ?? 0} · 解析失败 ${stickerLabel.parse_error ?? 0}`}
                      valueClassName={
                        (stickerLabel.failed ?? 0) + (stickerLabel.timeout ?? 0) + (stickerLabel.parse_error ?? 0) > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : undefined
                      }
                    />
                    <IconStatCard
                      title="跳过"
                      value={formatCompactNumber((stickerLabel.no_vision ?? 0) + (stickerLabel.circuit_open ?? 0))}
                      icon={CircleOff}
                      subtitle={`无视觉模型 ${stickerLabel.no_vision ?? 0} · 熔断 ${stickerLabel.circuit_open ?? 0}`}
                    />
                  </div>
                  {stickerLabel.recent_errors?.length ? (
                    <Card>
                      <CardHeader className="p-3 pb-0 sm:p-4 sm:pb-0">
                        <CardTitle className="text-sm">最近错误</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3 sm:p-4">
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[30rem] table-fixed text-sm">
                            <colgroup>
                              <col className="w-[28%]" />
                              <col className="w-[15%]" />
                              <col className="w-[57%]" />
                            </colgroup>
                            <thead className="text-xs text-muted-foreground">
                              <tr>
                                <th className="pb-2 pr-2 text-left font-medium">任务</th>
                                <th className="pb-2 pr-2 text-left font-medium">状态</th>
                                <th className="pb-2 text-left font-medium">错误</th>
                              </tr>
                            </thead>
                            <tbody>
                              {stickerLabel.recent_errors.map((row) => (
                                <tr key={row.job_id} className="border-t border-pallas-border/60">
                                  <td className="truncate py-2 pr-2 font-mono text-xs" title={row.job_id}>
                                    {row.job_id}
                                  </td>
                                  <td className="truncate py-2 pr-2 text-xs">{row.state}</td>
                                  <td className="truncate py-2 text-xs" title={row.error}>
                                    {row.error}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              </>
            ) : null}

            {stickerVisionData && (
              <>
                <StatsSectionLabel>表情视觉</StatsSectionLabel>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-base font-semibold">
                      <PanelTitleIcon icon={ImageIcon} />
                      VLM 选图
                    </div>
                    <p className="text-sm text-muted-foreground">
                      durable work 任务的当日实时状态；Token
                      与费用按当前日期区间汇总。
                    </p>
                  </div>
                  <div className="console-panel-grid grid-cols-2 lg:grid-cols-4">
                    <IconStatCard
                      title="调用 / 命中"
                      value={`${stickerVisionData.requests} / ${stickerVisionData.selected}`}
                      icon={ImageIcon}
                      subtitle={`候选 ${stickerVisionData.candidate_total ?? 0} · 未匹配 ${stickerVisionData.no_match ?? 0}`}
                    />
                    <IconStatCard
                      title="发送"
                      value={formatCompactNumber(stickerVisionData.sent ?? 0)}
                      icon={Send}
                      subtitle={`投递失败 ${stickerVisionData.delivery_failed ?? 0}`}
                    />
                    <IconStatCard
                      title="平均耗时"
                      value={formatCallLatency(
                        stickerVisionData.avg_duration_ms ?? null,
                      )}
                      icon={LineChart}
                      subtitle={`模型失败 ${stickerVisionData.failed} · 跳过 ${stickerVisionData.skipped ?? 0}`}
                      valueClassName={
                        stickerVisionData.failed > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : undefined
                      }
                    />
                    <IconStatCard
                      title="Token / 费用"
                      value={formatCompactNumber(
                        stickerVisionTokens?.total_tokens ?? 0,
                      )}
                      icon={Coins}
                      subtitle={
                        stickerVisionTokens?.cost_total
                          ? `${Number(stickerVisionTokens.cost_total).toFixed(4)} ${stickerVisionCurrency || "（币种未标注）"}`.trim()
                          : "今日没有表情选图费用记录"
                      }
                    />
                  </div>
                  {stickerVisionData.recent.length || stickerVisionData.recent_error ? (
                    <Card>
                      <CardHeader className="p-3 pb-0 sm:p-4 sm:pb-0">
                        <CardTitle className="text-sm">最近任务</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3 sm:p-4">
                        {stickerVisionData.recent_error ? (
                          <ConsoleHint className="mb-3 border-rose-300/70 bg-rose-50/70 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">
                            最近错误：{stickerVisionData.recent_error}
                          </ConsoleHint>
                        ) : null}
                        {stickerVisionData.recent.length ? (
                          <div className="overflow-x-auto">
                            <table className="w-full min-w-[34rem] table-fixed text-sm">
                              <colgroup>
                                <col className="w-[18%]" />
                                <col className="w-[15%]" />
                                <col className="w-[25%]" />
                                <col className="w-[12%]" />
                                <col className="w-[12%]" />
                                <col className="w-[18%]" />
                              </colgroup>
                              <thead className="text-xs text-muted-foreground">
                                <tr>
                                  <th className="pb-2 pr-2 text-left font-medium">
                                    任务
                                  </th>
                                  <th className="pb-2 pr-2 text-left font-medium">
                                    结果
                                  </th>
                                  <th className="pb-2 pr-2 text-left font-medium">
                                    模型
                                  </th>
                                  <th className="pb-2 pr-2 text-right font-medium">
                                    候选
                                  </th>
                                  <th className="pb-2 pr-2 text-right font-medium">
                                    耗时
                                  </th>
                                  <th className="pb-2 text-left font-medium">
                                    发送 / 错误
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {stickerVisionData.recent.map((row) => (
                                  <tr
                                    key={row.job_id}
                                    className="border-t border-pallas-border/60"
                                  >
                                    <td
                                      className="truncate py-2 pr-2 font-mono text-xs"
                                      title={row.job_id}
                                    >
                                      {row.job_id}
                                    </td>
                                    <td className="truncate py-2 pr-2 text-xs">
                                      {row.state}
                                    </td>
                                    <td
                                      className="truncate py-2 pr-2 font-mono text-xs"
                                      title={`${row.provider} / ${row.model}`}
                                    >
                                      {[row.provider, row.model]
                                        .filter(Boolean)
                                        .join(" / ") || "—"}
                                    </td>
                                    <td className="py-2 pr-2 text-right tabular-nums">
                                      {row.candidate_count}
                                    </td>
                                    <td className="py-2 pr-2 text-right tabular-nums">
                                      {formatCallLatency(
                                        row.duration_ms ?? null,
                                      )}
                                    </td>
                                    <td
                                      className="truncate py-2 text-xs"
                                      title={row.error ?? row.delivery_state}
                                    >
                                      {row.error || row.delivery_state}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              </>
            )}

            </ObservationDetailGroup>
          </TabsContent>
        ) : null}
      </StateBlock>
  );

  return view === "overview" ? content : (
    <SegTabs
      value={usageTab}
      onValueChange={onTabChange}
      options={TAB_OPTIONS}
      ariaLabel="AI 统计分类"
      tone="accent"
      className="min-w-0 space-y-3"
      listClassName="ai-observation-statistics-tabs"
    >
      {content}
    </SegTabs>
  );
}
