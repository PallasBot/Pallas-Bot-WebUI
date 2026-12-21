import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useMemo } from "react";
import type { LlmTaskStatsHistoryRow } from "@/api/pallasTypes";
import UsageShareBar from "@/components/ai/UsageShareBar";
import { aggregateGroupUsage, groupUsageByTaskPurpose, type GroupUsageMetric } from "@/utils/aiUsageDistribution";
import { formatCompactNumber } from "@/utils/aiTaskStats";

const number = new Intl.NumberFormat("zh-CN");
const money = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const metricLabel: Record<GroupUsageMetric, string> = { token: "Token", requests: "账本请求", cost: "已记费用" };

export default function AiGroupUsage({
  history, start, end, metric, loading, error,
}: {
  history?: LlmTaskStatsHistoryRow[];
  start: string;
  end: string;
  metric: GroupUsageMetric;
  loading?: boolean;
  error?: boolean;
}) {
  const { buckets, hasUnsplitHistory } = useMemo(
    () => aggregateGroupUsage(history, start, end, metric),
    [history, start, end, metric],
  );
  if (loading) return <ConsoleBlockSkeleton label="读取群用量" />;
  if (error) return <p className="text-sm text-muted-foreground" role="status">未能读取最新群用量，请刷新后重试</p>;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">群用量排行</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          所选日期全部群；未记录群号的用量不参与排行
          {metric === "cost" && " 仅计账本内的模型费用，不含图片生成；不同币种分别统计"}
          {metric === "requests" && " 不计独立工具执行及未记账的请求"}
        </p>
      </div>
      {buckets.length === 0 && (
        <p className="text-sm text-muted-foreground">当前区间没有可按群查看的{metricLabel[metric]}记录</p>
      )}
      {buckets.map(({ currency, groups, tasksByGroup, unassigned }) => {
        const formatFullValue = (value: number) => metric === "cost"
          ? money.format(value)
          : `${number.format(value)} ${metric === "token" ? "Token" : "次"}`;
        const formatValue = (value: number) => metric === "cost"
          ? money.format(value)
          : `${formatCompactNumber(value)}${metric === "requests" ? " 次" : ""}`;
        return (
          <section key={currency} className="space-y-2">
            <UsageShareBar
              rows={groups}
              labelFor={(key) => `群 ${key}`}
              groupLabel="群"
              totalLabel={`群${metricLabel[metric]}合计${currency ? `（${currency}）` : ""}`}
              formatValue={formatValue}
              formatFullValue={formatFullValue}
              emptyText="本组记录均未记录群号，不参与群排行"
              renderRowDetails={(key) => (
                <UsageShareBar
                  rows={groupUsageByTaskPurpose(tasksByGroup.get(key) ?? [])}
                  labelFor={(task) => task}
                  groupLabel="任务"
                  totalLabel="任务拆分"
                  formatValue={formatValue}
                  formatFullValue={formatFullValue}
                  emptyText="这个群没有该指标的任务拆分记录"
                />
              )}
            />
            {unassigned > 0 && (
              <div className="flex flex-wrap justify-between gap-x-2 gap-y-1 border-t border-pallas-border/60 pt-2 text-xs text-muted-foreground">
                <span>未记录群号{currency ? `（${currency}）` : ""}</span>
                <span className="tabular-nums">{formatFullValue(unassigned)}</span>
              </div>
            )}
          </section>
        );
      })}
      {hasUnsplitHistory && (
        <p className="text-xs leading-relaxed text-muted-foreground">所选区间有部分历史用量只有汇总、无法按群拆分，未计入这里的数字</p>
      )}
    </div>
  );
}
