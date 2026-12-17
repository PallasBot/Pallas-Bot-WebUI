import type { ReactNode } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TierPairCards, { TierCard } from "@/components/ai/TierPairCards";
import { ALL_ROUTABLE_TASKS, type RoutableTask, type TaskTierState, type TierProviderSlot } from "@/utils/llmTierRouting";
import type { TaskRoutingOverviewRow } from "@/utils/llmRoutingOverview";
import type { LlmProviderCapability } from "@/api/console";
import TaskRoutingOverview from "./TaskRoutingOverview";

export type TasksViewMode = "overview" | "tiers" | "all";
export type ProviderModelSlotOptions = {
  providerId: string;
  model: string;
  providerAria: string;
  modelPlaceholder: string;
  onProviderChange: (providerId: string) => void;
  onModelChange: (model: string) => void;
  requiredCapability?: LlmProviderCapability;
};

/** 展示与导航独立，草稿及路由写入仍由提供方工作区持有 */
export default function ProviderTaskRoutingPanel({
  hasProviders, onManageProviders, tasksViewMode, setTasksViewMode, routingOverview, draft, taskTiers,
  renderRoutableTaskCard, renderProviderModelSlot, updateTaskSlot,
}: {
  hasProviders: boolean;
  onManageProviders: () => void;
  tasksViewMode: TasksViewMode;
  setTasksViewMode: (mode: TasksViewMode) => void;
  routingOverview: TaskRoutingOverviewRow[];
  draft: boolean;
  taskTiers: TaskTierState;
  renderRoutableTaskCard: (task: RoutableTask, className?: string, hideHeader?: boolean) => ReactNode;
  renderProviderModelSlot: (opts: ProviderModelSlotOptions) => ReactNode;
  updateTaskSlot: (tier: "high" | "low", role: "primary" | "backup", patch: Partial<TierProviderSlot>) => void;
}) {
  return (
<div className="space-y-4">
      {!hasProviders ? (
        <div className="flex items-start gap-3 rounded-[var(--radius-control,8px)] border border-destructive/40 bg-destructive/5 p-4">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-medium text-destructive">暂无可用提供方</p>
            <p className="text-xs text-destructive/80">请先添加模型提供方，再进行任务编排</p>
            <Button type="button" size="sm" variant="outline" icon={Plus} onClick={onManageProviders}>
              前往提供方
            </Button>
          </div>
        </div>
      ) : (
        <Tabs value={tasksViewMode} onValueChange={(value) => setTasksViewMode(value as TasksViewMode)}>
          <TabsList aria-label="任务编排视图" className="llm-task-view-tabs seg-tabs--accent">
            <TabsTrigger value="overview">任务分工</TabsTrigger>
            <TabsTrigger value="tiers">高低档</TabsTrigger>
            <TabsTrigger value="all">逐任务</TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="mt-4">
            <TaskRoutingOverview
              rows={routingOverview}
              draft={draft}
              renderEditor={(task) => renderRoutableTaskCard(task, "border-0 p-0", true)}
            />
          </TabsContent>
          <TabsContent value="tiers" className="mt-4">
          <p className="mb-3 text-xs text-muted-foreground">改档会同步组内任务；视觉选图单独配置</p>
          <TierPairCards
            high={
              <TierCard
                kind="high"
                title="高级任务"
                description="对话、酒后聊天"
                primaryInvalid={!taskTiers.high.primary.providerId}
                primary={renderProviderModelSlot({
                  providerId: taskTiers.high.primary.providerId,
                  model: taskTiers.high.primary.model,
                  providerAria: "高级任务主提供方",
                  modelPlaceholder: "任务模型（可空）",
                  onProviderChange: (providerId) => updateTaskSlot("high", "primary", { providerId }),
                  onModelChange: (model) => updateTaskSlot("high", "primary", { model }),
                })}
                backup={renderProviderModelSlot({
                  providerId: taskTiers.high.backup.providerId,
                  model: taskTiers.high.backup.model,
                  providerAria: "高级任务备用提供方",
                  modelPlaceholder: "备用模型（可空）",
                  onProviderChange: (providerId) => updateTaskSlot("high", "backup", { providerId }),
                  onModelChange: (model) => updateTaskSlot("high", "backup", { model }),
                })}
              />
            }
            low={
              <TierCard
                kind="low"
                title="低级任务"
                description="群情感与续聊决策"
                primaryInvalid={!taskTiers.low.primary.providerId}
                primary={renderProviderModelSlot({
                  providerId: taskTiers.low.primary.providerId,
                  model: taskTiers.low.primary.model,
                  providerAria: "低级任务主提供方",
                  modelPlaceholder: "任务模型（可空）",
                  onProviderChange: (providerId) => updateTaskSlot("low", "primary", { providerId }),
                  onModelChange: (model) => updateTaskSlot("low", "primary", { model }),
                })}
                backup={renderProviderModelSlot({
                  providerId: taskTiers.low.backup.providerId,
                  model: taskTiers.low.backup.model,
                  providerAria: "低级任务备用提供方",
                  modelPlaceholder: "备用模型（可空）",
                  onProviderChange: (providerId) => updateTaskSlot("low", "backup", { providerId }),
                  onModelChange: (model) => updateTaskSlot("low", "backup", { model }),
                })}
              />
            }
          />
          <div className="mt-4">{renderRoutableTaskCard("sticker_vision")}</div>
          </TabsContent>
          <TabsContent value="all" className="mt-4">
            <div className="grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-4 max-sm:grid-cols-1">
              {ALL_ROUTABLE_TASKS.map((task) =>
                renderRoutableTaskCard(task, task === "sticker_vision" ? "col-span-full" : undefined),
              )}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>

  );
}
