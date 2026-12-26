import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Info, Layers } from "lucide-react";
import type { PluginConfigField, PluginConfigFieldGroup } from "@/api/console";
import { Button } from "@/components/ui/button";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import ChromeField from "@/components/ChromeField";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Section = { id: string; title: string; names: Set<string> };
const legacyTitles: Record<string, string> = {
  command_start: "命令前缀", ingress_fanout: "全员同响", ingress_dispatch: "消息处理与发送",
  corpus_federation: "社区共享接话库", message_scrub: "消息审查", mail: "邮件通知", control_plane: "多机协同",
};

export function settingsSections(fields: PluginConfigField[], groups: PluginConfigFieldGroup[], core: boolean) {
  const all = new Set(fields.map(field => field.name));
  const common = fields.filter(field => field.ui_tier === "common").map(field => field.name);
  const sections = new Map<string, Section>();
  if (common.length) sections.set("common", { id: "common", title: "常用设置", names: new Set(common) });
  const order = core
    ? ["command_start", "message_scrub", "corpus_federation", "mail", "ingress_fanout", "ingress_dispatch", "control_plane"]
    : ["按群设置", "接话与复读", "主动发言", "表情与互动", "学习与共享", "高级设置"];
  for (const group of groups) {
    const id = (typeof group.area === "string" && group.area) || (core ? group.id.split("__")[0] : group.id);
    const title = String(group.area_title || legacyTitles[id] || group.area || group.title);
    const section = sections.get(id) ?? { id, title, names: new Set<string>() };
    for (const name of group.field_names) if (all.has(name)) section.names.add(name);
    if (section.names.size) sections.set(id, section);
  }
  sections.set("all", { id: "all", title: "全部配置", names: all });
  const priority = ["common", ...order];
  const rank = (id: string) => priority.includes(id) ? priority.indexOf(id) : priority.length;
  return new Map([...sections].sort(([a], [b]) => rank(a) - rank(b)));
}

export function SettingsDirectory({ sections, active, core, onSelect }: {
  sections: Map<string, Section>; active: string; core: boolean; onSelect: () => void;
}) {
  const navigate = useNavigate();
  const path = (id: string) => {
    const base = core ? "/settings" : "/repeater?tab=config";
    return id === "common" ? base : `${base}${core ? "?" : "&"}section=${encodeURIComponent(id)}`;
  };
  return <ChromeField label="配置分区" icon={Layers}>
    <Select value={active} onValueChange={id => { onSelect(); navigate(path(id)); }}>
      <SelectTrigger aria-label="切换配置分区" className={CHROME_SELECT_TRIGGER}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start">
        {Array.from(sections.values(), ({ id, title }) => <SelectItem key={id} value={id}>{title}</SelectItem>)}
      </SelectContent>
    </Select>
  </ChromeField>;
}

type Preset = { label: string; threshold: number; weights: number[] };

export function frequencyPresets(fields: PluginConfigField[]): Preset[] {
  const widget = fields.find(f => f.name === "answer_threshold")?.ui_widget;
  if (!widget || typeof widget !== "object" || !("kind" in widget) || widget.kind !== "answer_frequency"
    || !("presets" in widget) || !Array.isArray(widget.presets)
    || !fields.some(f => f.name === "answer_threshold_weights")) return [];
  return widget.presets.filter(p => typeof p?.label === "string" && Number.isInteger(p.threshold)
    && Array.isArray(p.weights) && p.threshold >= p.weights.length && p.weights.some(Number)
    && p.weights.every((weight: number) => Number.isSafeInteger(weight) && weight >= 0));
}

