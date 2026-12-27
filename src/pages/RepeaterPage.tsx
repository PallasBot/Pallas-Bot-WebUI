import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useBotGroupOptions } from "@/components/ai/AiGovernanceScopeFields";
import BotAccountCombobox from "@/components/BotAccountCombobox";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import ChromeField from "@/components/ChromeField";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { consoleOpenapiGet, consoleOpenapiPost, type ConsoleOpenapiPaths, type OpenapiOkData } from "@/api/consoleOpenapiClient";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import ConfigHelpTrigger from "@/components/config/ConfigHelpTrigger";
import PageMasthead from "@/components/PageMasthead";
import QuickFilterAction from "@/components/QuickFilterAction";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import RefreshIconButton from "@/components/RefreshIconButton";
import RepeaterIngressMetrics from "@/components/RepeaterIngressMetrics";
import RepeaterPreviewControl, { REPEATER_METRICS_QUERY_KEY, REPEATER_TRACE_QUERY_KEY, REPEATER_ARCHIVE_QUERY_KEY, useRepeaterPreviewSetting } from "@/components/RepeaterPreviewControl";
import RepeaterOverviewDetails from "@/components/RepeaterOverviewDetails";
import GroupDiagnostics from "@/components/GroupDiagnostics";
import SegTabs from "@/components/SegTabs";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/SearchInput";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Activity, ArrowLeft, Bot, Clock, Copy, ListTree, Users, Info, FileText } from "lucide-react";
import "@/styles/management-pages.css";
import { formatLogDisplayTime, formatLogDisplayDateTime } from "@/utils/logDisplay";
import "@/styles/repeater-records.css";
import { TabsContent } from "@/components/ui/tabs";
import { INGRESS_DISPATCH_QUERY_KEY } from "@/hooks/useIngressDispatch";
import { taskListStyles } from "@/pages/ai/taskListStyles";
import { TaskBrowserHeader, TaskRecordHeading, TaskRecordDiagnostics, TaskRecordDiagnosticLine, TaskRecordTitle, TaskRecordContextLine, TaskRecordSummary, TaskRecordMeta, TaskRecordScope, TaskRecordScopes, TaskRecordFact, TaskRecordFacts, TaskRecordId, TaskRecordRow } from "@/pages/ai/TaskRecordBrowser";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import { copyTextToClipboard } from "@/utils/clipboard";
import { Badge } from "@/components/ui/badge";
import { shellMainScrollRoot, scrollShellMainToElement, readShellMainScrollTop, writeShellMainScrollTop } from "@/utils/preserveShellScroll";

type MetricsRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics"]["get"];
type ArchiveRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics/search"]["post"];
type TraceRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics/trace"]["get"];
type MetricsBase = OpenapiOkData<MetricsRequest>;
type TriggerPreview = { text: string; reply_text?: string | null; remaining_ms: number; expiresAt?: number };
type ArchiveSearch = { keyword?: string; message_id?: string; bot_id?: string; group_id?: string; offset: number; limit: number };
type RecordRow = MetricsBase["recent"][number] & { trigger_preview?: TriggerPreview | null; user_id?: number | null };
type Metrics = Omit<MetricsBase, "recent"> & { recent: RecordRow[] };
const tabs = [
  { value: "overview", label: "概览" },
  { value: "config", label: "复读配置" },
];

const stagesZh: Record<string, string> = {
  shared: "等待合并查询",
  total: "首段总延迟", ingress: "入站与去重", scheduler: "调度等待", dispatch: "派发至复读",
  gate: "复读条件", scrub: "检查消息", eligibility: "冷却与联动", keywords: "关键词提取",
  cache: "候选缓存", repeat: "连续复读", db_find: "语料检索", policy: "偏好与禁用规则",
  select: "回答筛选", scene: "场景判断", candidate: "候选筛选", lookup: "语料查询", answer: "回答生成",
  deferred: "等待发送任务", stagger: "联动错峰", postprocess: "发送准备", typing: "模拟打字",
  outbound: "出口检查", claim: "首段认领", queue: "发送队列", throttle: "限速与重试等待",
  protocol: "协议调用", receipt: "回执返回", send_total: "发送与回执", repeater_delivery: "投递",
};
const outcomes: Record<string, string> = {
  sent: "成功", pending: "处理中", skipped: "已跳过", miss: "未命中", expired: "过期",
  delegated: "转交联动", duplicate: "重复回复", filtered: "已过滤", offline: "账号离线",
  scope_changed: "互通范围变化", unavailable: "账号不可用",
};
const ms = (n: number) => `${n.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} ms`;

function elapsedLabel(outcome: string) {
  if (outcome === "sent") return "首段耗时";
  if (outcome === "pending") return "已记录耗时";
  return "处理耗时";
}

