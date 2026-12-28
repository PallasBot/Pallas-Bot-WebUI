import { BookOpen, Brain, Gauge, History, MessagesSquare, Server, Settings2, Smile, UserRound, Wrench } from "lucide-react";
import type { ConsoleNavIconId } from "@/config/consoleNavIcons";

export interface AiConfigSectionDef {
  id: string;
  label: string;
  lead: string;
  icon: ConsoleNavIconId;
}

/**
 * AI 配置一级分段（顶栏 Select）。
 * URL 仍用 id（如 dialogue），改展示文案不影响深链。
 */
export const AI_CONFIG_SECTIONS: AiConfigSectionDef[] = [
  {
    id: "provider",
    label: "模型与服务商",
    lead: "接入云端模型或本机 Ollama，再到「任务编排」为不同任务选择模型",
    icon: "server",
  },
  {
    id: "dialogue",
    label: "对话策略",
    lead: "设置牛牛何时接话、带多少上下文，以及怎样延续会话",
    icon: "sparkles",
  },
  {
    id: "persona",
    label: "人格配置",
    lead: "设置牛牛的默认人设，也可以为指定群聊单独调整",
    icon: "sparkles",
  },
  {
    id: "budget",
    label: "调用限额",
    lead: "设置每日调用次数、Token 用量和单次上下文长度上限",
    icon: "sliders",
  },
  ];

export type AiConfigSectionId = (typeof AI_CONFIG_SECTIONS)[number]["id"];

/** 旧分区 id → 现行分区；media 是独立页面的迁移哨兵。 */
const LEGACY_SECTION_ALIASES: Record<string, AiConfigSectionId> = {
  media: "media",
  model: "provider",
  runtime: "provider",
  routing: "provider",
  strategy: "dialogue",
  knowledge: "dialogue",
  connection: "media",
  capabilities: "media",
  draw: "media",
  ncm: "media",
};

/** 旧分区 → 合并段内默认子面板（供深链） */
export const LEGACY_SECTION_DEFAULT_PANEL: Record<string, string> = {
  strategy: "form",
  knowledge: "arknights",
  connection: "service",
  capabilities: "assets",
  draw: "draw",
  ncm: "ncm",
};

/** @deprecated 侧栏已收口为 AI_SIDEBAR_NAV；保留供旧链接与迁移识别 */
export interface AiTopLevelNavDef {
  id: "home" | "config";
  label: string;
  lead: string;
  icon: ConsoleNavIconId;
  path: string;
}

/** @deprecated 侧栏已收口为 AI_SIDEBAR_NAV；保留供旧链接与迁移识别 */
export const AI_TOP_LEVEL_NAV: AiTopLevelNavDef[] = [
  {
    id: "home",
    label: "AI 观测",
    lead: "看用量、会话与日志；调参数请到 AI 配置",
    icon: "dashboard",
    path: "/ai/overview",
  },
  {
    id: "config",
    label: "大模型配置",
    lead: "接模型、调群聊策略、管预算与限制",
    icon: "sparkles",
    path: "/ai/config/provider",
  },
];

const SECTION_BY_ID = new Map(AI_CONFIG_SECTIONS.map((s) => [s.id, s]));
const SECTION_IDS = new Set<string>(AI_CONFIG_SECTIONS.map((s) => s.id));

export const AI_CONFIG_SECTION_PATHS = AI_CONFIG_SECTIONS.map((s) => aiConfigSectionPath(s.id));
export const AI_TOP_LEVEL_PATHS = AI_TOP_LEVEL_NAV.map((s) => s.path);

/** AI 配置主入口（默认落在「接入」） */
export const AI_CONFIG_SIDEBAR_PATH = "/ai/config/provider";

export const AI_CONFIG_HUB_LEAD = "选择要配置的分段";

/** 扩展日志已迁入 AI 观测 */
export const AI_CONFIG_LOGS_REDIRECT = "/ai/logs";

export function aiConfigSectionPath(id: AiConfigSectionId, panel?: string): string {
  const base = `/ai/config/${id}`;
  if (!panel) return base;
  return `${base}?panel=${encodeURIComponent(panel)}`;
}

export const AI_CONFIG_MAIN_NAV_ITEM =
  AI_TOP_LEVEL_NAV.find((item) => item.id === "config") ?? AI_TOP_LEVEL_NAV[AI_TOP_LEVEL_NAV.length - 1];

