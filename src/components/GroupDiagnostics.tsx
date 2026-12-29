import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import type { PluginConfigField } from "@/api/console";
import { consoleOpenapiGet, type ConsoleOpenapiPaths, type OpenapiOkData } from "@/api/consoleOpenapiClient";
import { Button } from "@/components/ui/button";
import { Archive, Clock, Percent, Database } from "lucide-react";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import ConfigHelpTrigger from "./config/ConfigHelpTrigger";
import { Card } from "@/components/ui/card";
import GroupCalibration from "./GroupCalibration";
import { frequencyPresets } from "./config/SettingsDirectory";
import { VALUE_SOURCE_LABELS } from "./config/PluginConfigFieldShell";

type Request = ConsoleOpenapiPaths["/pallas/api/repeater-metrics/group"]["get"];
type Report = OpenapiOkData<Request>;
const labels: Record<string, string> = {
  answer_disabled: "接话关闭", db_miss: "语料未命中", reject_count: "候选次数不足", reject_scope: "超出共享范围",
  reject_sources: "来源群不足", reject_recent: "近期已回复", reject_echo: "与原句相同", reject_samples: "无可用样本",
  reject_ban: "禁用语料", no_text: "无文本", no_keywords: "无关键词", miss: "未命中", skipped: "已跳过",
  filtered: "已过滤", expired: "已超时", duplicate: "重复投递", failed: "投递失败",
};
const keys = ["repeater_answer_enabled", "answer_threshold", "answer_threshold_weights", "repeater_repeat_enabled",
  "repeat_threshold", "repeater_learn_enabled", "repeater_speak_enabled", "speak_threshold", "corpus_share_mode", "cross_group_threshold"];

function rate(n: number, total: number) {
  return total && Number.isFinite(n) ? `${(100 * n / total).toFixed(1)}%` : "—";
}

function estimateAt(threshold: number, weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  const start = threshold - weights.length;
  return (counts: number[]) => {
    if (!Number.isInteger(threshold) || threshold > 4 || start < 0 || !total) return NaN;
    return weights.reduce((sum, w, i) => sum + w * counts[start + i], 0) / total;
  };
}

type GroupProps = { group: string; fields: PluginConfigField[]; revision?: string | null };

function Replay({ data, fields, values, group, revision }: GroupProps & { data: Report; values: Record<string, unknown> }) {
  const sample = data.offline;
  if (!sample) return null;
  const presets = frequencyPresets(fields);
  const current = { label: "当前", threshold: Number(values.answer_threshold), weights: values.answer_threshold_weights };
  const currentPercent = Array.isArray(current.weights)
    ? 100 * estimateAt(current.threshold, current.weights)(sample.replay) / sample.messages : NaN;
  const estimates = presets.map(p => ({
    ...p, percent: 100 * estimateAt(p.threshold, p.weights)(sample.replay) / sample.messages,
  }));
  if (Array.isArray(current.weights)) presets.unshift({ ...current, weights: current.weights });
  return <div className="space-y-2">
    <h4 className="font-medium">近 24 小时本群回放 · {sample.messages} 条{sample.limited && "（已达上限）"}</h4>
    <p>相邻同文 {sample.repeats} 次 · 重建语料命中 {rate(sample.hits, sample.messages)} · {sample.messages < 100 ? "样本偏少，建议保留当前档位" : "按消息先后学习，不含跨群语料"}</p>
    {values.repeater_answer_enabled === false && <p>本群已关闭接话，以下模拟开启后的门槛</p>}
    <GroupCalibration group={group} revision={revision} fields={fields} sample={sample}
      online={{ answers: data.answers, branches: data.branches }}
      enabled={values.repeater_answer_enabled === true} current={currentPercent} estimates={estimates} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {presets.map(({ label, threshold, weights }) => {
        const estimate = estimateAt(threshold, weights);
        const retained = estimate(data.retained);
        return <div key={label} className="tabular-nums">
          <strong>{label}</strong>
          <p>本群命中并过门槛 {rate(estimate(sample.replay), sample.messages)}</p>
          <p>历史候选通过 {rate(estimate(data.replay), data.sample_count)}</p>
          <p>接话保留 / 分支 {rate(retained, data.branches)}</p>
          <p>重复率 {rate(estimate(data.duplicates), retained)} · 跨群率 {rate(estimate(data.references), retained)}</p>
        </div>;
      })}
    </div>
    <p className="text-xs text-muted-foreground">语料命中发生在档位筛选前，各档相同；历史候选 {data.sample_count} 条，带来源的已发接话样本 {data.selected_count} 条
      · 固定原选答案重算门槛，重复与跨群按保留接话计算，不含改选、新增回复或发送失败预测；无样本或自定义门槛超出 1–4 显示 —</p>
  </div>;
}

