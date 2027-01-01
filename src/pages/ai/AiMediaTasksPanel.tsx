import ConsolePagerBar from "@/components/ConsolePagerBar";
import { taskListStyles } from "./taskListStyles";
import { groupMediaTimeline } from "./drawTaskTimeline";
import { TaskBrowserHeader, TaskRecordDiagnostics, TaskRecordDiagnosticLine, TaskRecordTitle, TaskRecordSummary, TaskRecordMeta, TaskRecordScope, TaskRecordScopes, TaskRecordFact, TaskRecordFacts, TaskRecordId, TaskRecordRow, taskMetricGrid, taskBrowserToolbar } from "./TaskRecordBrowser";
import "@/styles/event-timeline.css";
import "@/styles/status-pending.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Calendar, Copy, ListFilter, ListTodo, ListTree, Layers, ScrollText, Network, Server } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { taskLogReturnState } from "@/utils/taskLogNavigation";
import {
  fetchMediaTasks,
  fetchMediaTaskDetail,
  type MediaTaskCapability,
  type MediaTaskRow,
  type MediaTaskStage,
  type MediaTaskStateFilter,
} from "@/api/mediaTasksApi";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import {
  parseScopeBotId,
  parseScopeGroupId,
  useAiObservationScope,
} from "@/components/ai/AiObservationScopeContext";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { ConsoleMetaRow, ConsoleMetaItem } from "@/components/ConsoleMeta";
import StateBlock from "@/components/StateBlock";
import TaskDrawImageSection from "@/components/TaskDrawImageSection";
import TaskBodySection from "@/components/TaskBodySection";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ChromeField from "@/components/ChromeField";
import SearchInput from "@/components/SearchInput";
import { Card, CardContent } from "@/components/ui/card";
import { copyTextToClipboard } from "@/utils/clipboard";
import { formatLogDisplayDateTime } from "@/utils/logDisplay";

const TASKS_PER_PAGE = 20;

const CAPABILITY_LABELS: Record<string, string> = {
  sing: "唱歌",
  tts: "牛牛说",
  request: "点歌",
  play: "播放",
  draw: "画画",
};

const CAPABILITY_OPTIONS: Array<{ value: MediaTaskCapability | "all"; label: string }> = [
  { value: "all", label: "全部能力" },
  { value: "sing", label: "唱歌" },
  { value: "tts", label: "牛牛说" },
  { value: "request", label: "点歌" },
  { value: "play", label: "播放" },
  { value: "draw", label: "画画" },
];

const STATE_OPTIONS: Array<{ value: MediaTaskStateFilter; label: string }> = [
  { value: "all", label: "全部" },
  { value: "active", label: "进行中" },
  { value: "succeeded", label: "已成功" },
  { value: "failed", label: "失败" },
  { value: "cancelled", label: "已取消" },
  { value: "timeout", label: "超时" },
  { value: "interrupted", label: "已中断" },
];

const STATE_META: Record<string, { label: string; variant: BadgeProps["variant"] }> = {
  submitted: { label: "进行中", variant: "info" },
  queued: { label: "排队中", variant: "info" },
  running: { label: "执行中", variant: "info" },
  delivering: { label: "投递中", variant: "info" },
  interrupted: { label: "已中断", variant: "warn" },
  succeeded: { label: "已成功", variant: "success" },
  failed: { label: "失败", variant: "danger" },
  cancelled: { label: "已取消", variant: "secondary" },
  timeout: { label: "超时", variant: "warn" },
};

const STAGE_LABELS: Record<string, string> = {
  submitted: "已提交",
  callback_received: "收到媒体服务结果",
  delivery_started: "开始投递",
  interrupted: "投递中断",
  succeeded: "已送达",
  failed: "失败",
  cancelled: "已取消",
  timeout: "等待超时",
};

const PROGRESS_STAGE_LABELS: Record<string, string> = {
  draw_references: "准备角色与参考图",
  draw_edit: "参考图编辑",
  draw_generation: "文字生图",
  draw_download: "下载生成图片",
  draw_delivery: "发送群消息",
  queued: "进入媒体服务队列",
  cache_hit: "命中缓存",
  load_model: "加载模型",
  download: "下载原曲",
  slice: "音频切片",
  separate: "人声分离",
  svc: "音色转换",
  mix: "混音",
  splice: "拼接结果",
  synthesize: "语音合成",
  select_song: "选择歌曲",
  load_song: "读取音频",
};

const PROGRESS_STATUS_LABELS: Record<string, string> = {
  started: "已开始",
  completed: "完成",
  failed: "失败",
};

