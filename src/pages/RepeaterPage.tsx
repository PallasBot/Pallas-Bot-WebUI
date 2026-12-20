import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { consoleOpenapiGet, type ConsoleOpenapiPaths, type OpenapiOkData } from "@/api/consoleOpenapiClient";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import RefreshIconButton from "@/components/RefreshIconButton";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronDown } from "lucide-react";
import "@/styles/event-timeline.css";
import { TabsContent } from "@/components/ui/tabs";

type MetricsRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics"]["get"];
type TraceRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics/trace"]["get"];
type Metrics = OpenapiOkData<MetricsRequest>;
const tabs = [
  { value: "overview", label: "概览" },
  { value: "trace", label: "链路诊断" },
  { value: "config", label: "复读配置" },
];

function ratio(value: number | undefined, total: number | undefined) {
  return value != null && total && total > 0 ? `${(100 * value / total).toFixed(1)}%` : "—";
}

function MetricsList({ title, rows }: { title: string; rows: Record<string, number | string | null | undefined> }) {
  return (
    <Card className="min-w-0 px-4 py-3">
      <h2 className="mb-1 text-base font-semibold">{title}</h2>
      <dl className="divide-y divide-[var(--surface-divider)] text-sm">
        {Object.entries(rows).map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-2">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium tabular-nums [overflow-wrap:anywhere]">{value?.toLocaleString() ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

const laneNames: Record<string, string> = { chat: "聊天", storage: "存储", remote: "远程服务", command: "命令", tool: "工具" };

type RecordRow = Metrics["recent"][number];
const stagesZh: Record<string, string> = {
  shared: "等待合并查询",
  total: "首段总延迟", ingress: "入站与去重", scheduler: "调度等待", dispatch: "派发至复读",
  gate: "复读门控", scrub: "消息审查", eligibility: "冷却与联动", keywords: "关键词提取",
  cache: "候选缓存", repeat: "连续复读", db_find: "语料检索", policy: "偏好与禁用规则",
  select: "回答筛选", scene: "场景判断", candidate: "候选筛选", lookup: "语料查询", answer: "回答生成",
  deferred: "等待发送任务", stagger: "联动错峰", postprocess: "发送准备", typing: "模拟打字",
  outbound: "出口检查", claim: "首段认领", queue: "发送队列", throttle: "限速与重试等待",
  protocol: "协议调用", receipt: "回执返回", send_total: "发送与回执", repeater_delivery: "投递",
};
const outcomes: Record<string, string> = {
  sent: "成功", pending: "处理中", skipped: "放弃", miss: "未命中", expired: "过期",
  delegated: "转交联动", duplicate: "重复回复", filtered: "已过滤", offline: "账号离线",
  scope_changed: "互通范围变化", unavailable: "账号不可用",
};
const ms = (n: number) => `${n.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} ms`;

function Timeline({ row }: { row: RecordRow }) {
  const typing = row.steps.reduce((sum, s) => sum + (s.stage === "typing" ? s.ms : 0), 0);
  return <div className="space-y-2 py-3 text-sm">
    <p className="text-xs text-muted-foreground">
      {row.complete_origin ? "从收到群消息起" : "从复读入口起"} · 不含打字 {ms(Math.max(0, row.total_ms - typing))}
    </p>
    <ol className="space-y-2 tabular-nums [overflow-wrap:anywhere]">
      {row.steps.map((s, i) => <li key={i} className="grid grid-cols-[1fr_auto] items-center gap-x-2">
        <span className="min-w-0 [overflow-wrap:anywhere]">{stagesZh[s.stage] ?? s.stage}
          {s.reason && <span className="text-muted-foreground"> · {reasons[s.reason] ?? s.reason}</span>}
        </span>
        <span className="text-right">{ms(s.ms)} <small className="text-muted-foreground">（+{ms(s.end_ms)}）</small></span>
        <div className="col-span-2 mt-1 h-1 rounded bg-muted">
          <div className="h-full rounded bg-primary" style={{ width: `${Math.min(100, 100 * s.ms / (row.total_ms || 1))}%` }} />
        </div>
      </li>)}
    </ol>
    <p className="border-t pt-2 text-xs text-muted-foreground">
      学习 · {row.learn ? reasons[row.learn] ?? row.learn : "暂无记录"}{row.learn_ms != null && `（+${ms(row.learn_ms)}）`} · 单独记录，不累加
    </p>
  </div>;
}

function outcomeTone(outcome: string) {
  if (outcome === "sent") return "success";
  if (outcome === "pending") return "info";
  return outcomes[outcome] ? "neutral" : "error";
}

function Recent({ data }: { data: Metrics }) {
  const [filter, setFilter] = useState("all");
  const recent = data.recent ?? [];
  const rows = recent.filter(r => filter === "all" || (filter === "failed" ? !outcomes[r.outcome] : filter === r.outcome));
  const ranked = Object.entries(data.latency ?? {}).sort((a, b) => b[1].p95 - a[1].p95);
  const total = data.latency?.total;
  return <div className="grid min-w-0 items-start gap-3 lg:grid-cols-2">
    <Card className="min-w-0 space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">最近复读 <span className="text-xs font-normal text-muted-foreground">{rows.length} 条</span></h2>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger aria-label="筛选复读结果" className="h-9 w-auto min-w-28 gap-2"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries({ all: "全部结果", ...outcomes, failed: "发送失败" }).map(([key, label]) =>
              <SelectItem key={key} value={key}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">近 2 分钟 · 最多 12 条成功记录和 20 条其他记录</p>
        {!rows.length && <div className="flex flex-wrap items-center gap-2 py-3 text-sm text-muted-foreground">
          {filter === "all" ? "暂无复读记录" : <>暂无符合条件的记录<Button size="sm" variant="outline" onClick={() => setFilter("all")}>清除筛选</Button></>}
        </div>}
        <div className="event-timeline max-h-[32rem] overflow-auto">
          {rows.map(row => <details className="group" data-tone={outcomeTone(row.outcome)} key={`${row.bot_id}:${row.group_id}:${row.message_id}:${row.at}`}>
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 pr-1 text-sm tabular-nums max-[380px]:gap-x-1 max-[380px]:text-xs">
              <span>{new Date(row.at * 1000).toLocaleTimeString("zh-CN")}</span>
              <span className="event-tag">{outcomes[row.outcome] ?? "发送失败"}</span>
              <span className="ml-auto inline-flex items-center gap-1 font-medium">
                {ms(row.total_ms)}
                <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
              </span>
              <span className="w-full text-xs text-muted-foreground [overflow-wrap:anywhere]">
                牛牛 {row.bot_id} · 群 {row.group_id} · 消息 {row.message_id}
              </span>
            </summary>
            <Timeline row={row} />
          </details>)}
        </div>
      </div>
    </Card>
    <Card className="min-w-0 space-y-2 p-4">
      <h2 className="flex min-h-9 items-center gap-2 text-base font-semibold">首段延迟排行 <span className="text-xs font-normal text-muted-foreground">{total?.count ?? 0} 条</span></h2>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">当前进程最近 512 条以内的成功首段 · 按 P95 降序（ms）</p>
        {!total && <p className="text-sm">等待首条完整发送回执</p>}
        {total && <div className="max-h-[32rem] overflow-auto text-xs tabular-nums">
          <div className="sticky top-0 grid grid-cols-[1.5fr_repeat(3,1fr)] gap-1 bg-card py-2 text-right text-muted-foreground">
            <span className="text-left">阶段 / 样本</span><span>P50</span><span>P95</span><span>P99</span>
          </div>
          {ranked.map(([key, v]) => <div key={key} className="grid grid-cols-[1.5fr_repeat(3,1fr)] items-center gap-1 border-t py-2 text-right [overflow-wrap:anywhere]">
            <span className="text-left font-medium">{stagesZh[key] ?? key} <small>{v.count}</small></span>
            {[v.p50, v.p95, v.p99].map((value, i) => <span className={i === 1 ? "font-semibold" : "text-muted-foreground"} key={i}>{value.toFixed(1)}</span>)}
          </div>)}
        </div>}
      </div>
    </Card>
  </div>;
}

function Overview({ data }: { data: Metrics }) {
  const { counters: c, timings, lanes, group_messages: total } = data;
  const latency = (stage: string) => ["p50", "p95"].map(pct => {
    const ms = timings[`${stage}_ms_${pct}`];
    return ms == null ? "—" : `${ms.toFixed(1)} ms`;
  }).join(" / ");
  return (
    <div className="space-y-4">
      <Recent data={data} />
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">今日统计</h2>
        <span className="text-xs text-muted-foreground">{data.day_key} · 当前进程重启后重新计数，— 表示无样本</span>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricsList title="复读学习" rows={{
          群消息: total, 学习入队: c.learn_enqueued, 入队占比: ratio(c.learn_enqueued, total),
          排队降级期间入队: c.learn_enqueued_under_lane, 过载跳过: c.learn_skipped_shed,
          数据库压力跳过: c.learn_skipped_pg, 队列压力跳过: c.learn_skipped_queue, 入队时已满: c.learn_skipped_full,
        }} />
        <MetricsList title="入口过滤" rows={{
          复读入口: c.events, 命令: c.early_plugin_command, 点名: c.early_addressed, 记忆教学: c.early_teaching,
          停止与禁用: c.early_control, 敏感内容: c.early_sensitive, 消息审查: c.early_message_scrub, 重复消息: c.early_message_id_dup,
        }} />
        <MetricsList title="接话候选" rows={{
          候选查询: c.bundle_lookup_calls, 查到候选: c.bundle_found, 连续复读单独判定: c.bundle_repeat_bypass,
          跨群候选占比: ratio(c.reply_source_cross_group, c.reply_total),
          缓存命中: c.bundle_cache_hit, 空结果缓存命中: c.bundle_cache_negative_hit, 合并等待: c.bundle_coalesced, 查询超时: c.bundle_timeout,
        }} />
        <MetricsList title="首段发送权" rows={{
          普通复读: c.reply_claim_repeater, 多牛联动: c.reply_claim_fanout, Agent: c.reply_claim_agent,
          复读让出: c.reply_yield_repeater, 联动让出: c.reply_yield_fanout, Agent让出: c.reply_yield_agent,
          重复认领: c.reply_claim_duplicate, 缺少标识: c.reply_claim_untracked,
        }} />
        <MetricsList title="查询耗时 · P50 / P95" rows={{
          候选查询: latency("bundle"), 查找语料: latency("db_find"), SQL: latency("sql_total"), 筛选: latency("select"),
        }} />
        <MetricsList title="未接话原因" rows={{
          文本过滤: c.reply_skip_text, 账号不可用或冷却: c.reply_skip_unavailable, 联动未获选: c.reply_skip_fanout,
          未找到语料: c.bundle_stage_db_miss, 筛选后无候选: c.bundle_stage_no_candidates, 近期重复: c.reply_skip_recent,
          互通范围变化: c.reply_skip_scope, 无可发送内容: c.reply_skip_unplayable,
        }} />
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        入口可能包含多账号副本；发送权按账号统计，实际投递以回执为准；耗时取各阶段最近最多 512 个样本
      </p>
      <h2 className="text-base font-semibold">派发通道</h2>
      {!Object.keys(lanes).length && <p className="text-sm text-muted-foreground">暂无通道活动</p>}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Object.entries(lanes).map(([name, lane]) => (
          <MetricsList key={name} title={laneNames[name] ?? name} rows={{
            "使用中 / 上限": `${lane.in_use ?? "—"} / ${lane.limit ?? "—"}`, 申请次数: lane.attempts,
            慢等待: lane.slow, 超时: lane.timeouts,
            累计等待: `${(lane.wait_ms / 1000).toFixed(1)} s`, 累计占用: `${(lane.held_ms / 1000).toFixed(1)} s`,
            等待最久的插件: lane.top_waiter, 占用最久的插件: lane.top_holder,
          }} />
        ))}
      </div>
    </div>
  );
}

const stageNames: Record<string, string> = {
  gate: "复读入口", candidate: "候选", learn: "学习", answer: "回答", agent: "Agent 权限",
  agent_speak: "Agent 接话", agent_reply_gate: "回复门控", agent_necessity: "回复必要性", agent_submit: "模型提交",
  claim: "首段发送权", repeater_delivery: "复读投递", agent_delivery: "Agent 投递",
};
const reasons: Record<string, string> = {
  reject_empty: "语料中没有回答", reject_count: "回答次数不足", reject_ban: "回答已禁用",
  reject_recent: "最近已回复相同关键词", reject_echo: "与原消息关键词相同", reject_scope: "超出互通范围",
  reject_samples: "没有可用样本", reject_sources: "跨群来源数量不足",
  reject_pick: "未选出回答文本", reject_plan: "无法生成发送内容",
  no_text: "无有效文本", no_keywords: "无关键词", context: "不符合语料查询条件",
  negative: "空结果命中", hit: "命中", miss: "未命中", timeout: "超时", db_timeout: "数据库超时",
  other: "查询异常", failed: "发送异常", delegated: "转交联动", duplicate: "重复回复", offline: "账号离线",
  enqueued: "已入队", accepted: "已通过", found: "找到候选", none: "无候选", text: "文本过滤", filtered: "已过滤",
  unavailable: "账号不可用或冷却中", fanout_lost: "联动未获选", teaching: "记忆教学", control: "停止或禁用",
  addressed: "点名", sensitive: "敏感内容", plugin_command: "命令", message_scrub: "消息审查",
  plugin_disabled: "插件已关闭", message_id_dup: "消息 ID 重复", group_event_dup: "群消息重复", self_sent: "自己发送",
  claim: "未取得学习权", ineligible: "不符合学习条件", pg: "数据库压力", queue: "队列压力", full: "队列已满",
  shed_matcher: "候选过载", shed_send: "发送压力", shed_cold_start: "冷启动", permission_denied: "权限不足",
  agent: "Agent", repeater: "复读", fanout: "多牛联动", yield_agent: "Agent 让出", yield_repeater: "复读让出",
  yield_fanout: "联动让出", claim_duplicate: "重复认领", reply_already_claimed: "已有其他回复",
  sent: "发送成功", expired: "已过期", partial: "部分发送", delivery_complete: "发送完成", delivery_failed: "发送失败",
  scope_changed: "互通范围已变化", no_delivery_segments: "无可发送内容",
};

function Trace() {
  const [fields, setFields] = useState({ bot_id: "", group_id: "", message_id: "" });
  const [submitted, setSubmitted] = useState<typeof fields | null>(null);
  const query = useQuery({
    queryKey: ["repeater-trace", submitted],
    queryFn: () => consoleOpenapiGet<TraceRequest>("/repeater-metrics/trace", { params: submitted }),
    enabled: submitted !== null, retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const stages = query.data?.stages ?? {};
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
      <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={event => {
        event.preventDefault();
        if (submitted) void query.refetch();
        else setSubmitted(fields);
      }}>
        {(["bot_id", "group_id", "message_id"] as const).map((key, i) => (
          <label key={key} className="min-w-0 space-y-1 text-sm">
            <span>{["牛牛账号", "群号", "消息 ID"][i]}</span>
            <Input required autoComplete="off" maxLength={20} inputMode={i === 2 ? "text" : "numeric"}
              pattern={i === 2 ? "-?[1-9][0-9]*" : "[1-9][0-9]*"} value={fields[key]}
              onChange={event => {
                setSubmitted(null);
                setFields({ ...fields, [key]: event.target.value.trim() });
              }} />
          </label>
        ))}
        <Button type="submit" disabled={query.isFetching}>{query.isFetching ? "查询中…" : "查询"}</Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        消息 ID 取自<Link className="underline" to="/logs">运行日志</Link>，保留负号；账号须在线且近 45 秒收到该群消息<br />
        记录最多保留 2 分钟，不含消息正文
      </p>
      </Card>
      {submitted && (
        <StateBlock loading={query.isLoading} error={query.error} empty={!Object.keys(stages).length && !query.data?.timeline}
          emptyText="未找到可见记录，检查账号、群号和消息 ID，或用最近的消息重试">
          {query.data?.timeline && <Card className="px-4 pt-3"><h2 className="font-semibold">阶段耗时</h2><Timeline row={query.data.timeline} /></Card>}
          {!!Object.keys(stages).length && <MetricsList title="消息处理记录" rows={Object.fromEntries(
            Object.entries(stages).map(([key, value]) => [stageNames[key] ?? key, reasons[value] ?? value]),
          )} />}
        </StateBlock>
      )}
    </div>
  );
}

export default function RepeaterPage() {
  const [params, setParams] = useSearchParams();
  const active = tabs.find(tab => tab.value === params.get("tab"))?.value ?? "overview";
  const query = useQuery({
    queryKey: ["repeater-metrics"],
    queryFn: () => consoleOpenapiGet<MetricsRequest>("/repeater-metrics"),
    enabled: active === "overview", retry: false, gcTime: 0, refetchInterval: active === "overview" ? 15000 : false,
  });
  return (
    <div className="min-w-0 space-y-4">
      <PageMasthead title="复读" actions={active === "overview" && (
        <RefreshIconButton busy={query.isFetching} onClick={() => query.refetch()} />
      )} />
      <SegTabs value={active} options={tabs} onValueChange={tab => setParams({ tab })} fullOnNarrow
        tone="accent" ariaLabel="复读分区" activationMode="manual">
        <TabsContent value="overview">
          <StateBlock loading={query.isLoading} error={query.error}>
            {query.data && <Overview data={query.data} />}
          </StateBlock>
        </TabsContent>
        <TabsContent value="trace"><Trace /></TabsContent>
        <TabsContent value="config" className="repeater-config">
          <div className="mb-3 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline"><Link to="/plugins/repeater">插件管理与命令权限</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/ai/learning">Agent 语义风格与互通组</Link></Button>
          </div>
          <PluginConfigWorkspace pluginName="repeater" compact shouldBlockNavigation={({ nextLocation }) =>
            nextLocation.pathname !== "/repeater" || new URLSearchParams(nextLocation.search).get("tab") !== "config"
          } />
        </TabsContent>
      </SegTabs>
    </div>
  );
}
