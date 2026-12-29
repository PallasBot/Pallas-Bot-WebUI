import { Link } from "react-router-dom";
import { Activity, Boxes, ChartColumn, CheckCircle2, Cloud, Gauge, Filter, LineChart, MessageCircle } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import AiRuntimeTrend, { formatRuntimeLatency } from "@/components/ai/AiRuntimeTrend";
import ToolReliability from "@/components/ai/ToolReliability";
import ShareDistribution from "@/components/ai/ShareDistribution";
import UsageShareBar from "@/components/ai/UsageShareBar";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import ObservationDetailGroup from "@/components/ai/ObservationDetailGroup";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactNumber } from "@/utils/aiTaskStats";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import { RangeMetricCard, formatCostAmount } from "./AiStatisticsDetailCards";
import type { AiStatisticsModel } from "./useAiStatisticsModel";

export default function AiOverviewContent({ start, end, usageLink, historyRows, selectedRange, selectedMemoryRag, selectedGates, taskRequestGroups, runtime, runtimeRequests, avgRuntime, runtimeGranularity, providerTokenShare, rangeCacheHitRate, aiOk, aiFail, aiSuccessRate, tokenTrendSeries, tokenTrendIsHourly, gateShareRows, speakShareRows, speakTriggered, toolCalls, aiOutcomeShareRows, cacheShareRows, range7, range30, loading, rangeLabel, costGroups, formattedCosts, classifiedRequests, hasRangeRecords }: Pick<AiStatisticsModel, "start" | "end" | "usageLink" | "historyRows" | "selectedRange" | "selectedMemoryRag" | "selectedGates" | "taskRequestGroups" | "runtime" | "runtimeRequests" | "avgRuntime" | "runtimeGranularity" | "providerTokenShare" | "rangeCacheHitRate" | "aiOk" | "aiFail" | "aiSuccessRate" | "tokenTrendSeries" | "tokenTrendIsHourly" | "gateShareRows" | "speakShareRows" | "speakTriggered" | "toolCalls" | "aiOutcomeShareRows" | "cacheShareRows" | "range7" | "range30" | "loading" | "rangeLabel" | "costGroups" | "formattedCosts" | "classifiedRequests" | "hasRangeRecords">) {
  return (
          <div className="space-y-3">
            <ObservationMetricBand
              title="区间速览"
              description={rangeLabel}
              metrics={[
                { label: "已分类模型请求", value: hasRangeRecords ? formatCompactNumber(classifiedRequests) : "—", hint: "按请求账本；不是已完成任务数" },
                { label: AI_TOKEN_METRIC_LABELS.total, value: hasRangeRecords ? formatCompactNumber(selectedRange.totalTokens) : "—", hint: "输入与输出合计" },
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
                  <CardTitle withIcon>
                    <PanelTitleIcon icon={LineChart} />
                    {tokenTrendIsHourly
                      ? `小时趋势（${AI_TOKEN_METRIC_LABELS.ioPair}）`
                      : `日趋势（${AI_TOKEN_METRIC_LABELS.ioPair}）`}
                  </CardTitle>
                  <CardDescription>
                    {tokenTrendIsHourly
                      ? "单日按小时展示；扩大日期可看日趋势"
                      : "按日展示，缺日补 0"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
                  <ChartsNamedSeriesTrend
                    series={tokenTrendSeries}
                    emptyText={
                      tokenTrendIsHourly
                        ? "暂无小时数据，扩大日期可看日趋势"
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
                  <CardTitle withIcon>
                    <PanelTitleIcon icon={Boxes} />
                    模型请求按任务
                  </CardTitle>
                  <CardDescription>
                    按请求用途分组，不按触发方式归类
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 p-3 pt-0 sm:p-6 sm:pt-0">
                  <UsageShareBar
                    rows={taskRequestGroups}
                    groupLabel="任务组"
                    totalLabel="按任务记录的模型请求"
                    labelFor={(key) => key}
                    formatValue={(count) => `${formatCompactNumber(count)} 次`}
                    emptyText="暂无按任务统计数据"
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
                    <CardTitle withIcon>
                      <PanelTitleIcon icon={ChartColumn} />
                      模型请求结果
                    </CardTitle>
                    {runtimeRequests > 0 && <span className="text-sm font-semibold tabular-nums">
                      失败率 {((runtime.total.failed / runtimeRequests) * 100).toFixed(1)}%
                    </span>}
                  </div>
                  <CardDescription>
                    {runtimeGranularity} · {runtimeRequests > 0
                      ? `已采样 ${formatCompactNumber(runtimeRequests)} 次，失败 ${formatCompactNumber(runtime.total.failed)} 次`
                      : "与 Token 账本分开统计"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <SectionErrorBoundary key={rangeLabel}>
                    <AiRuntimeTrend buckets={runtime.buckets} metric="results" />
                  </SectionErrorBoundary>
                </CardContent>
              </Card>
              <Card className="lg:row-span-2 lg:grid lg:grid-rows-subgrid">
                <CardHeader className="p-3 sm:p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <CardTitle withIcon>
                      <PanelTitleIcon icon={Gauge} />
                      平均请求耗时
                    </CardTitle>
                    {avgRuntime != null && <span className="text-sm font-semibold tabular-nums">{formatRuntimeLatency(avgRuntime)}</span>}
                  </div>
                  <CardDescription>
                    {runtimeGranularity} · 含失败与重试，非首字延迟
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <SectionErrorBoundary key={rangeLabel}>
                    <AiRuntimeTrend buckets={runtime.buckets} metric="latency" />
                  </SectionErrorBoundary>
                </CardContent>
              </Card>
            </div>

            <StatsSectionLabel>缓存与服务商</StatsSectionLabel>
            <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
              <Card>
                <CardHeader className="p-3 sm:p-5">
                  <CardTitle withIcon>
                    <PanelTitleIcon icon={Activity} />
                    输入缓存
                  </CardTitle>
                  <CardDescription>缓存读取占输入 Token 的比例，非请求命中率</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <ShareDistribution
                    rows={cacheShareRows}
                    emptyText="暂无输入 Token 记录"
                    prefer="donut"
                    centerTitle="缓存读取占比"
                    centerValue={`${rangeCacheHitRate.toFixed(1)}%`}
                  />
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="p-3 sm:p-5">
                  <CardTitle withIcon>
                    <PanelTitleIcon icon={Cloud} />
                    服务商用量
                  </CardTitle>
                  <CardDescription>按服务商拆分 Token 用量</CardDescription>
                </CardHeader>
                <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
                  <UsageShareBar rows={providerTokenShare} groupLabel="服务商" totalLabel="已归属 Token"
                    labelFor={(key) => key} formatValue={formatCompactNumber}
                    emptyText="暂无服务商 Token 记录" />
                </CardContent>
              </Card>
            </div>
            <ObservationDetailGroup title="对话诊断" description={`AI 结果、门控、发言感知与记忆 · 门控放行 ${formatCompactNumber(selectedGates.proceed)}`}>
              <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle withIcon>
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
                    <CardTitle withIcon>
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
                    <CardTitle withIcon>
                      <PanelTitleIcon icon={MessageCircle} />
                      发言感知
                    </CardTitle>
                    <CardDescription>
                      非 @ 消息的触发方式占比，主动接话抽中后仍可保持沉默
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
                  <CardHeader className="p-3 pb-1 sm:p-4 sm:pb-1">
                    <CardTitle density="compact">记忆命中</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 p-3 pt-0 sm:p-4 sm:pt-0">
                    <div className="text-xl font-semibold tabular-nums sm:text-2xl">
                      {loading
                        ? "…"
                        : formatCompactNumber(selectedMemoryRag.hitCount)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      命中率 {selectedMemoryRag.hitRate.toFixed(1)}%
                    </div>
                  </CardContent>
                </Card>
              </div>
            </ObservationDetailGroup>
            <ObservationDetailGroup title="固定周期对照" description="近 7/30 天 Token，不受筛选影响">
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
  );
}