const FAILURE_DIAGNOSES: Record<string, { label: string; hint?: string }> = {
  submit_failed: { label: "提交失败", hint: "检查连接及服务日志" },
  connect_failed: { label: "未建立媒体服务连接", hint: "检查媒体服务地址及网络" },
  submit_rejected: { label: "媒体服务拒绝提交", hint: "检查请求参数及服务日志" },
  auth_failed: { label: "媒体服务鉴权失败", hint: "检查服务密钥" },
  queue_failed: { label: "未能入队", hint: "检查执行队列及服务日志" },
  download_failed: { label: "原曲下载失败", hint: "检查歌曲来源及网络" },
  separation_failed: { label: "人声分离失败", hint: "检查分离模型及服务日志" },
  synthesis_failed: { label: "语音合成失败", hint: "检查语音模型及服务日志" },
  model_unavailable: { label: "模型不可用", hint: "检查模型就绪情况" },
  worker_lost: { label: "执行进程中断", hint: "检查 Worker 及服务日志" },
  delivery_failed: { label: "媒体未能送达", hint: "检查账号及发送日志" },
  delivery_unknown: { label: "无法确认是否送达", hint: "先查看聊天记录，避免重复发送" },
  timeout: { label: "等待结果超时", hint: "检查任务阶段及服务日志，避免重复提交" },
  task_failed: { label: "媒体服务执行失败" },
  cancelled: { label: "任务已取消" },
  connect_error: { label: "媒体服务连接失败", hint: "检查媒体服务地址及网络" },
  provider_unavailable: { label: "服务不可用", hint: "检查服务就绪情况" },
  unsupported_operation: { label: "服务不支持该操作", hint: "检查服务能力及版本" },
  invalid_upstream_response: { label: "媒体服务响应异常" },
  runtime_overloaded: { label: "执行服务过载", hint: "检查执行负载" },
  rate_limited: { label: "媒体服务限流", hint: "检查服务限额" },
  internal_error: { label: "媒体服务内部错误" },
  upstream_timeout: { label: "网关请求超时", hint: "检查绘图服务网络及响应时间" },
  upstream_rejected: { label: "绘图网关拒绝请求", hint: "检查模型及请求参数" },
  local_content_rejected: { label: "本地违禁词拦截" },
  content_rejected: { label: "上游内容审核未通过" },
};

const DETAIL_LABELS: Record<string, string> = {
  song_id: "歌曲 ID",
  song_name: "歌名",
  song_artist: "歌手",
  speaker: "音色",
  chunk_index: "片段",
  key: "音调",
  text_chars: "文本字数",
  prompt_chars: "提示词字数",
  voice_only: "仅语音",
  parent_task_type: "父任务",
  message_id: "消息 ID",
  file_size: "结果大小",
  remote_task_id: "媒体任务 ID",
  attempt: "执行尝试",
};

function normalizeCapability(raw: string | null): MediaTaskCapability | "all" {
  return CAPABILITY_OPTIONS.some((item) => item.value === raw)
    ? (raw as MediaTaskCapability | "all")
    : "all";
}

function lookup<T>(labels: Record<string, T>, key: unknown): T | undefined {
  return typeof key === "string" && Object.hasOwn(labels, key) ? labels[key] : undefined;
}

function capabilityLabel(value: unknown): string {
  return lookup(CAPABILITY_LABELS, value) || "媒体任务";
}

function stateMeta(value: unknown) {
  return lookup(STATE_META, value) || { label: "未知状态", variant: "secondary" as const };
}

function formatTime(timestamp: number | null | undefined): string {
  if (timestamp == null || !Number.isFinite(timestamp)) return "—";
  return formatLogDisplayDateTime(timestamp);
}

function formatDuration(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${Math.round(ms)} 毫秒`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} 秒`;
  return `${Math.floor(ms / 60_000)} 分 ${Math.round((ms % 60_000) / 1000)} 秒`;
}

function formatFileSize(value: unknown): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

function songIdText(value: unknown): string | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? String(value) : nonEmptyText(value);
}

function taskSummary(task: MediaTaskRow): string {
  const details = task.details || {};
  if (task.capability === "sing" || task.capability === "request") {
    const name = nonEmptyText(details.song_name);
    const artist = nonEmptyText(details.song_artist);
    if (name) return artist ? `${name} - ${artist}` : name;
    const id = songIdText(details.song_id);
    return id ? `歌曲 ${id}` : task.capability === "sing" ? "翻唱" : "点歌";
  }
  if (task.capability === "play") {
    return details.speaker ? `随机播放 · ${String(details.speaker)}` : "随机播放";
  }
  if (task.capability === "tts") {
    const chars = details.text_chars;
    return chars != null ? `${String(chars)} 字` : "语音合成";
  }
  if (task.capability === "draw") {
    const chars = details.prompt_chars;
    return chars != null ? `${String(chars)} 字提示词` : "生成图片";
  }
  return task.request_id;
}

function failureDiagnosis(task: MediaTaskRow): { label: string; hint?: string } {
  // 旧记录可能只带 error；仅允许完整匹配受控错误码，禁止渲染原始异常。
  const failureClass = typeof task.failure_class === "string" ? task.failure_class.trim() : "";
  const errorCode = typeof task.error === "string" ? task.error.trim() : "";
  // 中断/超时只说明观测终止，旧记录的矛盾错误码不能据此断言送达失败。
  if (task.state === "interrupted") {
    return (failureClass || errorCode) === "worker_lost" ? FAILURE_DIAGNOSES.worker_lost : FAILURE_DIAGNOSES.delivery_unknown;
  }
  if (task.state === "timeout" || task.state === "cancelled") return FAILURE_DIAGNOSES[task.state];
  if (task.capability === "draw" && (failureClass || errorCode) === "download_failed") {
    return { label: "生成图片下载失败", hint: "检查图片来源及网络" };
  }
  return lookup(FAILURE_DIAGNOSES, failureClass || errorCode)
    || { label: "任务失败" };
}

const DIAGNOSIS_STATES = new Set(["failed", "cancelled", "timeout", "interrupted"]);
const ERROR_LOG_STATES = new Set(["failed", "timeout", "interrupted"]);

function hasTaskErrorLog(task: MediaTaskRow) {
  return ERROR_LOG_STATES.has(task.state);
}

function mediaTaskLogPath(task: MediaTaskRow, errors: boolean) {
  return `${errors ? "/log-errors" : "/logs"}?q=${encodeURIComponent(task.request_id)}`;
}

