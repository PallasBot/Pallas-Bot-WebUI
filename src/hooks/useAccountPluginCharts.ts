import { queryKeys } from "@/api/queryKeys";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchMessageStats, fetchPluginRunStats, fetchPlugins, peekPluginsCache } from "@/api/fullConsole";
import { chartMessageCounters, chartPluginCounters } from "@/utils/chartsAggregation";

/** Each scope owns its own cache so a late response for a different Bot cannot replace the visible data. */
export function useAccountPluginCharts(selectedAccount: number | null) {
  const scope = selectedAccount ?? "all";
  const pluginsQ = useQuery({
    queryKey: queryKeys.chartsPluginCatalog,
    queryFn: () => fetchPlugins(),
    initialData: () => peekPluginsCache() ?? undefined,
  });
  const messagesQ = useQuery({
    queryKey: ["charts-message-stats", scope],
    queryFn: () => fetchMessageStats(selectedAccount ?? undefined, { includeHistory: false }),
  });
  const pluginRunsQ = useQuery({
    queryKey: ["charts-plugin-runs", scope],
    queryFn: () => fetchPluginRunStats(selectedAccount ?? undefined, undefined, { tbLimit: 0 }),
  });
  const scopedBotStatsRow = useMemo(() => chartMessageCounters(messagesQ.data, selectedAccount), [messagesQ.data, selectedAccount]);
  const scopedPluginRunRow = useMemo(() => chartPluginCounters(pluginRunsQ.data, selectedAccount), [pluginRunsQ.data, selectedAccount]);
  return {
    pluginsList: pluginsQ.data ?? [],
    chartsBusy: messagesQ.isFetching || pluginRunsQ.isFetching,
    scopedPluginPlugins: scopedPluginRunRow?.plugins ?? [],
    scopedMatcherRunsByPlugin: scopedPluginRunRow?.matcher_runs_by_plugin ?? [],
    scopedPluginRunRow,
    scopedBotStatsRow,
    refreshChartStats: () => Promise.all([messagesQ.refetch(), pluginRunsQ.refetch()]),
  };
}
