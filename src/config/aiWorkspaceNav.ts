import { Brain, ChartNoAxesCombined, GitBranch, GraduationCap, LayoutDashboard, ListTodo, MessagesSquare, Server, Smile, UsersRound } from "lucide-react";
import type { MainNavItem } from "@/config/mainNav";
import { aiConfigSectionPath, aiDialoguePanelFromSearch, type AiDialoguePanel } from "@/config/aiConfigSections";
import { aiObservationMeta, aiObservationSectionFromPath } from "@/config/aiObservationSections";

export const AI_WORKSPACE_ITEMS: MainNavItem[] = [
  { to: "/ai/config/provider", label: "AI 配置", section: "基础配置", icon: Server },
  { to: "/ai/learning", label: "学习", section: "学习与记忆", icon: GraduationCap },
  { to: "/ai/memory", label: "记忆", section: "学习与记忆", icon: Brain },
  { to: "/ai/people", label: "人物", section: "学习与记忆", icon: UsersRound },
  { to: "/ai/sticker-labels", label: "表情标注", section: "学习与记忆", icon: Smile },
  { to: "/ai/overview", label: "运行概览", section: "AI 观测", icon: LayoutDashboard },
  { to: "/ai/tasks", label: "任务", section: "AI 观测", icon: ListTodo },
  { to: "/ai/statistics", label: "用量统计", section: "AI 观测", icon: ChartNoAxesCombined },
  { to: "/ai/session", label: "会话记录", section: "AI 观测", icon: MessagesSquare },
  { to: "/ai/diagnostics", label: "回复诊断", section: "AI 观测", icon: GitBranch },
];

export function isAiWorkspace(pathname: string): boolean {
  return pathname === "/ai" || pathname.startsWith("/ai/");
}

export const AI_PROVIDER_PANELS = ["upstream", "tasks", "runtime", "routing"] as const;
export type AiProviderPanel = (typeof AI_PROVIDER_PANELS)[number];

export function aiProviderPanel(search: string | URLSearchParams): AiProviderPanel {
  const panel = new URLSearchParams(search).get("panel");
  return AI_PROVIDER_PANELS.find((item) => item === panel) ?? "upstream";
}

const PROVIDER_NAV: ReadonlyArray<{ id: AiProviderPanel; label: string }> = [
  { id: "upstream", label: "模型与服务商" },
  { id: "runtime", label: "Ollama 运行" },
  { id: "routing", label: "Ollama 分档" },
];
const DIALOGUE_NAV: ReadonlyArray<{ id: AiDialoguePanel; label: string }> = [
  { id: "form", label: "接话策略" },
  { id: "session", label: "会话设置" },
];
const KNOWLEDGE_NAV: ReadonlyArray<{ id: AiDialoguePanel; label: string }> = [
  { id: "arknights", label: "方舟知识库" },
  { id: "sources", label: "语料源" },
];

export function aiConfigPanelNav(section: string, search: string) {
  if (section === "provider") {
    const panel = aiProviderPanel(search);
    if (panel === "tasks") return [];
    return PROVIDER_NAV.map(({ id, label }) => ({
      label, to: aiConfigSectionPath(section, id === "upstream" ? undefined : id), active: id === panel,
    }));
  }
  if (section !== "dialogue") return [];
  const selected = aiDialoguePanelFromSearch(search);
  const panel = selected === "raw" ? "form" : selected;
  if (panel === "tools" || panel === "search") return [];
  return (panel === "arknights" || panel === "sources" ? KNOWLEDGE_NAV : DIALOGUE_NAV).map(({ id, label }) => ({
    label, to: aiConfigSectionPath(section, id === "form" ? undefined : id), active: id === panel,
  }));
}

export function activeAiWorkspaceItem(pathname: string, search: string): MainNavItem | undefined {
  const path = pathname.replace(/\/$/, "");
  if (!isAiWorkspace(path)) return undefined;
  let target = path;
  if (path === "/ai/config") {
    target = "/ai/config/provider";
  } else if (path.startsWith("/ai/config")) {
    target = "/ai/config/provider";
  } else if (path === "/ai/governance") {
    const tab = new URLSearchParams(search).get("tab");
    target = tab === "style" ? "/ai/learning" : tab === "people" ? "/ai/people" : tab === "memory" ? "/ai/memory" : "/ai/diagnostics";
  } else if (path === "/ai/memory" && new URLSearchParams(search).get("view") === "people") {
    target = "/ai/people";
  } else if (path === "/ai/persona") {
    target = "/ai/learning";
  } else {
    const observation = aiObservationSectionFromPath(path);
    if (observation) target = "/ai/" + (observation === "logs" ? "overview" : observation);
  }
  return AI_WORKSPACE_ITEMS.find((item) => item.to === target);
}