function Timeline({ row }: { row: RecordRow }) {
  const waits = row.steps.filter(step => INTENTIONAL_WAIT.has(step.stage));
  const slowest = row.steps.reduce<NonNullable<RecordRow["steps"]>[number] | undefined>((max, step) => !max || step.ms > max.ms ? step : max, undefined);
  const wait = waits.reduce((sum, step) => sum + step.ms, 0);
  const pct = (value: number) => Math.max(0, Math.min(100, 100 * value / (row.total_ms || 1)));
  return <section className="repeater-record-detail space-y-3" aria-label="耗时明细">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h3 className="text-sm font-semibold">耗时明细</h3>
      <p className="text-xs text-muted-foreground">{row.complete_origin ? "从收到群消息计时" : "从进入复读计时"}</p>
    </div>
    <dl className="repeater-record-detail__metrics">
      <div><dt>{elapsedLabel(row.outcome)}</dt><dd>{chartTime(row.total_ms)}</dd></div>
      {slowest && <div><dt>最慢阶段</dt><dd>{stagesZh[slowest.stage] ?? slowest.stage} · {chartTime(slowest.ms)}</dd></div>}
      {!!waits.length && <>
        <div><dt>不含主动等待</dt><dd>{chartTime(Math.max(0, row.total_ms - wait))}</dd></div>
        <div data-wait=""><dt>主动等待</dt><dd>{chartTime(wait)}</dd></div>
      </>}
    </dl>
    {row.steps.length ? <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="text-xs font-semibold">处理阶段 <span className="font-normal text-muted-foreground">{row.steps.length} 步</span></h4>
      </div>
      <div className="repeater-record-step repeater-record-step--header text-xs text-muted-foreground" aria-hidden>
        <span>阶段</span><span>时间分布</span><span className="text-right">耗时</span><span className="text-right">累计</span>
      </div>
      <ol className="divide-y divide-[var(--surface-divider)]">
        {row.steps.map((step, i) => <li key={i} className="repeater-record-step" data-wait={INTENTIONAL_WAIT.has(step.stage) || undefined}>
          <div className="min-w-0">
            <span className="font-medium">{stagesZh[step.stage] ?? step.stage}</span>
            {step.reason && <span className="repeater-record-step__reason">{reasons[step.reason] ?? step.reason}</span>}
          </div>
          <div className="repeater-record-step__track" aria-hidden>
            <i style={{ insetInlineStart: `${pct(step.end_ms - step.ms)}%`, insetInlineEnd: `${100 - pct(step.end_ms)}%` }} />
          </div>
          <span className="repeater-record-step__duration">{chartTime(step.ms)}</span>
          <span className="repeater-record-step__cumulative text-xs text-muted-foreground" aria-label={`累计 ${chartTime(step.end_ms)}`}>{chartTime(step.end_ms)}</span>
        </li>)}
      </ol>
    </> : <p className="text-xs text-muted-foreground">未记录阶段耗时</p>}
    {row.learn_ms != null && <p className="border-t border-[var(--surface-divider)] pt-2 text-xs text-muted-foreground">
      学习记录：起点后 {chartTime(row.learn_ms)}，不计入上述耗时
    </p>}
  </section>;
}

function outcomeVariant(outcome: string) {
  if (outcome === "sent") return "success";
  if (outcome === "pending") return "pending";
  return outcomes[outcome] ? "neutral" : "destructive";
}

function recordHeading(row: RecordRow, previewEnabled: boolean) {
  const last = row.steps.at(-1);
  const stage = last ? stagesZh[last.stage] ?? last.stage : "";
  const reason = last?.reason ? reasons[last.reason] ?? last.reason : "";
  const fallback = row.outcome === "sent" ? "复读投递完成"
    : row.outcome === "pending" ? reason || "等待处理结果"
    : reason || (row.outcome === "miss" ? "未匹配到回答" : row.outcome === "skipped" ? "未进入复读" : "复读处理结果");
  const preview = previewEnabled && (row.trigger_preview?.expiresAt ?? 0) > Date.now() ? row.trigger_preview : null;
  const source = typeof preview?.text === "string" ? preview.text : "";
  const reply = row.outcome === "sent" && typeof preview?.reply_text === "string" ? preview.reply_text : "";
  return { title: source || fallback, stage, reply, reason: source && reason !== source && row.outcome !== "sent" ? reason : "" };
}

const recentKey = (row: RecordRow) => `${row.bot_id}:${row.group_id}:${row.message_id}:${row.at}`;

function RecordHeading({ row, previewEnabled }: { row: RecordRow; previewEnabled: boolean }) {
  const heading = recordHeading(row, previewEnabled);
  return <>
    <TaskRecordHeading>
      <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{heading.title}</span>
      {heading.stage && <Badge variant="secondary" size="compact">{heading.stage}</Badge>}
      <Badge variant={outcomeVariant(row.outcome)} size="compact">
        {outcomes[row.outcome] ?? "发送失败"}
      </Badge>
    </TaskRecordHeading>
    {heading.reply ? <TaskRecordContextLine label="回复">{heading.reply}</TaskRecordContextLine>
      : heading.reason && <TaskRecordContextLine label={row.outcome === "pending" ? "进度" : "原因"}>{heading.reason}</TaskRecordContextLine>}
  </>;
}

function RecordMetadata({ row, archived }: { row: RecordRow; archived: boolean }) {
  return <TaskRecordMeta>
    <TaskRecordScopes>
      <TaskRecordScope kind="bot" id={row.bot_id} />
      <TaskRecordScope kind="group" id={row.group_id} />
      {row.user_id != null && row.user_id > 0 && <TaskRecordScope kind="user" id={row.user_id} />}
    </TaskRecordScopes>
    <TaskRecordFacts>
      <TaskRecordFact kind="time"><time dateTime={new Date(row.at * 1000).toISOString()}>{archived ? formatLogDisplayDateTime(row.at) : formatLogDisplayTime(row.at)}</time></TaskRecordFact>
      <TaskRecordFact kind="duration">{elapsedLabel(row.outcome)} {chartTime(row.total_ms)}</TaskRecordFact>
      <TaskRecordId id={row.message_id} label="消息 ID" />
    </TaskRecordFacts>
  </TaskRecordMeta>;
}

