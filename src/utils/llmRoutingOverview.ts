import type { LlmLocalRoutingConfig, LlmProvidersConfig } from "@/api/console";
import { ALL_ROUTABLE_TASKS, TASK_ROUTE_META, type RoutableTask } from "./llmTierRouting";

type RouteSource = "任务主线路" | "任务备用" | "档位备用" | "全局备用" | "默认服务商";

export type RouteCandidate = {
  providerId: string;
  model: string;
  source: RouteSource;
};

export type TaskRoutingOverviewRow = {
  task: RoutableTask;
  assignedProvider: string;
  skippedPrimary: boolean;
  candidates: RouteCandidate[];
};

export function summarizeTaskRouting(
  { routing, providers }: LlmProvidersConfig,
  local: LlmLocalRoutingConfig,
  localByProvider?: Readonly<Record<string, LlmLocalRoutingConfig>>,
): TaskRoutingOverviewRow[] {
  const providersById = new Map(providers.map((provider) => [provider.id.trim(), provider]));
  return ALL_ROUTABLE_TASKS.map((task) => {
    const { kind } = TASK_ROUTE_META[task];
    const candidateSlots: Array<{ providerId: string; override: string; source: RouteSource }> = [];
    const add = (providerId: string | undefined, source: RouteSource, override?: string) => {
      if (providerId?.trim()) candidateSlots.push({ providerId: providerId.trim(), override: override?.trim() || "", source });
    };
    const assignedProvider = routing.tasks?.[task]?.trim() || "";
    add(assignedProvider, "任务主线路");
    const optionalDecision = task === "turn_decision";
    if (!optionalDecision || routing.task_backup_models?.[task]?.trim()) {
      add(routing.task_backups?.[task], "任务备用", routing.task_backup_models?.[task]);
    }
    if (!optionalDecision && kind !== "vision" && routing.route_source !== "tasks") add(routing.tier_backups?.[kind], "档位备用", routing.tier_backup_models?.[kind]);
    // The editor-generated chain includes providers used by OTHER tasks.
    // Only legacy or unassigned routes may inherit that chain.
    if (!optionalDecision && (!assignedProvider || !["tasks", "tiers"].includes(routing.route_source || ""))) {
      for (const id of routing.chain_fallback ?? []) add(id, "全局备用");
    }
    if (!optionalDecision && !candidateSlots.length) add(providers[0]?.id, "默认服务商");

    const seen = new Set<string>();
    const candidates: RouteCandidate[] = [];
    let skippedPrimary = false;
    for (const { providerId, override, source } of candidateSlots) {
      const provider = providersById.get(providerId);
      const isLocal = provider?.kind?.trim().toLowerCase() === "local";
      let model = override || provider?.task_models?.[task]?.trim() || (optionalDecision ? "" : provider?.default_model?.trim()) || "";
      if (isLocal && !optionalDecision) {
        if (localByProvider === undefined) {
          // Compatibility preview for the legacy single, unscoped runtime.
          const defaultLocal = local.llm_model?.trim() || "";
          const localModel = local.local_multi_model_enabled ? local.task_models?.[task]?.trim() || defaultLocal : defaultLocal;
          if ((local.local_multi_model_enabled && localModel) || !model) model = localModel;
        } else {
          // A scoped instance may override its own provider default, never another instance.
          const scoped = Object.hasOwn(localByProvider, providerId) ? localByProvider[providerId] : undefined;
          const defaultLocal = scoped?.llm_model?.trim() || "";
          const scopedModel = scoped?.local_multi_model_enabled ? scoped.task_models?.[task]?.trim() || defaultLocal : defaultLocal;
          model = override || provider?.task_models?.[task]?.trim() || scopedModel || provider?.default_model?.trim() || "";
        }
      }
      if (!provider || provider.enabled === false || (!isLocal && providerId.toLowerCase() !== "local" && !provider.base_url?.trim()) || !model) {
        if (source === "任务主线路") skippedPrimary = true;
        continue;
      }
      const key = JSON.stringify([providerId, model]);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ providerId, model, source });
    }
    return { task, assignedProvider, skippedPrimary, candidates };
  });
}
