import { useEffect, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { consoleOpenapiGet, type ConsoleOpenapiPaths, type OpenapiOkData } from "@/api/consoleOpenapiClient";
import { ConsoleMetaItem, ConsoleMetaRow } from "@/components/ConsoleMeta";
import PageMasthead from "@/components/PageMasthead";
import PluginConfigWorkspace from "@/components/PluginConfigWorkspace";
import RefreshIconButton from "@/components/RefreshIconButton";
import RepeaterIngressMetrics from "@/components/RepeaterIngressMetrics";
import { REPEATER_METRICS_QUERY_KEY, REPEATER_ARCHIVE_QUERY_KEY, useRepeaterPreviewSetting } from "@/components/RepeaterPreviewControl";
import RepeaterOverviewDetails from "@/components/RepeaterOverviewDetails";
import GroupDiagnostics from "@/components/GroupDiagnostics";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RepeaterScope } from "@/pages/repeater/RepeaterRecordsPanel";
import { Clock, Info, ListTodo } from "lucide-react";
import "@/styles/management-pages.css";
import "@/styles/repeater-records.css";
import { TabsContent } from "@/components/ui/tabs";
import { INGRESS_DISPATCH_QUERY_KEY } from "@/hooks/useIngressDispatch";
import { TaskRecordSummary } from "@/pages/ai/TaskRecordBrowser";
import { shellMainScrollRoot } from "@/utils/preserveShellScroll";

type MetricsRequest = ConsoleOpenapiPaths["/pallas/api/repeater-metrics"]["get"];
type MetricsBase = OpenapiOkData<MetricsRequest>;
type TriggerPreview = { text: string; reply_text?: string | null; remaining_ms: number; expiresAt?: number };
type RecordRow = MetricsBase["recent"][number] & { trigger_preview?: TriggerPreview | null; user_id?: number | null };
type Metrics = Omit<MetricsBase, "recent"> & { recent: RecordRow[] };

const tabs = [
  { value: "overview", label: "概览" },
  { value: "config", label: "复读配置" },
];

const REPEATER_PHONE_QUERY = "(width < 48rem)";
function subscribeRepeaterPhone(listener: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(REPEATER_PHONE_QUERY);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}
function isRepeaterPhone() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" &&
    window.matchMedia(REPEATER_PHONE_QUERY).matches;
}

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

const ms = (n: number) => `${n.toLocaleString("zh-CN", { maximumFractionDigits: 2 })} ms`;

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

function Overview({ data, scoped }: { data: Metrics; scoped: boolean }) {
  const { counters: c, group_messages: total } = data;
  return (
    <div className="space-y-4">
      {scoped && <div><ConsoleMetaRow><ConsoleMetaItem icon={Info} label="统计范围">统计为全局汇总，Bot / 群聊筛选仅影响群诊断</ConsoleMetaItem></ConsoleMetaRow></div>}
      <TaskRecordSummary label="复读统计" metrics={[
        ["今日群消息", total?.toLocaleString("zh-CN")],
        ["进入学习队列", c.learn_enqueued?.toLocaleString("zh-CN")],
        ["候选查询次数", c.bundle_lookup_calls?.toLocaleString("zh-CN")],
        ["首段延迟 P95", hasLatencySamples(data.latency?.total) ? chartTime(data.latency.total.p95) : undefined],
      ]} />
      <LatencyRanking latency={data.latency} />
      <RepeaterIngressMetrics />
      <RepeaterOverviewDetails data={data} />
    </div>
  );
}

export default function RepeaterPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const ingressFetching = useIsFetching({ queryKey: INGRESS_DISPATCH_QUERY_KEY });
  const active = tabs.find(tab => tab.value === params.get("tab"))?.value ?? "overview";
  const phone = useSyncExternalStore(subscribeRepeaterPhone, isRepeaterPhone, () => false);
  const [scope, setScope] = useState({ botId: "", groupId: "" });
  const { botId, groupId } = scope;
  useEffect(() => {
    shellMainScrollRoot().scrollTop = 0;
  }, [active]);
  const { enabled: previewEnabled, archiveEnabled, config } = useRepeaterPreviewSetting();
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
    placeholderData: previous => previous ? { ...previous, recent: previous.recent.map(row => ({ ...row, trigger_preview: null })) } : undefined,
    staleTime: 0, enabled: active === "overview", retry: false, gcTime: 0, refetchInterval: active === "overview" ? 15000 : false,
  });
  const recent = query.data?.recent ?? [];
  const scoped = Boolean(botId || groupId);
  function changeScope(value: typeof scope) {
    setScope(value);
    shellMainScrollRoot().scrollTop = 0;
  }
  const scopeControls = <div className="repeater-masthead__scope">
    <RepeaterScope botId={botId} groupId={groupId} recent={recent}
      onBotChange={value => { if (value !== botId) changeScope({ botId: value, groupId: "" }); }}
      onGroupChange={value => { if (value !== groupId) changeScope({ botId, groupId: value }); }} />
  </div>;
  return (
    <div className="management-page page-viewport-chain">
      <PageMasthead title="复读与接话" className="repeater-masthead" actions={active === "overview" && <div className="repeater-masthead__tools">
        {!phone && scopeControls}
        <div className="repeater-masthead__operations">
          <Button asChild variant="outline"><Link aria-label="复读记录" title="复读记录" to={`/tasks?tab=repeater${botId ? `&bot=${encodeURIComponent(botId)}` : ""}${groupId ? `&group=${encodeURIComponent(groupId)}` : ""}`}><ListTodo className="size-4" aria-hidden /><span><span className="repeater-masthead__record-prefix">复读</span>记录</span></Link></Button>
          <RefreshIconButton showLabel className="repeater-masthead__refresh" busy={query.isFetching || Boolean(ingressFetching)} onClick={() => Promise.all([query.refetch(), queryClient.refetchQueries({ queryKey: INGRESS_DISPATCH_QUERY_KEY, type: "active" }), queryClient.refetchQueries({ queryKey: REPEATER_ARCHIVE_QUERY_KEY, type: "active" }), queryClient.refetchQueries({ queryKey: ["group-diagnostics"], type: "active" })])} />
        </div>
      </div>} />
      <SegTabs className="management-tabs page-viewport" listClassName="self-start" value={active} options={tabs}
        onValueChange={tab => setParams({ tab })} fullOnNarrow tone="accent" ariaLabel="复读分区" activationMode="manual">
        {phone && active === "overview" && scopeControls}
        <div className="page-viewport__body">
          <TabsContent value="overview" className="space-y-3">
            {groupId && <GroupDiagnostics key={`${groupId}:${archiveEnabled}`} group={groupId}
              fields={config.data?.fields ?? []} revision={config.isError ? null : config.data?.revision} />}
            <StateBlock loading={query.isLoading} error={query.error}>
              {query.data && <Overview key={`${botId}:${groupId}`} data={query.data} scoped={scoped} />}
            </StateBlock>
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
