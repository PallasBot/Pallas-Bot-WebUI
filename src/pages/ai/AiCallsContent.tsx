import { Boxes, CheckCircle2, CircleOff, Cloud, Coins, ImageIcon, LineChart, MessageCircle, Send, Wifi, WifiOff, Wrench, XCircle } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ConsoleHint from "@/components/ConsoleHint";
import ToolReliability from "@/components/ai/ToolReliability";
import ShareDistribution from "@/components/ai/ShareDistribution";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import IconStatCard from "@/components/IconStatCard";
import SegTabs from "@/components/SegTabs";
import ObservationDetailGroup from "@/components/ai/ObservationDetailGroup";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactNumber } from "@/utils/aiTaskStats";
import { formatCallLatency, CallBreakdownTable } from "./AiStatisticsDetailCards";
import type { AiStatisticsModel } from "./useAiStatisticsModel";

export default function AiCallsContent({ start, end, callDimension, setCallDimension, summary, historyRows, selectedSpeak, selectedTools, stickerLabel, stickerVisionData, stickerVisionTokens, stickerVisionCurrency, aiOk, aiFail, callsSuccessTrendSeries, toolShareRows, toolSessionShareRows, speakTriggered, toolCalls, toolCallSuccessRate, toolSessionTotal, rangeProviderRows, rangeModelRows, hint, loading, rangeLabel }: Pick<AiStatisticsModel, "start" | "end" | "callDimension" | "setCallDimension" | "summary" | "historyRows" | "selectedSpeak" | "selectedTools" | "stickerLabel" | "stickerVisionData" | "stickerVisionTokens" | "stickerVisionCurrency" | "aiOk" | "aiFail" | "callsSuccessTrendSeries" | "toolShareRows" | "toolSessionShareRows" | "speakTriggered" | "toolCalls" | "toolCallSuccessRate" | "toolSessionTotal" | "rangeProviderRows" | "rangeModelRows" | "hint" | "loading" | "rangeLabel">) {
  const stickerVisionCosts = stickerVisionTokens?.by_currency
    ? Object.entries(stickerVisionTokens.by_currency).filter(([, row]) => Number(row.cost_total) > 0)
    : Number(stickerVisionTokens?.cost_total) > 0 ? [[stickerVisionCurrency || "", stickerVisionTokens!]] as const : [];
  const stickerVisionCostText = stickerVisionCosts.map(([code, row]) =>
    `${Number(row.cost_total).toFixed(4)} ${code || "（币种未标注）"}`,
  ).join(" · ");
  return (
          <section aria-label="调用统计" className="m-0 space-y-3">
            <ObservationMetricBand
              title="所选日期的调用情况"
              description={`${rangeLabel} · AI 任务与工具分别统计`}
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
                <CardTitle withIcon>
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

            <ObservationDetailGroup title="工具诊断" description="工具成功率与会话调用情况">
              <ToolReliability rows={historyRows} start={start} end={end} />
              <div className="console-panel-grid grid-cols-1 lg:grid-cols-2">
                <Card>
                  <CardHeader className="space-y-1.5 border-b border-pallas-border/60 p-3 sm:p-6">
                    <CardTitle withIcon>
                      <PanelTitleIcon icon={Wrench} />
                      工具调用
                    </CardTitle>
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
                    <CardTitle withIcon>
                      <PanelTitleIcon icon={Wrench} />
                      工具会话
                    </CardTitle>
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
            <ObservationDetailGroup title="回复触发情况" description="所选日期的回复与跳过记录">
              <div className="console-panel-grid grid-cols-2">
                <IconStatCard title="触发回复" value={formatCompactNumber(speakTriggered)} icon={MessageCircle}
                  subtitle={`提及 ${selectedSpeak.mention} · 主动接话 ${selectedSpeak.ambient} · 续聊 ${selectedSpeak.followup}`} />
                <IconStatCard title="跳过回复" value={formatCompactNumber(selectedSpeak.skip)} icon={MessageCircle}
                  subtitle="含命令、旁观与噪声" />
              </div>
            </ObservationDetailGroup>
            <ObservationDetailGroup title="今日实时记录" description="今日 Bot、AI 与表情任务记录">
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
                subtitle="提交与回调之和，非任务完成数"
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
                      对候选表情图建立语义标签的当日状态；缓存命中不消耗模型调用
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
                        <CardTitle density="compact">最近错误</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3 sm:p-4">
                        <div className="hidden overflow-x-auto min-[561px]:block">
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
                        <ul className="divide-y divide-pallas-border/60 min-[561px]:hidden">
                          {stickerLabel.recent_errors.map((row) => (
                            <li key={row.job_id} className="grid gap-1 py-2 text-xs">
                              <div className="flex min-w-0 items-center justify-between gap-2">
                                <span className="min-w-0 truncate font-mono" title={row.job_id}>{row.job_id}</span>
                                <span className="shrink-0 text-muted-foreground">{row.state}</span>
                              </div>
                              <span className="break-words text-muted-foreground">{row.error}</span>
                            </li>
                          ))}
                        </ul>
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
                      今日表情选取
                    </div>
                    <p className="text-sm text-muted-foreground">
                      选取和发送统计今日最近 500 个任务；Token
                      与费用按当前日期区间汇总
                    </p>
                  </div>
                  <div className="console-panel-grid grid-cols-2 lg:grid-cols-4">
                    <IconStatCard
                      title="视觉模型调用 / 成功选中"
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
                      subtitle={stickerVisionCostText || "今日没有表情选图费用记录"}
                    />
                  </div>
                  {stickerVisionData.recent.length || stickerVisionData.recent_error ? (
                    <Card>
                      <CardHeader className="p-3 pb-0 sm:p-4 sm:pb-0">
                        <CardTitle density="compact">最近任务</CardTitle>
                      </CardHeader>
                      <CardContent className="p-3 sm:p-4">
                        {stickerVisionData.recent_error ? (
                          <ConsoleHint className="mb-3 border-rose-300/70 bg-rose-50/70 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-300">
                            最近错误：{stickerVisionData.recent_error}
                          </ConsoleHint>
                        ) : null}
                        {stickerVisionData.recent.length ? (
                          <>
                          <div className="hidden overflow-x-auto min-[561px]:block">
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
                          <ul className="divide-y divide-pallas-border/60 min-[561px]:hidden">
                            {stickerVisionData.recent.map((row) => (
                              <li key={row.job_id} className="grid gap-1.5 py-2 text-xs">
                                <div className="flex min-w-0 items-center justify-between gap-2">
                                  <span className="min-w-0 truncate font-mono" title={row.job_id}>{row.job_id}</span>
                                  <span className="shrink-0">{row.state}</span>
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                                  <span>{[row.provider, row.model].filter(Boolean).join(" / ") || "—"}</span>
                                  <span>候选 {row.candidate_count}</span>
                                  <span>{formatCallLatency(row.duration_ms ?? null)}</span>
                                </div>
                                <span className="break-words text-muted-foreground">{row.error || row.delivery_state}</span>
                              </li>
                            ))}
                          </ul>
                          </>
                        ) : null}
                      </CardContent>
                    </Card>
                  ) : null}
                </div>
              </>
            )}

            </ObservationDetailGroup>
          </section>
  );
}
