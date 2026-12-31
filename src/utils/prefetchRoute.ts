/** 路由懒加载 chunk 预热：导航悬停/聚焦/触摸时提前拉取对应页面模块。 */
import { memoryViewFromSearch } from "@/pages/ai/governance/memoryNavigation";

type RouteLoader = () => Promise<unknown>;

const ROUTE_CHUNKS: Record<string, RouteLoader[]> = {
  "/": [() => import("@/pages/HomePage")],
  "/charts": [() => import("@/pages/ChartsPage")],
  "/repeater": [() => import("@/pages/RepeaterPage")],
  "/tasks": [() => import("@/pages/TasksWorkspacePage")],
  "/settings": [() => import("@/pages/SettingsPage")],
  "/blacklist": [() => import("@/pages/BlacklistPage")],
  "/inbound-filter": [() => import("@/pages/InboundFilterPage")],
  "/logs": [() => import("@/pages/LogsPage")],
  "/log-errors": [() => import("@/pages/LogErrorsPage")],
  "/instances": [() => import("@/pages/InstancesPage")],
  "/protocol": [
    () => import("@/pages/ProtocolPage"),
    () => import("@/pages/protocol/ProtocolAccountsTab"),
  ],
  "/plugins": [() => import("@/pages/PluginsPage")],
  "/plugin-store": [() => import("@/pages/PluginStorePage")],
  "/friends-groups": [() => import("@/pages/FriendsGroupsPage")],
  "/database": [() => import("@/pages/DatabasePage")],
  "/database/backups": [() => import("@/pages/DatabaseBackupsPage")],
  "/files": [() => import("@/pages/FileManagerPage")],
  "/data-packs": [() => import("@/pages/DataPacksPage")],
  "/community": [() => import("@/pages/CommunityPage")],
  "/community-gallery": [() => import("@/pages/CommunityPage")],
  "/preferences": [() => import("@/pages/PreferencesPage")],
  "/setup": [() => import("@/pages/SetupWizardPage")],
  "/update": [() => import("@/pages/UpdatePage")],
  "/media": [() => import("@/pages/media/MediaPage")],
};

const AI_STATISTICS_CHUNKS = [
  () => import("@/pages/ai/AiObservationLayout"),
  () => import("@/pages/ai/AiStatisticsPage"),
];

const AI_OBSERVATION_CHUNKS: Record<string, RouteLoader[]> = {
  "/ai/overview": AI_STATISTICS_CHUNKS,
  "/ai/statistics": AI_STATISTICS_CHUNKS,
  "/ai/session": [() => import("@/pages/ai/AiObservationLayout"), () => import("@/pages/ai/AiHistoryPage")],
  "/ai/tools": [() => import("@/pages/ai/AiObservationLayout"), () => import("@/pages/ai/AiToolsPage")],
  "/ai/tasks": [() => import("@/pages/ai/AiObservationLayout"), () => import("@/pages/ai/AiTasksPage")],
  "/ai/logs": [() => import("@/pages/ai/AiObservationLayout"), () => import("@/pages/ai/AiLogsPage")],
};

const prefetchedKeys = new Set<string>();

function normalizePath(to: string): string {
  const raw = String(to || "/").split(/[?#]/, 1)[0] || "/";
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, "") : withSlash;
}

function chunksForPath(path: string, to: string): { key: string; loaders: RouteLoader[] } | null {
  if (path === "/ai") return { key: "/ai", loaders: [() => import("@/pages/ai/AiLayout")] };
  if (path.startsWith("/ai/")) {
    const layout: RouteLoader = () => import("@/pages/ai/AiLayout");
    const observation = AI_OBSERVATION_CHUNKS[path];
    if (observation) return { key: path, loaders: [layout, ...observation] };
    if (path === "/ai/diagnostics" || path === "/ai/governance") {
      return {
        key: path,
        loaders: [layout, () => import("@/pages/ai/governance/AiGovernancePage")],
      };
    }
    if (path === "/ai/sticker-labels") {
      return { key: path, loaders: [layout, () => import("@/pages/ai/AiStickerLabelsPage")] };
    }
    if (path === "/ai/learning" || path === "/ai/memory" || path === "/ai/people") {
      // Preload only the pane the destination will display, not every lazy memory pane.
      const search = to.split("#", 1)[0].split("?")[1] || "";
      const view = path === "/ai/learning" ? "learning" : path === "/ai/people" ? "people" : memoryViewFromSearch(search);
      if (view === "settings") return chunksForPath("/ai/config/memory", "/ai/config/memory");
      const panel: RouteLoader = view === "learning"
        ? () => import("@/pages/ai/governance/GovernanceStyleTab")
        : view === "people"
          ? () => import("@/pages/ai/governance/GovernancePeopleTab")
          : view === "timeline"
            ? () => import("@/pages/ai/governance/MemoryTimelineTab")
            : () => import("@/pages/ai/governance/GovernanceMemoryTab");
      return {
        key: view === "people" || view === "timeline" ? `${path}:${view}` : path,
        loaders: [layout, () => import("@/pages/ai/AiGrowthWorkspace"), panel],
      };
    }
    if (path === "/ai/config" || path.startsWith("/ai/config/")) {
      return {
        key: "/ai/config",
        loaders: [layout, () => import("@/pages/ai/AiConfigPage")],
      };
    }
    return { key: "/ai", loaders: [layout] };
  }
  if (path === "/plugins" || path.startsWith("/plugins/")) {
    return { key: "/plugins", loaders: ROUTE_CHUNKS["/plugins"] };
  }
  const loaders = ROUTE_CHUNKS[path];
  return loaders ? { key: path, loaders } : null;
}

export function prefetchRouteChunk(to: string): void {
  const path = normalizePath(to);
  const target = chunksForPath(path, to);
  if (!target || prefetchedKeys.has(target.key)) return;
  prefetchedKeys.add(target.key);
  for (const load of target.loaders) {
    void load().catch(() => {
      prefetchedKeys.delete(target.key);
    });
  }
}
