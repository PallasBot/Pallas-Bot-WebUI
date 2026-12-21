import { taskListStyles } from "./taskListStyles";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ListTodo, Plus, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import SegTabs from "@/components/SegTabs";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import {
  cancelAgentTask,
  createAgentReminder,
  fetchAgentTasks,
  setAgentTaskPaused,
  type AgentTaskTarget,
  type AgentTasksResult,
  type AgentTaskState,
} from "@/api/agentPlatformApi";
import { axiosErrorDetail } from "@/api/http";
import { useRegisterAiObservationChrome } from "@/components/ai/AiObservationChromeContext";
import {
  parseScopeBotId,
  parseScopeGroupId,
  useAiObservationScope,
} from "@/components/ai/AiObservationScopeContext";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import AiMediaTasksPanel from "./AiMediaTasksPanel";
import AiChatTurnsPanel from "./AiChatTurnsPanel";
import AiReminderEditor from "./AiReminderEditor";
import TaskDetail from "./AiTaskDetail";
import { copyTextToClipboard } from "@/utils/clipboard";

const TASKS_PER_PAGE = 20;
type TaskRow = Record<string, unknown>;
const SUPPORTED_TASK_NAMES = new Set(["reminder", "task.wait", "task.schedule", "followup"]);

const researchLabels = { completed: "已完成", timeout: "超时", empty: "无匹配结果", pending: "等待中" };

function ResearchProgress({ items }: { items: NonNullable<AgentTasksResult["research"]> }) {
  return (
    <section aria-label="后台调研" className="space-y-2">
      <h3 className="text-sm font-medium">后台调研</h3>
      {items.map(item => {
        const current = item.statuses.indexOf("pending");
        return (
          <div key={item.task_id} className="space-y-2 rounded-pallas-md border border-[var(--foundation-panel-edge)] p-3 text-xs">
            <p className="break-words text-muted-foreground">
              Bot {item.bot_id} · {item.group_id ? `群 ${item.group_id}` : "私聊"} · 用户 {item.user_id}
            </p>
            <ol className="flex flex-wrap gap-x-4 gap-y-2">
              {item.statuses.map((status, index) => {
                const active = index === current && !item.queued;
                const label = active ? "查询中" : researchLabels[status];
                return (
                  <li key={index} aria-current={active ? "step" : undefined}
                    className={status === "timeout" ? "text-destructive" : active ? "font-medium text-primary" : ""}>
                    第 {index + 1} 步 · {label}
                  </li>
                );
              })}
            </ol>
            {current < 0 ? <p>正在整理结果…</p> : null}
          </div>
        );
      })}
    </section>
  );
}

function taskStatusLabel(raw: unknown): string {
  const status = String(raw || "");
  if (status === "pending") return "等待中";
  if (status === "paused") return "已暂停";
  if (status === "running") return "进行中";
  if (status === "done") return "已完成";
  if (status === "cancelled") return "已取消";
  if (status === "failed") return "失败";
  return status || "—";
}

function isOpenTask(status: string): boolean {
  return status === "pending" || status === "running" || status === "paused";
}

function remainingLabel(value: unknown) {
  const seconds = validId(value);
  if (!seconds) return null;
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  const units = ["小时", "分钟", "秒"];
  const duration = parts.map((n, i) => n ? `${n} ${units[i]}` : "").filter(Boolean).join(" ");
  return `继续后 ${duration}执行`;
}

function taskNameLabel(name: string): string {
  const labels: Record<string, string> = {
    once: "一次性",
    reminder: "提醒",
    followup: "主动跟进",
    research: "调研",
    remind: "提醒",
    schedule: "定时",
    digest: "摘要",
    report: "报告",
    scan: "巡检",
    sync: "同步",
    batch: "批处理",
  };
  if (labels[name]) return labels[name];
  if (!name) return "任务";
  return `任务（${name}）`;
}

function taskArtifacts(item: TaskRow): string[] {
  if (!Array.isArray(item.artifacts)) return [];
  return item.artifacts.flatMap((artifact) => {
    if (!artifact || typeof artifact !== "object") return [];
    const content = (artifact as Record<string, unknown>).content;
    return typeof content === "string" && content.trim() ? [content.trim()] : [];
  });
}

