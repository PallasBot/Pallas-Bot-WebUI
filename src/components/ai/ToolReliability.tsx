import type { LlmTaskStatsHistoryRow } from "@/api/pallasTypes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Props = { rows?: LlmTaskStatsHistoryRow[]; start: string; end: string };
type Outcome = { tool: string; total: number; first: number; recovered: number; retries: number; failed: number };

function aggregate({ rows, start, end }: Props) {
  const tools = new Map<string, Outcome>();
  for (const day of rows || []) {
    if (day.date < start || day.date > end) continue;
    for (const [tool, counts] of Object.entries(day.bot?.by_tool || {})) {
      const item = tools.get(tool) ?? { tool, total: 0, first: 0, recovered: 0, retries: 0, failed: 0 };
      const { first_ok = 0, retry_ok = 0, failed = 0, retry_failed = 0 } = counts;
      item.first += first_ok;
      item.recovered += retry_ok;
      item.retries += retry_ok + retry_failed;
      item.failed += failed + retry_failed;
      item.total = item.first + item.recovered + item.failed;
      if (item.total) tools.set(tool, item);
    }
  }
  return [...tools.values()].sort((a, b) => b.failed - a.failed || b.total - a.total || a.tool.localeCompare(b.tool));
}

function ToolRow({ item }: { item: Outcome }) {
  const percent = (value: number) => `${(100 * value / item.total).toFixed(1)}%`;
  const metrics = [
    ["首次成功率", percent(item.first)],
    ["最终成功率", percent(item.first + item.recovered)],
    ["挽回 / 重试", item.retries ? `${item.recovered} / ${item.retries}` : "—"],
    ["最终失败", `${item.failed} 次`],
  ];
  return (
    <div className="grid min-w-0 gap-3 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <div className="min-w-0">
        <div className="font-mono text-sm [overflow-wrap:anywhere]">{item.tool}</div>
        <div className="text-xs text-muted-foreground">{item.total} 次调用</div>
        {item.retries >= 5 && !item.recovered ? (
          <p className="mt-1 text-xs text-destructive">区间内 {item.retries} 次重试均失败，建议查看失败轨迹</p>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function ToolReliability(props: Props) {
  const tools = aggregate(props);
  if (!tools.length) return null;
  const row = (item: Outcome) => <ToolRow key={item.tool} item={item} />;
  return (
    <Card>
      <CardHeader className="p-3 sm:p-5">
        <CardTitle className="text-base">工具可靠性</CardTitle>
        <CardDescription>按最终失败次数排序；重试计入原调用，挽回指重试成功</CardDescription>
      </CardHeader>
      <CardContent className="divide-y divide-[var(--surface-divider)] p-3 pt-0 sm:p-5 sm:pt-0">
        {tools.slice(0, 5).map(row)}
        {tools.length > 5 ? (
          <details>
            <summary className="cursor-pointer py-3 text-sm">其余 {tools.length - 5} 个工具</summary>
            <div className="divide-y divide-[var(--surface-divider)]">{tools.slice(5).map(row)}</div>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}
