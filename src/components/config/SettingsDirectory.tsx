import { Link, useNavigate } from "react-router-dom";
import { Layers } from "lucide-react";
import type { PluginConfigField, PluginConfigFieldGroup } from "@/api/console";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import "@/styles/config-directory.css";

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
    : ["接话与复读", "主动发言", "表情与互动", "学习与共享", "高级设置"];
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
  const entries = Array.from(sections.values());
  return <>
    <div className="config-directory__compact settings-select">
      <Select value={active} onValueChange={id => { onSelect(); navigate(path(id)); }}>
        <SelectTrigger aria-label="切换配置分区" className="w-full min-w-0 max-w-full"><SelectValue /></SelectTrigger>
        <SelectContent align="start">
          {entries.map(({ id, title }) => <SelectItem key={id} value={id}>{title}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
    <Card className="settings-directory config-directory__desktop min-w-0">
      <nav aria-label={core ? "基础配置分区" : "复读配置分区"} className="grid gap-1">
        <h2 className="mb-2 flex items-center gap-2 px-2 text-sm font-semibold"><Layers className="size-4" aria-hidden />配置分区</h2>
        {entries.map(({ id, title }) =>
          <Link key={id} to={path(id)} onClick={onSelect} aria-current={active === id ? "page" : undefined}
            className="flex min-h-9 items-center rounded-md px-2 text-sm hover:bg-muted aria-[current=page]:bg-[var(--accent-soft)] aria-[current=page]:font-semibold">
            {title}
          </Link>)}
      </nav>
    </Card>
  </>;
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
  const active = presets.find(p => String(p.threshold) === values.answer_threshold && JSON.stringify(p.weights) === weights);
  return <Card className="mb-4 space-y-2 p-4">
    <h2 className="text-sm font-semibold">接话频率</h2>
    <p className="text-sm text-muted-foreground">安静时优先选常见回复，活跃时也会尝试较少出现的回复；切换会替换接话门槛和权重，保存后生效</p>
    <div className="flex flex-wrap items-center gap-2">
      {presets.map(p => <Button type="button" key={p.label} size="sm" variant={active === p ? "default" : "outline"}
        aria-pressed={active === p} onClick={() => onChange({
          answer_threshold: String(p.threshold), answer_threshold_weights: JSON.stringify(p.weights, null, 2),
        })}>{p.label}</Button>)}
      <Link className="px-2 text-sm underline" to="/repeater?tab=config&section=接话与复读">
        {active ? "自定义" : "当前为自定义"}
      </Link>
    </div>
  </Card>;
}

export function SettingsGuide({ core, section }: { core: boolean; section: string }) {
  const guides: Record<string, string> = {
    "接话与复读": "想减少日常接话，调高接话门槛；只想减少跟读，调高复读触发次数",
    "主动发言": "想少说几句，调高等待系数或调低连说概率；戳一戳概率设为 0 即关闭",
    "表情与互动": "主动回应、跟随群友回应和追加表情包独立控制；关闭主动回应仍可能跟随群友",
    "高级设置": "单账号通常无需调整多账号接话；学习排队或资源紧张时再调整并发和队列",
    ingress_dispatch: "通常保留默认值；遇到消息积压、延迟或发送限速时再调整",
    ingress_fanout: "只影响多账号共同响应指定命令；多账号一起接话在复读高级设置中调整",
    control_plane: "仅用于多个部署协同处理消息，单机运行无需配置",
    mail: "需要邮件通知时填写 SMTP 服务和收件地址",
    corpus_federation: "读取社区语料和贡献新语料是两项设置；贡献选“自动”时，接入后可能上传关键词与短句",
  };
  if (!core && ["common", "学习与共享", "all"].includes(section)) return <p className="mb-3 text-sm">
    选择所有群共享时，其他群可能用到本群学到的回复；社区读取和上传在
    <Link className="underline" to="/settings?section=corpus_federation">社区共享接话库</Link>单独设置
  </p>;
  if (core && section === "common") return <p className="mb-3 text-sm">
    先确认命令前缀和消息过滤规则，单机通常无需调整消息调度和多机协同 · <Link className="underline" to="/repeater?tab=config">调整接话频率与共享范围</Link>
  </p>;
  return guides[section] ? <p className="mb-3 text-sm">{guides[section]}</p> : null;
}
