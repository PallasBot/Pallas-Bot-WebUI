import { Activity } from "lucide-react";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import StateBlock from "@/components/StateBlock";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useIngressDispatch } from "@/hooks/useIngressDispatch";

const numeric = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const display = (value: number | null | undefined, unit = "") =>
  numeric(value) ? value.toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + unit : "—";

export default function RepeaterIngressMetrics() {
  const query = useIngressDispatch();
  const scheduler = query.data?.conversation_scheduler;
  const pending = scheduler?.passive_repeater_pending;
  const metrics = [
    { label: "准备 P95", value: query.data?.hotpath?.repeater_prepare_ms_p95, unit: " ms" },
    { label: "执行 P95", value: scheduler?.passive_repeater_run_ms_p95, unit: " ms" },
    { label: "正在执行", value: scheduler?.passive_repeater_active, hint: `等待执行 ${display(pending)}` },
    { label: "最长在途耗时", value: scheduler?.passive_repeater_active_oldest_ms, unit: " ms" },
  ];
  const hasData = numeric(pending) || metrics.some(({ value }) => numeric(value));

  return (
    <Card role="region" aria-labelledby="repeater-ingress-title" className="min-w-0">
      <CardHeader className="border-b border-[var(--surface-divider)] px-4 py-3">
        <CardTitle id="repeater-ingress-title" className="flex items-center gap-1.5">
          <PanelTitleIcon icon={Activity} />复读调度
        </CardTitle>
      </CardHeader>
      {!query.data ? (
        <CardContent className="px-4 py-3">
          <StateBlock loading={query.isLoading} error={query.isError ? "暂时无法读取复读调度数据" : undefined}>
            <p role="status" className="text-sm text-muted-foreground">暂无复读调度数据</p>
          </StateBlock>
        </CardContent>
      ) : (
        <CardContent className="p-0">
          {query.isError && (
            <p role="status" className="mx-4 pt-2 text-xs text-muted-foreground">刷新失败，显示上次调度数据</p>
          )}
          {!hasData ? (
            <p role="status" className="px-4 py-3 text-sm text-muted-foreground">暂无复读调度数据</p>
          ) : (
            <dl className="grid grid-cols-2 sm:grid-cols-4 [&>div]:min-w-0 [&>div]:px-4 [&>div]:py-3 max-sm:[&>div:nth-child(n+3)]:border-t max-sm:[&>div:nth-child(odd)]:border-r sm:[&>div:not(:last-child)]:border-r [&>div]:border-[var(--surface-divider)]">
              {metrics.map(({ label, value, unit, hint }) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-1 text-lg font-semibold leading-tight tabular-nums [overflow-wrap:anywhere]">{display(value, unit)}</dd>
                  {hint && <dd className="mt-1 text-xs text-muted-foreground">{hint}</dd>}
                </div>
              ))}
            </dl>
          )}
        </CardContent>
      )}
    </Card>
  );
}
