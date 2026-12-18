import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { fetchLlmChatBudgetUsage } from "@/api/consoleApi";
import { Gauge } from "lucide-react";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const count = new Intl.NumberFormat("zh-CN");

function UsageLane({ label, used, limit }: { label: string; used: number; limit: number }) {
  const capped = limit > 0;
  const ratio = capped ? Math.min(100, (used / limit) * 100) : 0;
  const over = capped && used >= limit;
  return (
    <div className="min-w-0 space-y-2" data-over={over || undefined}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <Badge variant={over ? "warn" : "neutral"} size="compact">{capped ? (over ? "已达上限" : `${Math.round(ratio)}%`) : "不限"}</Badge>
      </div>
      <dd className="text-xl font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-2xl">{count.format(used)}</dd>
      <p className="text-xs text-muted-foreground">上限 {capped ? count.format(limit) : "不限"}</p>
      {capped ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-pallas-muted" role="progressbar" aria-label={label}
          aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)}
          aria-valuetext={`已用 ${count.format(used)}，上限 ${count.format(limit)}`}>
          <span className={`block h-full rounded-full ${over ? "bg-destructive" : "bg-[var(--accent)]"}`} style={{ width: `${ratio}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export default function AiChatBudgetUsage() {
  const query = useQuery({
    queryKey: ["llm-chat-budget-usage"],
    queryFn: fetchLlmChatBudgetUsage,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: false,
  });

  if (query.isPending) return <p className="text-xs text-muted-foreground">正在读取今日用量…</p>;
  if (query.isError) {
    const endpointMissing = isAxiosError(query.error) && [404, 405].includes(query.error.response?.status ?? 0);
    return <p className="text-xs text-muted-foreground">
      {endpointMissing ? "当前 Bot 版本未提供今日用量，仍可编辑限额" : "暂时读不到今日用量，仍可编辑限额"}
    </p>;
  }
  const { day, calls_used, calls_limit, tokens_used, tokens_limit } = query.data;
  const exhausted = (calls_limit > 0 && calls_used >= calls_limit) || (tokens_limit > 0 && tokens_used >= tokens_limit);
  return (
    <Card role="region" aria-label="智能对话今日用量">
      <CardContent className="space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2"><Gauge className="size-4 text-muted-foreground" aria-hidden />今日已用 / 当前上限</CardTitle>
          {exhausted ? <Badge variant="danger" size="compact">今日额度已用完</Badge> : null}
        </div>
        <dl className="grid gap-3 border-t border-[var(--surface-divider)] pt-3 min-[375px]:grid-cols-2 sm:gap-5">
          <UsageLane label="调用次数" used={calls_used} limit={calls_limit} />
          <UsageLane label="总 Token" used={tokens_used} limit={tokens_limit} />
        </dl>
        <p className="border-t border-[var(--surface-divider)] pt-2 text-xs text-muted-foreground">
          {day} · 北京时间 00:00 重置；仅显示已生效限额
        </p>
      </CardContent>
    </Card>
  );
}
