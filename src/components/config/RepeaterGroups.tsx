import { useState } from "react";
import type { PluginConfigField } from "@/api/console";
import { Combobox } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { frequencyPresets, speechPresets } from "./SettingsDirectory";

const switches = {
  repeater_answer_enabled: "语料接话", repeater_repeat_enabled: "连续复读",
  repeater_learn_enabled: "学习语料", repeater_speak_enabled: "主动发言",
};
type Patch = Record<string, boolean | number | number[]>;

export default function RepeaterGroups({ fields, values, raw, onChange }: {
  fields: PluginConfigField[]; values: Record<string, string>; raw: string; onChange: (raw: string) => void;
}) {
  const groups: Record<string, Patch> = JSON.parse(raw || "{}");
  const [id, select] = useState(Object.keys(groups)[0] ?? "");
  const valid = /^[1-9]\d{0,19}$/.test(id);
  const patch = groups[id] ?? {};
  function update(changes: Partial<Patch> | null) {
    const next = { ...groups };
    const row = changes ? { ...patch } : {};
    for (const [key, value] of Object.entries(changes ?? {})) {
      if (value === undefined) delete row[key];
      else row[key] = value;
    }
    if (Object.keys(row).length) next[id] = row;
    else delete next[id];
    onChange(JSON.stringify(next, null, 2));
  }
  function frequency(key: string, label: string, presets: { label: string; threshold: number; weights?: number[] }[]) {
    const matches = (threshold: unknown, weights: unknown) => presets.findIndex(p =>
      String(p.threshold) === String(threshold) && (!p.weights || JSON.stringify(p.weights) === weights));
    const global = matches(values[key], values.answer_threshold_weights?.replace(/\s/g, ""));
    const selected = matches(patch[key], JSON.stringify(patch.answer_threshold_weights));
    const inherited = presets[global]?.label ?? `自定义 ${values[key]}`;
    return <div className="min-w-0 space-y-1">
      <span>{label}</span>
      <Combobox ariaLabel={label} value={key in patch ? String(selected) : "global"}
        options={[{ label: `继承全局（${inherited}）`, value: "global" },
          ...presets.map((p, i) => ({ label: p.label, value: String(i) })),
          ...(key in patch && selected < 0 ? [{ label: `自定义 ${patch[key]}`, value: "-1" }] : [])]}
        onValueChange={value => {
          if (value === "-1") return;
          const preset = presets[Number(value)];
          update({ [key]: preset?.threshold, ...(key === "answer_threshold" ? { answer_threshold_weights: preset?.weights } : {}) });
        }} />
    </div>;
  }
  return <div className="space-y-3 text-sm" data-config-field="repeater_group_overrides">
    <Combobox ariaLabel="群号" value={id} onValueChange={select} allowCustom
      options={Array.from(new Set([...Object.keys(groups), id].filter(Boolean))).map(value => ({ value, label: value }))}
      placeholder="选择已设置的群或输入群号" searchPlaceholder="输入群号后按回车" />
    {id && !valid && <p role="alert">群号须为 1 至 20 位正整数</p>}
    {valid && <>
      <p className="text-xs text-muted-foreground">本群所有 Bot 共用；继承项跟随全局配置，仍受群权限限制</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(switches).map(([key, label]) => <div key={key} className="min-w-0 space-y-1">
          <span>{label}</span>
          <Combobox ariaLabel={label} value={String(patch[key] ?? "global")}
            options={[{ value: "global", label: `继承全局（${values[key] === "true" ? "开" : "关"}）` },
              { value: "true", label: "开启" }, { value: "false", label: "关闭" }]}
            onValueChange={value => update({ [key]: value === "global" ? undefined : value === "true" })} />
        </div>)}
        {frequency("answer_threshold", "接话频率", frequencyPresets(fields))}
        {frequency("speak_threshold", "主动发言频率", speechPresets(fields))}
        {frequency("repeat_threshold", "连续复读门槛", [2, 3, 4, 5, 6].map(threshold => ({ threshold, label: `${threshold} 次` })))}
      </div>
      <Button type="button" variant="outline" size="sm" disabled={!groups[id]} onClick={() => update(null)}>
        本群全部继承全局
      </Button>
    </>}
  </div>;
}
