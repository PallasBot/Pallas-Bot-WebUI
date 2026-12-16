import { useState } from "react";
import { Clock3, ListOrdered, MessageSquareText, SlidersHorizontal } from "lucide-react";
import type { PluginConfigField } from "@/api/console";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HIDDEN_LLM_STRATEGY_FIELDS, LLM_BOT_FIELD_GROUPS, type LlmStrategyArea } from "@/config/configFieldLabels";
import { DIALOGUE_STRATEGY_COPY } from "./dialogueStrategyCopy";
import "./DialogueStrategyForm.css";

const AREAS = [
  { id: "timing", label: "发言时机", icon: Clock3 },
  { id: "reply", label: "回复表现", icon: MessageSquareText },
  { id: "queue", label: "并发与队列", icon: ListOrdered },
  { id: "advanced", label: "进阶设置", icon: SlidersHorizontal },
] as const;

type StrategyGroup = {
  id: string;
  title: string;
  area: LlmStrategyArea;
  hint?: string;
  fields: PluginConfigField[];
};

export default function DialogueStrategyForm({
  fields, fieldValues, onFieldChange,
}: {
  fields: PluginConfigField[];
  fieldValues: Record<string, string>;
  onFieldChange: (name: string, value: string) => void;
}) {
  const [panel, setPanel] = useState<LlmStrategyArea>("timing");
  const byName = new Map(fields.map((field) => [field.name, field]));
  const grouped = new Set<string>();
  const groups: StrategyGroup[] = LLM_BOT_FIELD_GROUPS.map((def, index) => ({
    id: def.anchorId ?? `dialogue-strategy-${index}`,
    title: def.title,
    area: def.area,
    hint: def.hint,
    fields: def.keys.flatMap((key) => {
      const field = byName.get(key);
      if (!field || grouped.has(key)) return [];
      grouped.add(key);
      return [field];
    }),
  })).filter((group) => group.fields.length);
  const rest = fields.filter((field) => !grouped.has(field.name) && !HIDDEN_LLM_STRATEGY_FIELDS.has(field.name));
  if (rest.length) groups.push({ id: "dialogue-strategy-extra", title: "其他兼容项", area: "advanced", fields: rest });
  const areas = AREAS.filter((area) => groups.some((group) => group.area === area.id));
  const active = areas.some((area) => area.id === panel) ? panel : areas[0]?.id;
  const renderArea = (area: LlmStrategyArea) => groups.filter((group) => group.area === area).map((group) => (
    <section key={group.id} id={group.id} className="dialogue-strategy__section">
      <div className="dialogue-strategy__label">
        <h4 className="text-sm font-semibold">{group.title}</h4>
        {group.hint && <p className="text-xs leading-relaxed text-muted-foreground">{group.hint}</p>}
      </div>
      <div className="plugin-config-form-grid dialogue-strategy__fields">
        {group.fields.map((field) => <PluginConfigFieldShell key={field.name}
          field={{ ...field, ...DIALOGUE_STRATEGY_COPY[field.name] }}
          modelValue={fieldValues[field.name] ?? ""}
          onValueChange={(value) => onFieldChange(field.name, value)} />)}
      </div>
    </section>
  ));

  return (
    <div className="dialogue-strategy">
      {renderArea("service")}
      {active && (
        <Tabs value={active} onValueChange={(value) => {
          const next = areas.find((area) => area.id === value);
          if (next) setPanel(next.id);
        }}>
          <TabsList aria-label="对话策略分组" className="seg-tabs--accent seg-tabs--inset dialogue-strategy__tabs">
            {areas.map(({ id, label, icon: Icon }) => (
              <TabsTrigger key={id} value={id}><Icon className="size-4" aria-hidden="true" />{label}</TabsTrigger>
            ))}
          </TabsList>
          {areas.map(({ id }) => (
            <TabsContent value={id} key={id} className="dialogue-strategy__panel">
              {renderArea(id)}
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
