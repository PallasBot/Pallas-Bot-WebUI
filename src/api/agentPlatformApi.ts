import { http } from "./http";

export type Observation = {
  id: string;
  version: number;
  content: string;
  kind: "ip" | "person" | "group";
  status: "pending" | "conflict" | "accepted" | "publishing";
  conflict: string;
  user: number;
  confidence: number;
  count: number;
  created: number;
  updated: number;
  evidence: { user: number; text: string; time: number }[];
};

const observations = "/llm/agent-platform/observations";
export function fetchObservations(bot: number, group: number) {
  return unwrapData<Observation[]>(http.get(observations, { params: { bot_id: bot, group_id: group } }));
}

export function reviewObservation(body: {
  bot_id: number; group_id: number; id: string; version: number;
  action: "confirm" | "merge" | "forget"; target: string; content: string;
}) {
  return unwrapData(http.post(observations, body));
}

async function unwrapData<T>(promise: Promise<{ data: { ok?: boolean; data?: T; detail?: string } }>): Promise<T> {
  const { data: body } = await promise;
  if (!body?.ok) {
    throw new Error(String(body?.detail || "request failed"));
  }
  return body.data as T;
}

export async function fetchAgentPlatformOverview(params?: { botId?: number | null; groupId?: number | null }) {
  return unwrapData(
    http.get("/llm/agent-platform/overview", {
      params: {
        bot_id: params?.botId || undefined,
        group_id: params?.groupId ?? undefined,
      },
    }),
  );
}

export async function fetchAgentPersonFacts(params: {
  botId: number;
  groupId?: number | null;
  userId?: number | null;
  limit?: number;
}) {
  return unwrapData(
    http.get("/llm/agent-platform/person-facts", {
      params: {
        bot_id: params.botId,
        group_id: params.groupId ?? undefined,
        user_id: params.userId || undefined,
        limit: params.limit ?? 50,
      },
    }),
  ) as Promise<{ items: Array<Record<string, unknown>>; count: number }>;
}

export async function saveAgentPersonFact(body: {
  botId: number;
  groupId: number;
  userId: number;
  content: string;
  scope?: string;
}) {
  return unwrapData(
    http.post("/llm/agent-platform/person-facts", {
      bot_id: body.botId,
      group_id: body.groupId,
      user_id: body.userId,
      content: body.content,
      scope: body.scope || "group",
      source: "manual",
    }),
  );
}

export async function forgetAgentPersonFact(body: { botId: number; factId: string }) {
  return unwrapData(
    http.post("/llm/agent-platform/person-facts/forget", {
      bot_id: body.botId,
      fact_id: body.factId,
    }),
  );
}

export type AgentTaskState = "all" | "open" | "closed";

export type AgentTasksResult = {
  research?: Array<{
    task_id: string;
    bot_id: number;
    group_id: number;
    user_id: number;
    queued: boolean;
    statuses: Array<"completed" | "timeout" | "empty" | "pending">;
  }>;
  pausable_names?: string[];
  items: Array<Record<string, unknown>>;
  count: number;
  total?: number;
  scope?: { bot_id: number | null; group_id: number | null };
  open_tasks?: number;
  task_count?: number;
};

export async function fetchAgentTasks(params?: {
  botId?: number | null;
  groupId?: number | null;
  limit?: number;
  offset?: number;
  state?: AgentTaskState;
}) {
  return unwrapData(
    http.get("/llm/agent-platform/tasks", {
      params: {
        bot_id: params?.botId ?? undefined,
        group_id: params?.groupId ?? undefined,
        limit: params?.limit ?? 50,
        offset: params?.offset ?? 0,
        state: params?.state ?? "all",
      },
    }),
  ) as Promise<AgentTasksResult>;
}

export type AgentTaskTarget = {
  taskId: string;
  botId: number;
  groupId: number;
  userId: number;
};

export async function setAgentTaskPaused(body: AgentTaskTarget & { paused: boolean }) {
  return unwrapData(
    http.post("/llm/agent-platform/tasks/pause", {
      task_id: body.taskId,
      bot_id: body.botId,
      group_id: body.groupId,
      user_id: body.userId,
      paused: body.paused,
    }),
  );
}

export async function cancelAgentTask(body: AgentTaskTarget) {
  return unwrapData(
    http.post("/llm/agent-platform/tasks/cancel", {
      task_id: body.taskId,
      bot_id: body.botId,
      group_id: body.groupId,
      user_id: body.userId,
    }),
  );
}

export async function createAgentReminder(body: {
  botId: number;
  groupId: number;
  userId: number;
  text: string;
  runAt: number;
}) {
  return unwrapData(
    http.post("/llm/agent-platform/tasks/reminder", {
      bot_id: body.botId,
      group_id: body.groupId,
      user_id: body.userId,
      text: body.text,
      run_at: body.runAt,
    }),
  ) as Promise<Record<string, unknown>>;
}

export async function fetchAgentToolsCatalog() {
  return unwrapData(http.get("/llm/agent-platform/tools")) as Promise<{
    items: Array<Record<string, unknown>>;
    count: number;
    policy?: Record<string, unknown>;
  }>;
}
