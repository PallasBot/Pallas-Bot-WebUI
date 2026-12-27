import { useCallback, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity, ChartColumn, ChevronDown, Coins, Download, Search } from "lucide-react";
import { averageRuntimeLatency, buildRuntimeOverview, runtimeCount } from "@/utils/aiOverviewRuntime";
import { fetchConversationKernelKnowledgeSources, fetchLlmTaskStats } from "@/api/fullConsole";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import { aggregateOverviewCosts, aggregateUsageRequests, groupBilledTokensByTaskPurpose, groupUsageByTaskPurpose, historyForBillingCurrency } from "@/utils/aiUsageDistribution";
import { type UsageDimension, type UsageMetric } from "@/components/ai/AiUsageDistribution";
import DateModeFilter from "@/components/DateModeFilter";
import SplitSelectionButton from "@/components/SplitSelectionButton";
import { writeShellMainScrollTop } from "@/utils/preserveShellScroll";
import { addDaysIso, aggregateHistoryAiOutcomes, aggregateHistoryDimensionRows, aggregateHistoryGates, aggregateHistoryImages, aggregateHistoryImageRows, aggregateHistoryRag, aggregateHistorySpeak, aggregateHistoryTokenRows, aggregateHistoryTokens, aggregateHistoryTools, buildPersistenceHint, buildRangeCostSummary, dailyAiSuccessTrend, dailyCostTrend, dailyFieldToTrendPoints, dailyProviderTokenSeries, dailyRagTrend, dailyTokenIoTrend, dailyTokenTrend, hourTokenRows, hourlyTokenIoTrendSeries, padDailyTrendPoints, ragDocumentRows, speakTriggerTotal, summarizeKnowledgeInventory, summarizeTaskStats, todayIso, toolCallTotal } from "@/utils/aiTaskStats";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { fetchLlmUsageLedgerCsv } from "@/api/consoleApi";
import { countShareRows } from "@/utils/shareDistribution";
import { pushConsoleToast } from "@/utils/consoleToast";
import { aiBillingExportFilename, aiBillingHasData, buildAiBillingCsv, downloadBlobFile, downloadCsvFile, type AiBillingExportData } from "@/utils/aiStatsExport";
import type { LlmStickerVisionStats } from "@/api/pallasTypes";
import type { NamedSeriesInput } from "@/utils/namedSeriesTrend";
import { cacheHitRateFromBucket, formatCostAmount } from "./AiStatisticsDetailCards";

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

export const TAB_OPTIONS = [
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

export default function useAiStatisticsModel({ view }: { view: "overview" | "usage" }) {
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
    enabled: activeTab === "rag",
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
  const stickerVisionCurrency = stickerVisionTokens?.cost_currency ?? taskStatsQ.data?.ai?.tokens?.cost_currency;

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
        { key: "主动接话", count: selectedSpeak.ambient },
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

  const onRefresh = useCallback(async () => {
    await Promise.all([
      taskStatsQ.refetch(),
      ...(activeTab === "rag" ? [knowledgeSourcesQ.refetch()] : []),
    ]);
  }, [taskStatsQ.refetch, knowledgeSourcesQ.refetch, activeTab]);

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

  const returnToTop = useCallback(() => writeShellMainScrollTop(0), []);
  const usagePicker = useMemo(() => view === "usage" ? (
    <SplitSelectionButton
      label="统计分类" value={usageTab} options={TAB_OPTIONS}
      onPrimary={returnToTop}
      onValueChange={value => { onTabChange(value); returnToTop(); }}
    />
  ) : null, [view, usageTab, onTabChange, returnToTop]);

  // 插槽引用稳定，避免因工具条重新注册产生反复渲染。
  useRegisterAiObservationChrome({
    middle: dateFilter,
    side: usagePicker,
    trailing: exportButton,
    onRefresh,
  });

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
  const hasRangeRecords = Boolean(historyRows?.some(row => row.date >= start && row.date <= end));

  return { loading, taskStatsQ, hasRangeRecords, activeTab, usageTab, onTabChange, start, end, usageLink, historyRows, selectedRange, selectedMemoryRag, selectedGates, taskRequestGroups, runtime, runtimeRequests, avgRuntime, runtimeGranularity, providerTokenShare, rangeCacheHitRate, aiOk, aiFail, aiSuccessRate, tokenTrendSeries, tokenTrendIsHourly, gateShareRows, speakShareRows, speakTriggered, toolCalls, aiOutcomeShareRows, cacheShareRows, range7, range30, hint, rangeLabel, costGroups, formattedCosts, classifiedRequests, usageMetric, setUsageMetric, tokenDimension, setTokenDimension, summary, selectedImages, rangeTokenProviderRows, rangeTokenModelRows, rangeTokenTaskRows, tokenHourIoSeries, providerStackSeries, rangeImageGatewayRows, rangeImageProviderRows, rangeImageModelRows, hasDrawInRange, imageCostGroups, setRequestedCurrency, costDimension, setCostDimension, imageCostDimension, setImageCostDimension, selectedCurrency, billing, billingTrend, billedTokenRows, billedImageRows, knowledgeSourcesQ, knowledgeInventory, selectedRag, selectedRagDocs, ragTrendSeries, ragTrendEmptyText, knowledgeRagShareRows, memoryRagShareRows, knowledgeQueries, memoryQueries, callDimension, setCallDimension, selectedSpeak, selectedTools, stickerLabel, stickerVisionData, stickerVisionTokens, stickerVisionCurrency, callsSuccessTrendSeries, toolShareRows, toolSessionShareRows, toolCallSuccessRate, toolSessionTotal, rangeProviderRows, rangeModelRows };
}

export type AiStatisticsModel = ReturnType<typeof useAiStatisticsModel>;