function FailureDiagnosis({ task, detail = false }: { task: MediaTaskRow; detail?: boolean }) {
  const location = useLocation();
  const { label, hint } = failureDiagnosis(task);
  const errors = hasTaskErrorLog(task);
  return (
    <div className={detail ? "rounded-pallas-md border border-destructive/25 bg-destructive/5 px-2.5 py-2 text-xs [overflow-wrap:anywhere]" : "mt-1 text-xs [overflow-wrap:anywhere]"}>
      {detail && <p className="text-destructive">{label}</p>}
      {hint ? <p className="mt-0.5 text-muted-foreground">{hint}</p> : null}
      <Link to={mediaTaskLogPath(task, errors)} state={taskLogReturnState(location)}
        className="inline-flex min-h-[var(--console-compact-row-height)] max-w-full items-center gap-1 rounded-sm font-medium text-[var(--accent)] underline underline-offset-4">
        <ScrollText className="size-3.5 shrink-0" aria-hidden />
        {errors ? "查看报错日志" : "查看运行日志"}
      </Link>
      {task.callback_binding_expired === true ? <p className="mt-0.5 text-muted-foreground">Bot 回调登记已过期，不可再投递</p> : null}
    </div>
  );
}

function drawGatewayLabel(value: unknown): string | null {
  if (value === "primary") return "主线路";
  if (value === "fallback") return "备用线路";
  if (typeof value === "string" && /^fallback-\d{1,3}$/.test(value)) return `备用线路 ${Number(value.slice(9)) + 1}`;
  return null;
}

type DrawRoute = { model: string | null; provider: string | null; gateway: string | null };

function hasDrawRoute(route: DrawRoute) {
  return Boolean(route.model || route.provider || route.gateway);
}

function sameDrawRoute(a: DrawRoute, b: DrawRoute) {
  return a.model === b.model && a.provider === b.provider && a.gateway === b.gateway;
}

function DrawRouteGroup({ title, route }: { title: string; route: DrawRoute }) {
  return <div role="group" aria-label={title} className="min-w-0 space-y-1">
    <h5 className="text-xs font-medium text-muted-foreground">{title}</h5>
    {route.model && <p className="text-sm font-medium [overflow-wrap:anywhere]">{route.model}</p>}
    {(route.provider || route.gateway) && <ConsoleMetaRow>
      {route.provider && <ConsoleMetaItem icon={Server} label="服务商" showLabel>{route.provider}</ConsoleMetaItem>}
      {route.gateway && <ConsoleMetaItem icon={Network} label="网关" outline>{route.gateway}</ConsoleMetaItem>}
    </ConsoleMetaRow>}
  </div>;
}

function DrawRoutingDetails({ task }: { task: MediaTaskRow }) {
  const details = task.details || {};
  const requested: DrawRoute = {
    model: nonEmptyText(details.requested_model), provider: nonEmptyText(details.requested_provider),
    gateway: drawGatewayLabel(details.requested_gateway),
  };
  const last: DrawRoute = {
    model: nonEmptyText(details.last_model), provider: nonEmptyText(details.last_provider),
    gateway: drawGatewayLabel(details.last_gateway),
  };
  const processed: DrawRoute = {
    model: nonEmptyText(details.processed_model), provider: nonEmptyText(details.processed_provider),
    gateway: drawGatewayLabel(details.processed_gateway),
  };
  const delivered = drawGatewayLabel(details.delivered_gateway);
  const responseModel = nonEmptyText(details.response_model);
  const httpStatus = typeof details.last_http_status === "number" && Number.isInteger(details.last_http_status)
    && details.last_http_status >= 100 && details.last_http_status <= 599 ? details.last_http_status : null;
  const fallback = typeof details.route_fallback === "boolean" ? details.route_fallback : null;
  const sameAttempt = hasDrawRoute(requested) && hasDrawRoute(last) && sameDrawRoute(requested, last) && fallback !== true;
  const hasRoute = hasDrawRoute(requested) || hasDrawRoute(last) || hasDrawRoute(processed) || delivered;
  const recorded = hasRoute || responseModel || httpStatus || fallback !== null;
  return <section aria-label="模型与路由" className="space-y-3 border-t border-[var(--surface-divider)] pt-3">
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <h4 className="text-xs font-medium text-muted-foreground">模型与路由</h4>
      {typeof details.reference_count === "number" && Number.isInteger(details.reference_count) && details.reference_count >= 0 &&
        <span className="text-xs text-muted-foreground">末次请求附带 {details.reference_count} 张参考图</span>}
      {fallback !== null && <Badge size="compact" variant={fallback ? "warn" : "neutral"}>{fallback ? "已切换" : "未切换"}</Badge>}
      {httpStatus != null && <Badge size="compact" title="绘图网关 HTTP 状态" variant={httpStatus >= 400 ? "warn" : "outline"}>HTTP {httpStatus}</Badge>}
    </div>
    {!recorded ? <p className="text-xs text-muted-foreground">{ACTIVE_MEDIA_STATES.has(task.state) ? "任务结束后展示已记录的模型与线路" : "未记录请求与实际模型"}</p> :
      <div className="min-w-0 space-y-3 divide-y divide-[var(--surface-divider)]">
        {hasRoute && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-3">
          {hasDrawRoute(requested) && <DrawRouteGroup title={sameAttempt ? "首次 / 末次请求" : "首次请求"} route={requested} />}
          {hasDrawRoute(last) && !sameAttempt && <DrawRouteGroup title="末次尝试" route={last} />}
          {hasDrawRoute(processed) && <DrawRouteGroup title="处理线路请求模型" route={processed} />}
          {delivered && <div role="group" aria-label="已投递网关" className="space-y-1">
            <h5 className="text-xs font-medium text-muted-foreground">已投递网关</h5>
            <ConsoleMetaRow><ConsoleMetaItem icon={Network} label="网关" outline>{delivered}</ConsoleMetaItem></ConsoleMetaRow>
          </div>}
        </div>}
        <div role="group" aria-label="实际处理模型（上游回传）" className={"min-w-0 space-y-1" + (hasRoute ? " pt-3" : "")}>
          <h5 className="text-xs font-medium text-muted-foreground">实际处理模型（上游回传）</h5>
          <p className="text-sm font-medium [overflow-wrap:anywhere]">{responseModel ?? "无法确认"}</p>
          {!responseModel && !ACTIVE_MEDIA_STATES.has(task.state) && <p className="text-xs text-muted-foreground">上游未回传实际处理模型，不以请求模型代替</p>}
        </div>
      </div>}
  </section>;
}