/** Freeze navigation identities while reading a detail; message text always comes from the live, expiry-checked cache. */
function RecordBrowser({ rows, previewEnabled, archived = false, footer, empty, header }: {
  rows: RecordRow[]; previewEnabled: boolean; archived?: boolean; footer?: ReactNode; empty?: ReactNode; header?: ReactNode;
}) {
  const [selected, setSelected] = useState<{ key: string; fields: TraceFields } | null>(null);
  const [frozenRows, setFrozenRows] = useState<RecordRow[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  function copyButton(row: RecordRow) {
    const key = recentKey(row);
    return <Button variant="ghost" size="sm" className="px-2 text-xs" icon={Copy}
      onClick={async () => { if (await copyTextToClipboard(String(row.message_id))) setCopied(key); }}>{copied === key ? "已复制" : "复制 ID"}</Button>;
  }
  const returnButton = useRef<HTMLButtonElement>(null);
  const detailButtons = useRef(new Map<string, HTMLButtonElement>());
  const origin = useRef<{ key: string; scrollTop: number; buttonTop?: number } | null>(null);
  const restore = useRef(false);
  const focusDetail = useRef(false);
  const liveRows = new Map(rows.map(row => [recentKey(row), row]));
  const navigationRows = frozenRows.map(row => liveRows.get(recentKey(row)) ?? row);
  const selectedRow = selected ? navigationRows.find(row => recentKey(row) === selected.key) : undefined;
  function openRow(row: RecordRow) {
    const key = recentKey(row);
    if (!selected) {
      origin.current = { key, scrollTop: readShellMainScrollTop(), buttonTop: detailButtons.current.get(key)?.getBoundingClientRect().top };
      setFrozenRows(rows.map(record => ({ ...record, trigger_preview: null })));
      focusDetail.current = true;
    }
    setSelected({ key, fields: fieldsFor(row) });
  }
  function returnToList() {
    restore.current = true;
    setSelected(null);
    setFrozenRows([]);
  }
  useLayoutEffect(() => {
    if (selected && focusDetail.current) {
      focusDetail.current = false;
      if (returnButton.current) {
        returnButton.current.focus({ preventScroll: true });
        scrollShellMainToElement(returnButton.current.closest<HTMLElement>(".ai-task-detail"));
      }
    } else if (!selected && restore.current) {
      restore.current = false;
      const previous = origin.current;
      if (previous) {
        const button = detailButtons.current.get(previous.key);
        const target = button && previous.buttonTop != null
          ? readShellMainScrollTop() + button.getBoundingClientRect().top - previous.buttonTop
          : previous.scrollTop;
        if (Math.abs(readShellMainScrollTop() - target) > 0.5) writeShellMainScrollTop(target);
        button?.focus({ preventScroll: true });
      }
    }
  }, [selected]);

  return <>
    {!selected && header}
    <div className={taskListStyles.content}>
    {selected ? <div className={taskListStyles.detailWorkspace}>
      {navigationRows.length > 0 && <nav className={taskListStyles.navigation} aria-label="切换复读记录">
        {navigationRows.map(row => {
          const key = recentKey(row);
          return <button key={key} type="button" className={taskListStyles.navigationItem}
            aria-current={key === selected.key ? "true" : undefined}
            aria-label={`切换复读记录：消息 ID ${row.message_id} · Bot ${row.bot_id} · 群 ${row.group_id}`}
            onClick={() => { if (key !== selected.key) openRow(row); }}>
            <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]">{recordHeading(row, previewEnabled).title}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span>{outcomes[row.outcome] ?? "发送失败"}</span>
              <TaskRecordId id={row.message_id} label="消息 ID" />
            </span>
          </button>;
        })}
      </nav>}
      <div className={taskListStyles.detail} role="region" aria-label="复读详情">
        <div className={taskListStyles.detailHeader}>
          <h3 className="flex items-center gap-1.5 text-sm font-medium"><PanelTitleIcon icon={ListTree} />复读详情</h3>
          <Button ref={returnButton} size="sm" variant="outline" icon={ArrowLeft} onClick={returnToList}>返回列表</Button>
        </div>
        <div className="space-y-4 p-3 sm:p-4">
          {selectedRow ? <div>
            <RecordHeading row={selectedRow} previewEnabled={previewEnabled} />
            <RecordMetadata row={selectedRow} archived={archived} />
            <div className="flex justify-end">{copyButton(selectedRow)}</div>
          </div> : <div className="text-xs text-muted-foreground">Bot {selected.fields.bot_id} · 群 {selected.fields.group_id} · 消息 ID {selected.fields.message_id}</div>}
          <MessageDetails key={selected.key} row={selectedRow} fields={selected.fields} />
        </div>
      </div>
    </div> : <>
      {rows.length ? <ul className={`${taskListStyles.list} ${taskListStyles.plainListBody}`} aria-label={archived ? "归档记录" : "最近复读记录"}>
        {rows.map(row => {
          const key = recentKey(row);
          const heading = recordHeading(row, previewEnabled);
          return <TaskRecordRow key={key} onOpen={() => openRow(row)} diagnostics={
            <TaskRecordDiagnostics badges={<>
              {heading.stage && <Badge variant="secondary" size="compact">{heading.stage}</Badge>}
              <Badge variant={outcomeVariant(row.outcome)} size="compact">{outcomes[row.outcome] ?? "发送失败"}</Badge>
            </>}>
              {heading.reason && !heading.reply && <TaskRecordDiagnosticLine label={row.outcome === "pending" ? "进度" : "原因"}>{heading.reason}</TaskRecordDiagnosticLine>}
            </TaskRecordDiagnostics>
          } actions={<>
              <Button ref={node => { if (node) detailButtons.current.set(key, node); else detailButtons.current.delete(key); }}
                variant="ghost" size="sm" className="px-2 text-xs"
                aria-label={`查看详情：消息 ID ${row.message_id} · Bot ${row.bot_id} · 群 ${row.group_id}`}
                onClick={() => openRow(row)}>详情</Button>
            {copyButton(row)}
            </>}>
              <TaskRecordTitle>{heading.title}</TaskRecordTitle>
              {heading.reply && <TaskRecordContextLine label="回复">{heading.reply}</TaskRecordContextLine>}
              <RecordMetadata row={row} archived={archived} />
          </TaskRecordRow>;
        })}
      </ul> : empty}
      {footer}
    </>}
  </div></>;
}

function Recent({ recent, previewEnabled }: { recent: RecordRow[]; previewEnabled: boolean }) {
  const [filter, setFilter] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const rows = recent.filter(r => filter === "all" || (filter === "failed" ? !outcomes[r.outcome] : filter === r.outcome));
  const visibleCount = 8;
  return <Card className="min-w-0">
    <RecordBrowser key={filter} rows={showAll ? rows : rows.slice(0, visibleCount)} previewEnabled={previewEnabled}
      header={<TaskBrowserHeader icon={Activity} title="最近复读" hint={<span className="inline-flex flex-wrap items-center gap-1">实时 · {rows.length} 条
        <ConfigHelpTrigger title="实时记录范围">近 2 分钟；成功最多 12 条，其余最多 20 条；正文仅记录开启后的新消息</ConfigHelpTrigger>
      </span>} action={
      <Select value={filter} onValueChange={value => { setFilter(value); setShowAll(false); }}>
        <SelectTrigger aria-label="筛选复读结果" className="w-auto min-w-28 gap-2"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries({ all: "全部结果", ...outcomes, failed: "发送失败" }).map(([key, label]) =>
            <SelectItem key={key} value={key}>{label}</SelectItem>)}
        </SelectContent>
      </Select>} />}
      empty={<div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {filter === "all" ? "暂无复读记录" : <>没有符合筛选条件的记录<Button size="sm" variant="outline" onClick={() => setFilter("all")}>清除筛选</Button></>}
      </div>}
      footer={(rows.length > visibleCount || (showAll && rows.length > 8)) && <Button variant="ghost" size="sm" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
        {showAll ? "收起其余记录" : `展开其余 ${rows.length - visibleCount} 条`}
      </Button>} />
  </Card>;
}