function taskRunAtLabel(raw: unknown): string | null {
  const timestamp = validId(raw);
  if (timestamp == null) return null;
  const date = new Date(timestamp * 1000);
  return Number.isNaN(date.getTime())
    ? null
    : `计划时间 ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)}`;
}

function taskPayloadSummary(item: TaskRow): string {
  const payload = item.payload;
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const bag = payload as Record<string, unknown>;
    for (const key of ["text", "query", "message", "content", "prompt"]) {
      const value = bag[key];
      if (typeof value === "string" && value.trim()) return value.trim();
    }
  }
  const name = String(item.name || "").trim();
  return name ? taskNameLabel(name) : String(item.task_id || "任务");
}

function validId(value: unknown, allowZero = false): number | null {
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (String(value).trim() === "") return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && (allowZero ? id >= 0 : id > 0) ? id : null;
}

function taskCancelTarget(item: TaskRow): AgentTaskTarget | null {
  const taskId = String(item.task_id || "").trim();
  const botId = validId(item.bot_id);
  const groupId = validId(item.group_id, true);
  const userId = validId(item.user_id);
  if (!taskId || botId == null || groupId == null || userId == null) return null;
  return { taskId, botId, groupId, userId };
}

function hasTaskOwner(item: TaskRow): boolean {
  return validId(item.bot_id) != null
    && validId(item.group_id, true) != null
    && validId(item.user_id) != null;
}

function matchesScope(
  scope: unknown,
  botId: number | null,
  groupId: number | null,
): boolean {
  if (!scope || typeof scope !== "object") return false;
  const value = scope as Record<string, unknown>;
  return value.bot_id === botId && value.group_id === groupId;
}

function taskMatchesScope(item: TaskRow, botId: number | null, groupId: number | null): boolean {
  return (botId == null || validId(item.bot_id) === botId)
    && (groupId == null || validId(item.group_id, true) === groupId);
}

function isModernTaskResult(
  data: AgentTasksResult | undefined,
): data is AgentTasksResult & {
  total: number;
  scope: { bot_id: number | null; group_id: number | null };
  open_tasks: number;
  task_count: number;
} {
  if (!data || !Number.isSafeInteger(data.count) || !Number.isSafeInteger(data.total)) return false;
  const scope = data.scope as Record<string, unknown> | undefined;
  return Boolean(
    scope
    && Object.hasOwn(scope, "bot_id")
    && Object.hasOwn(scope, "group_id")
    && Number.isSafeInteger(data.open_tasks)
    && Number.isSafeInteger(data.task_count),
  );
}

