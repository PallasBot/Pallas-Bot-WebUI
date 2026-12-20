import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useBotGroupOptions } from "@/components/ai/AiGovernanceScopeFields";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import { Combobox } from "@/components/ui/combobox";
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
import { Activity, ChevronDown, Clock, Search } from "lucide-react";
import "@/styles/management-pages.css";
import "@/styles/event-timeline.css";
import { TabsContent } from "@/components/ui/tabs";

type MetricsRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics"]["get"];
type TraceRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics/trace"]["get"];
type Metrics = OpenapiOkData<MetricsRequest>;
const tabs = [
  { value: "overview", label: "概览" },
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
    {row.learn_ms != null && <p className="border-t pt-2 text-xs text-muted-foreground">
      学习记录时间 +{ms(row.learn_ms)} · 不累加到总耗时
    </p>}
  </div>;
}

function outcomeTone(outcome: string) {
  if (outcome === "sent") return "success";
  if (outcome === "pending") return "info";
  return outcomes[outcome] ? "neutral" : "error";
}

function RecentMessage({ row }: { row: RecordRow }) {
  const [open, setOpen] = useState(false);
  return <details className="group" data-tone={outcomeTone(row.outcome)} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 pr-1 text-sm tabular-nums max-[380px]:gap-x-1 max-[380px]:text-xs">
      <span>{new Date(row.at * 1000).toLocaleTimeString("zh-CN")}</span>
      <span className="event-tag">{outcomes[row.outcome] ?? "发送失败"}</span>
      <span className="ml-auto inline-flex items-center gap-1 font-medium">
        {ms(row.total_ms)}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
      </span>
      <span className="w-full text-xs text-muted-foreground [overflow-wrap:anywhere]">
        Bot {row.bot_id} · 群 {row.group_id} <span className="inline-block">消息 {row.message_id}</span>
      </span>
    </summary>
    {open && <MessageDetails row={row} fields={{
      bot_id: String(row.bot_id), group_id: String(row.group_id), message_id: String(row.message_id),
    }} />}
  </details>;
}