function ArchiveResults({ request, onPageChange, onClear }: { request: ArchiveSearch; onPageChange: (offset: number) => void; onClear: () => void }) {
  const client = useQueryClient();
  const key = [...REPEATER_ARCHIVE_QUERY_KEY, request] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const start = performance.now();
      const data = await consoleOpenapiPost<ArchiveRequest>("/repeater-metrics/search", request, { signal });
      const elapsed = performance.now() - start;
      return { ...data, recent: data.recent.map(row => ({
        ...row, trigger_preview: row.trigger_preview && row.trigger_preview.remaining_ms > elapsed
          ? { ...row.trigger_preview, expiresAt: Date.now() + row.trigger_preview.remaining_ms - elapsed } : null,
      })) };
    },
    gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const rows: RecordRow[] = query.data?.recent ?? [];
  const nextExpiry = Math.min(...rows.map(row => row.trigger_preview?.expiresAt ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = window.setTimeout(() => void client.invalidateQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY }), Math.max(0, nextExpiry - Date.now()) + 10);
    return () => window.clearTimeout(timer);
  }, [nextExpiry, client]);
  const archiveHint = <span className="inline-flex flex-wrap items-center gap-1">本地归档
        <ConfigHelpTrigger title="本地归档范围">近 24 小时；最多 5 万条或 128 MiB；正文仅记录开启后的新消息</ConfigHelpTrigger>
      </span>;
  return <Card className="min-w-0">
    {(!query.data?.archive_enabled) && <TaskBrowserHeader icon={Activity} title="最近复读" hint={archiveHint}
      action={<Button variant="outline" size="sm" icon={ArrowLeft} onClick={onClear}>返回实时</Button>} />}
    <StateBlock loading={query.isLoading} error={query.error}>
      {query.data && (query.data.archive_enabled
        ? <RecordBrowser key={JSON.stringify(request)} rows={rows} previewEnabled archived
          header={<TaskBrowserHeader icon={Activity} title="最近复读" hint={archiveHint}
            action={<Button variant="outline" size="sm" icon={ArrowLeft} onClick={onClear}>返回实时</Button>} />}
          empty={<p className="text-sm text-muted-foreground">未找到符合条件的归档记录</p>}
          footer={<ConsolePagerBar page={request.offset / request.limit + 1} pageSize={request.limit}
            hasNext={query.data.has_more} busy={query.isFetching} onPageChange={page => onPageChange((page - 1) * request.limit)} />} />
        : <p className="p-4 text-sm text-muted-foreground">归档尚未启用或暂不可用</p>)}
    </StateBlock>
  </Card>;
}

type LatencyBucket = NonNullable<Metrics["latency"]>[string];

function hasLatencySamples(value: LatencyBucket | undefined): value is LatencyBucket {
  return Boolean(value && value.count > 0 && [value.p50, value.p95, value.p99].every(n => Number.isFinite(n) && n >= 0));
}

const INTENTIONAL_WAIT = new Set(["typing", "stagger"]);
const PROCESSING_VISIBLE = 6;

function chartTime(value: number) {
  if (value < 1_000) return ms(value);
  return `${(value / 1_000).toLocaleString("zh-CN", { maximumFractionDigits: 2 })} 秒`;
}

function LatencyGroup({ rows, waiting = false }: { rows: Array<[string, LatencyBucket]>; waiting?: boolean }) {
  const title = waiting ? "主动等待" : "处理与排队";
  const maxP99 = Math.max(1, ...rows.map(([, value]) => Math.max(value.p50, value.p95, value.p99)));
  const rawStep = maxP99 / 3;
  const unit = 10 ** Math.floor(Math.log10(rawStep));
  const step = ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(n => n * unit >= rawStep) ?? 10) * unit;
  const max = 3 * step;
  const position = (n: number) => `${100 * n / max}%`;
  const ticks = [0, max / 3, 2 * max / 3, max];
  const visible = waiting ? rows : rows.slice(0, PROCESSING_VISIBLE);
  const remaining = rows.slice(visible.length);
  function renderRows(entries: typeof rows) {
    return entries.map(([key, value]) => (
      <li key={key} className="repeater-latency__row border-t border-[var(--surface-divider)] py-2">
        <div className="repeater-latency__stage min-w-0 [overflow-wrap:anywhere]">
          <span className="text-sm font-medium">{stagesZh[key] ?? key}</span>
          <span className="text-xs text-muted-foreground">{value.count} 样本</span>
        </div>
        <div className="repeater-latency__plot" aria-hidden="true">
          <div className="repeater-latency__track" />
          {ticks.slice(1, -1).map(mark => <div key={mark} className="repeater-latency__gridline" style={{ left: position(mark) }} />)}
          <div className="repeater-latency__range" style={{ left: position(value.p50), width: position(Math.max(0, value.p99 - value.p50)) }} />
          <div className="repeater-latency__body" style={{ left: position(value.p50), width: position(Math.max(0, value.p95 - value.p50)) }} />
          <div className="repeater-latency__p95" style={{ left: position(value.p95) }} />
        </div>
        <span className="repeater-latency__value whitespace-nowrap text-right text-sm font-semibold tabular-nums">
          <span className="mr-1 text-[0.65rem] font-medium text-muted-foreground">P95</span>{chartTime(value.p95)}
        </span>
        <div className="repeater-latency__bounds flex flex-wrap gap-x-2 gap-y-0.5 text-xs tabular-nums text-muted-foreground">
          <span>P50 {chartTime(value.p50)}</span><span>P99 {chartTime(value.p99)}</span>
        </div>
      </li>
    ));
  }

  return <section aria-label={title} data-wait={waiting || undefined} className="repeater-latency__group min-w-0">
    <header className="repeater-latency__axis-row">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <h3 className="text-sm font-semibold">{title}</h3>
        {waiting && <span className="text-xs text-muted-foreground">单独刻度</span>}
      </div>
      <div className="repeater-latency__axis flex justify-between gap-1 text-[0.65rem] tabular-nums text-muted-foreground" aria-hidden="true">
        {ticks.map(mark => <span key={mark} className="whitespace-nowrap">{mark === 0 ? "0" : chartTime(mark)}</span>)}
      </div>
    </header>
    <ol aria-label={waiting ? "按 P95 排序的主动等待" : "按 P95 排序的处理阶段"}>{renderRows(visible)}</ol>
    {remaining.length > 0 && <details className="border-t border-[var(--surface-divider)] py-2">
      <summary className="cursor-pointer text-xs font-medium">其余处理阶段 · {remaining.length} 项</summary>
      <ol start={visible.length + 1} aria-label="其余延迟阶段" className="mt-2">{renderRows(remaining)}</ol>
    </details>}
  </section>;
}

