import { LineChart } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ChartsNamedSeriesTrend from "@/components/ChartsNamedSeriesTrend";
import CostCurrencySelect from "@/components/ai/CostCurrencySelect";
import SegTabs from "@/components/SegTabs";
import ObservationMetricBand from "@/components/ai/ObservationMetricBand";
import { TabsContent } from "@/components/ui/tabs";
import StatsSectionLabel from "@/components/StatsSectionLabel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCostAmount, CostDetailTable } from "./AiStatisticsDetailCards";
import type { AiStatisticsModel } from "./useAiStatisticsModel";

export default function AiCostContent({ start, end, setRequestedCurrency, costDimension, setCostDimension, imageCostDimension, setImageCostDimension, rangeLabel, costGroups, selectedCurrency, billing, billingTrend, billedTokenRows, billedImageRows, hasDrawInRange }: Pick<AiStatisticsModel, "start" | "end" | "setRequestedCurrency" | "costDimension" | "setCostDimension" | "imageCostDimension" | "setImageCostDimension" | "rangeLabel" | "costGroups" | "selectedCurrency" | "billing" | "billingTrend" | "billedTokenRows" | "billedImageRows" | "hasDrawInRange">) {
  return (
          <TabsContent value="cost" className="m-0 space-y-3">
            {costGroups.length > 1 ? (
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
                  <p className="text-xs text-muted-foreground">当前区间含多个币种，不直接相加</p>
                  <CostCurrencySelect value={selectedCurrency} onValueChange={setRequestedCurrency}
                    availableCurrencies={costGroups.map(({ key }) => key)} className="w-auto max-w-full min-w-[6rem]" />
                </CardContent>
              </Card>
            ) : null}
            <ObservationMetricBand
              title="费用汇总"
              description={`${rangeLabel}${selectedCurrency ? ` · ${selectedCurrency}` : ""} · 实际费用以服务商账单为准`}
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
                  <CardDescription>没有费用记录的日期按 0 显示</CardDescription>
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
  );
}
