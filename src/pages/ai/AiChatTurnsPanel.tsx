import ConsolePagerBar from "@/components/ConsolePagerBar";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, ListTree, MessagesSquare } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { getTurn, getTurns, type TurnEvent, type TurnPage, type TurnState, type TurnTriggerPreview } from "@/api/chatTurnsApi";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import { parseScopeBotId, parseScopeGroupId, useAiObservationScope } from "@/components/ai/AiObservationScopeContext";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import TaskBodySection from "@/components/TaskBodySection";
import { isTaskBodyVisible, useTaskBodySetting } from "@/api/taskBodyApi";
import { copyTextToClipboard } from "@/utils/clipboard";
import { formatLogDisplayDateTime } from "@/utils/logDisplay";
import { taskListStyles } from "./taskListStyles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import SearchInput from "@/components/SearchInput";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import "@/styles/event-timeline.css";

const states: Record<TurnState, string> = {
  sent: "已送达", partial: "部分送达", silent: "未发送", failed: "失败",
  skip: "已跳过", defer: "已延后", low_engagement: "简短回应", incomplete: "缺少结果",
};
const layers: Record<TurnEvent["layer"], string> = {
  perception: "感知", cognition: "认知", motivation: "动机", decision: "决策",
  expression: "表达", execution: "执行", feedback: "反馈",
};
const labels: Record<string, string> = {
  ...states, ...layers, ingress: "消息进入", speak: "接话筛选", reply_gate: "回复检查", necessity: "参与意愿",
  submit: "提交", provider: "模型调用", output: "输出检查", delivery: "投递",
  accepted: "已接收", proceed: "继续", success: "完成", called: "已调用", skipped: "已跳过",
  handler_entered: "收到消息", to_me: "直接对话", ambient: "主动接话", mention: "被提及", followup: "续聊",
  queued: "排队等待", queue_merged: "已合并到其他回合", queue_overflow: "队列已满", queue_expired: "排队过期",
  noise: "消息过短或无实质内容", bystander: "对他人说话", addressed_elsewhere: "消息指向他人",
  ambient_no_topic: "缺少可接的话题", ambient_low_score: "参与分数不足", ambient_miss: "本轮未抽中",
  ambient_coalesced: "其他话题优先", ambient_budget: "接话次数已达上限", ambient_cooldown: "主动接话冷却中",
  ambient_recent_reply: "刚刚回复过", ambient_affinity: "关系未达接话条件", ambient_review: "旁听复核通过",
  ambient_off: "未开启主动接话", bot_unanswered: "上次发言未获回应", back_and_forth: "群友正在交谈",
  wait_for_more: "等待补充", cooldown: "回复冷却中", command: "命令消息", stop_request: "对方要求停止",
  shared_topic: "共同话题", relationship: "有关系记录", last_engaged: "上次积极回应", topic_interest: "话题兴趣",
  active_plan: "已有安排", new_plan: "新安排", checkin: "跟进近况", preference: "偏好", multi_party: "多人对话",
  rule: "规则", model: "模型", preselected: "预选话题", reply: "回复", pass: "保持沉默", tool: "使用工具",
  follow_up: "追问", answer: "回答", joke: "玩笑", ack: "接话", plain: "普通消息", quote: "引用回复",
  casual: "轻松", serious: "认真", smalltalk: "闲聊", exchange_tone: "延续情绪", scene_tone: "场景语气",
  behavior: "行为提示", tools_allowed: "允许使用工具", reply_only: "仅回复", delivery_complete: "投递完成",
  delivery_failed: "投递失败", delivery_partial: "部分送达", delivery_target_missing: "缺少投递目标",
  no_delivery_segments: "没有可发送的文本", empty_after_filter: "过滤后无可发送内容",
  empty_output: "模型未返回文本", model_pass: "模型选择不回复", processed: "已处理",
  callback_failed: "回调失败",
  engaged: "积极回应", neutral: "中性回应", ignored: "未接话", awkward: "回应不自然", derailed: "偏离话题",
  insufficient_evidence: "证据不足", observed: "已观察", pattern_scored: "已调整策略分数", no_pattern_score: "未调整策略分数",
  tool_call_count: "工具调用", failed_tool_call_count: "工具失败", candidate_tool_count: "候选工具",
  latency_ms: "耗时", delivery_latency_ms: "投递耗时", first_reply_latency_ms: "首条回复耗时",
  context_assembly_ms: "上下文组装", send_queue_wait_ms: "排队耗时", sent_bubble_count: "已发气泡",
  total_bubble_count: "计划气泡", prompt_tokens: "输入 Token", completion_tokens: "输出 Token",
  auto_person_facts_injected_count: "人物事实", personal_old_topics_injected_count: "旧话题",
};
const label = (code: string) => Object.hasOwn(labels, code) ? labels[code] : code;
const time = formatLogDisplayDateTime;
const pageSize = 20;