export function FrequencyPicker({ presets, values, onChange }: {
  presets: Preset[]; values: Record<string, string>; onChange: (patch: Record<string, string>) => void;
}) {
  const weights = values.answer_threshold_weights?.replace(/\s/g, "");
  const enabled = values.repeater_answer_enabled !== "false";
  const hasSwitch = "repeater_answer_enabled" in values;
  const active = presets.find(p => String(p.threshold) === values.answer_threshold && JSON.stringify(p.weights) === weights);
  return <section className="mb-4 space-y-2">
    <ConfigSectionHeading title="接话频率" description="安静时优先选常见回复，活跃时也会尝试较少出现的回复；切换会替换接话门槛和权重，保存后生效" />
    <div role="group" aria-label="接话频率" className="flex flex-wrap items-center gap-2">
      {hasSwitch && <Button type="button" size="sm" variant={enabled ? "outline" : "default"}
        aria-pressed={!enabled} onClick={() => onChange({ repeater_answer_enabled: "false" })}>关闭</Button>}
      {presets.map(p => <Button type="button" key={p.label} size="sm" variant={enabled && active === p ? "default" : "outline"}
        aria-pressed={enabled && active === p} onClick={() => onChange({
          ...(hasSwitch ? { repeater_answer_enabled: "true" } : {}),
          answer_threshold: String(p.threshold), answer_threshold_weights: JSON.stringify(p.weights, null, 2),
        })}>{p.label}</Button>)}
      <Link className="px-2 text-sm underline" to="/repeater?tab=config&section=接话与复读">
        {active ? "自定义" : "当前为自定义"}
      </Link>
    </div>
    {!enabled && <p className="text-xs text-muted-foreground">选择档位会开启日常接话；关闭不影响连续复读、学习或主动发言</p>}
  </section>;
}

type SpeechPreset = { label: string; threshold: number };

export function speechPresets(fields: PluginConfigField[]): SpeechPreset[] {
  const widget = fields.find(f => f.name === "speak_threshold")?.ui_widget;
  if (!fields.some(f => f.name === "repeater_speak_enabled") || !widget || typeof widget !== "object"
    || !("kind" in widget) || widget.kind !== "speak_frequency" || !("presets" in widget) || !Array.isArray(widget.presets)) return [];
  return widget.presets.filter(p => typeof p?.label === "string" && Number.isSafeInteger(p.threshold) && p.threshold > 0);
}

export function SpeechPicker({ presets, values, onChange }: {
  presets: SpeechPreset[]; values: Record<string, string>; onChange: (patch: Record<string, string>) => void;
}) {
  const enabled = values.repeater_speak_enabled === "true";
  const active = presets.find(p => String(p.threshold) === values.speak_threshold);
  return <section className="mb-4 space-y-2">
    <ConfigSectionHeading title="主动发言" description="等待时间随群聊节奏变化；关闭保留原等待系数，选择频率会替换系数" />
    <div role="group" aria-label="主动发言频率" className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant={enabled ? "outline" : "default"} aria-pressed={!enabled}
        onClick={() => onChange({ repeater_speak_enabled: "false" })}>关闭</Button>
      {presets.map(p => <Button type="button" size="sm" key={p.label}
        variant={enabled && active === p ? "default" : "outline"} aria-pressed={enabled && active === p}
        onClick={() => onChange({ repeater_speak_enabled: "true", speak_threshold: String(p.threshold) })}>{p.label}</Button>)}
      <Link className="px-2 text-sm underline" to="/repeater?tab=config&section=主动发言">
        {enabled && !active ? "当前为自定义" : "自定义"}
      </Link>
    </div>
  </section>;
}

export function SettingsGuide({ core, section }: { core: boolean; section: string }) {
  const guides: Record<string, string> = {
    "接话与复读": "提高接话门槛或复读触发次数，可分别减少接话、跟读",
    "主动发言": "提高等待系数或降低连说概率可减少发言；戳一戳概率为 0 即关闭",
    "表情与互动": "主动回应与跟随群友回应独立控制",
    "高级设置": "仅在多账号接话或学习排队、资源紧张时调整",
    ingress_dispatch: "默认值适合大多数部署，积压或发送限速时再调整",
    ingress_fanout: "指定命令由多账号共同响应，不影响日常接话",
    control_plane: "多部署协同处理消息，单机无需配置",
    corpus_federation: "社区读取与贡献独立控制；自动贡献可能上传关键词与短句",
  };
  const linkClass = "font-medium text-foreground/80 hover:text-foreground hover:underline focus-visible:underline";
  let content: ReactNode = guides[section];
  if (!core && ["common", "学习与共享", "all"].includes(section)) {
    content = <>社区读取、贡献与历史同步在<Link className={linkClass} to="/settings?section=corpus_federation">共享接话库</Link>单独设置</>;
  } else if (core && section === "common") {
    content = <>单机通常无需调整消息调度和多机协同；<Link className={linkClass} to="/repeater?tab=config">接话与共享设置</Link></>;
  }
  return content ? <div className="mb-3 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
    <p className="min-w-0">{content}</p>
  </div> : null;
}
