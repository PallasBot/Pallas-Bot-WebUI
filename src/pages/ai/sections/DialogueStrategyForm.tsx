import { useLayoutEffect, useState } from "react";
import { Clock3, ListOrdered, MessageSquareText, SlidersHorizontal } from "lucide-react";
import type { LlmUiData, PluginConfigField } from "@/api/console";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import AiConfigPresetTabs from "./AiConfigPresetTabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { llmFieldState } from "@/utils/llmFieldDependencies";
import { useConfigTarget } from "@/hooks/useConfigTargetReveal";
import { DIALOGUE_STRATEGY_COPY } from "./dialogueStrategyCopy";
import "./DialogueStrategyForm.css";

const AREA_ICONS = {
  timing: Clock3,
  reply: MessageSquareText,
  queue: ListOrdered,
  advanced: SlidersHorizontal,
} as const;

type StrategyGroup = {
  id: string;
  title: string;
  area: string;
  hint?: string;
  fields: PluginConfigField[];
};

export default function DialogueStrategyForm({
  fields, fieldValues, onFieldChange, llmUi,
}: {
  fields: PluginConfigField[];
  fieldValues: Record<string, string>;
  onFieldChange: (name: string, value: string) => void;
  llmUi?: LlmUiData;
}) {
  const [panel, setPanel] = useState<string>("timing");
  const target = useConfigTarget();
  const visibleFields = fields.filter((field) => field.name !== "llm_current_turn_decision_enabled");
  const byName = new Map(visibleFields.map((field) => [field.name, field]));
  const grouped = new Set<string>();
  const groups: StrategyGroup[] = (llmUi?.strategy_groups ?? []).map((def, index) => ({
    id: def.anchor_id || def.id || `dialogue-strategy-${index}`,
    title: def.title,
    area: def.area || "advanced",
    hint: def.description,
    fields: def.field_names.flatMap((key) => {
      const field = byName.get(key);
      if (!field || grouped.has(key)) return [];
      grouped.add(key);
      return [field];
    }),
  })).filter((group) => group.fields.length);
  const hiddenFields = new Set(llmUi?.hidden_fields ?? []);
  const rest = visibleFields.filter((field) => !grouped.has(field.name) && !hiddenFields.has(field.name));
  if (rest.length) groups.push({
    id: "dialogue-strategy-extra",
    title: llmUi ? "待归类设置" : "对话配置",
    area: llmUi ? "advanced" : "service",
    fields: rest,
  });
  const areas = (llmUi?.strategy_areas ?? []).filter(
    ({ id }) => id !== "advanced" && id !== "service" && groups.some((group) => group.area === id),
  );
  const targetArea = groups.find(group => group.fields.some(field => field.name === target.field) || group.id === target.anchor)?.area;
  useLayoutEffect(() => {
    if (targetArea && targetArea !== "advanced" && targetArea !== "service") setPanel(targetArea);
  }, [targetArea, target.visit, target.field, target.anchor]);
  const active = areas.some((area) => area.id === panel) ? panel : areas[0]?.id;
  const dependencies = llmUi?.field_dependencies;
  const presets = llmUi?.presets ?? [];
  const applyValues = (values: Record<string, string> | undefined) => {
    for (const [key, value] of Object.entries(values ?? {})) onFieldChange(key, value);
  };
  const renderArea = (area: string) => groups.filter((group) => group.area === area).map((group) => {
    const groupPresets = presets.filter((preset) => !preset.panel && preset.group === group.id);
    return (
    <section key={group.id} id={group.id} data-config-search-fields={group.fields.map(field => field.name).join(" ")} aria-labelledby={`${group.id}-label`} className="dialogue-strategy__section">
      <ConfigSectionHeading as="h4" id={`${group.id}-label`} title={group.title} description={group.hint} />
      <AiConfigPresetTabs title={group.title} presets={groupPresets} fieldValues={fieldValues} onApply={applyValues} />
      <div className="plugin-config-form-grid dialogue-strategy__fields">
        {group.fields.map((field) => {
          const state = llmFieldState(field.name, fieldValues, dependencies);
          if (state.hidden) return null;
          return <PluginConfigFieldShell key={field.name}
            field={{ ...field, ...DIALOGUE_STRATEGY_COPY[field.name] }}
            modelValue={fieldValues[field.name] ?? ""}
            disabled={state.disabled}
            onValueChange={(value) => onFieldChange(field.name, value)} />;
        })}
      </div>
    </section>
    );
  });

  return (
    <div className="dialogue-strategy">
      {renderArea("service")}
      {areas.length === 1 ? renderArea(areas[0].id) : active && (
        <Tabs value={active} onValueChange={setPanel}>
          <TabsList aria-label="对话策略分组" className="seg-tabs--accent seg-tabs--inset dialogue-strategy__tabs">
            {areas.map(({ id, label }) => {
              const Icon = AREA_ICONS[id as keyof typeof AREA_ICONS] ?? SlidersHorizontal;
              return <TabsTrigger key={id} value={id}><Icon className="size-4" aria-hidden="true" />{label}</TabsTrigger>;
            })}
          </TabsList>
          {areas.map(({ id }) => (
            <TabsContent value={id} key={id} className="dialogue-strategy__panel">
              {renderArea(id)}
            </TabsContent>
          ))}
        </Tabs>
      )}
      {groups.some((group) => group.area === "advanced") && (
        <details className="border-t border-t-[var(--surface-divider)] pt-3">
          <summary className="cursor-pointer py-1 text-sm font-medium">进阶设置</summary>
          {renderArea("advanced")}
        </details>
      )}
    </div>
  );
}
