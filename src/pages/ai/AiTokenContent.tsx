import { CheckCircle2, Cloud, Coins, ImageIcon, LineChart, XCircle } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ShareDistribution from "@/components/ai/ShareDistribution";
import AiUsageDistribution from "@/components/ai/AiUsageDistribution";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import IconStatCard from "@/components/IconStatCard";
import ObservationDetailGroup from "@/components/ai/ObservationDetailGroup";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactNumber } from "@/utils/aiTaskStats";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import { formatCostAmount, DrawBreakdownTable } from "./AiStatisticsDetailCards";
import type { AiStatisticsModel } from "./useAiStatisticsModel";

export default function AiTokenContent({ start, end, usageMetric, setUsageMetric, tokenDimension, setTokenDimension, taskStatsQ, summary, historyRows, selectedRange, selectedImages, rangeTokenProviderRows, rangeTokenModelRows, rangeTokenTaskRows, rangeCacheHitRate, tokenHourIoSeries, providerStackSeries, cacheShareRows, rangeImageGatewayRows, rangeImageProviderRows, rangeImageModelRows, loading, rangeLabel, hasDrawInRange, imageCostGroups }: Pick<AiStatisticsModel, "start" | "end" | "usageMetric" | "setUsageMetric" | "tokenDimension" | "setTokenDimension" | "taskStatsQ" | "summary" | "historyRows" | "selectedRange" | "selectedImages" | "rangeTokenProviderRows" | "rangeTokenModelRows" | "rangeTokenTaskRows" | "rangeCacheHitRate" | "tokenHourIoSeries" | "providerStackSeries" | "cacheShareRows" | "rangeImageGatewayRows" | "rangeImageProviderRows" | "rangeImageModelRows" | "loading" | "rangeLabel" | "hasDrawInRange" | "imageCostGroups">) {
  return (
          <section aria-label="用量统计" className="m-0 space-y-3">
            <ObservationMetricBand
              title="Token 用量"
              description={rangeLabel}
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
                    各服务商每日 Token 用量，无记录按 0 显示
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
                    emptyText="暂无服务商数据"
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

            {summary.tokenHourRows.length ? (
              <>
                <StatsSectionLabel>今日实时</StatsSectionLabel>
                <Card>
                  <CardHeader className="p-3 sm:p-6">
                    <CardTitle className="flex items-center gap-1.5 text-base">
                      <PanelTitleIcon icon={LineChart} />
                      小时趋势
                    </CardTitle>
                    <CardDescription>
                      {AI_TOKEN_METRIC_LABELS.ioPair}，不随所选区间切换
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
              </>
            ) : null}
          </section>
  );
}