function TurnTruncationHint() {
  return <p className="min-w-0 text-xs leading-snug text-muted-foreground">仅展示最近记录，部分回合可能缺少早期事件</p>;
}

const timingLabels = {
  context_assembly_ms: "上下文组装",
  send_queue_wait_ms: "发送排队",
  first_reply_latency_ms: "首条回复",
  delivery_latency_ms: "投递",
} as const;

function TurnTimings({ events, state }: { events: TurnEvent[]; state: TurnState }) {
  const last = events.at(-1);
  const stoppedAtGate = state === "skip" && (last?.stage === "speak" || last?.stage === "reply_gate");
  const emptyText = stoppedAtGate
    ? `在${label(last.stage)}时跳过，未记录该阶段耗时`
    : state === "incomplete" ? "回合记录不完整，暂无阶段耗时" : "该回合未上报阶段耗时";
  const recorded = new Map<string, number>();
  const save = (name: string, value: number | undefined) => {
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) recorded.set(name, value);
  };
  for (const event of events) {
    for (const [key, name] of Object.entries(timingLabels)) save(name, event.metrics[key]);
    if (event.stage === "provider") save("最近一次模型调用", event.metrics.latency_ms);
  }
  const timings = [
    timingLabels.context_assembly_ms, "最近一次模型调用", timingLabels.send_queue_wait_ms,
    timingLabels.first_reply_latency_ms, timingLabels.delivery_latency_ms,
  ].flatMap(name => {
    const ms = recorded.get(name);
    if (ms == null) return [];
    const seconds = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 2 });
    return [{ name, value: ms < 1000 ? `${ms} 毫秒` : `${seconds.format(ms / 1000)} 秒` }];
  });
  return <section aria-label="阶段耗时" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
    <h4 className="text-xs font-medium text-muted-foreground">阶段耗时</h4>
    {timings.length ? <dl className="grid grid-cols-2 gap-3 rounded-pallas-md bg-[var(--foundation-inset-fill)] p-3 xl:grid-cols-3">
      {timings.map(({ name, value }) => <div key={name} className="min-w-0 space-y-1">
        <dt className="text-xs text-muted-foreground">{name}</dt>
        <dd className="text-sm font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl> : <p className="text-xs text-muted-foreground">{emptyText}</p>}
  </section>;
}

const routeLabel = (provider: string | null | undefined, model: string | null | undefined) =>
  provider || model ? `${provider || "服务商未知"} · ${model || "模型未知"}` : "未知";

function TurnModelRouting({ events }: { events: TurnEvent[] }) {
  const calls = events.filter(event => event.stage === "provider");
  if (!calls.length) return null;
  const requested = calls.find(event => event.requested_provider || event.requested_model);
  const firstAttempt = calls.find(event => event.provider || event.model);
  const success = calls.filter(event => event.decision === "success").at(-1);
  return <section aria-label="模型调用" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
    <h4 className="text-xs font-medium text-muted-foreground">模型调用</h4>
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3 rounded-pallas-md bg-[var(--foundation-inset-fill)] p-3">
      <div className="min-w-0 space-y-1">
        <dt className="text-xs text-muted-foreground">{requested ? "请求主路由" : "首个已记录调用"}</dt>
        <dd className="text-sm font-semibold [overflow-wrap:anywhere]">{requested
          ? routeLabel(requested.requested_provider, requested.requested_model)
          : routeLabel(firstAttempt?.provider, firstAttempt?.model)}</dd>
      </div>
      <div className="min-w-0 space-y-1">
        <dt className="text-xs text-muted-foreground">最近成功调用</dt>
        <dd className="text-sm font-semibold [overflow-wrap:anywhere]">{success
          ? routeLabel(success.provider, success.model) : "未记录成功调用"}</dd>
      </div>
      <div className="min-w-0 space-y-1">
        <dt className="text-xs text-muted-foreground">服务端报告模型</dt>
        <dd className="text-sm font-semibold [overflow-wrap:anywhere]">{success?.reported_model || "未知"}</dd>
      </div>
    </dl>
  </section>;
}


function TurnBadge({ state }: { state: TurnState }) {
  return <Badge size="compact" variant={state === "failed" ? "danger" : state === "sent" ? "success" : "secondary"}>{states[state]}</Badge>;
}

function turnReason(event: TurnEvent | undefined, state: TurnState) {
  if (!event) return states[state];
  const decision = label(event.decision);
  return event.reason ? label(event.reason) : decision === states[state] ? label(event.stage) : decision;
}

function triggerText(preview: TurnTriggerPreview | null | undefined, enabled: boolean): string {
  if (!preview || !enabled || typeof preview.text !== "string" || !Number.isFinite(preview.expires_at) || preview.expires_at <= Date.now() / 1000) return "";
  return preview.text;
}

function TurnHeading({ state, event, trigger }: { state: TurnState; event?: TurnEvent; trigger?: string }) {
  const reason = turnReason(event, state);
  return <div className="min-w-0 space-y-1">
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
      <span className="max-w-full min-w-0 line-clamp-2 font-semibold [overflow-wrap:anywhere]">{trigger || reason}</span>
      {event && <Badge size="compact" variant="outline">{layers[event.layer]}</Badge>}
      <TurnBadge state={state} />
    </div>
    {trigger && reason !== states[state] && reason !== trigger && <p className="line-clamp-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{reason}</p>}
  </div>;
}

function Filter({ title, value, options, change }: {
  title: string; value: string; options: Record<string, string>; change: (value: string) => void;
}) {
  return <Select value={value} onValueChange={change}>
    <SelectTrigger aria-label={title} className="w-full min-w-0"><SelectValue /></SelectTrigger>
    <SelectContent>
      <SelectItem value="all">全部{title}</SelectItem>
      {Object.entries(options).map(([k, text]) => <SelectItem key={k} value={k}>{text}</SelectItem>)}
    </SelectContent>
  </Select>;
}

function Timeline({ events, open }: { events: TurnEvent[]; open: (id: string) => void }) {
  return <ol className="event-timeline text-sm">
    {events.map((event, index) => {
      const { decision, reason, score, stage, layer } = event;
      const tags = [...new Set([event.speak_trigger, event.failure_class, event.output_filter_action,
        ...event.signals ?? [], ...event.factors ?? []])];
      const deliveryStatus = event.delivery_status;
      const effectiveStatus = deliveryStatus || decision;
      return <li key={index} data-tone={effectiveStatus === "failed" ? "error" : effectiveStatus === "sent" ? "success" : "info"}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="event-tag">{layers[layer]}</span>
          {stage !== layer && <strong>{label(stage)}</strong>}
          <span>{label(decision)}</span>
          {deliveryStatus && deliveryStatus !== decision && <span className="event-tag" data-tone={deliveryStatus === "failed" ? "error" : deliveryStatus === "sent" ? "success" : "neutral"}>{label(deliveryStatus)}</span>}
          <time dateTime={event.ts} className="text-xs tabular-nums text-muted-foreground sm:ml-auto">{time(event.ts)}</time>
        </div>
        {reason && <p className="mt-1 break-all"><span>{label(reason)}</span>
          {label(reason) !== reason && <code className="ml-2 text-xs text-muted-foreground">{reason}</code>}</p>}
        {stage === "provider" && (event.provider || event.model || event.reported_model || event.requested_model || event.requested_provider) &&
          <div className="mt-1 space-y-1 text-xs [overflow-wrap:anywhere]">
            {(event.requested_model || event.requested_provider) && <p className="text-muted-foreground">请求主路由 · {routeLabel(event.requested_provider, event.requested_model)}</p>}
            <p>实际尝试 · {routeLabel(event.provider, event.model)}</p>
            {decision === "success" && <p className="text-muted-foreground">服务端报告模型 · {event.reported_model || "未知"}</p>}
          </div>}
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 break-all text-xs text-muted-foreground">
          {score != null && <span>分数 {score}</span>}
          {tags.map(tag => tag && tag !== reason && <span key={tag}>{label(tag)}</span>)}
          {Object.entries(event.metrics).map(([k, v]) => <span key={k}>{label(k)} {v}{k.endsWith("_ms") && " ms"}</span>)}
        </div>
        {event.merged_into && <Button variant="outline" size="sm" className="mt-2"
          onClick={() => open(event.merged_into!)}>跟踪合并后的回合</Button>}
      </li>;
    })}
  </ol>;
}

export default function AiChatTurnsPanel() {
  useRegisterAiObservationChrome({ middle: null });
  const { botId, groupId } = useAiObservationScope();
  const bot = parseScopeBotId(botId);
  const group = parseScopeGroupId(groupId);
  if ((botId.trim() && !bot) || (groupId.trim() && !group)) {
    return <p role="alert">聊天回合仅支持群聊，请检查 Bot 和群号</p>;
  }
  return <TurnBrowser key={`${bot}:${group}`} bot={bot} group={group} />;
}

function TurnBrowser({ bot, group }: { bot: number | null; group: number | null }) {
  const [state, setState] = useState<TurnState | "all">("all");
  const [layer, setLayer] = useState<TurnEvent["layer"] | "all">("all");
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState("");
  const [offset, setOffset] = useState(0);
  const [id, open] = useState("");
  const [copyResult, setCopyResult] = useState<{ id: string; ok: boolean } | null>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const originId = useRef("");
  const restoreFocus = useRef(false);
  const focusDetail = useRef(false);
  const detailButtons = useRef(new Map<string, HTMLButtonElement>());
  useLayoutEffect(() => {
    if (id && focusDetail.current) {
      returnButton.current?.focus();
      focusDetail.current = false;
    } else if (!id && restoreFocus.current) {
      detailButtons.current.get(originId.current)?.focus();
      restoreFocus.current = false;
    }
  }, [id]);

  function openRow(value: string) {
    originId.current = value;
    showDetail(value);
  }

  function showDetail(value: string) {
    if (id === value) return;
    focusDetail.current = true;
    open(value);
  }

  async function copyId(value: string) {
    setCopyResult({ id: value, ok: await copyTextToClipboard(value) });
  }
  const bodySetting = useTaskBodySetting();
  const bodyEnabled = bodySetting.data?.enabled === true && !bodySetting.isError;
  const client = useQueryClient();
  const [, refreshClock] = useState(0);
  const scope = { bot_id: bot, group_id: group };
  const filters = { ...scope, state, layer: layer === "all" ? undefined : layer, reason: reason || undefined,
    offset, limit: pageSize, ...(bodyEnabled ? { include_content: true } : {}) } as const;
  const list = useQuery({ queryKey: ["chat-turns", filters], queryFn: () => getTurns(filters), enabled: !id, retry: false, gcTime: 0 });
  const detail = useQuery({ queryKey: ["chat-turn", scope, id], queryFn: () => getTurn(id, scope), enabled: !!id, retry: false, gcTime: 0 });
  const query = id ? detail : list;
  const page = list.data;
  const turn = detail.data;
  // One timer for the visible page and selected detail. Expired titles fall back to the diagnostic reason.
  const expiries = [...(page?.items.map(row => row.trigger_preview?.expires_at) ?? []), turn?.body?.expires_at]
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const nextExpiry = Math.min(...expiries.filter(value => value > Date.now() / 1000));
  useEffect(() => {
    if (!bodyEnabled) return;
    function expire() {
      client.setQueryData<TurnPage>(["chat-turns", filters], previous => {
        if (!previous?.items.some(row => row.trigger_preview && !triggerText(row.trigger_preview, true))) return previous;
        return { ...previous, items: previous.items.map(row => row.trigger_preview && !triggerText(row.trigger_preview, true)
          ? { ...row, trigger_preview: null } : row) };
      });
      refreshClock(value => value + 1);
    }
    const timeout = Number.isFinite(nextExpiry) ? window.setTimeout(expire, Math.max(0, nextExpiry * 1000 - Date.now()) + 10) : undefined;
    document.addEventListener("visibilitychange", expire);
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", expire);
    };
  // Query filters are represented by the stable primitive values and body setting below.
  }, [client, bot, group, state, layer, reason, offset, bodyEnabled, nextExpiry]);
  const detailTrigger = isTaskBodyVisible(turn?.body, bodyEnabled) ? turn?.body?.input_text ?? "" : "";
  const detailTitle = detailTrigger.length <= 120 ? detailTrigger : detailTrigger.slice(0, 119) + "…";
  const missing = isAxiosError(query.error) && query.error.response?.status === 404;
  function reset() {
    setState("all"); setLayer("all"); setDraft(""); setReason(""); setOffset(0);
  }
  return <Card className="min-w-0">
    {!id && <CardHeader className={`space-y-3 p-3 sm:px-5 ${taskListStyles.header}`}>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <CardTitle withIcon className="shrink-0">
            <PanelTitleIcon icon={MessagesSquare} />最近回合
          </CardTitle>
          {page?.truncated && <TurnTruncationHint />}
        </div>
        {page && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">共 {page.total} 条</span>}
      </div>
      <form className="console-control-row console-control-row--compact grid grid-cols-2 gap-2 lg:grid-cols-[1fr_1fr_2fr_auto_auto]"
        onSubmit={e => { e.preventDefault(); setReason(draft.trim()); setOffset(0); }}>
        <Filter title="状态" options={states} value={state} change={v => { setState(v as typeof state); setOffset(0); }} />
        <Filter title="阶段" options={layers} value={layer} change={v => { setLayer(v as typeof layer); setOffset(0); }} />
        <SearchInput aria-label="原因代码" className="col-span-2 min-w-0 lg:col-span-1" value={draft} maxLength={64}
          placeholder="原因代码，如 queue_merged" pattern={"[a-z0-9_\\-]+"} onValueChange={value => { setDraft(value); if (!value) { setReason(""); setOffset(0); } }} />
        <Button type="submit">筛选</Button><Button type="button" variant="outline" onClick={reset}>清除筛选</Button>
      </form>
    </CardHeader>}
    <CardContent className={taskListStyles.content}>
      <span className="sr-only" role="status">{copyResult?.ok ? "已复制回合 ID" : ""}</span>
      {copyResult && !copyResult.ok && <p role="alert" className="text-xs text-destructive">复制失败，请重试</p>}
      {!id && query.isLoading && <ConsoleBlockSkeleton lines={4} label="加载回合列表" />}
      {!id && query.isError && <p role="alert">{missing ? "当前 Bot 版本不支持聊天回合" : "加载失败，刷新后重试"}</p>}
      {id && <div className={taskListStyles.detailWorkspace}>
        {page?.items.length ? <nav aria-label="切换聊天回合" className={taskListStyles.navigation}>
          {page.items.map(row => <button key={row.turn_id} type="button"
            aria-current={row.turn_id === id ? "true" : undefined}
            className={taskListStyles.navigationItem} onClick={() => open(row.turn_id)}>
            <TurnHeading state={row.state} event={row.last_event} trigger={triggerText(row.trigger_preview, bodyEnabled)} />
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <code className="text-xs text-muted-foreground">{row.turn_id.slice(0, 8)}</code>
              <time dateTime={row.updated_at} className="text-xs tabular-nums text-muted-foreground">{time(row.updated_at)}</time>
            </span>
          </button>)}
        </nav> : null}
        <div className={taskListStyles.detail} role="region" aria-label="回合详情">
          <div className={taskListStyles.detailHeader}>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="flex shrink-0 items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={ListTree} />回合详情</h3>
              {turn?.turn_id === id && turn.truncated && <TurnTruncationHint />}
            </div>
            <Button ref={returnButton} className="shrink-0" variant="outline" size="sm" icon={ArrowLeft}
              onClick={() => { restoreFocus.current = true; open(""); }}>返回列表</Button>
          </div>
          <div className="space-y-4 p-3 sm:p-4">
            {detail.isLoading && <ConsoleBlockSkeleton lines={4} label="加载回合详情" />}
            {detail.isError && <p role="alert">{missing ? "该回合已不在最近记录中" : turn ? "详情刷新失败，仍显示上次记录" : "加载失败，刷新后重试"}</p>}
            {turn?.turn_id === id && <>
              <TurnHeading state={turn.state} event={turn.last_event ?? turn.events.at(-1)} trigger={detailTitle} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span>{turn.events.length} 条事件</span>
                {turn.updated_at && <time dateTime={turn.updated_at}>{time(turn.updated_at)}</time>}
              </div>
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <code className="min-w-0 [overflow-wrap:anywhere]">{id}</code>
                <Button variant="ghost" size="sm" className="ml-auto px-2 text-xs" icon={Copy}
                  onClick={() => void copyId(id)}>{copyResult?.id === id && copyResult.ok ? "已复制" : "复制 ID"}</Button>
              </div>
              <TaskBodySection body={turn.body} />
              <TurnModelRouting events={turn.events} />
              <TurnTimings events={turn.events} state={turn.state} />
              <section aria-label="回合时间线" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
                <h4 className="text-xs font-medium text-muted-foreground">回合时间线</h4>
                <Timeline events={turn.events} open={showDetail} />
              </section>
            </>}
          </div>
        </div>
      </div>}
      {!id && page && <>
        {!page.items.length && <p role="status" className={taskListStyles.empty}>当前范围没有匹配的回合</p>}
        <ul aria-label="最近回合列表" className={`${taskListStyles.list} ${taskListStyles.plainListBody}`}>
          {page.items.map(row => <li key={row.turn_id}
            className={`rounded-sm hover:bg-muted/50 ${taskListStyles.adaptiveRow}`}>
            <div className={`cursor-pointer space-y-1 ${taskListStyles.rowSummary} lg:basis-0`} onClick={() => openRow(row.turn_id)}>
              <TurnHeading state={row.state} event={row.last_event} trigger={triggerText(row.trigger_preview, bodyEnabled)} />
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
                <span>{row.event_count} 条事件</span><time dateTime={row.updated_at}>{time(row.updated_at)}</time><code>{row.turn_id.slice(0, 8)}</code>
              </div>
            </div>
            <div className={`ml-auto ${taskListStyles.actions}`}>
              <Button variant="ghost" size="sm" className="px-2 text-xs"
                aria-label={`查看回合详情：${row.turn_id.slice(0, 8)}`}
                ref={node => {
                  if (node) detailButtons.current.set(row.turn_id, node);
                  else detailButtons.current.delete(row.turn_id);
                }}
                onClick={() => openRow(row.turn_id)}>详情</Button>
              <Button variant="ghost" size="sm" className="px-2 text-xs" icon={Copy}
                onClick={() => void copyId(row.turn_id)}>{copyResult?.id === row.turn_id && copyResult.ok ? "已复制" : "复制 ID"}</Button>
            </div>
          </li>)}
        </ul>
        <ConsolePagerBar embedded total={page.total} page={offset / pageSize + 1} pageSize={pageSize}
          busy={query.isFetching} onPageChange={next => setOffset((next - 1) * pageSize)} />
      </>}
    </CardContent>
  </Card>;
}