function Recent({ data }: { data: Metrics }) {
  const [filter, setFilter] = useState("all");
  const recent = data.recent ?? [];
  const rows = recent.filter(r => filter === "all" || (filter === "failed" ? !outcomes[r.outcome] : filter === r.outcome));
  const ranked = Object.entries(data.latency ?? {}).filter(([key]) => key !== "total").sort((a, b) => b[1].p95 - a[1].p95);
  const total = data.latency?.total;
  return <div className="grid min-w-0 items-start gap-4 min-[1180px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <Card className="min-w-0 space-y-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Activity className="hidden size-4 min-[400px]:block" aria-hidden />最近复读 <span className="text-xs font-normal text-muted-foreground">{rows.length} 条</span></h2>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger aria-label="筛选复读结果" className="h-9 w-auto min-w-28 gap-2"><SelectValue /></SelectTrigger>
          <SelectContent>
            {Object.entries({ all: "全部结果", ...outcomes, failed: "发送失败" }).map(([key, label]) =>
              <SelectItem key={key} value={key}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-3">
        <p className="border-b border-[var(--surface-divider)] pb-3 text-xs text-muted-foreground">近 2 分钟 · 最多 12 条成功、20 条其他</p>
        {!rows.length && <div className="flex flex-wrap items-center gap-2 py-3 text-sm text-muted-foreground">
          {filter === "all" ? "暂无复读记录" : <>暂无符合条件的记录<Button size="sm" variant="outline" onClick={() => setFilter("all")}>清除筛选</Button></>}
        </div>}
        <div className="event-timeline max-h-[32rem] overflow-auto">
          {rows.map(row => <RecentMessage key={`${row.bot_id}:${row.group_id}:${row.message_id}:${row.at}`} row={row} />)}
        </div>
      </div>
    </Card>
    <Card className="min-w-0 space-y-2 p-4">
      <h2 className="flex min-h-9 items-center gap-2 text-base font-semibold"><Clock className="size-4" aria-hidden />首段延迟排行 <span className="text-xs font-normal text-muted-foreground">{total?.count ?? 0} 条</span></h2>
      <div className="space-y-3">
        <p className="text-xs text-muted-foreground">最近最多 512 条成功首段 · 各阶段按 P95 降序（ms）</p>
        {!total && <p className="text-sm">等待首条完整发送回执</p>}
        {total && <div className="max-h-[32rem] overflow-auto text-xs tabular-nums">
          <div className="sticky top-0 grid grid-cols-[1.5fr_repeat(3,1fr)] gap-1 bg-card py-2 text-right text-muted-foreground">
            <span className="text-left">阶段 / 样本</span><span>P50</span><span>P95</span><span>P99</span>
          </div>
          <div className="grid grid-cols-[1.5fr_repeat(3,1fr)] gap-1 rounded-md bg-muted/60 py-2 text-right font-semibold [overflow-wrap:anywhere]">
            <span className="text-left">首段总延迟</span>
            {[total.p50, total.p95, total.p99].map((value, i) => <span key={i}>{value.toFixed(1)}</span>)}
          </div>
          {ranked.map(([key, v]) => <div key={key} className="grid grid-cols-[1.5fr_repeat(3,1fr)] items-center gap-1 border-b border-[var(--surface-divider)] py-2 text-right [overflow-wrap:anywhere]">
            <span className="text-left font-medium">{stagesZh[key] ?? key} <small className="text-muted-foreground">{v.count}</small></span>
            {[v.p50, v.p95, v.p99].map((value, i) => <span className={i === 1 ? "font-semibold" : "text-muted-foreground"} key={i}>{value.toFixed(1)}</span>)}
            <span aria-hidden className="col-span-4 h-1 overflow-hidden rounded bg-muted">
              <span className="block h-full rounded bg-[var(--accent)] opacity-50" style={{ width: `${100 * v.p95 / (ranked[0][1].p95 || 1)}%` }} />
            </span>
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
      <Card className="repeater-summary">
        {[
          ["今日群消息", total?.toLocaleString("zh-CN")],
          ["学习入队", c.learn_enqueued?.toLocaleString("zh-CN")],
          ["候选查询", c.bundle_lookup_calls?.toLocaleString("zh-CN")],
          ["首段延迟 P95", data.latency?.total ? ms(data.latency.total.p95) : undefined],
        ].map(([label, value]) => <div className="min-w-0 px-4" key={label}>
          <div className="text-xs text-muted-foreground">{label}</div>
          <div className="mt-1 text-base font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-lg">{value ?? "—"}</div>
        </div>)}
      </Card>
      <Recent data={data} />
      <details className="management-disclosure">
      <summary>今日统计<span>{data.day_key}</span><ChevronDown aria-hidden /></summary>
      <p className="mb-3 text-xs text-muted-foreground">当前进程重启后重新计数，— 表示无样本</p>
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
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        入口可能包含多账号副本；发送权按账号统计，实际投递以回执为准；耗时取各阶段最近最多 512 个样本
      </p>
      </details>
      <details className="management-disclosure">
      <summary>派发通道<span>{Object.keys(lanes).length} 个通道</span><ChevronDown aria-hidden /></summary>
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
      </details>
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

type TraceFields = { bot_id: string; group_id: string; message_id: string };

function MessageDetails({ fields, row }: { fields: TraceFields; row?: RecordRow }) {
  const query = useQuery({
    queryKey: ["repeater-trace", fields],
    queryFn: () => consoleOpenapiGet<TraceRequest>("/repeater-metrics/trace", { params: fields }),
    retry: false, gcTime: 0, refetchOnWindowFocus: false,
  });
  const timeline = row ?? query.data?.timeline;
  const stages = { ...(timeline?.learn ? { learn: timeline.learn } : {}), ...query.data?.stages };
  return <div className="min-w-0 space-y-2 text-sm">
    {timeline && <Timeline row={timeline} />}
    {query.isLoading && <p role="status">正在查询处理记录…</p>}
    {query.error && <p role="alert">处理记录查询失败，检查 Bot 在线状态后重试</p>}
    {query.isSuccess && !timeline && !Object.keys(stages).length && <p role="status">未找到记录，检查 Bot、群聊和消息 ID，或换一条近期消息</p>}
    {!!Object.keys(stages).length && <dl className="divide-y divide-[var(--surface-divider)]">
      {Object.entries(stages).map(([key, value]) => <div key={key} className="flex flex-wrap justify-between gap-x-2 py-1.5 [overflow-wrap:anywhere]">
        <dt className="text-muted-foreground">{stageNames[key] ?? key}</dt><dd>{reasons[value] ?? value}</dd>
      </div>)}
    </dl>}
    {query.isError && <Button variant="outline" size="sm" onClick={() => query.refetch()}>重试</Button>}
  </div>;
}

function Trace() {
  const [fields, setFields] = useState<TraceFields>({ bot_id: "", group_id: "", message_id: "" });
  const [submitted, setSubmitted] = useState<TraceFields | null>(null);
  const { bots, favorites, botReady, groupOptions, groupsQ } = useBotGroupOptions(fields.bot_id, fields.group_id);
  const valid = botReady && /^[1-9]\d*$/.test(fields.group_id) && /^-?[1-9]\d*$/.test(fields.message_id);
  function change(patch: Partial<TraceFields>) {
    setSubmitted(null);
    setFields({ ...fields, ...patch });
  }
  const chooseBot = (bot_id: string) => {
    if (bot_id !== fields.bot_id) change({ bot_id, group_id: "" });
  };
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-4">
      <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={event => {
        event.preventDefault();
        if (!valid) return;
        setSubmitted(fields);
        setAttempt(n => n + 1);
      }}>
        <div className="min-w-0 space-y-1 text-sm">
          <span>Bot 账号</span>
          {bots.length ? <BotAccountCombobox bots={bots} favorites={favorites} value={fields.bot_id} onValueChange={chooseBot}
            ariaLabel="Bot 账号" placeholder="选择 Bot" triggerClassName="!w-full min-w-0 !max-w-none !justify-between" /> :
            <Input aria-label="Bot 账号" placeholder="输入 Bot QQ" inputMode="numeric" maxLength={20}
              value={fields.bot_id} onChange={event => chooseBot(event.target.value.trim())} />}
        </div>
        <div className="min-w-0 space-y-1 text-sm">
          <span>群聊</span>
          <Combobox ariaLabel="群聊" options={groupOptions} value={fields.group_id} disabled={!botReady}
            onValueChange={group_id => change({ group_id })} loading={groupsQ.isLoading} allowCustom
            triggerClassName="w-full min-w-0 max-w-none" placeholder={botReady ? "选择或输入群号" : "先选择 Bot"}
            searchPlaceholder="搜索群名或输入群号" />
        </div>
        <label className="min-w-0 space-y-1 text-sm">
          <span>消息 ID</span>
          <Input required autoComplete="off" maxLength={20} placeholder="粘贴 ID，保留负号"
            pattern="-?[1-9][0-9]*" value={fields.message_id}
            onChange={event => change({ message_id: event.target.value.trim() })} />
        </label>
        <Button type="submit" disabled={!valid}>查询</Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        从<Link className="underline" to="/logs">运行日志</Link>复制消息 ID，Bot 须在线且近 45 秒内收到该群消息<br />
        记录保留 2 分钟，不含消息正文
      </p>
      {submitted && <MessageDetails key={attempt} fields={submitted} />}
      </Card>
    </div>
  );
}

export default function RepeaterPage() {
  const [params, setParams] = useSearchParams();
  const active = tabs.find(tab => tab.value === params.get("tab"))?.value ?? "overview";
  const searching = params.get("tab") === "trace";
  const query = useQuery({
    queryKey: ["repeater-metrics"],
    queryFn: () => consoleOpenapiGet<MetricsRequest>("/repeater-metrics"),
    enabled: active === "overview", retry: false, gcTime: 0, refetchInterval: active === "overview" ? 15000 : false,
  });
  return (
    <div className="management-page">
      <PageMasthead title="复读" actions={active === "overview" && (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" aria-expanded={searching} onClick={() => setParams(searching ? {} : { tab: "trace" })}>
            <Search aria-hidden className="size-4" />{searching ? "收起查询" : "按消息查询"}
          </Button>
          <RefreshIconButton busy={query.isFetching} onClick={() => query.refetch()} />
        </div>
      )} />
      <SegTabs className="management-tabs" value={active} options={tabs} onValueChange={tab => setParams({ tab })} fullOnNarrow
        tone="accent" ariaLabel="复读分区" activationMode="manual">
        <TabsContent value="overview" className="space-y-3">
          {searching && <Trace />}
          <StateBlock loading={query.isLoading} error={query.error}>
            {query.data && <Overview data={query.data} />}
          </StateBlock>
        </TabsContent>
        <TabsContent value="config" className="repeater-config">
          <PluginConfigWorkspace pluginName="repeater" compact shouldBlockNavigation={({ nextLocation }) =>
            nextLocation.pathname !== "/repeater" || new URLSearchParams(nextLocation.search).get("tab") !== "config"
          } />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline"><Link to="/plugins/repeater">插件与命令权限</Link></Button>
            <Button asChild size="sm" variant="outline"><Link to="/ai/learning">语义风格与互通组</Link></Button>
          </div>
        </TabsContent>
      </SegTabs>
    </div>
  );
}
