import { createContext, useContext, useEffect, useState } from "react";
import { useBotGroupOptions } from "@/components/ai/AiGovernanceScopeFields";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import type { PluginConfigField } from "@/api/console";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Button } from "@/components/ui/button";
import { frequencyPresets, speechPresets } from "./SettingsDirectory";

export const TargetGroup = createContext("");

const switches = {
  repeater_answer_enabled: "语料接话", repeater_repeat_enabled: "连续复读",
  repeater_learn_enabled: "学习语料", repeater_speak_enabled: "主动发言",
};
type Patch = Record<string, boolean | number | number[]>;
type Groups = Record<string, Patch>;

function BatchGroups({ groups, source, options, onChange }: {
  groups: Groups; source: string; options: ComboboxOption[]; onChange: (raw: string) => void;
}) {
  const [targets, setTargets] = useState<string[]>([]);
  const [replace, setReplace] = useState(false);
  const overrides = groups[source] ?? {};
  const available = options.filter(o => o.value !== source && !targets.includes(o.value));
  const [error, setError] = useState("");
  function addTarget(id: string) {
    if (!validGroup(id)) return setError("输入有效群号或选择列表中的群");
    if (id === source || targets.includes(id)) return setError("不能重复添加或选择来源群");
    setError("");
    setTargets([...targets, id]);
  }
  const count = targets.filter(id => groups[id]).length;
  function apply() {
    const next = { ...groups };
    for (const id of targets) {
      if (!replace) next[id] = { ...groups[id], ...overrides };
      else if (groups[source]) next[id] = overrides;
      else delete next[id];
    }
    onChange(JSON.stringify(next, null, 2));
    setError("");
    setTargets([]);
    setReplace(false);
  }
  return <details className="space-y-2 border-t pt-2">
    <summary className="cursor-pointer py-1 font-medium">批量应用到其他群</summary>
    <p className="break-all text-xs text-muted-foreground">从群 {source} 复制当前草稿中的 {Object.keys(overrides).length} 项设置，保存配置后生效</p>
    <Combobox ariaLabel="目标群" value="" options={available} allowCustom
      onValueChange={addTarget} placeholder="添加目标群" searchPlaceholder="搜索群名或群号" />
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {targets.map(id => <Button key={id} type="button" size="sm" variant="outline" className="max-w-full"
        aria-label={`移除目标群 ${id}`} onClick={() => { setError(""); setTargets(targets.filter(t => t !== id)); }}>
        <span className="truncate">{options.find(o => o.value === id)?.label ?? id}</span> ×
      </Button>)}
    </div>
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={replace} onChange={event => setReplace(event.target.checked)} />
      {groups[source] ? "完整复制，清除目标群多出的设置" : "来源群没有单独设置，让目标群全部继承全局"}
    </label>
    <p className="text-xs text-muted-foreground" role="status">
      {count} 个目标群已有设置 · {replace ? "未复制的项目将继承全局" : "只覆盖同名项目，其余保持不变"}
    </p>
    <Button type="button" size="sm" disabled={!targets.length || (!replace && !groups[source])} onClick={apply}>
      应用到 {targets.length} 个群
    </Button>
  </details>;
}

function validGroup(id: string) {
  return /^[1-9]\d{0,19}$/.test(id);
}

export default function RepeaterGroups({ fields, values, raw, onChange }: {
  fields: PluginConfigField[]; values: Record<string, string>; raw: string; onChange: (raw: string) => void;
}) {
  const groups: Groups = JSON.parse(raw || "{}");
  const target = useContext(TargetGroup);
  const [id, select] = useState(validGroup(target) ? target : Object.keys(groups)[0] ?? "");
  useEffect(() => { if (validGroup(target)) select(target); }, [target]);
  const [bot, setBot] = useState("");
  const { bots, groupOptions, groupsQ, favorites } = useBotGroupOptions(bot, id);
  useEffect(() => {
    if (!bot && bots.length) setBot(bots[0].id);
  }, [bot, bots]);
  const options = new Map(groupOptions.map(o => [o.value, { ...o, triggerLabel: o.label }]));
  for (const value of Object.keys(groups)) {
    if (!options.has(value)) options.set(value, { value, label: value, triggerLabel: value });
  }
  const choices = [...options.values()];
  const valid = validGroup(id);
  const failed = groupsQ.isError || Boolean(groupsQ.data?.error);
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
    <div className="grid gap-2 sm:grid-cols-2">
      {bots.length > 0 && <BotAccountCombobox ariaLabel="群列表所属 Bot" bots={bots} favorites={favorites}
        triggerClassName="w-full min-w-0 max-w-full" value={bot} onValueChange={next => { setBot(next); select(""); }} />}
      <Combobox ariaLabel="群号" value={id} onValueChange={select} allowCustom options={choices}
        placeholder="选择或输入群号" searchPlaceholder="搜索群名或输入群号" />
    </div>
    {groupsQ.isLoading && <p role="status">正在加载群列表…</p>}
    {failed && <p role="alert">群列表加载失败，仍可输入群号 <button type="button" className="underline" onClick={() => void groupsQ.refetch()}>重试</button></p>}
    {groupsQ.isSuccess && !failed && !groupsQ.data.groups.length && <p>没有已加入的群，仍可输入群号</p>}
    {groupsQ.data?.truncated && <p>仅列出前 {groupsQ.data.limit} 个群，其他群可直接输入群号</p>}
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
      <BatchGroups key={id} groups={groups} source={id} options={choices} onChange={onChange} />
    </>}
  </div>;
}
