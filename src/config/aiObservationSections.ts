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
    lead: "查看模型请求量、平均耗时、缓存用量和费用。",
    path: "/ai/overview",
  },
  {
    id: "statistics",
    label: "用量统计",
    lead: "查看指定日期的 Token 用量、费用、检索和调用记录。",
    path: "/ai/statistics",
  },
  {
    id: "session",
    label: "会话",
    lead: "查看所选 Bot 和群聊的会话、标注与纠错，也可试聊或清空上下文。",
    path: "/ai/session",
    scope: { bot: true, group: true },
  },
  {
    id: "tasks",
    label: "AI 提醒",
    lead: "查看提醒、会话唤醒及历史任务记录；Bot 的其他后台任务不在此页。",
    path: "/ai/tasks",
    scope: { bot: true, group: true },
  },
  {
    id: "logs",
    label: "日志",
    lead: "媒体等扩展服务的运行日志。",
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
  return AI_OBSERVATION_SECTIONS.find(({ path }) => matches(path))?.id ?? null;
}

export function aiObservationMeta(id: AiObservationSectionId): AiObservationSectionMeta {
  return AI_OBSERVATION_SECTIONS.find((s) => s.id === id) ?? AI_OBSERVATION_SECTIONS[0];
}