function localDateTimeInput(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function AiRemindersPanel() {
  const qc = useQueryClient();
  const { botId, groupId } = useAiObservationScope();
  const scopeBot = parseScopeBotId(botId);
  const scopeGroup = parseScopeGroupId(groupId);
  const scopeIsValid = (!botId.trim() || scopeBot != null) && (!groupId.trim() || scopeGroup != null);
  const [taskFilter, setTaskFilter] = useState<AgentTaskState>("open");
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const backButton = useRef<HTMLButtonElement>(null);
  const [cancelTarget, setCancelTarget] = useState<AgentTaskTarget | null>(null);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderUserId, setReminderUserId] = useState("");
  const [reminderText, setReminderText] = useState("");
  const [reminderRunAt, setReminderRunAt] = useState("");
  const [reminderError, setReminderError] = useState("");
  const [reminderFeedback, setReminderFeedback] = useState("");
  const [copiedTaskId, setCopiedTaskId] = useState("");
  const scopeRef = useRef({ botId: scopeBot, groupId: scopeGroup });
  scopeRef.current = { botId: scopeBot, groupId: scopeGroup };
  useRegisterAiObservationChrome({ middle: null });

  useEffect(() => {
    setOffset(0);
    setCancelTarget(null);
    setReminderOpen(false);
    setReminderUserId("");
    setReminderText("");
    setReminderRunAt("");
    setReminderError("");
    setReminderFeedback("");
  }, [botId, groupId]);

  const tasksQuery = useQuery({
    queryKey: ["agent-tasks", scopeBot, scopeGroup, taskFilter, offset, TASKS_PER_PAGE],
    queryFn: () => fetchAgentTasks({
      botId: scopeBot,
      groupId: scopeGroup,
      limit: TASKS_PER_PAGE,
      offset,
      state: taskFilter,
    }),
    enabled: scopeIsValid,
    refetchInterval: query => {
      const research = query.state.data?.research;
      if (!research || query.state.error) return false;
      return research.length ? 2000 : 15000;
    },
  });
  const refreshTasks = () => Promise.all([
    qc.invalidateQueries({ queryKey: ["agent-tasks"] }),
    qc.invalidateQueries({ queryKey: ["agent-platform-overview"] }),
  ]);
  const pauseMutation = useMutation({
    mutationFn: (target: AgentTaskTarget & { paused: boolean }) => setAgentTaskPaused(target),
    retry: false,
    onSettled: () => refreshTasks(),
  });
  const cancelMutation = useMutation({
    mutationFn: (target: AgentTaskTarget) => cancelAgentTask(target),
    onSuccess: async () => {
      setCancelTarget(null);
      await refreshTasks();
    },
  });
  const reminderMutation = useMutation({
    mutationFn: createAgentReminder,
    retry: false,
    onSuccess: async (_task, variables) => {
      if (
        scopeRef.current.botId === variables.botId
        && scopeRef.current.groupId === variables.groupId
      ) {
        setReminderOpen(false);
        setTaskFilter("open");
        setOffset(0);
        setReminderUserId("");
        setReminderText("");
        setReminderRunAt("");
        setReminderError("");
        setReminderFeedback("已创建提醒；到期后会主动发送到所选群聊或私聊");
      }
      await refreshTasks();
    },
    onError: (error, variables) => {
      if (scopeRef.current.botId !== variables.botId || scopeRef.current.groupId !== variables.groupId) return;
      setReminderError(axiosErrorDetail(error) || "创建提醒失败，请稍后重试");
    },
  });

  const result = scopeIsValid ? tasksQuery.data : undefined;
  const tasks = result?.items || [];
  const modern = isModernTaskResult(result);
  const scopeVerified = modern && matchesScope(result.scope, scopeBot, scopeGroup);
  const canManage = scopeVerified && tasksQuery.isSuccess;
  const research = scopeVerified && Array.isArray(result.research)
    ? result.research.filter(item => hasTaskOwner(item) && taskMatchesScope(item, scopeBot, scopeGroup))
    : [];
  const scopeUnsupported = Boolean(result) && scopeIsValid && !modern && (scopeBot != null || scopeGroup != null);
  const scopeMismatch = modern && !scopeVerified;
  const legacy = Boolean(result && !modern);
  const canCreateReminder =
    modern
    && canManage
    && scopeIsValid
    && scopeBot != null
    && scopeGroup != null;
  const displayedTasks = scopeUnsupported || scopeMismatch
    ? []
    : tasks.filter((item) => !modern || taskMatchesScope(item, scopeBot, scopeGroup));
  const rowScopeMismatch = modern && scopeVerified && displayedTasks.length !== tasks.length;
  const counts = scopeVerified && !rowScopeMismatch
    ? {
        open: result.open_tasks,
        closed: Math.max(0, result.task_count - result.open_tasks),
        all: result.task_count,
      }
    : null;
  const pageCount = scopeVerified && !rowScopeMismatch ? result.count : 0;
  const total = scopeVerified && !rowScopeMismatch ? result.total : 0;
  const filteredTasks = useMemo(
    () => legacy
      ? displayedTasks.filter((item) => taskFilter === "all"
        || (taskFilter === "open" ? isOpenTask(String(item.status || "")) : !isOpenTask(String(item.status || ""))))
      : displayedTasks,
    [displayedTasks, legacy, taskFilter],
  );
  const canGoNext = modern && offset + pageCount < total;
  useEffect(() => {
    if (canManage && !rowScopeMismatch && offset > 0 && pageCount === 0) {
      setOffset(value => Math.max(0, Math.min(value - TASKS_PER_PAGE, Math.floor(Math.max(0, total - 1) / TASKS_PER_PAGE) * TASKS_PER_PAGE)));
    }
  }, [canManage, rowScopeMismatch, offset, pageCount, total]);
  const selected = selectedId ? filteredTasks.find(item => String(item.task_id || "") === selectedId) : undefined;
  useEffect(() => setSelectedId(""), [botId, groupId, taskFilter, offset]);
  useEffect(() => {
    if (selectedId && !selected && tasksQuery.isSuccess) setSelectedId("");
  }, [selectedId, selected, tasksQuery.isSuccess]);
  useEffect(() => {
    if (selectedId) backButton.current?.focus();
  }, [selectedId]);

  function requestCancel(item: TaskRow) {
    if (!scopeIsValid || !canManage || !isOpenTask(String(item.status || ""))) return;
    const target = taskCancelTarget(item);
    if (target) setCancelTarget(target);
  }

  function confirmCancel() {
    if (!cancelTarget || !scopeIsValid || !canManage) return;
    const current = filteredTasks.find(item => {
      const target = taskCancelTarget(item);
      return target && target.taskId === cancelTarget.taskId && target.botId === cancelTarget.botId
        && target.groupId === cancelTarget.groupId && target.userId === cancelTarget.userId
        && isOpenTask(String(item.status || ""));
    });
    if (!current || (String(current.status) === "running" && SUPPORTED_TASK_NAMES.has(String(current.name)))) {
      setCancelTarget(null);
      return;
    }
    cancelMutation.mutate(cancelTarget);
  }

  function submitReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canCreateReminder || reminderMutation.isPending || scopeBot == null || scopeGroup == null) return;
    const userId = validId(reminderUserId);
    const text = reminderText.trim();
    const textLength = [...text].length;
    const runAt = new Date(reminderRunAt).getTime();
    const now = Date.now();
    if (
      userId == null
      || textLength < 1
      || textLength > 200
      || !Number.isFinite(runAt)
      || runAt <= now
      || runAt > now + 7 * 24 * 60 * 60 * 1000
    ) {
      setReminderError("请填写有效的用户 QQ 和 1–200 字的提醒内容，并选择未来 7 天内的时间");
      return;
    }
    setReminderError("");
    setReminderFeedback("");
    reminderMutation.mutate({
      botId: scopeBot,
      groupId: scopeGroup,
      userId,
      text,
      runAt: Math.floor(runAt / 1000),
    });
  }

  const now = Date.now();
  const reminderMin = localDateTimeInput(Math.ceil(now / 60_000) * 60_000);
  const reminderMax = localDateTimeInput(Math.floor((now + 7 * 24 * 60 * 60 * 1000) / 60_000) * 60_000);
  const scopeLabel = scopeIsValid
    ? `${scopeBot == null ? "全部 Bot" : `Bot ${scopeBot}`} · ${
        scopeGroup == null ? "全部群" : scopeGroup === 0 ? "私聊" : `群 ${scopeGroup}`
      }`
    : "筛选范围无效";

  return (
    <div className="space-y-4">
      {!scopeIsValid ? (
        <p className="alert alert--err" role="alert">Bot QQ 和群号必须是有效的非负整数；请修正筛选后再查看任务</p>
      ) : null}
      <Card>
        <CardHeader className={`space-y-3 p-3 sm:px-5 ${taskListStyles.header}`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <CardTitle className="flex min-w-0 items-center gap-1.5 text-base">
              <PanelTitleIcon icon={ListTodo} />{scopeLabel}
            </CardTitle>
              {canCreateReminder ? (
                <Button
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setReminderFeedback("");
                    setReminderError("");
                    setReminderOpen(true);
                  }}
                >
                  新建提醒
                </Button>
              ) : null}
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            提醒到期后发回原群或私聊。主动跟进需用户确认，可在列表中暂停或取消。
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-xs text-muted-foreground">仅统计提醒和主动跟进</p>
              <div role="group" aria-label="任务状态筛选" className="flex flex-wrap gap-1 rounded-pallas-md border bg-pallas-muted/25 p-0.5">
                {(
                  [
                    ["open", `未完成${counts ? ` ${counts.open}` : ""}`],
                    ["closed", `已结束${counts ? ` ${counts.closed}` : ""}`],
                    ["all", `全部${counts ? ` ${counts.all}` : ""}`],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={taskFilter === key ? "default" : "ghost"}
                    aria-pressed={taskFilter === key}
                    className="min-h-8 whitespace-nowrap px-2 text-xs tabular-nums sm:px-3"
                    onClick={() => {
                      setTaskFilter(key);
                      setOffset(0);
                      setCancelTarget(null);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {!canCreateReminder && canManage
                ? <p className="text-xs text-muted-foreground">选定 Bot 和群聊或私聊后可新建提醒</p>
                : null}
          </div>
        </CardHeader>
        <CardContent className={taskListStyles.content}>
          {reminderFeedback ? <p className="text-sm text-muted-foreground" role="status">{reminderFeedback}</p> : null}
          {scopeUnsupported ? (
            <p className="alert alert--err" role="alert">当前服务不支持按 Bot 或群筛选，无法确认归属，已隐藏任务</p>
          ) : null}
          {scopeMismatch ? (
            <p className="alert alert--err" role="alert">服务返回的任务范围与所选范围不一致；为避免误操作，未展示任务</p>
          ) : null}
          {rowScopeMismatch ? (
            <p className="alert alert--err" role="alert">部分任务归属与所选 Bot / 群不一致，已隐藏且不可操作</p>
          ) : null}
          {legacy && !scopeUnsupported ? (
            <p className="text-xs text-muted-foreground" role="status">
              当前服务只返回部分记录，且可能未提供任务归属；无法确认归属的任务不能取消
            </p>
          ) : null}
          {pauseMutation.error ? (
            <p className="alert alert--err" role="alert">{axiosErrorDetail(pauseMutation.error) || "未能更改任务状态，请刷新后重试"}</p>
          ) : null}
          {cancelMutation.error ? (
            <p className="alert alert--err" role="alert">
              取消任务失败：{cancelMutation.error instanceof Error ? cancelMutation.error.message : "请稍后重试"}
            </p>
          ) : null}
          {tasksQuery.isRefetchError && result ? <p className="alert alert--err" role="alert">刷新失败，仍显示上次任务列表；刷新成功后才能操作</p> : null}
          <StateBlock loading={scopeIsValid && tasksQuery.isLoading} error={result ? undefined : tasksQuery.error}>
            {research.length ? <ResearchProgress items={research} /> : null}
            {filteredTasks.length ? (
              <div className={selected ? "grid min-w-0 items-start gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : taskListStyles.plainListBody}>
                {selected ? (
                  <nav aria-label="切换任务" className={taskListStyles.navigation}>
                    {filteredTasks.map((task, index) => (
                      <button
                        key={String(task.task_id || index)}
                        type="button"
                        disabled={!task.task_id}
                        aria-current={task === selected ? "true" : undefined}
                        className={taskListStyles.navigationItem}
                        onClick={() => setSelectedId(String(task.task_id))}
                      >
                        <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{taskPayloadSummary(task)}</span>
                        <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{taskStatusLabel(task.status)} · {String(task.task_id || "无 ID")}</span>
                      </button>
                    ))}
                  </nav>
                ) : null}
                <div className={selected ? taskListStyles.detail : "min-w-0 [overflow-wrap:anywhere]"} role={selected ? "region" : undefined} aria-label={selected ? "任务详情" : undefined}>
                  {selected ? (
                    <div className={taskListStyles.detailHeader}>
                      <h3 className="text-sm font-medium">任务详情</h3>
                      <Button ref={backButton} size="sm" variant="outline" onClick={() => setSelectedId("")}>返回列表</Button>
                    </div>
                  ) : null}
              <ul aria-label={selected ? "任务记录" : "提醒任务列表"} className={taskListStyles.list}>
                {(selected ? [selected] : filteredTasks).map((item, index) => {
                  const status = String(item.status || "");
                  const summary = taskPayloadSummary(item);
                  const owner = taskCancelTarget(item);
                  const canCancel = !legacy && canManage && taskMatchesScope(item, scopeBot, scopeGroup)
                    && scopeIsValid && owner != null && isOpenTask(status);
                  const group = validId(item.group_id, true);
                  const taskId = String(item.task_id || "");
                  const runAt = status === "paused" ? remainingLabel(item.remaining_sec) : taskRunAtLabel(item.run_at);
                  const error = typeof item.error === "string" ? item.error.trim() : "";
                  const artifacts = taskArtifacts(item);
                  const taskName = String(item.name || "");
                  const unownedPendingReminder = taskName === "reminder" && status === "pending" && !hasTaskOwner(item);
                  const otherTaskType = !SUPPORTED_TASK_NAMES.has(taskName);
                  return (
                    <li
                      key={taskId || `${item.name || "task"}-${index}`}
                      className={`${taskListStyles.row} ${selected ? "px-3 sm:px-4" : taskListStyles.rowWide}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="min-w-0 whitespace-pre-wrap break-words font-medium leading-snug">{summary}</span>
                          {runAt ? <span className="text-xs tabular-nums text-muted-foreground">{runAt}</span> : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span aria-hidden="true" className={`size-1.5 rounded-full ${status === "failed" ? "bg-destructive" : status === "running" ? "bg-primary" : status === "done" ? "bg-[var(--success)]" : "bg-muted-foreground/55"}`} />
                            {taskStatusLabel(status)}
                          </span>
                          <span>{taskNameLabel(String(item.name || ""))}</span>
                          {validId(item.bot_id) != null ? <span>Bot {validId(item.bot_id)}</span> : null}
                          <span>{group === 0 ? "私聊" : group == null ? "归属未知" : `群 ${group}`}</span>
                          {validId(item.user_id) != null ? <span>用户 {validId(item.user_id)}</span> : null}
                          {owner == null ? (
                            <span className="text-amber-700 dark:text-amber-300">
                              {legacy ? "归属未知 · 旧版服务" : "归属未知 · 不可取消"}
                            </span>
                          ) : null}
                          {unownedPendingReminder ? (
                            <span className="text-amber-700 dark:text-amber-300">
                              旧提醒 · 缺少有效归属（Bot、群和用户），不会执行
                            </span>
                          ) : null}
                          {otherTaskType ? (
                            <span className="text-amber-700 dark:text-amber-300">
                              其他任务类型 · 执行情况请查看后端
                            </span>
                          ) : null}
                        </div>
                        {selected ? <p className="mt-2 text-xs text-muted-foreground">任务 ID：{taskId}</p> : null}
                        {status === "failed" && error ? (
                          <div className="mt-2 rounded-pallas-md border border-destructive/25 bg-destructive/5 px-2.5 py-2 text-xs text-destructive [overflow-wrap:anywhere]">
                            {selected ? <p className="whitespace-pre-wrap">失败原因：{error}</p> : <TaskDetail label="失败原因" text={error} />}
                          </div>
                        ) : null}
                        {artifacts.length ? (
                          <div className="mt-2 rounded-pallas-md border border-[var(--foundation-panel-edge)] bg-pallas-muted/20 px-2.5 py-2 text-xs [overflow-wrap:anywhere]">
                            {selected ? <p className="whitespace-pre-wrap">执行结果：{artifacts.join("\n\n")}</p> : <TaskDetail label="执行结果" text={artifacts.join("\n\n")} />}
                          </div>
                        ) : null}
                      </div>
                      <div className={taskListStyles.actions}>
                        {!selected && taskId ? (
                          <Button size="sm" variant="ghost" aria-label={`查看详情：${summary}`} onClick={() => setSelectedId(taskId)}>详情</Button>
                        ) : null}
                        {taskId ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-xs"
                            icon={Copy}
                            onClick={async () => {
                              if (await copyTextToClipboard(taskId)) setCopiedTaskId(taskId);
                            }}
                          >
                            {copiedTaskId === taskId ? "已复制" : "复制 ID"}
                          </Button>
                        ) : null}
                        {status === "failed" && taskId ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link to={`/log-errors?q=${encodeURIComponent(taskId)}`}>报错日志</Link>
                          </Button>
                        ) : null}
                        {canCancel && owner && result?.pausable_names?.includes(taskName)
                          && (status === "paused" || (status === "pending" && Number(item.run_at) > Date.now() / 1000)) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="px-2"
                            disabled={pauseMutation.isPending || cancelMutation.isPending}
                            onClick={() => pauseMutation.mutate({ ...owner, paused: status === "pending" })}
                          >
                            {status === "paused" ? "继续" : "暂停"}
                          </Button>
                        ) : null}
                        {canCancel && !(status === "running" && SUPPORTED_TASK_NAMES.has(taskName)) ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="px-2"
                            icon={X}
                            iconMotion="close"
                            disabled={cancelMutation.isPending || pauseMutation.isPending}
                            onClick={() => requestCancel(item)}
                          >
                            取消
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
                </div>
              </div>
            ) : research.length ? null : (
              <p className={taskListStyles.empty}>
                {!scopeIsValid
                  ? "修正上方的 Bot QQ 或群号后可查看任务"
                  : scopeUnsupported || scopeMismatch
                    ? "任务范围尚未确认"
                  : taskFilter === "open"
                    ? "当前没有未完成任务"
                    : "当前筛选下没有任务"}
              </p>
            )}
          </StateBlock>
          {modern && scopeVerified && !rowScopeMismatch && (!research.length || total > 0) ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {pageCount ? `第 ${offset + 1}–${offset + pageCount} 条` : "暂无记录"}，共 {total} 条
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset === 0 || tasksQuery.isFetching}
                  onClick={() => setOffset((value) => Math.max(0, value - TASKS_PER_PAGE))}
                >
                  上一页
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!canGoNext || tasksQuery.isFetching}
                  onClick={() => setOffset((value) => value + TASKS_PER_PAGE)}
                >
                  下一页
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog open={cancelTarget != null} onOpenChange={(open) => { if (!open) setCancelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>取消这项任务？</AlertDialogTitle>
            <AlertDialogDescription>
              将取消任务 <span className="break-all">{cancelTarget?.taskId}</span>（Bot {cancelTarget?.botId}，{cancelTarget?.groupId === 0 ? "私聊" : `群 ${cancelTarget?.groupId}`}，用户 {cancelTarget?.userId}）；此操作无法撤回
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelMutation.isPending}>先不取消</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelMutation.isPending || !cancelTarget || !scopeIsValid || !canManage}
              onClick={(event) => {
                event.preventDefault();
                confirmCancel();
              }}
            >
              {cancelMutation.isPending ? "正在取消…" : "确认取消"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AiReminderEditor
        reminderOpen={reminderOpen} setReminderOpen={setReminderOpen} pending={reminderMutation.isPending}
        submitReminder={submitReminder} scopeBot={scopeBot} scopeGroup={scopeGroup}
        reminderUserId={reminderUserId} setReminderUserId={setReminderUserId}
        reminderText={reminderText} setReminderText={setReminderText}
        reminderRunAt={reminderRunAt} setReminderRunAt={setReminderRunAt}
        reminderMin={reminderMin} reminderMax={reminderMax} reminderError={reminderError}
        submitDisabled={!canCreateReminder}
        refreshing={tasksQuery.isFetching}
        retryRefresh={tasksQuery.isRefetchError ? () => void tasksQuery.refetch() : undefined}
        submitDisabledReason={!canCreateReminder
          ? tasksQuery.isRefetchError
            ? "任务列表刷新失败，恢复连接后可继续创建"
            : "任务状态未确认，确认后可继续创建"
          : undefined}
      />
    </div>
  );
}

const TASK_TABS = [
  { value: "reminders", label: "AI 提醒" },
  { value: "media", label: "媒体任务" },
  { value: "turns", label: "聊天回合" },
] as const;

export default function AiTasksPage() {
  const [params, setParams] = useSearchParams();
  const tab = TASK_TABS.find(item => item.value === params.get("tab"))?.value ?? "reminders";
  const setTab = (value: string) => {
    preserveShellMainScroll(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        if (value !== "reminders") next.set("tab", value);
        else next.delete("tab");
        return next;
      }, { replace: true });
    });
  };

  return (
    <div className="space-y-4">
      <SegTabs
        ariaLabel="任务类型"
        fullOnNarrow
        tone="inset"
        value={tab}
        options={TASK_TABS}
        onValueChange={setTab}
      />
      {tab === "turns" ? <AiChatTurnsPanel /> : tab === "media" ? <AiMediaTasksPanel /> : <AiRemindersPanel />}
    </div>
  );
}
