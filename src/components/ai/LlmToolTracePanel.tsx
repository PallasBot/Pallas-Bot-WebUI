import { useQuery } from "@tanstack/react-query";
import type {
  LlmHistoryBehaviorAgentTrace,
  LlmHistoryBehaviorAgentTraceToolCall,
  LlmToolTraceUi,
} from "@/api/pallasTypes";
import { fetchLlmRuntimeDebug } from "@/api/console";
import { Badge } from "@/components/ui/badge";

function asTrace(raw: unknown): LlmHistoryBehaviorAgentTrace | null {
  if (!raw || typeof raw !== "object") return null;
  return raw as LlmHistoryBehaviorAgentTrace;
}

function traceGroups(trace: LlmHistoryBehaviorAgentTrace | null) {
  const rounds = (trace?.rounds || []).map((round, index) => ({
    title: `第 ${round.round ?? index + 1} 轮`,
    calls: round.calls?.length ? round.calls : (round.tool_calls || []).filter(Boolean).map(tool => ({ tool })),
  }));
  const stages = (trace?.stages || []).map((stage, index) => ({
    title: (stage.stage || `阶段 ${index + 1}`) + (stage.latency_ms == null ? "" : ` · ${stage.latency_ms} ms`),
    calls: stage.tool_calls || [],
  }));
  return [...rounds, ...stages].filter(group => group.calls.length);
}

const errorLabels: Record<string, string> = {
  no_evidence: "未找到可用依据",
  tool_timeout: "工具超时",
  tool_denied: "无权调用工具",
  invalid_tool_arguments: "参数格式错误",
  missing_required_arguments: "缺少必填参数",
  tool_not_offered: "本轮未提供该工具",
};

function ToolCallRow({ call }: { call: LlmHistoryBehaviorAgentTraceToolCall }) {
  const ok = call.ok;
  return (
    <li className="min-w-0 rounded-[var(--radius-control,8px)] border p-2.5 text-left [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 font-mono text-xs font-medium">
          {call.tool || "—"}
        </div>
        {typeof ok === "boolean" ? (
          <Badge variant={ok ? "success" : "destructive"} className="shrink-0">
            {ok ? "成功" : "失败"}
          </Badge>
        ) : null}
      </div>
      {(call.args_keys || []).length ? (
        <div className="mt-1 text-[11px] text-muted-foreground">参数：{(call.args_keys || []).join(", ")}</div>
      ) : null}
      {call.execution_mode === "background" ? <div className="text-xs">后台执行</div> : null}
      {call.retry_count ? <div className="text-xs">重试 {call.retry_count} 次</div> : null}
      {call.retry_skipped ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {call.retry_skipped === "rate_limited" ? "服务限流" : "近期重试连续失败"}，本次未自动重试
        </p>
      ) : null}
      {call.error ? (
        <div className="mt-1 text-xs text-destructive">
          {Object.hasOwn(errorLabels, call.error) ? `${errorLabels[call.error]} · ` : ""}{call.error}
        </div>
      ) : null}
      {call.result_preview ? (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[11px] leading-relaxed text-muted-foreground">
          {call.result_preview}
        </p>
      ) : null}
    </li>
  );
}

function TraceBody({
  toolTrace,
  agentTrace,
}: {
  toolTrace?: LlmToolTraceUi | null;
  agentTrace?: LlmHistoryBehaviorAgentTrace | null;
}) {
  const trace = agentTrace || toolTrace?.agent_trace || null;
  const names = toolTrace?.tool_names?.length
    ? toolTrace.tool_names
    : trace?.tool_names || [];
  const schemaCount = toolTrace?.tool_schema_count ?? trace?.tool_schema_count ?? names.length;
  const groups = traceGroups(trace);
  const callCount = toolTrace?.tool_call_count ?? trace?.tool_call_count ?? groups.reduce((n, g) => n + g.calls.length, 0);
  const selective = Boolean(
    toolTrace?.selection &&
      typeof toolTrace.selection === "object" &&
      (toolTrace.selection as { selective_enabled?: boolean }).selective_enabled,
  );

  return (
    <div className="space-y-2 text-left">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        <span>
          下发 <span className="tabular-nums text-pallas-foreground">{schemaCount}</span> 个 schema
        </span>
        <span aria-hidden>·</span>
        <span>
          调用 <span className="tabular-nums text-pallas-foreground">{callCount}</span> 次
        </span>
        {selective ? (
          <>
            <span aria-hidden>·</span>
            <span>选择性领域</span>
          </>
        ) : null}
        {trace?.status ? (
          <>
            <span aria-hidden>·</span>
            <span>{trace.status}</span>
          </>
        ) : null}
      </div>
      {names.length ? (
        <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">{names.join(" · ")}</p>
      ) : null}
      {groups.length ? (
        <ol className="ml-1 space-y-3 border-l pl-3" aria-label="工具调用明细">
          {groups.map(({ title, calls }, index) => (
            <li key={index} className="relative min-w-0">
              <h4 className="mb-1.5 text-xs font-medium [overflow-wrap:anywhere]">
                <span aria-hidden className="absolute -left-4 top-1 size-2 rounded-full bg-primary" />
                {title}
              </h4>
              <ul className="space-y-2">
                {calls.map((call, idx) => <ToolCallRow key={`${call.tool}-${idx}`} call={call} />)}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-muted-foreground">
          {schemaCount > 0 ? "本轮已下发工具 schema，但模型未发起调用。" : "本轮未下发工具。"}
        </p>
      )}
    </div>
  );
}

export default function LlmToolTracePanel({
  agentTrace,
  requestId,
  fetchDebug = false,
}: {
  agentTrace?: LlmHistoryBehaviorAgentTrace | null;
  requestId?: string | null;
  /** 有 requestId 时拉取 runtime-debug，补齐 catalog / tool_trace */
  fetchDebug?: boolean;
}) {
  const rid = (requestId || "").trim();
  const debugQ = useQuery({
    queryKey: ["llm-runtime-debug-tool-trace", rid],
    queryFn: () => fetchLlmRuntimeDebug(rid),
    enabled: Boolean(fetchDebug && rid),
    retry: false,
  });

  const inline = asTrace(agentTrace);
  const fromDebug = (debugQ.data?.tool_trace as LlmToolTraceUi | undefined) || null;
  const debugTrace = asTrace(debugQ.data?.trace) || fromDebug?.agent_trace || null;
  const hasInline = Boolean(
    inline &&
      ((inline.tool_call_count ?? 0) > 0 ||
        (inline.tool_schema_count ?? 0) > 0 ||
        (inline.tool_names || []).length > 0 ||
        (inline.rounds || []).length > 0 ||
        (inline.stages || []).length > 0),
  );

  if (!hasInline && !rid) {
    return <p className="text-xs text-muted-foreground">本轮无工具轨迹。</p>;
  }

  if (!hasInline && rid && debugQ.isLoading) {
    return <p className="text-xs text-muted-foreground">加载工具轨迹…</p>;
  }

  if (!hasInline && rid && debugQ.isError && !fromDebug && !debugTrace) {
    return <p className="text-xs text-muted-foreground">未找到 runtime debug 记录（可能已滚动清理）。</p>;
  }

  if (!hasInline && !fromDebug && !debugTrace) {
    return <p className="text-xs text-muted-foreground">本轮无工具轨迹。</p>;
  }

  return (
    <div className="space-y-2">
      {debugQ.isFetching ? <p className="text-[11px] text-muted-foreground">正在补齐 runtime debug…</p> : null}
      <TraceBody toolTrace={fromDebug} agentTrace={hasInline ? inline : debugTrace} />
    </div>
  );
}
