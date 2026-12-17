import { useMemo, useState } from "react";
import AiGroupUsage from "@/components/ai/AiGroupUsage";
import SegTabs from "@/components/SegTabs";
import ShareDistribution from "@/components/ai/ShareDistribution";
import UsageShareBar from "@/components/ai/UsageShareBar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TabsContent } from "@/components/ui/tabs";
import type { LlmTaskStatsHistoryRow } from "@/api/pallasTypes";
import { labelLlmTask } from "@/utils/aiHistoryLabels";
import { formatCompactNumber, type TokenBreakdownDimension, type TokenRow } from "@/utils/aiTaskStats";
import { aggregateUsageCost, aggregateUsageRequests, groupUsageByTaskPurpose } from "@/utils/aiUsageDistribution";

const METRICS = [
  { value: "token", label: "Token" },
  { value: "requests", label: "请求次数" },
  { value: "cost", label: "费用" },
] as const;
export type UsageMetric = (typeof METRICS)[number]["value"];
export type UsageDimension = TokenBreakdownDimension | "by_group";

const DIMENSIONS = [
  { value: "by_task", label: "任务" },
  { value: "by_model", label: "模型" },
  { value: "by_provider", label: "提供方" },
  { value: "by_group", label: "群" },
] as const;

const formatNumber = new Intl.NumberFormat("zh-CN");
const formatMoney = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const identity = (key: string) => key;
const identityRows = <T,>(rows: T[]): T[] => rows;