/** 兼容旧 ?tab= / ?section= 与非法值；旧的 runtime 分区已并入 AI 首页。 */
export function normalizeAiConfigSection(raw: unknown): AiConfigSectionId {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (SECTION_IDS.has(s)) return s as AiConfigSectionId;
  if (s && LEGACY_SECTION_ALIASES[s]) return LEGACY_SECTION_ALIASES[s];
  return "provider";
}

/** 从旧路径段解析合并后的默认子面板。 */
export function legacyAiConfigPanel(raw: unknown): string | undefined {
  const s = typeof raw === "string" ? raw.trim() : "";
  return s ? LEGACY_SECTION_DEFAULT_PANEL[s] : undefined;
}

/** 旧运行态分区已并入 AI 观测 · 统计。媒体启停见独立媒体页。 */
export const AI_CONFIG_LEGACY_RUNTIME_REDIRECT = "/ai/overview";

/** 牛格观测已迁入 AI 历史 · 群维护工作区。 */
export const AI_PERSONA_OBSERVE_REDIRECT = "/ai/session";

export function aiConfigSectionMeta(id: AiConfigSectionId): AiConfigSectionDef {
  return SECTION_BY_ID.get(id) ?? AI_CONFIG_SECTIONS[0];
}

export function aiConfigSectionPathFromRoute(path: string): AiConfigSectionId | null {
  const m = (path || "").match(/^\/ai\/config\/([^/]+)\/?$/);
  if (!m) return null;
  return normalizeAiConfigSection(m[1]);
}

export const AI_DIALOGUE_PANELS = [
  "form", "raw", "session", "arknights", "sources", "tools", "search",
] as const;
export type AiDialoguePanel = (typeof AI_DIALOGUE_PANELS)[number];
const AI_DIALOGUE_PANEL_SET: ReadonlySet<string> = new Set(AI_DIALOGUE_PANELS);

export function aiDialoguePanelFromSearch(search: string | URLSearchParams): AiDialoguePanel {
  const panel = new URLSearchParams(search).get("panel") ?? "";
  return AI_DIALOGUE_PANEL_SET.has(panel) ? panel as AiDialoguePanel : "form";
}

export const AI_CONFIG_ROUTE_ITEMS = [
  { id: "models", label: "模型", icon: Server, path: "/ai/config/provider" },
  { id: "dialogue", label: "对话", icon: MessagesSquare, path: "/ai/config/dialogue" },
  { id: "persona", label: "人格", icon: UserRound, path: "/ai/config/persona" },
  { id: "session", label: "会话", icon: History, path: "/ai/config/session" },
  { id: "memory", label: "记忆", icon: Brain, path: "/ai/config/memory" },
  { id: "tools", label: "工具", icon: Wrench, path: "/ai/config/tools" },
  { id: "knowledge", label: "知识库", icon: BookOpen, path: "/ai/config/knowledge" },
  { id: "sticker", label: "表情", icon: Smile, path: "/ai/config/sticker" },
  { id: "budget", label: "限额", icon: Gauge, path: "/ai/config/budget" },
  { id: "advanced", label: "高级", icon: Settings2, path: "/ai/config/advanced" },
] as const;

type ConfigRouteId = (typeof AI_CONFIG_ROUTE_ITEMS)[number]["id"];

export const AI_CONFIG_ROUTE_REDIRECTS: Record<string, string> = {
  search: "/ai/config/tools?panel=search",
  learning: "/ai/config/budget",
  diagnostics: "/ai/config/advanced#adv-request",
  media: "/ai/config/advanced#adv-drink",
};

export function resolveConfigSection(rawSection: string | undefined, search: string): ConfigRouteId | null {
  const raw = String(rawSection || "").trim().toLowerCase();
  const panel = new URLSearchParams(search).get("panel");
  if (raw === "logs") return null;
  if (!raw || raw === "provider" || raw === "models") return "models";
  if (raw === "dialogue") {
    if (panel === "session") return "session";
    if (panel === "memory") return "memory";
    if (panel === "search" || panel === "tools") return "tools";
    if (panel === "arknights" || panel === "sources") return "knowledge";
    if (panel === "budget") return "budget";
    if (panel === "raw" || panel === "advanced") return "advanced";
    return "dialogue";
  }
  if (raw === "search") return "tools";
  if (raw === "learning") return "budget";
  if (raw === "diagnostics" || raw === "media") return "advanced";
  return AI_CONFIG_ROUTE_ITEMS.find((item) => item.id === raw)?.id ?? "models";
}