type TimingMetric = { label: string; value: string };

function deliveryTiming(task: MediaTaskRow): TimingMetric | null {
  const duration = formatDuration(task.delivery_ms);
  if (!duration) return null;
  const hasSendEvidence = Object.hasOwn(task, "delivery_started_at") || Object.hasOwn(task, "delivery_finished_at");
  if (!hasSendEvidence) return { label: "回调至结束", value: duration };
  // 新版只把实际发送起点到明确结果计作投递时间，区分旧版回调至结束口径。
  const start = task.delivery_started_at;
  const end = task.delivery_finished_at;
  if (task.state !== "succeeded" && (task.state !== "failed" || task.failure_class !== "delivery_failed")) return null;
  if (start == null || end == null || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) return null;
  return { label: "投递", value: duration };
}

function taskTimings(task: MediaTaskRow): TimingMetric[] {
  const metrics: TimingMetric[] = [];
  for (const [label, ms] of [
    ["排队", task.queue_wait_ms],
    ["执行", task.task_runtime_ms],
    ["提交至回调", task.callback_wait_ms],
  ] as const) {
    const value = formatDuration(ms);
    if (value != null) metrics.push({ label, value });
  }
  const delivery = deliveryTiming(task);
  if (delivery) metrics.push(delivery);
  return metrics;
}

const ACTIVE_MEDIA_STATES = new Set(["submitted", "queued", "running", "delivering"]);

function isPermanentMediaError(error: unknown) {
  return isAxiosError(error) && [400, 401, 403, 404, 405, 422].includes(error.response?.status ?? 0);
}

function retryDelay(failureCount: number) {
  return Math.min(60_000, 5_000 * 2 ** Math.min(failureCount, 4));
}

function stageLabel(stage: MediaTaskStage): string | undefined {
  return stage.event === "stage" ? lookup(PROGRESS_STAGE_LABELS, stage.detail) : lookup(STAGE_LABELS, stage.event);
}

function stageStatusLabel(stage: MediaTaskStage): string | undefined {
  return stage.event === "stage" ? lookup(PROGRESS_STATUS_LABELS, stage.status) : undefined;
}

function latestProgress(task: MediaTaskRow): string | null {
  const showLast = task.state === "interrupted" || task.state === "timeout";
  if (!showLast && !ACTIVE_MEDIA_STATES.has(task.state)) return null;
  // 本地领取/发送时间也是可信进度证据，即使旧记录没有对应的阶段行。
  if (task.delivery_started_at != null && Number.isFinite(task.delivery_started_at) && task.delivery_started_at >= 0) {
    return `${showLast ? "最近阶段：" : ""}${STAGE_LABELS.delivery_started}`;
  }
  if (task.callback_received_at != null && Number.isFinite(task.callback_received_at) && task.callback_received_at >= 0) {
    return `${showLast ? "最近阶段：" : ""}${STAGE_LABELS.callback_received}`;
  }
  // 终态追加的超时/中断记录不是执行阶段；忽略未知阶段和自由文本。
  const stage = task.stages?.slice().reverse().find(item => !DIAGNOSIS_STATES.has(item.event) && item.event !== "succeeded" && !!stageLabel(item));
  if (!stage) {
    return Number.isFinite(task.submitted_at) && task.submitted_at >= 0 ? `${showLast ? "最近阶段：" : ""}${STAGE_LABELS.submitted}` : null;
  }
  const status = !showLast && stage.status === "started" ? "进行中" : stageStatusLabel(stage);
  return `${showLast ? "最近阶段：" : ""}${stageLabel(stage)}${status ? ` · ${status}` : ""}`;
}

function detailEntries(task: MediaTaskRow): Array<{ key: string; label: string; value: string }> {
  const details = { ...task.details };
  if (task.capability === "sing" || task.capability === "request") {
    details.song_name = nonEmptyText(details.song_name);
    details.song_artist = details.song_name ? nonEmptyText(details.song_artist) : null;
    details.song_id = songIdText(details.song_id);
  }
  return Object.entries(details)
    .filter(([key, value]) => Object.hasOwn(DETAIL_LABELS, key) && value != null && ["string", "boolean", "number"].includes(typeof value))
    .map(([key, value]) => ({
      key,
      label: DETAIL_LABELS[key],
      value: key === "file_size" ? (formatFileSize(value) || String(value)) : String(value),
    }));
}

