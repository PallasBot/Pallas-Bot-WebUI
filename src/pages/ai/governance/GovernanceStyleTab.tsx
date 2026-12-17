import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, ChevronDown, CircleCheck, Ellipsis, Gauge, Globe2, Link2, MessageSquare, MessagesSquare, RefreshCw, SlidersHorizontal, Trash2, Wrench, X } from "lucide-react";
import {
  fetchGroupStyleGovernance,
  fetchLlmRepeaterSemanticStyle,
  postGroupStyleGovernanceManage,
  postLlmRepeaterSemanticStyleManage,
} from "@/api/console";
import {
  fetchLlmPersonaExport,
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type {
  GroupStyleGovernanceData,
  SemanticStyleExamplesData,
  SemanticStyleQualityData,
  SemanticStyleStatusData,
} from "@/api/pallasTypes";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiScopeHint from "@/components/ai/AiScopeHint";
import CollapseToggle from "@/components/CollapseToggle";
import CopyIconButton from "@/components/CopyIconButton";
import StateBlock from "@/components/StateBlock";
import SegTabs from "@/components/SegTabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { copyTextToClipboard } from "@/utils/clipboard";
import { pushConsoleToast } from "@/utils/consoleToast";
import {
  groupExpressionView,
  scopedSemanticStyleQuality,
  semanticStyleQualityView,
  semanticStyleScopeKey,
  type DistSlice,
  type GroupExpressionView,
  type ScopedSemanticStyleQuality,
} from "@/utils/groupExpressionModel";
import { personaValueZh } from "@/utils/personaLabels";
import { sceneLabel } from "@/utils/sceneOptions";
import GroupExpressionLearningCard from "./GroupExpressionLearningCard";
import { useExpressionSampleActions, type SampleScope } from "./ExpressionSampleActions";
import ExpressionSampleList from "./ExpressionSampleList";
import JargonReviewPanel from "./JargonReviewPanel";
import SharingGroupsPanel from "./SharingGroupsPanel";

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** 千分位整数，用于统计数字。 */
function fmtTime(unix: unknown): string {
  const n = Number(unix);
  if (!Number.isFinite(n) || n <= 0) return "—";
  return new Date(n * 1000).toLocaleString();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function Kv({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 text-sm">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span
        className="min-w-0 truncate tabular-nums text-pallas-foreground/90"
        title={title ?? (typeof children === "string" ? children : undefined)}
      >
        {children}
      </span>
    </div>
  );
}

function EvidenceRows({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="ai-profile-evidence__rows">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function EvidenceDistribution({ title, slices }: { title: string; slices: DistSlice[] }) {
  return (
    <figure aria-label={title} className="ai-profile-evidence__distribution">
      <figcaption className="text-xs font-medium">{title}</figcaption>
      <div className="ai-profile-evidence__segments" aria-hidden="true">
        {slices.map((slice, index) => (
          <span key={slice.label} style={{ flexGrow: slice.ratio }} data-series={index % 4} />
        ))}
      </div>
      <ul className="ai-profile-evidence__legend">
        {slices.map((slice, index) => (
          <li key={slice.label}>
            <span aria-hidden="true" className="ai-reply-profile__dot" data-series={index % 4} />
            <span>{slice.label}</span>
            <strong className="tabular-nums">{slice.value} 次</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** 防抖值：延迟同步，用于输入触发的查询。 */
function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

type SemanticStyleAction = "direct_enabled" | "rebuild" | "quality" | "disable" | "enable" | "set_governance" | "clear" | "rollback_v2";
type GroupStyleAction = "collection" | "injection" | "clear" | "rebuild";
type ClearKind = "群风格" | "语义风格";
const LEARNING_GROUPS = [
  { label: "查看与设置", items: [
    { value: "results", label: "表达样本", icon: MessageSquare },
    { value: "jargon", label: "群黑话", icon: MessagesSquare },
    { value: "profile", label: "回复画像", icon: Gauge },
    { value: "settings", label: "学习设置", icon: SlidersHorizontal },
  ] },
  { label: "浏览与维护", items: [
    { value: "crossgroup", label: "跨群浏览", icon: Globe2 },
    { value: "sharing", label: "互通组", icon: Link2 },
    { value: "maintenance", label: "其他维护", icon: Wrench },
  ] },
] as const;
export type LearningView = (typeof LEARNING_GROUPS)[number]["items"][number]["value"];

function LearningQuickToggle({ label, enabled, disabled, pending, onToggle }: {
  label: string;
  enabled: boolean | undefined;
  disabled: boolean;
  pending: boolean;
  onToggle: () => void;
}) {
  const state = pending ? "保存中…" : enabled === true ? "开启" : enabled === false ? "关闭" : "未确认";
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="ai-learning-workspace__quick-toggle"
      aria-label={label}
      aria-pressed={enabled}
      aria-disabled={disabled}
      aria-busy={pending}
      onClick={() => { if (!disabled) onToggle(); }}
    >
      <span className="ai-growth-status-dot" data-tone={enabled ? "positive" : undefined} aria-hidden />
      <span>{label}</span>
      <span className="ai-learning-workspace__quick-state" aria-hidden>{state}</span>
    </Button>
  );
}


const SEMANTIC_ACTION_TOASTS: Record<SemanticStyleAction, string> = {
  direct_enabled: "直给倾向已更新",
  rebuild: "语义风格已重建",
  quality: "质量评价已完成",
  disable: "语义风格已全部停用",
  enable: "语义风格已全部启用",
  set_governance: "学习开关已更新",
  clear: "语义风格已清空",
  rollback_v2: "已回滚至 v2 读管线",
};

const GROUP_ACTION_TOASTS: Record<GroupStyleAction, string> = {
  collection: "采集开关已更新",
  injection: "注入开关已更新",
  rebuild: "群风格已重建",
  clear: "群风格已清空",
};

function isSemanticStyleQuality(
  data: SemanticStyleStatusData | SemanticStyleQualityData,
): data is SemanticStyleQualityData {
  return "status" in data && "label_version" in data;
}

/** 行式开关：左标签+说明，右切换。 */
function ToggleRow({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3 py-0.5 text-sm">
      <div className="min-w-0">
        <label htmlFor={id} className="cursor-pointer select-none font-medium">
          {label}
        </label>
        {hint ? <p className="text-xs leading-4 text-muted-foreground">{hint}</p> : null}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  );
}

function GroupStyleControls({
  data,
  busy,
  onAction,
  onClear,
}: {
  data: GroupStyleGovernanceData | undefined;
  busy: boolean;
  onAction: (action: GroupStyleAction, value?: boolean) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
        <ToggleRow
          id="gov-style-tab-collection"
          label="继续采集"
          hint="关闭后不再从本群收集新的对话样本"
          checked={data?.collection_enabled !== false}
          disabled={busy}
          onChange={(value) => onAction("collection", value)}
        />
        <ToggleRow
          id="gov-style-tab-injection"
          label="参与注入"
          hint="关闭后群风格画像不进入回复提示词"
          checked={data?.injection_enabled !== false}
          disabled={busy}
          onChange={(value) => onAction("injection", value)}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onAction("rebuild")}>重建</Button>
        <Button size="sm" variant="destructive" icon={Trash2} disabled={busy} onClick={onClear}>清空数据…</Button>
      </div>
    </div>
  );
}

function SemanticStyleControls({
  data,
  qualityData,
  busy,
  onAction,
  onClear,
  onCloseQuality,
}: {
  data: SemanticStyleStatusData | undefined;
  qualityData: SemanticStyleQualityData | null;
  busy: boolean;
  onAction: (request: { action: SemanticStyleAction; directEnabled?: boolean; collectionEnabled?: boolean; injectionEnabled?: boolean }) => void;
  onClear: () => void;
  onCloseQuality: () => void;
}) {
  const governanceUnknown = typeof data?.collection_enabled !== "boolean" || typeof data?.injection_enabled !== "boolean";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">样例 {num(data?.example_count)}</span>
        <span className="text-xs text-muted-foreground">画像 {num(data?.profile_count)}</span>
        <span className="text-xs text-muted-foreground">管线 {data?.active_pipeline ?? "v3"}</span>
        {data?.v2_backup ? <span className="text-xs text-muted-foreground">备份 {data.v2_backup}</span> : null}
        {data?.experiment_governance?.circuit_disabled ? (
          <Badge variant="destructive">实验已熔断</Badge>
        ) : null}
      </div>
      <div className="grid gap-x-5 gap-y-1 sm:grid-cols-2">
        <ToggleRow
          id="gov-sem-tab-collection"
          label="继续学习"
          hint="关闭后不再收集新的语义样例"
          checked={data?.collection_enabled === true}
          disabled={busy || governanceUnknown}
          onChange={(collectionEnabled) => onAction({ action: "set_governance", collectionEnabled })}
        />
        <ToggleRow
          id="gov-sem-tab-injection"
          label="参与注入"
          hint="关闭后语义参考不进入回复提示词"
          checked={data?.injection_enabled === true}
          disabled={busy || governanceUnknown}
          onChange={(injectionEnabled) => onAction({ action: "set_governance", injectionEnabled })}
        />
        <ToggleRow
          id="gov-sem-tab-direct"
          label="直给倾向"
          hint="开启后回复更倾向直接给出结论"
          checked={data?.direct_enabled !== false}
          disabled={busy}
          onChange={(directEnabled) => onAction({ action: "direct_enabled", directEnabled })}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onAction({ action: "rebuild" })}>重建</Button>
        <Button size="sm" variant="destructive" icon={Trash2} disabled={busy} onClick={onClear}>清空数据…</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="sm" variant="outline" icon={Ellipsis} disabled={busy}>更多操作</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem
              id="semantic-rollback-v2"
              textValue="回滚 v2 读管线"
              disabled={busy}
              onSelect={() => onAction({ action: "rollback_v2" })}
            >
              <RefreshCw className="size-4" /> 回滚 v2 读管线
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-quality" textValue="质量评价" disabled={busy} onSelect={() => onAction({ action: "quality" })}>
              <Gauge className="size-4" /> 质量评价
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-enable-all" textValue="全部启用" disabled={busy} onSelect={() => onAction({ action: "enable" })}>
              <CircleCheck className="size-4" /> 全部启用
            </DropdownMenuItem>
            <DropdownMenuItem id="semantic-disable-all" textValue="全部停用" disabled={busy} className="text-destructive focus:text-destructive" onSelect={() => onAction({ action: "disable" })}>
              <Ban className="size-4" /> 全部停用
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {qualityData ? (
        <div className="space-y-2 rounded-pallas-md border p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-medium">质量评价结果</h4>
            <Button size="icon" variant="ghost" aria-label="关闭质量评价结果" onClick={onCloseQuality}>
              <X className="size-4" />
            </Button>
          </div>
          <div className="grid gap-1 sm:grid-cols-2">
            {semanticStyleQualityView(qualityData).map(([label, value]) => (
              <Kv key={label} label={label}>{value}</Kv>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SemanticStyleExamplesView({
  scope,
  data,
  loading,
  error,
  actions,
}: {
  scope: SampleScope;
  data: SemanticStyleExamplesData | undefined;
  loading: boolean;
  error: unknown;
  actions: ReactNode;
}) {
  const items = data?.items ?? [];
  const [source, setSource] = useState<"all" | "observed" | "self_reflection">("all");
  const [search, setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const sampleActions = useExpressionSampleActions(() => searchField.current);
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const query = search.trim().toLowerCase();
  const hasFilters = !!query || source !== "all";
  const filtered = items.filter((item) =>
    (source === "all" || item.learning_type === source)
    && (!query || [item.trigger_text, item.reply_text].some((value) => value.toLowerCase().includes(query))),
  ).sort((a, b) => (sort === "newest" ? b.created_at - a.created_at : a.created_at - b.created_at));
  return (
    <section className="ai-learning-workspace__sample-panel min-w-0 space-y-3" aria-label="实际语义样本">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold">实际语义样本</h3>
          <p className="text-xs text-muted-foreground">最近载入的接话样本（最多 20 组），不代表回复时已引用</p>
        </div>
        {actions}
      </div>
      {items.length ? (
        <div className="ai-learning-workspace__sample-tools">
          <Input ref={searchField} type="search" aria-label="搜索已载入样本" placeholder="搜索前句或接话"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <SegTabs ariaLabel="样本来源筛选" value={source} size="toolbar" tone="inset"
            options={[{ value: "all", label: "全部" }, { value: "observed", label: "真人接话" }, { value: "self_reflection", label: "牛牛复盘" }]}
            listClassName="ai-growth-tabs ai-learning-sample-sources"
            onValueChange={(value) => setSource(value as typeof source)} />
          <Select value={sort} onValueChange={(value: typeof sort) => setSort(value)}>
            <SelectTrigger className="w-auto min-w-0" aria-label="样本排序"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">最新优先</SelectItem>
              <SelectItem value="oldest">最早优先</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}
      {data && !error ? (
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
          <span role="status">
            {hasFilters ? `匹配 ${filtered.length} 组 · ` : ""}已载入 {items.length} / {data.total} 组
          </span>
          {hasFilters ? <Button type="button" variant="ghost" size="sm" className="h-8 px-2" icon={X}
            onClick={() => { setSearch(""); setSource("all"); searchField.current?.focus(); }}>清除筛选</Button> : null}
        </div>
      ) : null}
      <StateBlock loading={loading} error={error} empty={!filtered.length}
        emptyText={items.length ? "没有匹配的样本" : "暂无实际语义样本"}>
        <ExpressionSampleList
          label="本群样本" items={filtered} scope={scope} actions={sampleActions} query={query}
          className="-mx-3 border-y sm:-mx-4"
        />
      </StateBlock>
      {sampleActions.dialogs}
    </section>
  );
}

/** The graphics are decorative; visible text exposes every value without relying on color. */
function ReplyRhythmChart({ slices }: { slices: DistSlice[] }) {
  const strongest = slices[0];
  let offset = 0;
  return (
    <figure className="ai-reply-profile__figure" aria-label="回复节奏分布">
      <figcaption className="space-y-1">
        <h4 className="text-sm font-semibold">回复节奏</h4>
        <p className="text-xs text-muted-foreground">样本里单条、多条等回复形态的占比</p>
      </figcaption>
      {strongest ? (
        <div className="ai-reply-profile__rhythm">
          <div className="ai-reply-profile__ring">
            <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
              <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="ai-reply-profile__track" />
              {slices.map((slice, i) => {
                const start = offset;
                offset += slice.ratio * 100;
                return <circle key={slice.label} cx="50" cy="50" r="42" fill="none" strokeWidth="9" pathLength="100"
                  strokeDasharray={`${slice.ratio * 100} 100`} strokeDashoffset={-start}
                  transform="rotate(-90 50 50)" data-series={i % 4} className="ai-reply-profile__arc" />;
              })}
            </svg>
            <span className="absolute inset-0 grid place-items-center text-lg font-semibold tabular-nums" aria-hidden="true">{strongest.value}</span>
          </div>
          <ul className="grid min-w-0 gap-2 text-sm" aria-label="各节奏占比">
            {slices.map((slice, i) => (
              <li key={slice.label} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <span data-series={i % 4} className="ai-reply-profile__dot" aria-hidden="true" />
                <span className="break-words">{slice.label}</span>
                <strong className="tabular-nums">{slice.value}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="ai-reply-profile__empty">还没有足够的节奏数据</p>}
    </figure>
  );
}

function ReplyLengthChart({ median, long, preference }: { median: number; long: number; preference: string }) {
  const rows = [
    { id: "p50", label: "常见长度（P50）", value: median, series: 0 },
    { id: "p90", label: "较长片段（P90）", value: long, series: 1 },
  ].filter(({ value }) => Number.isFinite(value) && value > 0);
  const max = Math.max(1, ...rows.map(({ value }) => value));
  return (
    <figure className="ai-reply-profile__figure" aria-label="回复片段字数">
      <figcaption className="space-y-1">
        <h4 className="text-sm font-semibold">回复长度</h4>
        <p className="text-xs text-muted-foreground">每段回复的字数 · {preference}</p>
      </figcaption>
      {rows.length ? (
        <dl className="grid gap-3 py-1">
          {rows.map(({ id, label, value, series }) => (
            <div key={id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-semibold tabular-nums">{value.toLocaleString()} 字</dd>
              <div className="ai-reply-profile__bar col-span-2" aria-hidden="true">
                <span data-series={series} style={{ width: `${(value / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </dl>
      ) : <p className="ai-reply-profile__empty">还没有可展示的片段字数</p>}
    </figure>
  );
}

function GroupExpressionViewCard({
  data,
  length,
  onOpenSamples,
}: {
  data: GroupExpressionView;
  length: { median: number; long: number };
  onOpenSamples: () => void;
}) {
  const exampleSceneLabel = data.exampleScene ? sceneLabel(data.exampleScene) : "";
  return (
    <div className="space-y-3">
      <section aria-label="画像概览" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">本群回复倾向</h3>
            <p className="text-xs text-muted-foreground">统计窗口 {data.meta.windowHours} · 更新于 {data.meta.updatedAt}</p>
          </div>
          <Button type="button" size="sm" variant="outline" onClick={onOpenSamples}>浏览本群表达样本</Button>
        </div>
        <div className="ai-reply-profile__charts">
          <ReplyRhythmChart slices={data.rhythm} />
          <ReplyLengthChart {...length} preference={data.summary.length} />
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {data.lowSample ? "样本较少，暂不宜把这些倾向当作稳定结论" : "画像只提供措辞和节奏参考，不会覆盖 Bot 人设和本轮回复策略"}
        </p>
      </section>
      <details className="ai-profile-evidence">
        <summary>
          <span>查看整理依据</span>
          <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
        </summary>
        <div className="ai-profile-evidence__body">
          {data.evidenceHighlights.length ? (
            <dl className="ai-profile-evidence__highlights" aria-label="样本概况">
              {data.evidenceHighlights.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="ai-profile-evidence__groups">
            <section aria-label="采样范围">
              <h4>采样范围</h4>
              <EvidenceRows rows={data.evidenceSampling} />
            </section>
            <section aria-label="回复形态">
              <h4>回复形态</h4>
              <EvidenceRows rows={data.replyShape} />
            </section>
            <section aria-label="质量与过滤">
              <h4>质量与过滤</h4>
              <EvidenceRows rows={data.qualityGroup} />
            </section>
            <section aria-label="语义样例">
              <h4>语义样例</h4>
              <EvidenceRows rows={exampleSceneLabel ? [["场景", exampleSceneLabel], ...data.exampleGroup] : data.exampleGroup} />
            </section>
          </div>
          {data.intensity.length || data.forms.length ? (
            <div className="ai-profile-evidence__distributions">
              {data.intensity.length ? <EvidenceDistribution title="语气强度" slices={data.intensity} /> : null}
              {data.forms.length ? <EvidenceDistribution title="表达形式" slices={data.forms} /> : null}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}

function PromptSection({ title, body }: { title: string; body?: string }) {
  const text = (body || "").trim();
  if (!text) return null;
  return (
    <div className="group flex h-full min-w-0 flex-col gap-2 rounded-pallas-md border px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-sm font-medium">{title}</div>
        <CopyIconButton
          label={`复制${title}`}
          className="opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-[560px]:opacity-100"
          onClick={async () => copyTextToClipboard(text)}
        />
      </div>
      <pre className="min-h-0 max-h-52 flex-1 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-muted-foreground">
        {text}
      </pre>
    </div>
  );
}

function ExportCard({
  data,
  botReady,
  plainText,
  setPlainText,
  onReload,
  loading,
}: {
  data: Record<string, unknown> | undefined;
  botReady: boolean;
  plainText: string;
  setPlainText: (v: string) => void;
  onReload: () => void;
  loading: boolean;
}) {
  const bundle = asRecord(data);
  const prompt = asRecord(bundle?.prompt_bundle);
  const sections = asRecord(prompt?.sections);
  const meta = asRecord(prompt?.metadata);
  return (
    <div className="space-y-3">
      <Input
        value={plainText}
        onChange={(e) => setPlainText(e.target.value)}
        placeholder="可选：用于编译的原文或触发文本"
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={!botReady || loading} onClick={onReload}>
          重新导出
        </Button>
      </div>
      {!botReady ? (
        <AiScopeHint>请先选择 Bot QQ</AiScopeHint>
      ) : !bundle ? (
        <p className="text-sm text-muted-foreground">暂无导出数据</p>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
            {[
              `schema v${String(bundle.schema_version ?? "—")}`,
              `用途 ${personaValueZh(bundle.purpose || "chat")}`,
              `Bot ${String(bundle.bot_id ?? "—")}`,
              ...(bundle.group_id != null ? [`群 ${String(bundle.group_id)}`] : []),
              `导出 ${fmtTime(bundle.exported_at)}`,
            ].join(" · ")}
          </p>
          <PromptSection title="完整 system" body={String(prompt?.system || "")} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-stretch">
            <PromptSection title="基座" body={String(sections?.base || "")} />
            <PromptSection title="自我认同" body={String(sections?.self_identity || "")} />
            <PromptSection title="预设层" body={String(sections?.preset_layers || "")} />
            <PromptSection title="Bot 行为" body={String(sections?.bot_behavior || "")} />
            <PromptSection title="群风格" body={String(sections?.group_style || "")} />
            <PromptSection title="群表达" body={String(sections?.group_expression || "")} />
          </div>
          {meta ? (
            <div className="space-y-1 rounded-pallas-md border p-3 text-sm">
              <div className="font-medium">元数据</div>
              <div className="grid gap-1 sm:grid-cols-2">
                <Kv label="版本">{String(meta.version ?? "—")}</Kv>
                <Kv label="Bot">{String(meta.bot_id ?? "—")}</Kv>
                <Kv label="群">{meta.group_id == null ? "—" : String(meta.group_id)}</Kv>
              </div>
            </div>
          ) : null}
          <details className="rounded-pallas-md border px-3 py-2 text-sm">
            <summary className="cursor-pointer select-none text-muted-foreground">查看原始 JSON</summary>
            <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-xs">
              {JSON.stringify(bundle, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}

/** 学习工作区：表达样本、群画像与学习设置。 */
export default function GovernanceStyleTab({ view, setView }: { view: LearningView; setView: (view: LearningView) => void }) {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const [plainText, setPlainText] = useState("");
  const [semanticQuality, setSemanticQuality] = useState<ScopedSemanticStyleQuality | null>(null);
  const [clearTarget, setClearTarget] = useState<{ kind: ClearKind; scopeKey: string } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const debouncedPlainText = useDebouncedValue(plainText);

  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;
  const botReady = scope != null;
  const groupReady = scope != null && scope.groupId != null;
  const scopeLabel = groupReady ? `Bot ${bot} · 群 ${group}` : `Bot ${bot}`;
  const scopeKey = semanticStyleScopeKey(bot, group);
  const activeClear = groupReady && clearTarget?.scopeKey === scopeKey ? clearTarget.kind : null;
  const maintenance = view === "maintenance";

  useEffect(() => {
    setClearTarget(null);
  }, [scopeKey]);

  const styleQ = useQuery({
    queryKey: ["llm-persona-group-style", bot, group, "group_chat"],
    enabled: groupReady && view === "profile",
    queryFn: () => fetchLlmPersonaGroupStyle({ botId: bot, groupId: group as number }),
  });
  const semanticExamplesQ = useQuery({
    queryKey: ["llm-persona-semantic-style-examples", bot, group, "group_chat"],
    enabled: groupReady && view === "results",
    queryFn: () => fetchLlmPersonaSemanticStyleExamples({ botId: bot, groupId: group as number, scene: "group_chat", limit: 20 }),
  });
  const semanticQ = useQuery({
    queryKey: ["llm-repeater-semantic-style", bot, group],
    enabled: groupReady && (view === "results" || view === "settings"),
    queryFn: () => fetchLlmRepeaterSemanticStyle({ botId: bot, groupId: group as number, scene: "group_chat" }),
  });
  const groupGovernanceQ = useQuery({
    queryKey: ["llm-group-style-governance", bot, group],
    enabled: groupReady && (view === "profile" || view === "settings"),
    queryFn: () => fetchGroupStyleGovernance({ botId: bot, groupId: group as number }),
  });
  const exportQ = useQuery({
    queryKey: ["llm-persona-export", bot, group, debouncedPlainText],
    enabled: botReady && maintenance && exportOpen,
    queryFn: () =>
      fetchLlmPersonaExport({
        botId: bot,
        groupId: group,
        plainText: debouncedPlainText.trim() || undefined,
      }),
  });

  const semanticMut = useMutation<
    SemanticStyleStatusData | SemanticStyleQualityData,
    Error,
    {
      action: SemanticStyleAction;
      continueLearning?: boolean;
      directEnabled?: boolean;
      collectionEnabled?: boolean;
      injectionEnabled?: boolean;
      scope?: { botId: number; groupId: number };
      quickField?: "collection" | "injection";
    }
  >({
    mutationFn: ({ action, continueLearning, directEnabled, collectionEnabled, injectionEnabled, scope: targetScope }) => {
      if (!targetScope && !groupReady) throw new Error("需要 Bot 与群号");
      const base = {
        botId: targetScope?.botId ?? bot,
        groupId: targetScope?.groupId ?? (group as number),
        scene: "group_chat",
      };
      if (action === "quality") {
        return postLlmRepeaterSemanticStyleManage({ ...base, action });
      }
      if (action === "set_governance") {
        const current = qc.getQueryData<SemanticStyleStatusData>(["llm-repeater-semantic-style", base.botId, base.groupId]);
        const nextCollection = collectionEnabled ?? current?.collection_enabled;
        const nextInjection = injectionEnabled ?? current?.injection_enabled;
        if (typeof nextCollection !== "boolean" || typeof nextInjection !== "boolean") {
          throw new Error("暂时无法确认本群的学习状态，请刷新后重试");
        }
        return postLlmRepeaterSemanticStyleManage({
          action, ...base, collectionEnabled: nextCollection, injectionEnabled: nextInjection,
        });
      }
      return postLlmRepeaterSemanticStyleManage({
        action,
        ...base,
        ...(action === "direct_enabled" ? { directEnabled } : {}),
        ...(action === "clear" ? { continueLearning } : {}),
      });
    },
    onSuccess: async (data, variables) => {
      if (variables.action === "quality" && isSemanticStyleQuality(data)) {
        setSemanticQuality({ scopeKey: semanticStyleScopeKey(bot, group), data });
      }
      pushConsoleToast(SEMANTIC_ACTION_TOASTS[variables.action] ?? "群表达已更新", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-repeater-semantic-style"] }),
        ...(variables.action === "clear" || variables.action === "rebuild" ? [
          qc.invalidateQueries({ queryKey: ["llm-persona-semantic-style-examples"] }),
          qc.invalidateQueries({ queryKey: ["llm-persona-group-style"] }),
        ] : []),
      ]);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });
  const groupGovernanceMut = useMutation({
    mutationFn: ({ action, value }: { action: GroupStyleAction; value?: boolean }) => {
      if (!groupReady) throw new Error("需要 Bot 与群号");
      return postGroupStyleGovernanceManage({
        action,
        botId: bot,
        groupId: group as number,
        ...(action === "collection" || action === "injection" ? { enabled: value } : {}),
        ...(action === "clear" ? { continueLearning: value } : {}),
      });
    },
    onSuccess: async (_data, variables) => {
      pushConsoleToast(GROUP_ACTION_TOASTS[variables.action] ?? "群风格已更新", "ok");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["llm-group-style-governance"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-group-style"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-observe"] }),
        qc.invalidateQueries({ queryKey: ["llm-persona-export"] }),
      ]);
    },
    onError: (error) => pushConsoleToast(axiosErrorDetail(error), "err"),
  });
  /** 确认框内二选一：清空后继续学习，或清空并暂停学习。 */
  const runClear = (continueLearning: boolean) => {
    if (activeClear == null) return;
    if (activeClear === "群风格") groupGovernanceMut.mutate({ action: "clear", value: continueLearning });
    else semanticMut.mutate({ action: "clear", continueLearning });
    setClearTarget(null);
  };

  const profile = styleQ.data;
  const completeProfile = profile?.aggregate && profile.reply_shape && profile.examples_summary ? profile : null;

  const collectionEnabled = semanticQ.data?.collection_enabled;
  const injectionEnabled = semanticQ.data?.injection_enabled;
  const quickToggleDisabled = semanticMut.isPending || semanticQ.isError
    || typeof collectionEnabled !== "boolean" || typeof injectionEnabled !== "boolean";
  const quickPending = semanticMut.isPending && semanticMut.variables?.scope?.botId === bot
    && semanticMut.variables.scope.groupId === group ? semanticMut.variables.quickField : undefined;
  const runQuickToggle = (quickField: "collection" | "injection") => {
    if (quickToggleDisabled || group == null) return;
    semanticMut.mutate({
      action: "set_governance",
      scope: { botId: bot, groupId: group },
      quickField,
      ...(quickField === "collection" ? { collectionEnabled: !collectionEnabled } : { injectionEnabled: !injectionEnabled }),
    });
  };

  const sampleActions = (
    <div className="ai-learning-workspace__status" role="group" aria-label="本群语义学习开关">
      <LearningQuickToggle label="学习新样本" enabled={collectionEnabled} disabled={quickToggleDisabled}
        pending={quickPending === "collection"} onToggle={() => runQuickToggle("collection")} />
      <LearningQuickToggle label="回复时参考" enabled={injectionEnabled} disabled={quickToggleDisabled}
        pending={quickPending === "injection"} onToggle={() => runQuickToggle("injection")} />
    </div>
  );

  return (
    <div className="ai-learning-workspace page-viewport-chain">
      <Tabs value={view} onValueChange={(value) => setView(value as LearningView)} className="min-w-0 page-viewport">
        <TabsList aria-label="表达学习分区"
          className="ui-tabs-list--grouped flex h-auto w-full flex-wrap items-start justify-start gap-2.5 rounded-none bg-transparent p-0">
          {LEARNING_GROUPS.map(({ label, items }) => (
            <div key={label} role="group" aria-label={label}
              className="seg-tabs--routes flex min-w-0 max-w-full flex-wrap items-center">
              {items.map(({ value, label, icon: Icon }) => (
                <TabsTrigger key={value} value={value}
                  className="min-h-9 gap-1.5 px-2 text-sm font-medium hover:bg-[color-mix(in_srgb,var(--accent)_9%,transparent)] sm:px-3">
                  <Icon size={14} className="hidden shrink-0 sm:block" aria-hidden />
                  {label}
                </TabsTrigger>
              ))}
            </div>
          ))}
        </TabsList>
        <div className="page-viewport__body">
        <TabsContent value="results" className="mt-3">
          <Card className="shadow-none">
            <CardContent className="p-3 sm:p-4">
              {!groupReady ? <AiScopeHint>请在页头选择 Bot 和群号，以查看本群学到的表达</AiScopeHint> : (
                <SemanticStyleExamplesView
                  key={scopeKey}
                  scope={{ botId: bot, groupId: group as number, scene: "group_chat" }}
                  data={semanticExamplesQ.data}
                  loading={semanticExamplesQ.isLoading}
                  error={semanticExamplesQ.error}
                  actions={sampleActions}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="profile" className="mt-3">
          <Card className="shadow-none">
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="text-base">回复习惯画像</CardTitle>
                  <CardDescription>查看接话画像及是否用于回复</CardDescription>
                </div>
                {groupReady ? <Button type="button" size="sm" variant="outline" onClick={() => setView("settings")}>调整学习设置</Button> : null}
              </div>
            </CardHeader>
            <CardContent>
              {!groupReady ? <AiScopeHint>请选择 Bot 和群号，再查看本群的回复画像</AiScopeHint> : (
                <div className="space-y-3">
                  <div aria-label="画像使用状态" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <Kv label="采集样本">{groupGovernanceQ.data?.collection_enabled === true ? "开启" : groupGovernanceQ.data?.collection_enabled === false ? "关闭" : "未确认"}</Kv>
                    <Kv label="回复时使用画像">{groupGovernanceQ.data?.injection_enabled === true ? "开启" : groupGovernanceQ.data?.injection_enabled === false ? "关闭" : "未确认"}</Kv>
                  </div>
                  <StateBlock loading={styleQ.isLoading} error={styleQ.error} empty={!completeProfile} emptyText="暂无完整画像，可先查看「表达样本」">
                    {completeProfile ? <GroupExpressionViewCard data={groupExpressionView(completeProfile)}
                      length={{ median: completeProfile.reply_shape.segment_char_length_p50, long: completeProfile.reply_shape.segment_char_length_p90 }}
                      onOpenSamples={() => setView("results")} /> : null}
                  </StateBlock>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="settings" className="space-y-4 pt-2">
          {!groupReady ? <AiScopeHint>请先选择群号，再调整本群的学习设置</AiScopeHint> : (
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="群风格画像">
                <div><h3 className="text-sm font-medium">群风格画像</h3><p className="text-xs text-muted-foreground">设置本群回复习惯的采集与使用</p></div>
                <StateBlock loading={groupGovernanceQ.isLoading} error={groupGovernanceQ.error}>
                  <GroupStyleControls
                    data={groupGovernanceQ.data}
                    busy={groupGovernanceMut.isPending}
                    onAction={(action, value) => {
                      if (action !== "clear") groupGovernanceMut.mutate({ action, value });
                    }}
                    onClear={() => setClearTarget({ kind: "群风格", scopeKey })}
                  />
                </StateBlock>
              </section>
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="语义风格">
                <div><h3 className="text-sm font-medium">语义风格</h3><p className="text-xs text-muted-foreground">设置接话样本的学习与使用</p></div>
                <StateBlock loading={semanticQ.isLoading} error={semanticQ.error}>
                  <SemanticStyleControls
                    data={semanticQ.data}
                    qualityData={scopedSemanticStyleQuality(semanticQuality, bot, group)}
                    busy={semanticMut.isPending}
                    onAction={semanticMut.mutate}
                    onClear={() => setClearTarget({ kind: "语义风格", scopeKey })}
                    onCloseQuality={() => setSemanticQuality(null)}
                  />
                </StateBlock>
              </section>
            </div>
          )}
        </TabsContent>
        <TabsContent value="jargon" className="mt-3">
          <JargonReviewPanel />
        </TabsContent>
        <TabsContent value="crossgroup" className="mt-3">
          <GroupExpressionLearningCard />
        </TabsContent>
        <TabsContent value="sharing" className="mt-3">
          <SharingGroupsPanel />
        </TabsContent>
        <TabsContent value="maintenance" className="mt-3 space-y-3">
          {!botReady ? <AiScopeHint>选择 Bot 后可导出人设</AiScopeHint> : (
            <section className="space-y-3" aria-label="当前 Bot 维护">
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1.5">
                      <CardTitle className="text-base">人设导出</CardTitle>
                      <CardDescription>预览发给模型的人设文本，含所选群的覆盖</CardDescription>
                    </div>
                    <CollapseToggle open={exportOpen} onToggle={() => setExportOpen((v) => !v)} label="人设导出" />
                  </div>
                </CardHeader>
                {exportOpen ? (
                  <CardContent>
                    <StateBlock loading={exportQ.isLoading} error={exportQ.error}>
                      <ExportCard
                        data={asRecord(exportQ.data) ?? undefined}
                        botReady={botReady}
                        plainText={plainText}
                        setPlainText={setPlainText}
                        loading={exportQ.isFetching}
                        onReload={() => void exportQ.refetch()}
                      />
                    </StateBlock>
                  </CardContent>
                ) : null}
              </Card>
            </section>
          )}
        </TabsContent>
        </div>
      </Tabs>

      <AlertDialog
        open={activeClear != null}
        onOpenChange={(next) => {
          if (!next) setClearTarget(null);
        }}
      >
        <AlertDialogContent className="bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle>清空{activeClear ?? ""}</AlertDialogTitle>
            <AlertDialogDescription>
              将删除 {scopeLabel} 范围内已整理的数据，此操作不能恢复；请选择清空后的学习模式
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <Button type="button" variant="outline" className="text-destructive" icon={Trash2} iconMotion="scale" onClick={() => runClear(true)}>
              清空并继续学习
            </Button>
            <Button type="button" variant="destructive" icon={Trash2} iconMotion="scale" onClick={() => runClear(false)}>
              清空并暂停学习
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
