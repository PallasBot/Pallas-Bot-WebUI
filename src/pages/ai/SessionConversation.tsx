import { Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import LlmToolTracePanel from "@/components/ai/LlmToolTracePanel";
import { cn } from "@/lib/utils";
import { labelRole } from "@/utils/aiHistoryLabels";
import { toDate, DAY_LABEL, TIME_LABEL, turnMaintKey, PeerPlaceholderAvatar, type SessionTurnRow } from "./sessionPresentation";

export default function SessionConversation({ sessionTurnRows, expandedToolTrace, onToggleTrace }: {
  sessionTurnRows: SessionTurnRow[];
  expandedToolTrace: Record<string, boolean>;
  onToggleTrace: (key: string) => void;
}) {
  return (
        <ol className="mx-auto w-full max-w-[54rem] space-y-3" aria-label="对话消息">
          {sessionTurnRows.map((row, index) => {
            const t = row.turn;
            const isBot = t.role === "assistant";
            const date = toDate(t.created_at);
            const previousDate = toDate(sessionTurnRows[index - 1]?.turn.created_at);
            const dateLabel = date ? DAY_LABEL.format(date) : "";
            const newDay = Boolean(dateLabel && (!previousDate || dateLabel !== DAY_LABEL.format(previousDate)));
            const maintKey = turnMaintKey(row);
            const toolExpanded = Boolean(expandedToolTrace[maintKey]);
            const agentTrace = row.behaviorRun?.auto_feedback_payload?.agent_trace || null;
            const requestId = row.behaviorRun?.request_id || "";
            const hasToolHint = Boolean(
              requestId ||
                (agentTrace &&
                  ((agentTrace.tool_call_count ?? 0) > 0 ||
                    (agentTrace.tool_schema_count ?? 0) > 0 ||
                    (agentTrace.rounds || []).length > 0)),
            );
            return (
              <li key={maintKey} className="min-w-0">
                {newDay ? (
                  <div className="mb-3 flex items-center gap-2 text-[11px] text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
                    <span>{dateLabel}</span>
                  </div>
                ) : null}
                <div className={cn("flex min-w-0 items-start gap-2", isBot ? "flex-row-reverse" : "flex-row")}>
                  <PeerPlaceholderAvatar className="mt-0.5 size-7 sm:size-8" kind={isBot ? "bot" : "private"} />
                  <div className={cn("flex min-w-0 max-w-[min(calc(100%_-_2.25rem),42rem)] flex-1 flex-col gap-1", isBot ? "items-end" : "items-start")}>
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground",
                    isBot ? "flex-row-reverse" : "flex-row",
                  )}
                >
                  <span className={cn("font-medium", isBot ? "text-emerald-600" : "text-pallas-foreground/70")}>
                    {labelRole(t.role)}
                  </span>
                  {date ? (
                    <time dateTime={date.toISOString()} title={`${dateLabel} ${TIME_LABEL.format(date)}`} className="tabular-nums">
                      {TIME_LABEL.format(date)}
                    </time>
                  ) : null}
                  {isBot && (agentTrace?.tool_call_count ?? 0) > 0 ? (
                    <span className="tabular-nums">工具 {agentTrace?.tool_call_count}</span>
                  ) : null}
                </div>
                <div
                  className={cn(
                    "max-w-full rounded-pallas-lg border px-3 py-2 text-sm leading-relaxed",
                    isBot
                      ? "rounded-tr-pallas-sm border-primary/15 bg-primary/10 text-foreground"
                      : "rounded-tl-pallas-sm bg-card text-foreground",
                  )}
                >
                  <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{t.content || ""}</p>
                </div>
                {isBot ? (
                  <div className={cn("w-full max-w-[min(100%,36rem)]", isBot ? "text-right" : "")}>
                    <div className="mt-1 flex flex-wrap items-center justify-end gap-1.5">
                      {hasToolHint ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          icon={Wrench}
                          onClick={() =>
                            onToggleTrace(maintKey)
                          }
                        >
                          {toolExpanded ? "收起工具" : "工具轨迹"}
                        </Button>
                      ) : null}
                    </div>
                    {toolExpanded ? (
                      <div className="mt-2 rounded-pallas-lg border bg-pallas-muted/20 p-2.5 text-left">
                        <LlmToolTracePanel
                          agentTrace={agentTrace}
                          requestId={requestId || null}
                          fetchDebug={Boolean(requestId)}
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
  );
}