export default function AiMediaTasksPanel() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { botId, groupId } = useAiObservationScope();
  const scopeBot = parseScopeBotId(botId);
  const scopeGroup = parseScopeGroupId(groupId);
  const scopeIsValid = (!botId.trim() || scopeBot != null) && (!groupId.trim() || scopeGroup != null);
  const stateParam = params.get("state");
  const stateFilter = STATE_OPTIONS.some(item => item.value === stateParam) ? stateParam as MediaTaskStateFilter : "all";
  const capabilityFilter = normalizeCapability(params.get("capability"));
  const period = ["today", "yesterday", "7days", "14days"].includes(params.get("period") || "") ? params.get("period")! : "all";
  const search = (params.get("q") || "").slice(0, 128);
  const selectedId = params.get("request") || "";
  const [debouncedSearch, setDebouncedSearch] = useState(search.trim());
  const [offset, setOffset] = useState(0);
  const [copiedId, setCopiedId] = useState("");
  const backButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const detailButtons = useRef(new Map<string, HTMLButtonElement>());
  const returningFrom = useRef("");
  useRegisterAiObservationChrome({ middle: null });

  function updateParams(changes: Record<string, string>) {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [key, value] of Object.entries(changes)) {
        if (value && (key === "q" || key === "request" || value !== "all")) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  }
  function setSelectedId(value: string) { updateParams({ request: value }); }
  function returnToList() {
    returningFrom.current = selectedId;
    setSelectedId("");
  }

  useEffect(() => {
    setOffset(0);
  }, [botId, groupId, stateFilter, capabilityFilter, period, debouncedSearch]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const todayKey = new Date().toDateString();
  const selectedRange = useMemo(() => {
    if (period === "all") return {};
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    if (period !== "yesterday") end.setDate(end.getDate() + 1);
    if (period === "yesterday") start.setDate(start.getDate() - 1);
    else if (period === "7days") start.setDate(start.getDate() - 6);
    else if (period === "14days") start.setDate(start.getDate() - 13);
    return { submittedFrom: start.getTime() / 1000, submittedTo: end.getTime() / 1000 };
  }, [period, todayKey]);
  const tasksQuery = useQuery({
    queryKey: ["media-tasks", scopeBot, scopeGroup, stateFilter, capabilityFilter, period, selectedRange, debouncedSearch, offset, TASKS_PER_PAGE],
    queryFn: () =>
      fetchMediaTasks({
        botId: scopeBot,
        groupId: scopeGroup,
        capability: capabilityFilter === "all" ? undefined : capabilityFilter,
        state: stateFilter,
        ...selectedRange,
        ...(debouncedSearch ? { q: debouncedSearch } : {}),
        offset,
        limit: TASKS_PER_PAGE,
      }),
    enabled: scopeIsValid,
    retry: (count, error) => !isPermanentMediaError(error) && count < 2,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (isPermanentMediaError(query.state.error)) return false;
      if (query.state.error || !data) return retryDelay(query.state.fetchFailureCount);
      return (data.counts?.active ?? 0) > 0 || (Array.isArray(data.items) && data.items.some(task => ACTIVE_MEDIA_STATES.has(task.state))) ? 3000 : 30000;
    },
  });

  const result = scopeIsValid ? tasksQuery.data : undefined;
  const scopeMismatch = Boolean(
    result && (!result.scope || result.scope.bot_id !== scopeBot || result.scope.group_id !== scopeGroup),
  );
  const filterMismatch = Boolean(result && (
    (selectedRange.submittedFrom != null && result.submitted_from !== selectedRange.submittedFrom)
    || (selectedRange.submittedTo != null && result.submitted_to !== selectedRange.submittedTo)
    || (debouncedSearch && result.q !== debouncedSearch)
  ));
  const scopedItems = !scopeMismatch && !filterMismatch && Array.isArray(result?.items) ? result.items : [];
  const tasks = scopedItems.filter(task => (scopeBot == null || task.bot_id === scopeBot) && (scopeGroup == null || task.group_id === scopeGroup));
  const rowScopeMismatch = scopedItems.length !== tasks.length;
  const listSelected = selectedId ? tasks.find((item) => item.request_id === selectedId) : undefined;
  const detailQuery = useQuery({
    queryKey: ["media-tasks", "detail", scopeBot, scopeGroup, selectedId],
    queryFn: () => fetchMediaTaskDetail(selectedId, { botId: scopeBot, groupId: scopeGroup }),
    enabled: scopeIsValid && !!selectedId,
    placeholderData: listSelected,
    retry: (count, error) => !isPermanentMediaError(error) && count < 2,
    refetchInterval: query => {
      if (isPermanentMediaError(query.state.error)) return false;
      if (query.state.error) return retryDelay(query.state.fetchFailureCount);
      return ACTIVE_MEDIA_STATES.has(query.state.data?.state ?? "") ? 3000 : false;
    },
  });
  const detail = detailQuery.data;
  const detailMatchesScope = detail && detail.request_id === selectedId
    && (scopeBot == null || detail.bot_id === scopeBot) && (scopeGroup == null || detail.group_id === scopeGroup);
  const selected = detailMatchesScope && scopeIsValid ? detail : listSelected;
  const hasSelected = !!selected;
  useEffect(() => {
    if (selectedId) {
      backButton.current?.focus();
    } else if (returningFrom.current) {
      const button = detailButtons.current.get(returningFrom.current);
      (button || searchInput.current)?.focus();
      returningFrom.current = "";
    }
  }, [selectedId, hasSelected]);
  const counts = scopeMismatch || filterMismatch ? undefined : result?.counts;
  // Server counts use the entire retained, scoped/filter-matched set before state and page slicing.
  const countLabel = (value: number | undefined) => Number.isFinite(value) ? value?.toLocaleString("zh-CN") : undefined;
  const terminalIssues = counts && [counts.failed, counts.timeout, counts.interrupted].every(Number.isFinite)
    ? counts.failed + counts.timeout + counts.interrupted : undefined;
  const total = scopeMismatch || filterMismatch ? 0 : result?.total ?? 0;
  const pageCount = result?.count ?? 0;
  const canGoNext = result != null && offset + pageCount < total;
  function changeState(next: MediaTaskStateFilter) {
    setOffset(0);
    updateParams({ state: next, request: "" });
  }

  function changeCapability(next: MediaTaskCapability | "all") {
    setOffset(0);
    updateParams({ capability: next, request: "" });
  }

  const detailEntriesList = useMemo(() => (selected ? detailEntries(selected) : []), [selected]);
  const timings = selected ? taskTimings(selected) : [];
  const isLive = Boolean(selected && ACTIVE_MEDIA_STATES.has(selected.state) && !detailQuery.isError);
  const liveStep = isLive && selected?.callback_received_at == null && selected?.delivery_started_at == null
    ? (selected?.stages?.length ?? 0) - 1 : -1;
  const timeline = groupMediaTimeline(selected?.stages ?? [], selected?.capability === "draw");
  const liveDrawStage = selected?.capability === "draw" && timeline.some(({stage, index}) =>
    index === liveStep && stage.event === "stage" && stage.status === "started" && !!stageLabel(stage));
  // A new task/scope must never reuse the previous detail's open preview.
  const bodyKey = JSON.stringify([botId, groupId, selectedId]);
  const bodyMatchesScope = scopeIsValid && detailMatchesScope && !detailQuery.isPlaceholderData && !detailQuery.isError;

  return (
    <div className="space-y-4">
      {!scopeIsValid ? (
        <p className="alert alert--err" role="alert">Bot QQ 与群号须为有效的非负整数</p>
      ) : null}
      {!selectedId && counts && <TaskRecordSummary label="媒体任务统计（本地保留记录，按账号、会话、能力、时间和关键词筛选；状态和分页不改变统计）" metrics={[
        ["近期任务", countLabel(counts.all)],
        ["已成功", countLabel(counts.succeeded)],
        ["进行中", countLabel(counts.active)],
        ["失败 / 超时 / 中断", countLabel(terminalIssues)],
      ]} />}
      <Card>
        <TaskBrowserHeader icon={ListTodo} title="最近媒体任务"
          action={result && !scopeMismatch && !filterMismatch ? <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">共 {total} 条</span> : null}>
          <div className={taskBrowserToolbar}>
            <SearchInput ref={searchInput} className="col-span-2 min-w-0 lg:order-last lg:flex-1" value={search} maxLength={128}
              placeholder="搜索歌名、歌曲 ID 或任务 ID" aria-label="搜索任务"
              onValueChange={value => updateParams({ q: value, request: "" })} />
            <ChromeField label="媒体能力" icon={Layers} className="min-w-0">
              <Select value={capabilityFilter} onValueChange={(value) => changeCapability(value as MediaTaskCapability | "all")}>
                <SelectTrigger className="w-full sm:w-40" aria-label="媒体能力筛选"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CAPABILITY_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </ChromeField>
            <ChromeField label="任务状态" icon={ListFilter} className="min-w-0">
              <Select value={stateFilter} onValueChange={(value) => changeState(value as MediaTaskStateFilter)}>
                <SelectTrigger className="w-full sm:w-44" aria-label="媒体任务状态筛选"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATE_OPTIONS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.value === "all" ? "全部状态" : item.label}{counts ? ` ${counts[item.value] ?? 0}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ChromeField>
            <ChromeField label="提交时间" icon={Calendar} className="col-span-2 min-w-0">
              <Select value={period} onValueChange={value => { setOffset(0); updateParams({ period: value, request: "" }); }}>
                <SelectTrigger className="w-full sm:w-36" aria-label="提交时间"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[[ "all", "全部时间" ], [ "today", "今日" ], [ "yesterday", "昨日" ], [ "7days", "近 7 天" ], [ "14days", "近 14 天" ]].map(([value,label]) =>
                    <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </ChromeField>
          </div>
        </TaskBrowserHeader>
        <CardContent className={taskListStyles.content}>
          {filterMismatch ? <p className="alert alert--err" role="alert">当前 Bot 未确认时间或关键词筛选；同步更新后重试</p> : null}
          {scopeMismatch ? (
            <p className="alert alert--err" role="alert">服务返回的任务范围与所选范围不一致，已隐藏</p>
          ) : null}
          {rowScopeMismatch ? <p className="alert alert--err" role="alert">部分任务归属与所选范围不一致，已隐藏</p> : null}
          {tasksQuery.isRefetchError && result ? (
            <p className="alert alert--err" role="alert">刷新失败，显示上次列表</p>
          ) : null}
          <StateBlock loading={!selectedId && scopeIsValid && tasksQuery.isLoading} error={selectedId || result || !tasksQuery.error ? undefined :
            isAxiosError(tasksQuery.error) && tasksQuery.error.response?.status === 404
              ? new Error("当前 Bot 尚不支持媒体任务接口；同步更新并重启 Bot 后重试")
              : new Error("媒体任务暂不可用，检查连接及服务日志")}>
            {selectedId && !selected ? (
              <div className="space-y-2">
                <Button ref={backButton} size="sm" variant="outline" icon={ArrowLeft} onClick={returnToList}>返回列表</Button>
                <StateBlock loading={detailQuery.isFetching} error={detailQuery.error ? new Error("任务不存在或暂不可查看") : undefined} empty emptyText="当前范围没有该任务">{null}</StateBlock>
              </div>
            ) : tasks.length || selected ? (
              selected ? (
                <div className={taskListStyles.detailWorkspace}>
                  <nav aria-label="切换媒体任务" className={taskListStyles.navigation}>
                    {tasks.map((task) => (
                      <button
                        key={task.request_id}
                        type="button"
                        aria-current={task.request_id === selected.request_id ? "true" : undefined}
                        className={taskListStyles.navigationItem}
                        onClick={() => setSelectedId(task.request_id)}
                      >
                        <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">
                          {capabilityLabel(task.capability)} · {taskSummary(task)}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Badge size="compact" variant={stateMeta(task.state).variant}>{stateMeta(task.state).label}</Badge>
                          <TaskRecordId id={task.request_id} />
                        </span>
                      </button>
                    ))}
                  </nav>
                  <div className={taskListStyles.detail} role="region" aria-label="任务详情">
                    <div className={taskListStyles.detailHeader}>
                      <h3 className="flex items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={ListTree} />任务详情</h3>
                      <Button ref={backButton} size="sm" variant="outline" icon={ArrowLeft} onClick={returnToList}>返回列表</Button>
                    </div>
                    <div className="space-y-4 p-3 sm:p-4">
                      {detailQuery.isError ? <p role="status" className="text-xs text-muted-foreground">详情刷新失败，仍显示上次记录</p> : null}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{capabilityLabel(selected.capability)} · {taskSummary(selected)}</span>
                        <span className="inline-flex" role="status" aria-label="任务当前状态">
                          <Badge size="compact" variant={stateMeta(selected.state).variant}
                            className={isLive ? "status-tone status-tone--pending" : undefined}>
                            {isLive && <span className="status-tone__dot" aria-hidden />}
                            {stateMeta(selected.state).label}
                          </Badge>
                        </span>
                      </div>
                      <TaskRecordMeta>
                        <TaskRecordScopes>
                          <TaskRecordScope kind="bot" id={selected.bot_id} />
                          <TaskRecordScope kind="group" id={selected.group_id} />
                          {selected.user_id != null && <TaskRecordScope kind="user" id={selected.user_id} />}
                        </TaskRecordScopes>
                        <TaskRecordFacts>
                          <TaskRecordFact kind="time">提交 {formatTime(selected.submitted_at)}</TaskRecordFact>
                          {formatDuration(selected.duration_ms) && <TaskRecordFact kind="duration">耗时 {formatDuration(selected.duration_ms)}</TaskRecordFact>}
                        </TaskRecordFacts>
                      </TaskRecordMeta>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <TaskRecordId id={selected.request_id} full />
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-xs"
                            icon={Copy}
                            onClick={async () => {
                              if (await copyTextToClipboard(selected.request_id)) setCopiedId(selected.request_id);
                            }}
                          >
                            {copiedId === selected.request_id ? "已复制" : "复制 ID"}
                          </Button>
                          {hasTaskErrorLog(selected) ? (
                            <Button size="sm" variant="outline" asChild><Link to={mediaTaskLogPath(selected, true)} state={taskLogReturnState(location)}><ScrollText className="size-4" aria-hidden />报错日志</Link></Button>
                          ) : null}
                          <Button size="sm" variant="outline" asChild><Link to={mediaTaskLogPath(selected, false)} state={taskLogReturnState(location)}><ScrollText className="size-4" aria-hidden />{hasTaskErrorLog(selected) ? "最近运行日志" : "运行日志"}</Link></Button>
                        </div>
                      </div>
                      {selected.capability === "draw" && DIAGNOSIS_STATES.has(selected.state) && <FailureDiagnosis task={selected} detail />}
                      {selected.capability === "draw" && bodyMatchesScope && <TaskDrawImageSection key={"result:" + bodyKey}
                        requestId={selected.request_id} botId={selected.bot_id} groupId={selected.group_id}
                        body={detail?.body} available={detail?.generated_image} />}
                      {selected.capability === "draw" && <TaskBodySection key={"body:" + bodyKey}
                        body={bodyMatchesScope ? detail?.body : null}
                        submittedAt={selected.submitted_at}
                        failedDraw={["failed", "timeout", "interrupted"].includes(selected.state)}
                        pending={!bodyMatchesScope && detailQuery.isFetching}
                        inputLabel="用户需求" outputLabel="实际投递" />}
                      {selected.capability === "draw" && <DrawRoutingDetails task={selected} />}
                      {timings.length ? <section aria-label="阶段耗时" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
                        <h4 className="text-xs font-medium text-muted-foreground">阶段耗时</h4>
                        <dl className={taskMetricGrid}>
                          {timings.map(({ label, value }) => <div key={label} className="min-w-0 space-y-1" role="group" aria-label={label}>
                            <dt className="text-xs text-muted-foreground">{label}</dt>
                            <dd className="text-sm font-semibold tabular-nums">{value}</dd>
                          </div>)}
                        </dl>
                      </section> : null}
                      {!liveDrawStage && latestProgress(selected) ? <p className="text-xs text-muted-foreground">{latestProgress(selected)}</p> : null}
                      {selected.capability !== "draw" && DIAGNOSIS_STATES.has(selected.state) ? <FailureDiagnosis task={selected} detail /> : null}
                      <section aria-label="任务阶段" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
                        <h4 className="text-xs font-medium text-muted-foreground">任务阶段</h4>
                        <ol className="event-timeline text-xs">
                          {timeline.map(({ stage, index, start }) => {
                            const label = stageLabel(stage) || "未知阶段";
                            const elapsed = start ? formatDuration((stage.at - start.at) * 1000) : null;
                            const activeStep = index === liveStep && stage.event === "stage" && stage.status === "started" && !!stageLabel(stage);
                            const statusLabel = activeStep ? "进行中" : stageStatusLabel(stage);
                            const state = statusLabel ? stage.status : stage.event;
                            const tone = ["failed", "timeout", "interrupted"].includes(state ?? "") ? "error"
                              : state === "completed" || state === "succeeded" ? "success"
                              : state === "cancelled" ? "neutral" : "info";
                            return (
                              <li key={`${stage.event}-${stage.detail || ""}-${index}`} data-tone={tone}
                                className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className={statusLabel ? "font-medium text-sm" : "event-tag"}>{label}</span>
                                {statusLabel && <span className={activeStep && selected.capability === "draw" ? "event-tag status-tone status-tone--pending" : "event-tag"}>
                                  {activeStep && selected.capability === "draw" && <span className="status-tone__dot mr-1 inline-block align-middle" aria-hidden />}
                                  {statusLabel}
                                </span>}
                                {statusLabel && stage.attempt != null && stage.attempt > 0 && <span>第 {stage.attempt} 次</span>}
                                {elapsed && <span className="tabular-nums">耗时 {elapsed}</span>}
                                <time dateTime={Number.isFinite(new Date(stage.at * 1000).getTime()) ? new Date(stage.at * 1000).toISOString() : undefined}
                                  title={start ? `开始 ${formatTime(start.at)} · ${statusLabel} ${formatTime(stage.at)}` : undefined}
                                  aria-label={start ? `开始 ${formatTime(start.at)}，${statusLabel} ${formatTime(stage.at)}` : undefined}
                                  className="tabular-nums text-muted-foreground">{formatTime(stage.at)}</time>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                      {detailEntriesList.length ? (
                        <section aria-label="任务参数" className="space-y-2 border-t border-[var(--surface-divider)] pt-3">
                          <h4 className="text-xs font-medium text-muted-foreground">参数与结果</h4>
                          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs">
                            {detailEntriesList.map((entry) => (
                              <div key={entry.key} className="contents">
                                <dt className="text-muted-foreground">{entry.label}</dt>
                                <dd className="min-w-0 [overflow-wrap:anywhere]">{entry.value}</dd>
                              </div>
                            ))}
                          </dl>
                        </section>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : (
                <ul aria-label="媒体任务列表" className={`${taskListStyles.list} ${taskListStyles.plainListBody}`}>
                  {tasks.map((task) => {
                    const meta = stateMeta(task.state);
                    const duration = formatDuration(task.duration_ms);
                    const progress = latestProgress(task);
                    const diagnosis = DIAGNOSIS_STATES.has(task.state) ? failureDiagnosis(task) : null;
                    return (
                      <TaskRecordRow key={task.request_id} onOpen={() => setSelectedId(task.request_id)} diagnostics={
                        <TaskRecordDiagnostics badges={<>
                          <Badge variant="secondary" size="compact">{capabilityLabel(task.capability)}</Badge>
                          <Badge variant={meta.variant} size="compact">{meta.label}</Badge>
                        </>}>
                          {diagnosis && <TaskRecordDiagnosticLine label="原因" warning>{diagnosis.label}</TaskRecordDiagnosticLine>}
                          {progress && <TaskRecordDiagnosticLine label={progress.startsWith("最近阶段：") ? "最近阶段" : "进度"}>{progress.replace(/^最近阶段：/, "")}</TaskRecordDiagnosticLine>}
                        </TaskRecordDiagnostics>
                      } actions={<>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-xs"
                            aria-label={`查看详情：${capabilityLabel(task.capability)} ${taskSummary(task)}`}
                            ref={node => {
                              if (node) detailButtons.current.set(task.request_id, node);
                              else detailButtons.current.delete(task.request_id);
                            }}
                            onClick={() => setSelectedId(task.request_id)}
                          >
                            详情
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-xs"
                            icon={Copy}
                            onClick={async () => {
                              if (await copyTextToClipboard(task.request_id)) setCopiedId(task.request_id);
                            }}
                          >
                            {copiedId === task.request_id ? "已复制" : "复制 ID"}
                          </Button>
                        </>}>
                          <TaskRecordTitle>{taskSummary(task)}</TaskRecordTitle>
                          <TaskRecordMeta>
                            <TaskRecordScopes>
                              <TaskRecordScope kind="bot" id={task.bot_id} />
                              <TaskRecordScope kind="group" id={task.group_id} />
                              {task.user_id != null && <TaskRecordScope kind="user" id={task.user_id} />}
                            </TaskRecordScopes>
                            <TaskRecordFacts>
                              <TaskRecordFact kind="time">{formatTime(task.submitted_at)}</TaskRecordFact>
                              {duration && <TaskRecordFact kind="duration">耗时 {duration}</TaskRecordFact>}
                              <TaskRecordId id={task.request_id} />
                            </TaskRecordFacts>
                          </TaskRecordMeta>
                          {diagnosis && <FailureDiagnosis task={task} />}
                      </TaskRecordRow>
                    );
                  })}
                </ul>
              )
            ) : (
              <p className={taskListStyles.empty}>
                {!scopeIsValid
                  ? "请修正 Bot QQ 或群号"
                  : scopeMismatch || filterMismatch
                    ? "任务筛选尚未确认"
                    : stateFilter !== "all" || capabilityFilter !== "all" || period !== "all" || debouncedSearch !== ""
                      ? "暂无匹配任务"
                      : "暂无媒体任务"}
              </p>
            )}
          </StateBlock>
          {!selectedId && result && !scopeMismatch && !filterMismatch ? (
            <ConsolePagerBar embedded total={total} page={offset / TASKS_PER_PAGE + 1}
              pageSize={TASKS_PER_PAGE} shownCount={pageCount} busy={tasksQuery.isFetching} hasNext={canGoNext}
              onPageChange={next => setOffset((next - 1) * TASKS_PER_PAGE)} />
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
