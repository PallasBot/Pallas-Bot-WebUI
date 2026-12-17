import type {
  LlmHistoryBehaviorRun,
  LlmHistoryTurn,
} from "@/api/pallasTypes";

/** No explicit request ID exists on a turn. Only display a trace when a unique
 * exact reply match has supporting context; ambiguous rows remain unlinked. */
export function matchBehaviorRunForAssistantTurn(
  turn: LlmHistoryTurn,
  precedingUserText: string,
  runs: LlmHistoryBehaviorRun[],
  consumed: Set<string>,
): LlmHistoryBehaviorRun | null {
  const reply = String(turn.content || "").trim();
  const user = precedingUserText.trim();
  const time = Number(turn.created_at || 0);
  if (!reply) return null;
  const candidates = runs.filter((run) => !consumed.has(run.request_id) && String(run.reply_text || "").trim() === reply);
  const timed = candidates.filter((run) => time > 0 && Number(run.created_at || 0) === time &&
    (!run.user_text || String(run.user_text).trim() === user));
  const contextual = candidates.filter((run) => user && String(run.user_text || "").trim() === user);
  const match = timed.length === 1 ? timed[0] : timed.length === 0 && contextual.length === 1 ? contextual[0] : null;
  if (match) consumed.add(match.request_id);
  return match;
}
