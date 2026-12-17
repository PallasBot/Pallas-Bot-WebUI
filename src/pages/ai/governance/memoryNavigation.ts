export const MEMORY_VIEWS = [
  { id: "records", label: "记忆查询", to: "/ai/memory" },
  { id: "timeline", label: "记忆流", to: "/ai/memory?view=timeline" },
  { id: "people", label: "人物与关系", to: "/ai/memory?view=people" },
  { id: "preferences", label: "对话约束与回顾", to: "/ai/memory?view=preferences" },
  { id: "settings", label: "记忆设置", to: "/ai/memory?view=settings" },
] as const;

export const MEMORY_ACTIONS = [
  { id: "graph", label: "知识图谱", to: "/ai/memory?view=graph" },
  { id: "maintenance", label: "记忆检修", to: "/ai/memory?view=maintenance" },
] as const;

export const MEMORY_MAINTENANCE_PANELS = [
  { id: "overview", label: "索引与抽取" },
  { id: "tuning", label: "检索调优" },
  { id: "trash", label: "回收站" },
  { id: "import", label: "导入导出" },
] as const;

export const MEMORY_GRAPH_PANELS = [
  { id: "graph", label: "图谱视图" },
  { id: "categories", label: "分类" },
] as const;

const PANEL_VIEW = {
  episodes: "records",
  entities: "records",
  edges: "records",
  preferences: "preferences",
  timeline: "timeline",
  graph: "graph",
  categories: "graph",
  overview: "maintenance",
  tuning: "maintenance",
  trash: "maintenance",
  import: "maintenance",
  scopes: "maintenance",
} as const;

export type MemoryPanel = keyof typeof PANEL_VIEW;
export type MemoryView = (typeof PANEL_VIEW)[MemoryPanel] | "people" | "settings";

export function memoryPanelFromSearch(params: URLSearchParams): MemoryPanel {
  const panel = params.get("panel");
  // Links made by older versions may put the panel under a different view.
  if (panel && Object.hasOwn(PANEL_VIEW, panel)) return panel as MemoryPanel;
  switch (params.get("view")) {
    case "preferences": return "preferences";
    case "timeline": return "timeline";
    case "graph": return "graph";
    case "maintenance": return "overview";
    default: return "episodes";
  }
}

export function memoryViewFromSearch(search: string | URLSearchParams): MemoryView {
  const params = new URLSearchParams(search);
  if (params.get("view") === "settings") return "settings";
  if (params.get("view") === "people") return "people";
  if (params.get("view") === "timeline") return "timeline";
  return PANEL_VIEW[memoryPanelFromSearch(params)];
}

export function memoryPanelSearch(current: URLSearchParams, panel: MemoryPanel): URLSearchParams {
  const params = new URLSearchParams(current);
  const view = PANEL_VIEW[panel];
  if (view === "records") params.delete("view");
  else params.set("view", view);
  if (panel === "episodes" || panel === "overview" || panel === "preferences" || panel === "graph" || panel === "timeline") {
    params.delete("panel");
  } else {
    params.set("panel", panel);
  }
  return params;
}
export function memorySettingsLink(search: string | URLSearchParams, hash = ""): string {
  const source = new URLSearchParams(search);
  const params = new URLSearchParams({ view: "settings" });
  for (const key of ["bot", "group", "scene"]) {
    const value = source.get(key);
    if (value) params.set(key, value);
  }
  return `/ai/memory?${params.toString()}${hash ? `#${hash}` : ""}`;
}