function LatencyRanking({ latency }: { latency: Metrics["latency"] }) {
  const total = latency?.total;
  const ranked = Object.entries(latency ?? {})
    .filter(([key, value]) => key !== "total" && hasLatencySamples(value))
    .sort((a, b) => b[1].p95 - a[1].p95);
  const handling = ranked.filter(([key]) => !INTENTIONAL_WAIT.has(key));
  const waiting = ranked.filter(([key]) => INTENTIONAL_WAIT.has(key));

  return (
    <Card role="region" aria-label="首段延迟排行" className="min-w-0 space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Clock className="size-4" aria-hidden />首段延迟排行</h2>
        <p className="text-xs text-muted-foreground">基于最近成功发送的首段，最多 512 条</p>
      </div>
      {hasLatencySamples(total) && (
        <div className="repeater-latency__summary rounded-md bg-[var(--foundation-inset-fill)] p-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold">首段总延迟</div>
            <div className="text-xs text-muted-foreground">{total.count} 样本</div>
          </div>
          <dl className="grid grid-cols-3 gap-x-2 tabular-nums sm:gap-x-4" aria-label="首段总延迟分位数">
            {([["P50", total.p50], ["P95", total.p95], ["P99", total.p99]] as const).map(([name, value]) => (
              <div key={name} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className={name === "P95" ? "text-base font-semibold" : "text-sm font-medium"}>{chartTime(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {!ranked.length ? (
        <p className="text-sm text-muted-foreground">{hasLatencySamples(total) ? "暂无阶段样本" : "等待首条完整发送回执"}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="repeater-latency__legend-range" aria-hidden />P50–P99 区间</span>
            <span className="inline-flex items-center gap-1.5"><span className="repeater-latency__legend-dot" aria-hidden />P95 排名</span>
            <span>各组刻度独立，阶段耗时不相加</span>
          </p>
          {handling.length > 0 && <LatencyGroup rows={handling} />}
          {waiting.length > 0 && <LatencyGroup rows={waiting} waiting />}
        </>
      )}
    </Card>
  );
}

function Overview({ data, recent, scoped, previewEnabled }: { data: Metrics; recent: RecordRow[]; scoped: boolean; previewEnabled: boolean }) {
  const { counters: c, group_messages: total } = data;
  return (
    <div className="space-y-4">
      {scoped && <div><ConsoleMetaRow><ConsoleMetaItem icon={Info} label="统计范围">统计为全局汇总，Bot / 群聊筛选仅影响查询与最近复读</ConsoleMetaItem></ConsoleMetaRow></div>}
      <TaskRecordSummary label="复读统计" metrics={[
        ["今日群消息", total?.toLocaleString("zh-CN")],
        ["进入学习队列", c.learn_enqueued?.toLocaleString("zh-CN")],
        ["候选查询次数", c.bundle_lookup_calls?.toLocaleString("zh-CN")],
        ["首段延迟 P95", hasLatencySamples(data.latency?.total) ? chartTime(data.latency.total.p95) : undefined],
      ]} />
      <Recent recent={recent} previewEnabled={previewEnabled} />
      <LatencyRanking latency={data.latency} />
      <RepeaterIngressMetrics />
      <RepeaterOverviewDetails data={data} />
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
  "skip:ambient_no_topic": "没有合适话题", "skip:ambient_low_score": "参与分数不足",
  "skip:ambient_miss": "本轮未抽中", "skip:ambient_cooldown": "接话冷却中",
  "skip:ambient_off": "未开启主动接话", "skip:ambient_budget": "接话次数已达上限",
  "skip:addressed_elsewhere": "消息指向他人", "skip:noise": "无有效对话内容",
  "skip:back_and_forth": "群友正在交谈",
};

type TraceFields = { bot_id: string; group_id: string; message_id: string };

type TraceData = OpenapiOkData<TraceRequest>;

function MessagePreview({ data, outcome, archived, fields, allowPrefill }: { data: NonNullable<TraceData["message_preview"]>; outcome?: string; archived?: boolean; fields: TraceFields; allowPrefill: boolean }) {
  const botId = fields.bot_id;
  const groupId = Number(fields.group_id) > 0 ? fields.group_id : null;
  const delivered = data.delivered.filter((part): part is string => typeof part === "string" && Boolean(part.trim())).join("\n");
  return <section aria-label="消息正文" className="space-y-2">
    <h3 className="text-sm font-semibold">消息正文</h3>
    <dl className="grid gap-2 min-[768px]:grid-cols-2">
      <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
        <dt className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted-foreground">触发消息
          {allowPrefill && data.source && <QuickFilterAction sourceText={data.source} botId={botId} groupId={groupId} ariaLabel="将触发消息添加到过滤词" />}
        </dt>
        <dd className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{data.source ?? "无可展示的文本"}</dd>
      </div>
      <div className="min-w-0 rounded-pallas-md bg-muted/45 px-3 py-2">
        <dt className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-muted-foreground">实际发出的回复
          {allowPrefill && delivered && <QuickFilterAction sourceText={delivered} botId={botId} groupId={groupId} ariaLabel="将实际回复添加到过滤词" />}
        </dt>
        <dd className="mt-1">
          {data.delivered.length > 0
            ? <ol className="space-y-1.5 divide-y divide-[var(--surface-divider)]">
                {data.delivered.map((text, i) => <li key={i} className="whitespace-pre-wrap pt-1.5 first:pt-0 [overflow-wrap:anywhere]">{text ?? "已投递非文本内容"}</li>)}
              </ol>
            : <span className="text-muted-foreground">{outcome === "pending" ? "尚未投递" : outcome === "sent" ? "暂无可展示的投递正文" : "未投递"}</span>}
          {data.more && <p className="mt-1 text-xs text-muted-foreground">仅展示前 {data.delivered.length} 段</p>}
        </dd>
      </div>
    </dl>
    <ConsoleMetaRow>
      <ConsoleMetaItem icon={Clock} label="保留时间">{archived ? "本地归档最长 24 小时" : "实时正文保留 2 分钟"}</ConsoleMetaItem>
      <ConsoleMetaItem icon={FileText} label="正文范围">长文截断，不含媒体</ConsoleMetaItem>
    </ConsoleMetaRow>
    {(!allowPrefill || (!data.source && !delivered)) && <QuickFilterAction sourceText="" botId={botId} groupId={groupId} />}
  </section>;
}

const traceKey = (fields: TraceFields, includeContent: boolean) => [...REPEATER_TRACE_QUERY_KEY, fields.bot_id, fields.group_id, fields.message_id, includeContent] as const;

function MessageDetails({ fields, row }: { fields: TraceFields; row?: RecordRow }) {
  const queryClient = useQueryClient();
  const { bot_id, group_id, message_id } = fields;
  const { enabled: previewEnabled } = useRepeaterPreviewSetting();
  const includeContent = previewEnabled !== false;
  const query = useQuery({
    queryKey: traceKey(fields, includeContent),
    queryFn: async ({ signal }) => {
      const start = performance.now();
      const data = await consoleOpenapiGet<TraceRequest>("/repeater-metrics/trace", {
        params: { bot_id, group_id, message_id, include_content: includeContent },
        signal,
      });
      if (!data.message_preview) return data;
      const remaining_ms = Math.floor(data.message_preview.remaining_ms - (performance.now() - start));
      return { ...data, message_preview: remaining_ms > 0 ? { ...data.message_preview, remaining_ms } : null };
    },
    placeholderData: previous => previous ? { ...previous, message_preview: null } : undefined,
    staleTime: 0, retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const outcome = row?.outcome;
  const previousOutcome = useRef(outcome);
  const refetch = query.refetch;
  useEffect(() => {
    if (previousOutcome.current === "pending" && outcome != null && outcome !== "pending") void refetch();
    previousOutcome.current = outcome;
  }, [outcome, refetch]);
  const preview = previewEnabled !== false ? query.data?.message_preview : null;
  const updatedAt = query.dataUpdatedAt;
  useEffect(() => {
    if (!preview) return;
    const timeout = window.setTimeout(() => {
      queryClient.setQueryData<TraceData>(traceKey({ bot_id, group_id, message_id }, includeContent), current =>
        current?.message_preview === preview ? { ...current, message_preview: null } : current);
    }, Math.max(0, updatedAt + preview.remaining_ms - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [queryClient, bot_id, group_id, message_id, includeContent, preview, updatedAt]);

  const timeline = query.data?.timeline ?? row;
  const stages = { ...(timeline?.learn ? { learn: timeline.learn } : {}), ...query.data?.stages };
  return <div className="min-w-0 space-y-3 text-sm">
    {preview ? <MessagePreview data={preview} outcome={timeline?.outcome} archived={query.data?.archived} fields={fields} allowPrefill={previewEnabled === true} /> : includeContent && timeline && !query.isPlaceholderData && query.data?.preview_enabled === true &&
      <p className="text-xs text-muted-foreground">暂无正文，可能已过期或未通过审查</p>}
    {!preview && query.isSuccess && timeline && <QuickFilterAction sourceText="" botId={bot_id} groupId={Number(group_id) > 0 ? group_id : null} />}

    {timeline && <Timeline row={timeline} />}
    {query.isLoading && <ConsoleBlockSkeleton lines={timeline ? 1 : 3} label={timeline ? "补充环节结果" : "查询处理记录"} />}
    {query.error && <p role="alert">查询失败，重试或检查 Bot 在线状态</p>}
    {query.isSuccess && !timeline && !Object.keys(stages).length && <p role="status">未找到记录，检查 Bot、群聊和消息 ID，或换一条近期消息</p>}
    {!!Object.keys(stages).length && (
      <section aria-label="各环节结果" className="space-y-2 border-t border-[var(--surface-divider)] pt-2">
        <h3 className="text-xs font-medium text-muted-foreground">各环节结果</h3>
        <dl className="flex min-w-0 flex-wrap gap-x-4 gap-y-2">
          {Object.entries(stages).map(([key, value]) => (
            <div key={key} className="flex min-w-0 items-baseline gap-2 text-xs [overflow-wrap:anywhere]">
              <dt className="text-muted-foreground">{stageNames[key] ?? key}</dt>
              <dd className="font-medium">{reasons[value] ?? value}</dd>
            </div>
          ))}
        </dl>
      </section>
    )}
    {query.isError && <Button variant="outline" size="sm" onClick={() => query.refetch()}>重试</Button>}
  </div>;
}

const ALL = "__all__";
const isPositiveId = (value: string) => /^[1-9]\d*$/.test(value);
const fieldsFor = (row: RecordRow): TraceFields => ({
  bot_id: String(row.bot_id), group_id: String(row.group_id), message_id: String(row.message_id),
});

type TraceSelection = { messageId: string; matches: TraceFields[]; selected: TraceFields | null };

function RepeaterScope({
  botId, groupId, recent, onBotChange, onGroupChange,
}: {
  botId: string;
  groupId: string;
  recent: RecordRow[];
  onBotChange: (id: string) => void;
  onGroupChange: (id: string) => void;
}) {
  const { bots, favorites, groupOptions, groupsQ } = useBotGroupOptions(botId, groupId);
  const botOptions = new Map(bots.map(bot => [bot.id, bot]));
  const groups = new Map<string, ComboboxOption>(groupOptions.map(option => [option.value, option]));
  for (const row of recent) {
    const { bot_id, group_id } = fieldsFor(row);
    if (isPositiveId(bot_id) && !botOptions.has(bot_id)) botOptions.set(bot_id, { id: bot_id, nickname: "" });
    if ((!botId || bot_id === botId) && isPositiveId(group_id) && !groups.has(group_id)) {
      groups.set(group_id, { value: group_id, label: group_id });
    }
  }
  return <>
    <ChromeField icon={Bot} label="Bot 账号" className="repeater-scope__field">
      <BotAccountCombobox ariaLabel="Bot 账号" value={botId || ALL} bots={[...botOptions.values()]} favorites={favorites}
        leadingOption={{ value: ALL, label: "全部 Bot" }} searchThreshold={1}
        onValueChange={value => onBotChange(value === ALL ? "" : value)}
        triggerClassName="repeater-scope__trigger" />
    </ChromeField>
    <ChromeField icon={Users} label="群聊" className="repeater-scope__field">
      <Combobox ariaLabel="群聊" value={groupId || ALL} loading={groupsQ.isLoading} allowCustom
        options={[{ value: ALL, label: "全部群聊" }, ...groups.values()]} searchPlaceholder="搜索群名或输入群号"
        onValueChange={value => { if (value === ALL || isPositiveId(value)) onGroupChange(value === ALL ? "" : value); }}
        triggerClassName="repeater-scope__trigger" />
    </ChromeField>
  </>;
}

function TraceResult({
  selection, onSelect, onClear, attempt,
}: {
  selection: TraceSelection;
  onSelect: (fields: TraceFields) => void;
  onClear: () => void;
  attempt: number;
}) {
  return <Card className="min-w-0 space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="min-w-0 break-all text-sm font-semibold">消息 ID {selection.messageId}</h2>
      <Button variant="ghost" size="sm" onClick={onClear}>清除查询</Button>
    </div>
    {selection.matches.length > 1 && <div className="space-y-2">
      <p className="text-xs text-muted-foreground">多条同 ID 记录，选择 Bot 和群聊</p>
      <div className="flex flex-wrap gap-2">
        {selection.matches.map(fields => (
          <Button key={`${fields.bot_id}:${fields.group_id}`} variant="outline" size="sm"
            aria-pressed={selection.selected === fields} onClick={() => onSelect(fields)}>
            Bot {fields.bot_id} · 群 {fields.group_id}
          </Button>
        ))}
      </div>
    </div>}
    {selection.selected && <MessageDetails key={attempt} fields={selection.selected} />}
    {!selection.matches.length && <p role="status" className="text-xs text-muted-foreground">
      最近复读中未找到此消息 ID；指定接收消息的 Bot 和群聊后再查
    </p>}
  </Card>;
}

export default function RepeaterPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const ingressFetching = useIsFetching({ queryKey: INGRESS_DISPATCH_QUERY_KEY });
  const active = tabs.find(tab => tab.value === params.get("tab"))?.value ?? "overview";
  const [scope, setScope] = useState({ botId: "", groupId: "" });
  const { botId, groupId } = scope;
  const [messageId, setMessageId] = useState("");
  const searchId = useId();
  const [selection, setSelection] = useState<TraceSelection | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [archiveSearch, setArchiveSearch] = useState<ArchiveSearch | null>(null);
  useEffect(() => {
    shellMainScrollRoot().scrollTop = 0;
  }, [active]);
  const { enabled: previewEnabled, archiveEnabled, config } = useRepeaterPreviewSetting();
  useEffect(() => { if (!archiveEnabled) setArchiveSearch(null); }, [archiveEnabled]);
  const includeContent = previewEnabled === true;
  const metricsKey = [...REPEATER_METRICS_QUERY_KEY, includeContent] as const;
  const query = useQuery({
    queryKey: metricsKey,
    queryFn: async ({ signal }): Promise<Metrics> => {
      const start = performance.now();
      const data = await consoleOpenapiGet<MetricsRequest>("/repeater-metrics", { params: { include_content: includeContent }, signal }) as Metrics;
      const elapsed = performance.now() - start;
      const received = Date.now();
      return { ...data, recent: (data.recent ?? []).map(row => {
        const preview = row.trigger_preview;
        const remaining = preview?.remaining_ms ?? 0;
        return { ...row, trigger_preview: includeContent && preview && Number.isFinite(remaining) && remaining > elapsed
          ? { ...preview, expiresAt: received + remaining - elapsed } : null };
      }) };
    },
    // Retain non-sensitive rows and expanded state while the new privacy-scoped query loads.
    placeholderData: previous => previous ? { ...previous, recent: previous.recent.map(row => ({ ...row, trigger_preview: null })) } : undefined,
    staleTime: 0, enabled: active === "overview", retry: false, gcTime: 0, refetchInterval: active === "overview" ? 15000 : false,
  });
  const recent = query.data?.recent ?? [];
  const nextExpiry = Math.min(...recent.map(row => row.trigger_preview?.expiresAt ?? 0).filter(value => value > Date.now()));
  useEffect(() => {
    if (!includeContent) return;
    function expire() {
      queryClient.setQueryData<Metrics>([...REPEATER_METRICS_QUERY_KEY, true], previous => {
        if (!previous?.recent.some(row => row.trigger_preview && (row.trigger_preview.expiresAt ?? 0) <= Date.now())) return previous;
        return { ...previous, recent: previous.recent.map(row => row.trigger_preview && (row.trigger_preview.expiresAt ?? 0) <= Date.now()
          ? { ...row, trigger_preview: null } : row) };
      });
    }
    const timeout = Number.isFinite(nextExpiry) ? window.setTimeout(expire, Math.max(0, nextExpiry - Date.now()) + 10) : undefined;
    document.addEventListener("visibilitychange", expire);
    return () => {
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("visibilitychange", expire);
    };
  }, [queryClient, includeContent, nextExpiry]);
  const scoped = Boolean(botId || groupId);
  const visibleRecent = scoped ? recent.filter(row =>
    (!botId || String(row.bot_id) === botId) && (!groupId || String(row.group_id) === groupId)) : recent;
  const trimmedSearch = messageId.trim();
  const isMessageId = /^-?[1-9]\d*$/.test(trimmedSearch);
  const canSearch = archiveEnabled || (isMessageId && ((botId && groupId) || query.isSuccess));
  function changeScope(value: typeof scope) {
    setScope(value);
    setSelection(null);
    setArchiveSearch(null);
    shellMainScrollRoot().scrollTop = 0;
  }
  function search() {
    if (!canSearch) return;
    if (archiveEnabled && !(isMessageId && botId && groupId)) {
      setSelection(null);
      setArchiveSearch({
        ...(isMessageId ? { message_id: trimmedSearch } : { keyword: trimmedSearch }),
        ...(botId ? { bot_id: botId } : {}), ...(groupId ? { group_id: groupId } : {}),
        offset: 0, limit: 24,
      });
      return;
    }
    setArchiveSearch(null);
    const matches = botId && groupId
      ? [{ bot_id: botId, group_id: groupId, message_id: trimmedSearch }]
      : [...new Map(visibleRecent.filter(row => String(row.message_id) === trimmedSearch).map(row => {
        const fields = fieldsFor(row);
        return [`${fields.bot_id}:${fields.group_id}`, fields] as const;
      })).values()];
    setSelection({ messageId: trimmedSearch, matches, selected: matches.length === 1 ? matches[0] : null });
    setAttempt(n => n + 1);
  }
  return (
    <div className="management-page page-viewport-chain">
      <PageMasthead title="复读与接话" className="repeater-masthead" actions={active === "overview" && (
        <RepeaterScope botId={botId} groupId={groupId} recent={recent}
          onBotChange={value => { if (value !== botId) changeScope({ botId: value, groupId: "" }); }}
          onGroupChange={value => { if (value !== groupId) changeScope({ botId, groupId: value }); }} />
      )} />
      <SegTabs className="management-tabs page-viewport" listClassName="self-start" value={active} options={tabs}
        onValueChange={tab => setParams({ tab })} fullOnNarrow tone="accent" ariaLabel="复读分区" activationMode="manual">
        <div className="page-viewport__body">
          <TabsContent value="overview" className="space-y-3">
            <Card className="repeater-tools">
              <form className="repeater-tools__search" role="search" aria-label={archiveEnabled ? "搜索本地归档" : "按消息 ID 查询"}
                onSubmit={event => { event.preventDefault(); search(); }}>
                <SearchInput className="min-w-0 flex-1" aria-label={archiveEnabled ? "消息 ID 或关键词" : "消息 ID"} aria-describedby={searchId}
                  placeholder={archiveEnabled ? "消息 ID 或关键词" : "输入消息 ID"} maxLength={archiveEnabled ? 128 : 20} required={!archiveEnabled} pattern={archiveEnabled ? undefined : "-?[1-9][0-9]*"}
                  value={messageId} onValueChange={value => { setMessageId(value); setSelection(null); setArchiveSearch(null); }} />
                <Button type="submit" disabled={!canSearch}>查询</Button>
              </form>
              <div className="repeater-tools__actions">
                <RepeaterPreviewControl />
                <RefreshIconButton showLabel busy={query.isFetching || Boolean(ingressFetching)} onClick={() => Promise.all([
                  query.refetch(), queryClient.refetchQueries({ queryKey: INGRESS_DISPATCH_QUERY_KEY, type: "active" }),
                  queryClient.refetchQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY, type: "active" }),
                  queryClient.refetchQueries({ queryKey: ["group-diagnostics"], type: "active" }),
                ])} />
              </div>
              <div id={searchId} className="repeater-tools__hint flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                {archiveEnabled ? <>
                  <span>纯数字按消息 ID 查询</span><ConfigHelpTrigger title="查询方式">留空可浏览本地归档；消息 ID 保留负号</ConfigHelpTrigger>
                </> : <ConsoleMetaRow><ConsoleMetaItem icon={Info} label="查询范围">开启归档后支持关键词；否则仅支持<Link className="underline" to="/logs">消息 ID</Link>（保留负号）</ConsoleMetaItem></ConsoleMetaRow>}
              </div>
            </Card>
            {groupId && <GroupDiagnostics key={`${groupId}:${archiveEnabled}`} group={groupId}
              fields={config.data?.fields ?? []} revision={config.isError ? null : config.data?.revision} />}
            {selection && <TraceResult selection={selection} attempt={attempt} onClear={() => { setSelection(null); setMessageId(""); }}
              onSelect={fields => { setSelection({ ...selection, selected: fields }); setAttempt(n => n + 1); }} />}
            {archiveEnabled && archiveSearch ? <ArchiveResults request={archiveSearch}
              onPageChange={offset => setArchiveSearch(previous => previous ? { ...previous, offset } : null)}
              onClear={() => { setArchiveSearch(null); setMessageId(""); }} /> : <StateBlock loading={query.isLoading} error={query.error}>
              {query.data && <Overview key={`${botId}:${groupId}`} data={query.data} recent={visibleRecent} scoped={scoped} previewEnabled={includeContent} />}
            </StateBlock>}
            {!query.data && query.isError && <RepeaterIngressMetrics />}
          </TabsContent>
          <TabsContent value="config" className="repeater-config">
            <PluginConfigWorkspace pluginName="repeater" compact shouldBlockNavigation={({ nextLocation }) =>
              nextLocation.pathname !== "/repeater" || new URLSearchParams(nextLocation.search).get("tab") !== "config"
            } />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline"><Link to="/plugins/repeater">插件与命令权限</Link></Button>
              <Button asChild size="sm" variant="outline"><Link to="/ai/learning">群画像与互通组</Link></Button>
            </div>
          </TabsContent>
        </div>
      </SegTabs>
    </div>
  );
}
