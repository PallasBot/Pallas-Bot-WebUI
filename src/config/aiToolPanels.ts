import { ListChecks, Search, Server, Shield } from "lucide-react";

export const AI_TOOL_PANELS = [
  { key: "catalog", label: "工具目录", icon: ListChecks },
  { key: "policy", label: "调用规则", icon: Shield },
  { key: "mcp", label: "MCP 服务器", icon: Server },
  { key: "search", label: "联网搜索", icon: Search },
] as const;

export type AiToolPanel = (typeof AI_TOOL_PANELS)[number]["key"];

export function aiToolPanel(value: string | null): AiToolPanel {
  return AI_TOOL_PANELS.find(panel => panel.key === value)?.key ?? "catalog";
}
