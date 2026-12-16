import {
  ArrowLeft, BookOpen, Brain, ChartNoAxesCombined, ClipboardList, Gauge, GitBranch, GraduationCap,
  LayoutDashboard, ListTodo, MessagesSquare, Search, Server, UserRound, Wrench,
} from "lucide-react";
import type { MainNavItem } from "@/config/mainNav";
import { aiConfigSectionPath, aiDialoguePanelFromSearch, type AiDialoguePanel } from "@/config/aiConfigSections";
import { aiObservationSectionFromPath } from "@/config/aiObservationSections";

export const AI_WORKSPACE_BACK: MainNavItem = {
  label: "返回控制台", icon: ArrowLeft, section: "", to: "/",
};

export const AI_WORKSPACE_ITEMS: MainNavItem[] = [
  { to: "/ai/config/provider", label: "模型与提供方", section: "基础配置", icon: Server },
  { to: "/ai/config/provider?panel=tasks", label: "任务编排", section: "基础配置", icon: ListTodo },
  { to: "/ai/config/persona", label: "人格配置", section: "基础配置", icon: UserRound },
  { to: "/ai/config/dialogue", label: "对话策略", section: "基础配置", icon: ClipboardList },
  { to: "/ai/config/budget", label: "调用限额", section: "基础配置", icon: Gauge },
  { to: "/ai/config/dialogue?panel=tools", label: "工具与 MCP", section: "能力配置", icon: Wrench },
  { to: "/ai/config/dialogue?panel=search", label: "联网搜索", section: "能力配置", icon: Search },
  { to: "/ai/config/dialogue?panel=arknights", label: "知识库与语料", section: "能力配置", icon: BookOpen },
  { to: "/ai/learning", label: "学习", section: "学习与记忆", icon: GraduationCap },
  { to: "/ai/memory", label: "记忆", section: "学习与记忆", icon: Brain },
  { to: "/ai/overview", label: "运行概览", section: "AI 观测", icon: LayoutDashboard },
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
  { id: "upstream", label: "模型与提供方" },
  { id: "runtime", label: "Ollama 运行" },
  { id: "routing", label: "Ollama 分档" },
];
const DIALOGUE_NAV: ReadonlyArray<{ id: AiDialoguePanel; label: string }> = [
  { id: "form", label: "接话策略" },
  { id: "session", label: "会话设置" },
  { id: "budget", label: "上下文长度" },
  { id: "memory", label: "记忆与向量设置" },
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
  } else if (path === "/ai/config/provider") {
    if (aiProviderPanel(search) === "tasks") target += "?panel=tasks";
  } else if (path === "/ai/config/dialogue") {
    const panel = aiDialoguePanelFromSearch(search);
    if (panel === "tools" || panel === "search") target += `?panel=${panel}`;
    if (panel === "arknights" || panel === "sources") target += "?panel=arknights";
  } else if (path === "/ai/governance") {
    const tab = new URLSearchParams(search).get("tab");
    target = tab === "style" ? "/ai/learning" : tab === "memory" || tab === "people" ? "/ai/memory" : "/ai/diagnostics";
  } else if (path === "/ai/people") {
    target = "/ai/memory";
  } else if (path === "/ai/persona") {
    target = "/ai/learning";
  } else {
    const observation = aiObservationSectionFromPath(path);
    if (observation) target = "/ai/" + (observation === "tasks" || observation === "logs" ? "overview" : observation);
  }
  return AI_WORKSPACE_ITEMS.find((item) => item.to === target);
}

/** 在学习、记忆、治理与观测间保留实例/群；不带走上个页面的视图筛选。 */
export function aiWorkspaceLink(to: string, pathname: string, search: string): string {
  const scoped = (path: string) => aiObservationSectionFromPath(path) !== null
    || ["/ai/governance", "/ai/diagnostics", "/ai/learning", "/ai/memory", "/ai/config/persona"].includes(path.replace(/\/$/, ""));
  const [targetPath, targetSearch = ""] = to.split("?", 2);
  if (!scoped(targetPath) || !scoped(pathname)) return to;
  const source = new URLSearchParams(search);
  const scope = new URLSearchParams(targetSearch);
  for (const key of ["bot", "group", "scene"]) {
    const value = source.get(key);
    if (value) scope.set(key, value);
  }
  return scope.size ? `${targetPath}?${scope.toString()}` : to;
}
