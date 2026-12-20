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
    <section className="panel min-w-0">
      <div className="panel__hd"><h2 className="text-sm font-semibold">{title}</h2></div>
      <dl className="panel__bd divide-y text-sm">
        {Object.entries(rows).map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-2">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right font-medium tabular-nums [overflow-wrap:anywhere]">{value?.toLocaleString() ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const laneNames: Record<string, string> = { chat: "聊天", storage: "存储", remote: "远程服务", command: "命令", tool: "工具" };

function Overview({ data }: { data: Metrics }) {
  const { counters: c, timings, lanes, group_messages: total } = data;
  const latency = (stage: string) => ["p50", "p95"].map(pct => {
    const ms = timings[`${stage}_ms_${pct}`];
    return ms == null ? "—" : `${ms.toFixed(1)} ms`;
  }).join(" / ");
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{data.day_key} · 当前进程今日累计，重启后重新计数；— 表示无样本</p>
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
      <form className="panel grid items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_1fr_auto]" onSubmit={event => {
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
        <Button type="submit" disabled={query.isFetching}>查询</Button>
      </form>
      <p className="text-sm leading-relaxed text-muted-foreground">
        从运行日志复制消息 ID，保留负号；仅查询在线且近 45 秒收到该群消息的账号，记录最多保留 2 分钟，不含消息正文
      </p>
      {submitted && (
        <StateBlock loading={query.isLoading} error={query.error} empty={!Object.keys(stages).length}
          emptyText="未找到可见记录，检查账号、群号和消息 ID，或用最近的消息重试">
          <MetricsList title="本条消息的处理记录" rows={Object.fromEntries(
            Object.entries(stages).map(([key, value]) => [stageNames[key] ?? key, reasons[value] ?? value]),
          )} />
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
    enabled: active === "overview", retry: false,
  });
  return (
    <div className="console-hub-page min-w-0 space-y-4">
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
          <div className="mb-3 flex flex-wrap gap-4 text-sm underline">
            <Link to="/plugins/repeater">插件管理与命令权限</Link>
            <Link to="/ai/learning">Agent 语义风格与互通组</Link>
          </div>
          <PluginConfigWorkspace pluginName="repeater" compact shouldBlockNavigation={({ nextLocation }) =>
            nextLocation.pathname !== "/repeater" || new URLSearchParams(nextLocation.search).get("tab") !== "config"
          } />
        </TabsContent>
      </SegTabs>
    </div>
  );
}