export default function AiUsageDistribution({
  history,
  start,
  end,
  tokensByDimension,
  metric,
  onMetricChange,
  dimension,
  onDimensionChange,
  loading,
  error,
}: {
  history?: LlmTaskStatsHistoryRow[];
  start: string;
  end: string;
  tokensByDimension: Record<TokenBreakdownDimension, TokenRow[]>;
  metric: UsageMetric;
  onMetricChange: (metric: UsageMetric) => void;
  dimension: UsageDimension;
  onDimensionChange: (dimension: UsageDimension) => void;
  loading?: boolean;
  error?: boolean;
}) {
  const [taskView, setTaskView] = useState<"grouped" | "detailed">("grouped");
  const groupTasks = dimension === "by_task" && taskView === "grouped";
  const groupLabel = groupTasks ? "任务组" : DIMENSIONS.find(({ value }) => value === dimension)!.label;
  const labelFor = dimension === "by_task" && !groupTasks ? labelLlmTask : identity;
  const displayRows = groupTasks ? groupUsageByTaskPurpose : identityRows;

  const requests = useMemo(() =>
    metric === "requests" && dimension !== "by_group" ? aggregateUsageRequests(history, start, end, dimension) : [],
    [metric, history, start, end, dimension],
  );
  const cost = useMemo(() =>
    metric === "cost" && dimension !== "by_group" ? aggregateUsageCost(history, start, end, dimension) : undefined,
    [metric, history, start, end, dimension],
  );

  const renderContent = () => {
    if (dimension === "by_group") {
      return <AiGroupUsage history={history} start={start} end={end} metric={metric} loading={loading} error={error} />;
    }
    if (metric === "cost") {
      const currencies = cost?.currencies ?? [];
      return (
        <div className="space-y-3">
          {currencies.length > 0 ? currencies.map(({ currency, rows }) => (
            <UsageShareBar
              key={currency || "unlabelled"}
              rows={displayRows(rows)}
              labelFor={labelFor}
              groupLabel={groupLabel}
              totalLabel={`已归类费用（${currency || "币种未标注"}）`}
              formatValue={(value) => value < 0.000001 ? "<0.000001" : formatMoney.format(value)}
              emptyText="暂无已记费用"
            />
          )) : <p className="text-sm text-muted-foreground">当前区间暂无已记录的正费用</p>}
          <p className="text-xs leading-relaxed text-muted-foreground">
            只计有金额的模型调用费用，不含画画；不同币种分别算占比
            {cost?.groupsWithoutCost
              ? ` 有 ${cost.groupsWithoutCost} 个${dimension === "by_task" ? "任务" : groupLabel}有用量但没有正费用记录（可能未定价或费用为零），未纳入占比`
              : " 未定价或费用为零的请求不纳入占比"}
          </p>
        </div>
      );
    }
    if (metric === "requests") {
      return (
        <div className="space-y-3">
          <UsageShareBar
            rows={displayRows(requests)}
            labelFor={labelFor}
            groupLabel={groupLabel}
            totalLabel="账本请求次数"
            formatValue={(value) => `${formatCompactNumber(value)} 次`}
            formatFullValue={(value) => `${formatNumber.format(value)} 次`}
            emptyText="当前区间没有可按此维度拆分的账本请求数"
          />
          <p className="text-xs leading-relaxed text-muted-foreground">只计请求账本中的记录；不含未记账的失败尝试、旧版无请求数的记录，也不计检索、门控和工具执行事件</p>
        </div>
      );
    }
    const tokenRows = tokensByDimension[dimension].filter(({ totalTokens }) => Number.isFinite(totalTokens) && totalTokens > 0);
    // 入环的类别较少，且必须全部画出，不能只拿榜单前几项作为分母。
    if (dimension !== "by_task" && tokenRows.length >= 2 && tokenRows.length <= 5) {
      const total = tokenRows.reduce((sum, row) => sum + row.totalTokens, 0);
      if (tokenRows[0]!.totalTokens / total < 0.8) {
        return <ShareDistribution rows={tokenRows} prefer="donut" centerTitle="已归类 Token" />;
      }
    }
    return (
      <UsageShareBar
        rows={displayRows(tokenRows.map(({ key, totalTokens }) => ({ key, value: totalTokens })))}
        labelFor={labelFor}
        groupLabel={groupLabel}
        totalLabel="已归类 Token"
        formatValue={formatCompactNumber}
        formatFullValue={(value) => `${formatNumber.format(value)} Token`}
        emptyText={`暂无按${groupLabel}拆分的 Token 数据`}
      />
    );
  };

  return (
    <Card>
      <CardHeader className="space-y-1 border-b border-pallas-border/60 p-3 sm:p-5">
        <CardTitle className="text-base">用量分布</CardTitle>
        <CardDescription>工具执行不计入模型请求</CardDescription>
      </CardHeader>
      <CardContent className="p-3 sm:p-5">
        <SegTabs
          ariaLabel="用量分布指标"
          value={metric}
          onValueChange={(value) => onMetricChange(value as UsageMetric)}
          options={METRICS}
          size="toolbar"
          tone="inset"
          className="grid min-w-0 grid-cols-1 items-start gap-2 sm:grid-cols-[max-content_minmax(0,1fr)]"
          fullOnNarrow
          listClassName="justify-self-start"
        >
          <TabsContent value={metric} className="m-0 min-w-0 sm:contents">
            <SegTabs
              ariaLabel="用量分布维度"
              value={dimension}
              onValueChange={(value) => onDimensionChange(value as UsageDimension)}
              options={DIMENSIONS}
              tone="inset"
              size="toolbar"
              className="grid min-w-0 gap-2 sm:contents"
              fullOnNarrow
              listClassName="justify-self-start"
            >
              <TabsContent value={dimension} className="m-0 min-w-0 border-t border-pallas-border/60 pt-3 sm:col-span-2">
                {dimension === "by_task" && (
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">可按任务用途合并，也可查看原始任务明细</p>
                    <Select value={taskView} onValueChange={(next: typeof taskView) => setTaskView(next)}>
                      <SelectTrigger aria-label="任务显示方式" className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] w-auto min-w-28 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="grouped">任务组</SelectItem><SelectItem value="detailed">任务明细</SelectItem></SelectContent>
                    </Select>
                  </div>
                )}
                {renderContent()}
              </TabsContent>
            </SegTabs>
          </TabsContent>
        </SegTabs>
      </CardContent>
    </Card>
  );
}
