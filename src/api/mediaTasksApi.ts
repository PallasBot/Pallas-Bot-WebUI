import { http } from "./http";
import type { TaskBody } from "./taskBodyApi";

export type MediaTaskCapability = "sing" | "tts" | "play" | "request" | "draw";
export type MediaTaskStateFilter = "all" | "active" | "succeeded" | "failed" | "cancelled" | "timeout" | "interrupted";

export type MediaTaskStage = {
  event: string;
  attempt?: number | null;
  at: number;
  detail?: string | null;
  status?: string | null;
};

export type MediaTaskRow = {
  request_id: string;
  capability: MediaTaskCapability;
  state: "submitted" | "succeeded" | "failed" | "cancelled" | "timeout" | string;
  bot_id: number;
  group_id: number;
  user_id?: number | null;
  submitted_at: number;
  callback_received_at?: number | null;
  /** 缺少字段表示旧版 Bot；null 表示新契约尚无实际发送证据。 */
  delivery_started_at?: number | null;
  delivery_finished_at?: number | null;
  /** true 表示已知本地回调登记硬过期；false / 缺失不代表仍可投递。 */
  callback_binding_expired?: boolean | null;
  finished_at?: number | null;
  updated_at: number;
  failure_class?: string | null;
  error?: string | null;
  details?: Record<string, unknown>;
  stages?: MediaTaskStage[];
  queue_wait_ms?: number | null;
  task_runtime_ms?: number | null;
  duration_ms?: number | null;
  callback_wait_ms?: number | null;
  delivery_ms?: number | null;
};

export type MediaTaskDetail = MediaTaskRow & { body?: TaskBody | null; generated_image?: boolean };

export type MediaTaskListResult = {
  scope: { bot_id: number | null; group_id: number | null };
  capability?: MediaTaskCapability | null;
  state: MediaTaskStateFilter;
  submitted_from?: number | null;
  submitted_to?: number | null;
  q?: string | null;
  counts: Record<string, number>;
  total: number;
  count: number;
  offset: number;
  limit: number;
  items: MediaTaskRow[];
};

async function unwrapData<T>(promise: Promise<{ data: { ok?: boolean; data?: T; detail?: string } }>): Promise<T> {
  const { data: body } = await promise;
  if (!body?.ok) {
    throw new Error(String(body?.detail || "request failed"));
  }
  return body.data as T;
}

export async function fetchMediaTasks(params?: {
  botId?: number | null;
  groupId?: number | null;
  capability?: MediaTaskCapability | null;
  state?: MediaTaskStateFilter;
  submittedFrom?: number;
  submittedTo?: number;
  q?: string;
  offset?: number;
  limit?: number;
}) {
  return unwrapData(
    http.get("/llm/media-tasks", {
      params: {
        bot_id: params?.botId ?? undefined,
        group_id: params?.groupId ?? undefined,
        capability: params?.capability ?? undefined,
        state: params?.state ?? "all",
        submitted_from: params?.submittedFrom,
        submitted_to: params?.submittedTo,
        q: params?.q,
        offset: params?.offset ?? 0,
        limit: params?.limit ?? 20,
      },
    }),
  ) as Promise<MediaTaskListResult>;
}

export async function fetchMediaTaskDetail(
  requestId: string,
  params?: { botId?: number | null; groupId?: number | null },
) {
  return unwrapData(
    http.get(`/llm/media-tasks/${encodeURIComponent(requestId)}`, {
      params: {
        bot_id: params?.botId ?? undefined,
        group_id: params?.groupId ?? undefined,
      },
    }),
  ) as Promise<MediaTaskDetail>;
}
