import { Library, LineChart } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ShareDistribution from "@/components/ai/ShareDistribution";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import ObservationDetailGroup from "@/components/ai/ObservationDetailGroup";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import { TabsContent } from "@/components/ui/tabs";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCompactNumber } from "@/utils/aiTaskStats";
import type { AiStatisticsModel } from "./useAiStatisticsModel";

export default function AiRetrievalContent({ knowledgeSourcesQ, knowledgeInventory, selectedRag, selectedMemoryRag, selectedRagDocs, ragTrendSeries, ragTrendEmptyText, knowledgeRagShareRows, memoryRagShareRows, rangeLabel, knowledgeQueries, memoryQueries }: Pick<AiStatisticsModel, "knowledgeSourcesQ" | "knowledgeInventory" | "selectedRag" | "selectedMemoryRag" | "selectedRagDocs" | "ragTrendSeries" | "ragTrendEmptyText" | "knowledgeRagShareRows" | "memoryRagShareRows" | "rangeLabel" | "knowledgeQueries" | "memoryQueries">) {
  return (
          <TabsContent value="rag" className="m-0 space-y-3">
            <ObservationMetricBand
              title="检索概况"
              description={`${rangeLabel} · 仅统计实际发起的检索`}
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
                  <CardDescription>按命中次数排序，最多 8 篇</CardDescription>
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
                    不含跳过，无记录按 0 显示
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
            <ObservationDetailGroup title="当前知识库" description="当前知识源及片段数，不受筛选影响">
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
                    <p className="text-sm text-muted-foreground">{knowledgeSourcesQ.isLoading ? "正在读取知识源…" : knowledgeSourcesQ.isError ? "无法读取知识源，请刷新后重试" : "当前没有知识源"}</p>
                  )}
                </CardContent>
              </Card>
            </div>
            </ObservationDetailGroup>
          </TabsContent>
  );
}
