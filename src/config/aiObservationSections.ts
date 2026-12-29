/** AI 观测页分段（工具条 Select，对齐协议连接 / AI 配置） */

export type AiObservationSectionId = "overview" | "statistics" | "session" | "tasks" | "logs";

/** 顶栏 Bot / 群过滤；未声明则不显示对应输入。 */
export type AiObservationScopeNeeds = {
  bot?: boolean;
  group?: boolean;
};

export type AiObservationSectionMeta = {
  id: AiObservationSectionId;
  label: string;
  lead: string;
  path: string;
  scope?: AiObservationScopeNeeds;
};

export const AI_OBSERVATION_DEFAULT_PATH = "/ai/overview";

export const AI_OBSERVATION_SECTIONS: readonly AiObservationSectionMeta[] = [
  {
    id: "overview",
    label: "运行概览",
    lead: "查看模型请求量、耗时、缓存与费用",
    path: "/ai/overview",
  },
  {
    id: "statistics",
    label: "用量统计",
    lead: "查看 Token、费用、检索与调用统计",
    path: "/ai/statistics",
  },
  {
    id: "session",
    label: "会话",
    lead: "查看会话记录与回复评价",
    path: "/ai/session",
    scope: { bot: true },
  },
  {
    id: "tasks",
    label: "任务",
    lead: "",
    path: "/tasks",
    scope: { bot: true, group: true },
  },
  {
    id: "logs",
    label: "日志",
    lead: "扩展服务运行日志",
    path: "/ai/logs",
  },
] as const;

export function aiObservationSectionPath(id: AiObservationSectionId): string {
  return AI_OBSERVATION_SECTIONS.find((s) => s.id === id)?.path ?? AI_OBSERVATION_DEFAULT_PATH;
}

export function aiObservationSectionFromPath(pathname: string): AiObservationSectionId | null {
  const p = pathname.replace(/\/$/, "") || "/";
  const matches = (base: string) => p === base || p.startsWith(`${base}/`);
  if (p === "/ai" || matches("/ai/home") || matches("/ai/wizard")) return "overview";
  if (matches("/ai/history")) return "session";
  if (matches("/ai/tasks")) return "tasks";
  return AI_OBSERVATION_SECTIONS.find(({ path }) => matches(path))?.id ?? null;
}

export function aiObservationMeta(id: AiObservationSectionId): AiObservationSectionMeta {
  return AI_OBSERVATION_SECTIONS.find((s) => s.id === id) ?? AI_OBSERVATION_SECTIONS[0];
}

export const AI_TASK_TABS = [
  { value: "media", label: "媒体任务" },
  { value: "turns", label: "聊天回合" },
  { value: "repeater", label: "复读记录" },
  { value: "reminders", label: "AI 提醒" },
] as const;

export function readAiTaskTab(params: URLSearchParams) {
  return AI_TASK_TABS.find(item => item.value === params.get("tab"))?.value ?? "media";
}
