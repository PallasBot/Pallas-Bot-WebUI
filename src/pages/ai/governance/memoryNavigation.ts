export const MEMORY_VIEWS = [
  { id: "records", label: "记忆查询", to: "/ai/memory" },
  { id: "preferences", label: "偏好与摘要", to: "/ai/memory?view=preferences" },
  { id: "graph", label: "知识图谱", to: "/ai/memory?view=graph" },
  { id: "people", label: "人物与关系", to: "/ai/memory?view=people" },
  { id: "maintenance", label: "数据维护", to: "/ai/memory?view=maintenance" },
] as const;

export type MemoryView = (typeof MEMORY_VIEWS)[number]["id"];

export const MEMORY_PANELS = {
  records: [{ id: "episodes", label: "记忆查询" }],
  preferences: [{ id: "preferences", label: "偏好与摘要" }],
  graph: [
    { id: "graph", label: "图谱视图" },
    { id: "entities", label: "实体" },
    { id: "edges", label: "关系" },
    { id: "categories", label: "分类" },
  ],
  maintenance: [
    { id: "overview", label: "分层与抽取" },
    { id: "trash", label: "回收站" },
    { id: "import", label: "导入与导出" },
    { id: "scopes", label: "记忆范围" },
  ],
} as const;

export type MemoryDataView = keyof typeof MEMORY_PANELS;
export type MemoryPanel = (typeof MEMORY_PANELS)[MemoryDataView][number]["id"];

export function memoryViewFromSearch(search: string | URLSearchParams): MemoryView {
  const value = new URLSearchParams(search).get("view");
  return MEMORY_VIEWS.find(({ id }) => id === value)?.id ?? "records";
}

export function memoryPanelFromSearch(view: MemoryDataView, params: URLSearchParams): MemoryPanel {
  const panels = MEMORY_PANELS[view];
  return panels.find(({ id }) => params.get("panel") === id)?.id ?? panels[0].id;
}
