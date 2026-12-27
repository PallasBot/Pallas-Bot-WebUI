import type { components } from "./generated/pallasConsoleOpenapi";
import { http } from "./http";

type Schema = components["schemas"];
export type TurnEvent = Schema["ChatTurnEvent"];
export type TurnState = Schema["ChatTurnSummary"]["state"];
export type TurnTriggerPreview = { text: string; reply_text?: string | null; expires_at: number };
export type TurnSummary = Schema["ChatTurnSummary"] & { trigger_preview?: TurnTriggerPreview | null; bot_id?: number | null; group_id?: number | null; user_id?: number | null };
export type TurnPage = Omit<Schema["ChatTurnPage"], "items"> & { items: TurnSummary[] };
type Scope = { bot_id: number | null; group_id: number | null };

async function read<T>(path: string, params: Scope): Promise<T> {
  const { data } = await http.get<{ ok: boolean; data: T }>(path, { params });
  if (!data?.ok || !data.data) throw new Error("聊天回合暂不可用");
  return data.data;
}

export function getTurns(params: Scope & {
  state: TurnState | "all"; layer?: TurnEvent["layer"]; reason?: string; offset: number; limit: number; include_content?: boolean;
}) {
  return read<TurnPage>("/llm/chat-turns", params);
}

export function getTurn(id: string, scope: Scope) {
  return read<Schema["ChatTurnDetail"] & Pick<TurnSummary, "bot_id" | "group_id" | "user_id">>(`/llm/chat-turns/${encodeURIComponent(id)}`, scope);
}