const AI_SCOPE_KEYS = ["bot", "group", "scene"] as const;
const GROUP_SCOPE_ROUTES = new Set([
  "/ai/learning", "/ai/memory", "/ai/people", "/ai/diagnostics",
  "/ai/governance", "/ai/persona", // 旧入口仍能带范围跳转
  "/ai/config/persona", "/ai/config/memory", // 仅这两块配置包含分群操作
]);

export function aiRouteUsesScope(pathname: string, search = ""): boolean {
  const path = pathname.replace(/\/$/, "").toLowerCase();
  if (GROUP_SCOPE_ROUTES.has(path)) return true;
  // 旧「对话策略 → 记忆」链接现在仍会打开可按群检查的向量区域。
  if (path === "/ai/config/dialogue" && new URLSearchParams(search).get("panel") === "memory") return true;
  const section = aiObservationSectionFromPath(path);
  return section !== null && Boolean(aiObservationMeta(section).scope);
}

/** 只记住上一个有效页面的共享范围，不记页签、筛选或页内锚点。 */
export function aiScopeSearch(search: string): string {
  const from = new URLSearchParams(search);
  const scope = new URLSearchParams();
  for (const key of AI_SCOPE_KEYS) {
    const value = from.get(key);
    if (value) scope.set(key, value);
  }
  return scope.toString();
}

export function aiRouteUsesSharedGroup(pathname: string, search = ""): boolean {
  return aiObservationSectionFromPath(pathname) !== "session" && aiRouteUsesScope(pathname, search);
}

function splitHref(href: string) {
  const hashAt = href.indexOf("#");
  const hash = hashAt < 0 ? "" : href.slice(hashAt);
  const beforeHash = hashAt < 0 ? href : href.slice(0, hashAt);
  const queryAt = beforeHash.indexOf("?");
  return {
    pathname: queryAt < 0 ? beforeHash : beforeHash.slice(0, queryAt),
    search: queryAt < 0 ? "" : beforeHash.slice(queryAt),
    hash,
  };
}

function joinHref(pathname: string, params: URLSearchParams, hash: string): string {
  return `${pathname}${params.size ? `?${params.toString()}` : ""}${hash}`;
}

/** 清理带旧范围参数的全局页链接，保留该页自己的 query、hash。 */
export function canonicalAiHref(href: string): string {
  const { pathname, search, hash } = splitHref(href);
  if (!isAiWorkspace(pathname) || aiRouteUsesSharedGroup(pathname, search)) return href;
  const keys = aiObservationSectionFromPath(pathname) === "session" ? ["group", "scene"] : AI_SCOPE_KEYS;
  const params = new URLSearchParams(search);
  if (!keys.some((key) => params.has(key))) return href;
  for (const key of keys) params.delete(key);
  return joinHref(pathname, params, hash);
}

/** 只有声明需要范围的目标页才继承；显式范围视作一组，不与旧群混用。 */
export function aiWorkspaceLink(to: string, pathname: string, search: string, rememberedScope = ""): string {
  const { pathname: target, search: targetSearch, hash } = splitHref(to);
  if (!aiRouteUsesScope(target, targetSearch)) return canonicalAiHref(to);
  if (!isAiWorkspace(pathname)) return to;
  const next = new URLSearchParams(targetSearch);
  if (AI_SCOPE_KEYS.some((key) => next.has(key))) return canonicalAiHref(to);
  const fromSession = aiObservationSectionFromPath(pathname) === "session";
  const current = new URLSearchParams(search);
  const remembered = new URLSearchParams(rememberedScope);
  // Session location only owns its account; restore the last group only for that same account.
  const source = fromSession
    ? current.get("bot") === remembered.get("bot") && current.has("bot")
      ? remembered : new URLSearchParams(current.has("bot") ? { bot: current.get("bot")! } : {})
    : new URLSearchParams(aiRouteUsesScope(pathname, search) ? aiScopeSearch(search) : rememberedScope);
  for (const key of AI_SCOPE_KEYS) {
    const value = source.get(key);
    if (value) next.set(key, value);
  }
  return canonicalAiHref(joinHref(target, next, hash));
}

/** Session tabs own the conversation type; legacy group/scene scope does not apply. */
export function canonicalSessionSearch(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.has("group") && !params.has("scene")) return search;
  params.delete("group");
  params.delete("scene");
  return params.size ? `?${params.toString()}` : "";
}
