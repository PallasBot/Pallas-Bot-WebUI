import type { QueryClient } from "@tanstack/react-query";
import { invalidateInstancesCache, invalidatePluginsCache } from "@/api/consoleApi";
import { queryKeys } from "@/api/queryKeys";

const pluginCatalogKeys = [
  queryKeys.plugins,
  queryKeys.pluginsCatalog,
  queryKeys.chartsPluginCatalog,
  queryKeys.pluginRows,
  queryKeys.homeOverview,
  queryKeys.officialExtensions,
  queryKeys.communityStore,
  queryKeys.navNotice.officialExtensions,
  queryKeys.navNotice.communityStore,
];

export function invalidatePluginCatalogQueries(queryClient: QueryClient, refetchType: "active" | "none" = "active") {
  invalidatePluginsCache();
  return Promise.all(pluginCatalogKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey, refetchType })));
}

export function invalidateInstanceCatalogQueries(queryClient: QueryClient) {
  invalidateInstancesCache();
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.instances }),
    queryClient.invalidateQueries({ queryKey: queryKeys.homeOverview }),
  ]);
}
