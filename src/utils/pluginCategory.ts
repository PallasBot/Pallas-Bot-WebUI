import type { OfficialExtensionRow, PluginRow } from "@/api/pallasTypes";
import { pluginResolvedId } from "@/utils/pluginDisplayMeta";

export type PluginCategory = "core" | "official" | "community" | "nonebot" | "local";

export function pluginCategory(plugin: PluginRow, official: OfficialExtensionRow[] = []): PluginCategory {
  const source = (plugin.plugin_source || "").trim();
  if (source === "core" || source === "main" || source === "bundled") return "core";
  if (source === "community") return "community";
  if (source === "nonebot") return "nonebot";

  const pluginId = plugin.name.trim();
  const isOfficial =
    source === "official" ||
    source === "extra" ||
    official.some((item) => item.package === pluginId) ||
    official.some((item) => (item.plugin_ids || []).some((pid) => pid === pluginId));
  if (isOfficial) return "official";

  return "local";
}

export const PLUGIN_LIST_CATEGORY_TABS: Array<{
  id: PluginCategory | "all";
  label: string;
}> = [
  { id: "all", label: "全部" },
  { id: "core", label: "内置" },
  { id: "official", label: "官方" },
  { id: "community", label: "社区" },
  { id: "nonebot", label: "NoneBot" },
  { id: "local", label: "本地" },
];


const PLUGIN_GROUPS = [
  { id: "favorites", label: "收藏" },
  ...PLUGIN_LIST_CATEGORY_TABS.flatMap(({ id, label }) => id === "all" ? [] : [{ id, label }]),
] as const;

export function groupPluginsBySource(
  rows: readonly PluginRow[],
  favorites: ReadonlySet<string>,
  official: OfficialExtensionRow[] = [],
) {
  const groups = PLUGIN_GROUPS.map(({ id, label }) => ({ id, label, rows: [] as PluginRow[] }));
  const byId = new Map(groups.map((group) => [group.id, group]));
  for (const row of rows) {
    const category = favorites.has(pluginResolvedId(row)) ? "favorites" : pluginCategory(row, official);
    byId.get(category)?.rows.push(row);
  }
  return groups.filter(({ rows }) => rows.length > 0);
}