export default function GroupDiagnostics({ group, fields, revision }: GroupProps) {
  const [replay, setReplay] = useState(false);
  const query = useQuery({
    queryKey: ["group-diagnostics", group, replay],
    queryFn: async ({ signal }) => {
      const report = await consoleOpenapiGet<Request>("/repeater-metrics/group", { params: { group_id: group, replay }, signal });
      if (!report?.reasons || typeof report.messages !== "number") throw new Error("群诊断响应异常");
      return report;
    },
    retry: false, gcTime: 0,
  });
  const data = query.data;
  const global = Object.fromEntries(fields.map(f => [f.name, f.current]));
  const groups = global.repeater_group_overrides as Record<string, Record<string, unknown>> | undefined;
  const overrides = groups?.[group] ?? {};
  const values = { ...global, ...overrides };
  const target = `/repeater?tab=config&field=repeater_group_overrides&group=${group}`;
  return <Card className="min-w-0 gap-3 p-4 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-3">
      <h3 className="font-semibold text-primary">群 {group} · 全部 Bot</h3>
      <Link className="underline" to={target}>调整本群配置</Link>
      <Button size="sm" variant="outline" disabled={query.isFetching}
        onClick={() => replay ? void query.refetch() : setReplay(true)}>{replay ? "重新回放" : "离线回放"}</Button>
    </div>
    {query.isLoading && <p role="status">读取群诊断中…</p>}
    {query.isError && <p role="alert">群诊断读取失败，检查 Bot 版本或刷新重试</p>}
    {data && <>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
        {([
          ["消息", data.messages], ["账号分支", data.branches], ["接话", data.answers, `跨群 ${data.cross}`],
          ["连续复读", data.repeat], ["未分类投递", data.unclassified], ["学习入队", data.learned], ["主动发言", data.proactive],
        ] as const).map(([label, value, detail]) => <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}{detail && <span className="ml-1 text-xs font-normal text-muted-foreground">{detail}</span>}</dd>
        </div>)}
      </dl>
      <div className="flex flex-wrap items-center gap-1.5">
        <ConsoleMetaRow>
          <ConsoleMetaItem icon={Clock} label="统计窗口">近 2 分钟轨迹 + 24 小时归档</ConsoleMetaItem>
          <ConsoleMetaItem icon={Archive} label="归档" showLabel>{data.archived} / 5000 条</ConsoleMetaItem>
          <ConsoleMetaItem icon={Percent} label="实际接话率（按分支）" showLabel>{rate(data.answers, data.branches)}</ConsoleMetaItem>
          <ConsoleMetaItem icon={Database} label="查库命中" showLabel>{rate(data.hits, data.lookups)}</ConsoleMetaItem>
        </ConsoleMetaRow>
        <ConfigHelpTrigger title="群诊断统计口径">主动发言取本进程 24 小时内最近 5000 条；实际接话率以账号分支数为分母</ConfigHelpTrigger>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="font-medium">未接话原因</span>
        {Object.entries(data.reasons).length ? Object.entries(data.reasons).map(([key, n]) =>
          <span key={key} className="rounded-pallas-sm border border-border/60 px-1.5 py-0.5 text-muted-foreground">{labels[key] ?? key} <strong className="font-medium tabular-nums text-foreground">{n}</strong></span>) : <span className="text-muted-foreground">暂无已结束的未接话分支</span>}
      </div>
      {data.reasons.reject_count >= 3 && <Link to={target} className="underline">候选次数不足 {data.reasons.reject_count} 次，先回放对比，再考虑调高本群接话频率</Link>}
      {data.reasons.answer_disabled > 0 && <Link to={target} className="underline">接话曾被关闭，核对本群语料接话开关</Link>}
      {(data.reasons.reject_scope || data.reasons.reject_sources) > 0 && <Link to="/repeater?tab=config&field=corpus_share_mode" className="underline">存在跨群限制，核对全局共享范围</Link>}
      <details><summary className="cursor-pointer">当前生效配置与来源</summary>
        <div className="grid gap-2 pt-2 sm:grid-cols-2">
          {fields.filter(f => keys.includes(f.name)).map(f => {
            const v = values[f.name];
            return <p key={f.name}>{f.label ?? f.name}：{typeof v === "boolean" ? v ? "开" : "关" : String(v)}
              {" · "}{f.name in overrides ? "群覆盖" : `全局 / ${VALUE_SOURCE_LABELS[f.value_source ?? ""] ?? "来源未知"}`}</p>;
          })}
        </div>
      </details>
      {replay && <Replay data={data} group={group} fields={fields} values={values}
        revision={query.isError || query.isFetching ? null : revision} />}
    </>}
  </Card>;
}
