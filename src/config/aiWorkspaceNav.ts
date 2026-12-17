import { Brain, ChartNoAxesCombined, GitBranch, GraduationCap, LayoutDashboard, MessagesSquare, Server, Smile } from "lucide-react";
import type { MainNavItem } from "@/config/mainNav";
import { aiConfigSectionPath, aiDialoguePanelFromSearch, type AiDialoguePanel } from "@/config/aiConfigSections";
import { aiObservationSectionFromPath } from "@/config/aiObservationSections";

export const AI_WORKSPACE_ITEMS: MainNavItem[] = [
  { to: "/ai/config/provider", label: "AI 配置", section: "基础配置", icon: Server },
  { to: "/ai/learning", label: "学习", section: "学习与记忆", icon: GraduationCap },
  { to: "/ai/memory", label: "记忆", section: "学习与记忆", icon: Brain },
  { to: "/ai/sticker-labels", label: "表情标注", section: "学习与记忆", icon: Smile },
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

/** Session tabs own the conversation type; legacy group/scene scope does not apply. */
export function canonicalSessionSearch(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.has("group") && !params.has("scene")) return search;
  params.delete("group");
  params.delete("scene");
  return params.size ? `?${params.toString()}` : "";
}

/** 在学习、记忆、治理与观测间保留实例/群；不带走上个页面的视图筛选。 */
export function aiWorkspaceLink(to: string, pathname: string, search: string): string {
  const scoped = (path: string) => aiObservationSectionFromPath(path) !== null
    || ["/ai/governance", "/ai/diagnostics", "/ai/learning", "/ai/memory", "/ai/sticker-labels"].includes(path.replace(/\/$/, ""))
    || path.startsWith("/ai/config");
  const hashAt = to.indexOf("#");
  const hash = hashAt < 0 ? "" : to.slice(hashAt);
  const [targetPath, targetSearch = ""] = (hashAt < 0 ? to : to.slice(0, hashAt)).split("?", 2);
  const targetsSession = aiObservationSectionFromPath(targetPath) === "session";
  const startsAtSession = aiObservationSectionFromPath(pathname) === "session";
  if (!scoped(targetPath) || !scoped(pathname)) {
    return targetsSession ? targetPath + canonicalSessionSearch(targetSearch ? `?${targetSearch}` : "") + hash : to;
  }
  const source = new URLSearchParams(startsAtSession ? canonicalSessionSearch(search) : search);
  const scope = new URLSearchParams(targetSearch);
  if (targetsSession) {
    scope.delete("group");
    scope.delete("scene");
    const account = source.get("bot");
    if (account && !scope.has("bot")) scope.set("bot", account);
  } else {
    for (const key of ["bot", "group", "scene"]) {
      const value = source.get(key);
      if (value) scope.set(key, value);
    }
  }
  return `${targetPath}${scope.size ? `?${scope.toString()}` : ""}${hash}`;
}
