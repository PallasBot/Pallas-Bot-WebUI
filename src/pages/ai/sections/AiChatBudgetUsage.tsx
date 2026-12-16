import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { fetchLlmChatBudgetUsage } from "@/api/consoleApi";
import "./AiChatBudgetUsage.css";

const count = new Intl.NumberFormat("zh-CN");

function UsageLane({ label, used, limit }: { label: string; used: number; limit: number }) {
  const capped = limit > 0;
  const ratio = capped ? Math.min(100, (used / limit) * 100) : 0;
  const over = capped && used >= limit;
  const value = capped ? `${count.format(used)} / ${count.format(limit)}` : `${count.format(used)} · 不限`;

  return (
    <div className="ai-chat-budget-meter__lane" data-over={over || undefined}>
      <span>{label}</span>
      {capped ? (
        <div className="ai-chat-budget-meter__track" role="progressbar" aria-label={label}
          aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.min(used, limit)}
          aria-valuetext={`已用 ${count.format(used)}，上限 ${count.format(limit)}`}>
          <span style={{ width: `${ratio}%` }} />
        </div>
      ) : null}
      <span className="ai-chat-budget-meter__value">{value}</span>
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
      {endpointMissing ? "当前 Bot 版本未提供今日用量，仍可编辑限额。" : "暂时读不到今日用量，仍可编辑限额。"}
    </p>;
  }
  const { day, calls_used, calls_limit, tokens_used, tokens_limit } = query.data;
  const exhausted = (calls_limit > 0 && calls_used >= calls_limit) || (tokens_limit > 0 && tokens_used >= tokens_limit);
  return (
    <section className="ai-chat-budget-meter" aria-label="智能对话今日用量">
      <div className="ai-chat-budget-meter__header">
        <h4 className="text-sm font-semibold">今日已用 / 当前上限</h4>
        {exhausted ? <span className="ai-chat-budget-meter__warning">今日额度已用完</span> : null}
      </div>
      <UsageLane label="调用次数" used={calls_used} limit={calls_limit} />
      <UsageLane label="总 Token" used={tokens_used} limit={tokens_limit} />
      <p className="text-xs text-muted-foreground">
        {day} · 北京时间 00:00 重置。这里只显示已生效的限额。
      </p>
    </section>
  );
}
