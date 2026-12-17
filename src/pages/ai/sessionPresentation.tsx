import { Bot, Users, User } from "lucide-react";
import type { LlmHistoryTurn, LlmHistoryBehaviorRun, LlmHistorySessionSummary } from "@/api/pallasTypes";
import { cn } from "@/lib/utils";
import { matchBehaviorRunForAssistantTurn } from "@/utils/aiHistorySessionMatch";

export const DAY_LABEL = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" });
export const TIME_LABEL = new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });


export type SessionTurnRow = {
  turn: LlmHistoryTurn;
  index: number;
  behaviorRun: LlmHistoryBehaviorRun | null;
};

export function toDate(ts?: number | null): Date | null {
  if (ts == null) return null;
  const d = new Date(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 牛牛视角：对面是谁（会话主键是对谈用户，不是群号）。 */
export function peerId(s: LlmHistorySessionSummary): string {
  return s.user_id != null ? String(s.user_id) : "—";
}

export function maskId(id: string): string {
  const raw = id.trim();
  if (!raw || raw === "—") return "—";
  if (raw.length <= 5) return raw;
  if (raw.length <= 8) return `${raw.slice(0, 2)}··${raw.slice(-2)}`;
  return `${raw.slice(0, 3)}···${raw.slice(-4)}`;
}

export function sessionTitle(s: LlmHistorySessionSummary): string {
  return `用户 ${maskId(peerId(s))}`;
}

export function sessionPlaceLabel(s: LlmHistorySessionSummary): string {
  if (!s.group_id) return "私聊";
  return `群 ${maskId(String(s.group_id))}`;
}

export function sessionPreview(s: LlmHistorySessionSummary): string {
  const who = s.last_role === "assistant" ? "牛牛" : "用户";
  const text = (s.last_content || "").trim() || "暂无消息";
  return `${who}：${text}`;
}

export function relativeTime(ts?: number | null): string {
  const d = toDate(ts);
  if (!d) return "";
  const sec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (sec < 45) return "刚刚";
  if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`;
  if (sec < 86400 * 7) return `${Math.floor(sec / 86400)} 天前`;
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

export function sessionFullTitle(s: LlmHistorySessionSummary): string {
  const place = s.group_id ? `群 ${s.group_id}` : "私聊";
  return `${sessionTitle(s)} · ${place}`;
}

export function buildSessionTurnRows(
  turns: LlmHistoryTurn[],
  runs: LlmHistoryBehaviorRun[],
): SessionTurnRow[] {
  const runConsumed = new Set<string>();
  let lastUserText = "";
  const rows: SessionTurnRow[] = [];
  for (let index = 0; index < turns.length; index += 1) {
    const turn = turns[index];
    if (turn.role === "user") {
      lastUserText = turn.content;
      rows.push({
        turn,
        index,
        behaviorRun: null,
      });
      continue;
    }
    const behaviorRun = matchBehaviorRunForAssistantTurn(turn, lastUserText, runs, runConsumed);
    rows.push({
      turn,
      index,
      behaviorRun,
    });
  }
  return rows;
}

export function turnMaintKey(row: SessionTurnRow): string {
  return `${row.turn.created_at}-${row.index}`;
}

export function PeerPlaceholderAvatar({ className, kind = "private" }: {
  className?: string;
  kind?: "group" | "private" | "bot";
}) {
  const Icon = kind === "bot" ? Bot : kind === "group" ? Users : User;
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-pallas-md border text-muted-foreground",
        kind === "bot" ? "border-primary/15 bg-primary/10 text-primary" : "bg-muted/55",
        className,
      )}
      aria-hidden
    >
      <Icon className="size-[48%]" />
    </div>
  );
}
