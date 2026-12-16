import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, CircleCheck, Ellipsis, Gauge, RefreshCw, Trash2, X } from "lucide-react";
import {
  fetchGroupStyleGovernance,
  fetchLlmRepeaterSemanticStyle,
  fetchLlmStickerLabelOverview,
  postGroupStyleGovernanceManage,
  postLlmRepeaterSemanticStyleManage,
  postLlmStickerLabelManage,
} from "@/api/console";
import {
  fetchLlmPersonaExport,
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
} from "@/api/fullConsole";
import { axiosErrorDetail } from "@/api/http";
import type {
  GroupStyleGovernanceData,
  LlmStickerLabelManageRequest,
  LlmStickerLabelOverviewData,
  SemanticStyleExamplesData,
  SemanticStyleQualityData,
  SemanticStyleStatusData,
} from "@/api/pallasTypes";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import "./AiLearningWorkspace.css";
import ChromeTools from "@/components/ChromeTools";
import AiScopeHint from "@/components/ai/AiScopeHint";
import CollapseToggle from "@/components/CollapseToggle";
import CopyIconButton from "@/components/CopyIconButton";
import StateBlock from "@/components/StateBlock";
import SegTabs from "@/components/SegTabs";
import { TabsContent } from "@/components/ui/tabs";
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
import SceneDialogueExamplesCard, { sceneOptions } from "../SceneDialogueExamplesCard";
import GroupExpressionLearningCard from "./GroupExpressionLearningCard";
import { ExpressionSampleActions, ExpressionSampleFacts, ExpressionSampleKind, useExpressionSampleActions, type SampleScope } from "./ExpressionSampleActions";
import JargonReviewPanel from "./JargonReviewPanel";
import SharingGroupsPanel from "./SharingGroupsPanel";

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** 千分位整数，用于统计数字。 */
function fmtInt(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString() : "—";
}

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

/** 迷你分布条：标签 + 占比条 + 数值。 */
function DistList({ slices }: { slices: DistSlice[] }) {
  return (
    <div className="space-y-1.5">
      {slices.map((slice) => (
        <div key={slice.label} className="flex items-center gap-2 text-sm">
          <span className="w-14 shrink-0 truncate text-muted-foreground" title={slice.label}>
            {slice.label}
          </span>
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-pallas-muted">
            <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.round(slice.ratio * 100)}%` }} />
          </div>
          <span className="shrink-0 tabular-nums">{slice.value}</span>
        </div>
      ))}
    </div>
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
const LEARNING_VIEWS = [
  { value: "results", label: "表达样本" },
  { value: "jargon", label: "群黑话" },
  { value: "profile", label: "回复画像" },
  { value: "settings", label: "学习设置" },
  { value: "crossgroup", label: "跨群浏览" },
  { value: "sharing", label: "互通组" },
  { value: "maintenance", label: "其他维护" },
] as const;
type LearningView = (typeof LEARNING_VIEWS)[number]["value"];

function LearningState({ label, enabled }: { label: string; enabled: boolean | undefined }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="ai-growth-status-dot" data-tone={enabled ? "positive" : undefined} aria-hidden />
      {label} · {enabled === true ? "开启" : enabled === false ? "关闭" : "未确认"}
    </span>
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
          checked={data?.collection_enabled !== false}
          disabled={busy}
          onChange={(collectionEnabled) => onAction({ action: "set_governance", collectionEnabled })}
        />
        <ToggleRow
          id="gov-sem-tab-injection"
          label="参与注入"
          hint="关闭后语义参考不进入回复提示词"
          checked={data?.injection_enabled !== false}
          disabled={busy}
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

function HighlightSampleMatch({ text, query }: { text: string; query: string }) {
  if (!query) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.split(new RegExp(`(${escaped})`, "gi")).map((part, index) =>
    index % 2 === 0 ? part : <mark key={index} className="rounded-sm bg-primary/15 text-inherit">{part}</mark>,
  );
}

function SemanticStyleExamplesView({
  scope,
  data,
  loading,
  error,
}: {
  scope: SampleScope;
  data: SemanticStyleExamplesData | undefined;
  loading: boolean;
  error: unknown;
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
      <div className="space-y-1">
        <h3 className="font-semibold">实际语义样本</h3>
        <p className="text-xs text-muted-foreground">查看本群最近载入的接话样本，最多 20 组。样本存在并不代表回复时引用过它。</p>
      </div>
      {items.length ? (
        <div className="ai-learning-workspace__sample-tools">
          <Input ref={searchField} type="search" aria-label="搜索已载入样本" placeholder="搜索前句或接话"
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <SegTabs ariaLabel="样本来源筛选" value={source} size="toolbar"
            options={[{ value: "all", label: "全部" }, { value: "observed", label: "真人接话" }, { value: "self_reflection", label: "牛牛复盘" }]}
            listClassName="ai-growth-neutral-tabs"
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
        emptyText={items.length ? "没有匹配的已载入样本。" : "暂无已整理的实际语义样本。"}>
        <div className="divide-y divide-border overflow-hidden border-y border-pallas-border -mx-3 sm:-mx-4">
          <div aria-hidden className="ai-learning-workspace__sample-heading ai-learning-workspace__sample-pair bg-pallas-muted/30 px-3 py-2 text-xs font-medium sm:px-4 text-muted-foreground">
            <span>前句</span><span>接话</span>
          </div>
          <div className="divide-y divide-border" role="list" aria-label="本群样本">
            {filtered.map((item) => {
              const strategy = item.behavior_strategy;
              return (
                <article role="listitem" key={item.example_id} className="min-w-0 px-3 py-3 sm:px-4">
                  <div className="ai-growth-meta">
                    <ExpressionSampleKind item={item} />
                    <span className="ml-auto tabular-nums">{fmtTime(item.created_at)}</span>
                    <ExpressionSampleActions item={item} scope={scope} actions={sampleActions} />
                  </div>
                  <div className="ai-learning-workspace__sample-pair mt-2 grid gap-2 text-sm">
                    <div className="min-w-0">
                      <span className="ai-learning-workspace__sample-label block text-xs text-muted-foreground">前句</span>
                      <span className="ai-growth-primary-text break-words"><HighlightSampleMatch text={item.trigger_text} query={query} /></span>
                    </div>
                    <div className="min-w-0">
                      <span className="ai-learning-workspace__sample-label block text-xs text-muted-foreground">接话</span>
                      <span className="ai-growth-primary-text break-words font-semibold"><HighlightSampleMatch text={item.reply_text} query={query} /></span>
                    </div>
                  </div>
                  <ExpressionSampleFacts item={item} />
                  {strategy ? (
                    <div className="mt-2 break-words border-t pt-2 text-xs leading-5 text-muted-foreground">
                      <span className="mr-2 font-medium text-pallas-foreground/80">策略</span>
                      {strategy.scene ? <span>{strategy.scene}</span> : null}
                      {strategy.action ? <span>：{strategy.action}</span> : null}
                      {strategy.outcome ? <span>，结果：{strategy.outcome}</span> : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>
      </StateBlock>
      {sampleActions.dialogs}
    </section>
  );
}

function GroupExpressionViewCard({
  data,
}: {
  data: GroupExpressionView;
}) {
  const sceneLabel = data.exampleScene
    ? sceneOptions.find((option) => option.value === data.exampleScene)?.label ?? data.exampleScene
    : "";
  return (
    <div className="space-y-3">
      <div className="rounded-pallas-md border bg-pallas-muted/20 p-3 text-sm leading-6">
        <p>
          当前群的回复倾向<strong>{data.summary.length}</strong>，{data.summary.rhythm}；{data.summary.sample}。
          这些内容会作为措辞参考，不会覆盖 Bot 人设和本轮回复策略。
        </p>
        {data.lowSample ? <p className="mt-1 text-xs text-muted-foreground">样本较少，画像仅供参考。</p> : null}
      </div>
      <details className="rounded-pallas-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer select-none font-medium">查看整理依据</summary>
        <p className="mt-2 text-xs text-muted-foreground">
          统计窗口：近 {data.meta.windowHours} · 更新于 {data.meta.updatedAt}
        </p>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <section className="space-y-2 rounded-pallas-md bg-pallas-muted/20 p-3" aria-label="样本与活跃">
            <h4 className="text-sm font-medium">样本与活跃</h4>
            <div className="grid gap-1">
              {data.sampleGroup.map(([label, value]) => <Kv key={label} label={label}>{value}</Kv>)}
            </div>
          </section>
          <section className="space-y-2 rounded-pallas-md bg-pallas-muted/20 p-3" aria-label="回复形态">
            <h4 className="text-sm font-medium">回复形态</h4>
            <div className="grid gap-1">
              {data.replyShape.map(([label, value]) => <Kv key={label} label={label}>{value}</Kv>)}
            </div>
            {data.rhythm.length ? (
              <div className="space-y-1.5 border-t pt-2" aria-label="节奏分布">
                <div className="text-xs text-muted-foreground">节奏</div>
                <DistList slices={data.rhythm} />
              </div>
            ) : null}
          </section>
          <section className="space-y-2 rounded-pallas-md bg-pallas-muted/20 p-3" aria-label="质量与过滤">
            <h4 className="text-sm font-medium">质量与过滤</h4>
            <div className="grid gap-1">
              {data.qualityGroup.map(([label, value]) => <Kv key={label} label={label}>{value}</Kv>)}
            </div>
          </section>
          <section className="space-y-2 rounded-pallas-md bg-pallas-muted/20 p-3" aria-label="语义样例摘要">
            <h4 className="text-sm font-medium">语义样例摘要</h4>
            {sceneLabel ? <Kv label="场景">{sceneLabel}</Kv> : null}
            <div className="grid gap-1">
              {data.exampleGroup.map(([label, value]) => <Kv key={label} label={label}>{value}</Kv>)}
            </div>
            {data.intensity.length ? (
              <div className="space-y-1.5 border-t pt-2" aria-label="语气强度分布">
                <div className="text-xs text-muted-foreground">语气强度</div>
                <DistList slices={data.intensity} />
              </div>
            ) : null}
            {data.forms.length ? (
              <div className="space-y-1.5 border-t pt-2" aria-label="形式分布">
                <div className="text-xs text-muted-foreground">形式</div>
                <DistList slices={data.forms} />
              </div>
            ) : null}
          </section>
        </div>
      </details>
    </div>
  );
}

function StickerLabelCard({
  data,
  busy,
  onManage,
}: {
  data: LlmStickerLabelOverviewData;
  busy: boolean;
  onManage: (action: LlmStickerLabelManageRequest) => void;
}) {
  const labels = data.labels;
  const jobs = data.jobs;
  const total = num(labels.total);
  const sticker = num(labels.sticker);
  const notSticker = num(labels.not_sticker);
  const denom = sticker + notSticker;
  const stickerPct = denom > 0 ? Math.round((sticker / denom) * 100) : 0;
  const vlmAvoid = num(data.vlm_refine_avoided);
  const vlmActual = num(data.vlm_refine_actual);
  const vlmDenom = vlmAvoid + vlmActual;
  const vlmAvoidPct = vlmDenom > 0 ? Math.round((vlmAvoid / vlmDenom) * 100) : 0;
  const hasIssue =
    num(labels.low_confidence) > 0 || num(jobs.pending) > 0 || num(jobs.failed) > 0 || data.label_circuit_open;

  return (
    <div className="space-y-3">
      <div className="space-y-2 rounded-pallas-md border p-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-xl font-semibold leading-none tabular-nums">{fmtInt(total)}</span>
          <span className="text-sm text-muted-foreground">已标注</span>
          <span className="ml-auto text-sm text-muted-foreground tabular-nums">表情占 {stickerPct}%</span>
        </div>
        <div className="flex h-1.5 overflow-hidden rounded-full bg-pallas-muted" aria-hidden="true">
          <div className="bg-primary" style={{ width: `${stickerPct}%` }} />
          <div className="bg-muted-foreground/40" style={{ width: `${Math.max(100 - stickerPct, 0)}%` }} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">表情 {fmtInt(sticker)}</span>
          <span className="text-xs text-muted-foreground">非表情 {fmtInt(notSticker)}</span>
          {num(labels.low_confidence) > 0 ? <Badge variant="warn">低置信 {fmtInt(labels.low_confidence)}</Badge> : null}
          {num(jobs.pending) > 0 ? <Badge variant="pending">待处理 {fmtInt(jobs.pending)}</Badge> : null}
          {num(jobs.failed) > 0 ? <Badge variant="destructive">失败 {fmtInt(jobs.failed)}</Badge> : null}
          {data.label_circuit_open ? <Badge variant="warn">标签熔断中</Badge> : null}
          {data.lazy_labels_paused ? <span className="text-xs text-muted-foreground">懒标注已暂停</span> : null}
          {!hasIssue ? <span className="text-xs text-muted-foreground">无低置信、待处理与失败任务</span> : null}
        </div>
      </div>
      <details className="rounded-pallas-md border px-3 py-2 text-sm">
        <summary className="cursor-pointer select-none text-muted-foreground">详细统计</summary>
        <div className="mt-2 grid gap-x-5 gap-y-3 sm:grid-cols-3">
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">标注质量</div>
            <Kv label="低置信" title="置信度较低、可能需要复核的标签">{fmtInt(labels.low_confidence)}</Kv>
            <Kv label="标签版本" title="每次全量重排后递增">v{fmtInt(labels.current_version)}</Kv>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">任务</div>
            <Kv label="待处理">{fmtInt(jobs.pending)}</Kv>
            <Kv label="失败">{fmtInt(jobs.failed)}</Kv>
          </div>
          <div className="space-y-1">
            <div className="text-xs font-medium text-muted-foreground">视觉精修</div>
            <Kv label="避免 / 实际" title="避免 = 本地直接判定，未调用视觉模型；实际 = 真实调用次数">
              {`${fmtInt(vlmAvoid)} / ${fmtInt(vlmActual)}`}
            </Kv>
            {vlmDenom > 0 ? (
              <>
                <div className="flex h-1.5 overflow-hidden rounded-full bg-pallas-muted" aria-hidden="true">
                  <div className="bg-primary" style={{ width: `${vlmAvoidPct}%` }} />
                  <div className="bg-muted-foreground/40" style={{ width: `${100 - vlmAvoidPct}%` }} />
                </div>
                <p className="text-xs text-muted-foreground">避免率 {vlmAvoidPct}%</p>
              </>
            ) : null}
            <Kv label="发送命中" title="带表情标签发送的命中次数">{fmtInt(data.send_hits)}</Kv>
          </div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={RefreshCw} iconMotion="spin" disabled={busy} onClick={() => onManage({ action: "requeue" })}>
          重排陈旧标签
        </Button>
        <Button size="sm" variant={data.lazy_labels_paused ? "default" : "outline"} icon={Ban} disabled={busy} onClick={() => onManage({ action: "pause", paused: !data.lazy_labels_paused })}>
          {data.lazy_labels_paused ? "恢复懒标注" : "暂停懒标注"}
        </Button>
      </div>
      {jobs.recent_errors?.length ? (
        <details className="rounded-pallas-md border border-destructive/30 px-3 py-2 text-sm">
          <summary className="cursor-pointer select-none text-destructive">最近失败：{jobs.recent_errors.length} 条</summary>
          <div className="mt-2 space-y-1.5">
            {jobs.recent_errors.slice(0, 3).map((error) => (
              <div key={error.job_id} className="rounded-pallas-md bg-pallas-muted/30 px-2.5 py-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 truncate">{error.job_id}</span>
                  <span className="shrink-0 tabular-nums">{fmtTime(error.created_at)}</span>
                </div>
                <p className="mt-0.5 break-words text-destructive">{error.error}</p>
                <p className="text-xs text-muted-foreground">状态：{error.state}</p>
              </div>
            ))}
          </div>
        </details>
      ) : null}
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
        <AiScopeHint>请先选择 Bot QQ。</AiScopeHint>
      ) : !bundle ? (
        <p className="text-sm text-muted-foreground">暂无导出数据。</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="secondary">schema v{String(bundle.schema_version ?? "—")}</Badge>
            <Badge variant="outline">用途 {personaValueZh(bundle.purpose || "chat")}</Badge>
            <Badge variant="outline">Bot {String(bundle.bot_id ?? "—")}</Badge>
            {bundle.group_id != null ? <Badge variant="outline">群 {String(bundle.group_id)}</Badge> : null}
            <Badge variant="outline">导出 {fmtTime(bundle.exported_at)}</Badge>
          </div>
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

/** 群风格与语义 tab：群级风格治理 + 全局表情标签 / 场景正反例 / 人设导出。 */
export default function GovernanceStyleTab() {
  const qc = useQueryClient();
  const { scope } = useAiGovernanceScope();
  const [plainText, setPlainText] = useState("");
  const [semanticQuality, setSemanticQuality] = useState<ScopedSemanticStyleQuality | null>(null);
  const [view, setView] = useState<LearningView>("results");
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
    enabled: botReady && groupReady,
    queryFn: () => fetchLlmRepeaterSemanticStyle({ botId: bot, groupId: group as number, scene: "group_chat" }),
  });
  const groupGovernanceQ = useQuery({
    queryKey: ["llm-group-style-governance", bot, group],
    enabled: groupReady && view === "settings",
    queryFn: () => fetchGroupStyleGovernance({ botId: bot, groupId: group as number }),
  });
  const stickerLabelQ = useQuery({
    queryKey: ["llm-sticker-label-overview"],
    enabled: botReady && maintenance,
    queryFn: () => fetchLlmStickerLabelOverview(),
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
    { action: SemanticStyleAction; continueLearning?: boolean; directEnabled?: boolean; collectionEnabled?: boolean; injectionEnabled?: boolean }
  >({
    mutationFn: ({ action, continueLearning, directEnabled, collectionEnabled, injectionEnabled }) => {
      if (!groupReady) throw new Error("需要 Bot 与群号");
      const base = {
        botId: bot,
        groupId: group as number,
        scene: "group_chat",
      };
      if (action === "quality") {
        return postLlmRepeaterSemanticStyleManage({ ...base, action });
      }
      const body = {
        action,
        ...base,
        ...(action === "direct_enabled" ? { directEnabled } : {}),
        ...(action === "set_governance" ? {
          collectionEnabled: collectionEnabled ?? semanticQ.data?.collection_enabled ?? true,
          injectionEnabled: injectionEnabled ?? semanticQ.data?.injection_enabled ?? true,
        } : {}),
        ...(action === "clear" ? { continueLearning } : {}),
      };
      return postLlmRepeaterSemanticStyleManage(body);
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
  const stickerLabelMut = useMutation({
    mutationFn: postLlmStickerLabelManage,
    onSuccess: async () => {
      pushConsoleToast("表情标签维护已提交", "ok");
      await qc.invalidateQueries({ queryKey: ["llm-sticker-label-overview"] });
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

  const scopeToolbar = view !== "crossgroup" && view !== "sharing" ? (
    <section aria-label="学习范围">
      <ChromeTools wrapOnNarrow className="ai-learning-workspace__scope">
        <AiGovernanceScopeFields />
        {groupReady && view !== "jargon" ? (
          <div className="ai-learning-workspace__status ai-growth-meta" aria-label="本群语义学习状态">
            <LearningState label="学习新样本" enabled={semanticQ.data?.collection_enabled} />
            <LearningState label="回复时参考" enabled={semanticQ.data?.injection_enabled} />
          </div>
        ) : null}
      </ChromeTools>
    </section>
  ) : null;

  return (
    <div className="ai-learning-workspace">
      <SegTabs ariaLabel="表达学习分区" value={view} options={LEARNING_VIEWS}
        onValueChange={(value) => setView(value as LearningView)} size="toolbar"
        className="min-w-0" listClassName="ai-learning-workspace__tabs ai-growth-neutral-tabs"
        listHeader={scopeToolbar} listFrameClassName="ai-growth-toolbar">
        <TabsContent value="results" className="mt-3">
          <Card className="shadow-none">
            <CardContent className="p-3 sm:p-4">
              {!groupReady ? <AiScopeHint>请在顶部工具条选择 Bot 和群号，以查看本群学到的表达。</AiScopeHint> : (
                <SemanticStyleExamplesView
                  key={scopeKey}
                  scope={{ botId: bot, groupId: group as number, scene: "group_chat" }}
                  data={semanticExamplesQ.data}
                  loading={semanticExamplesQ.isLoading}
                  error={semanticExamplesQ.error}
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="profile" className="mt-3">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle className="text-base">回复习惯画像</CardTitle>
              <CardDescription>查看牛牛从所选群聊里归纳出的回复长度、节奏和措辞习惯。</CardDescription>
            </CardHeader>
            <CardContent>
              {!groupReady ? <AiScopeHint>请选择 Bot 和群号，再查看本群的回复画像。</AiScopeHint> : (
                <StateBlock loading={styleQ.isLoading} error={styleQ.error} empty={!completeProfile} emptyText="暂无完整画像数据。">
                  {completeProfile ? <GroupExpressionViewCard data={groupExpressionView(completeProfile)} /> : null}
                </StateBlock>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="settings" className="space-y-4 pt-2">
          {!groupReady ? <AiScopeHint>请先选择群号，再调整本群的学习设置。</AiScopeHint> : (
            <div className="grid gap-4 xl:grid-cols-2">
              <section className="min-w-0 space-y-3 rounded-pallas-md border p-3" aria-label="群风格画像">
                <div><h3 className="text-sm font-medium">群风格画像</h3><p className="text-xs text-muted-foreground">统计回复长度、节奏和习惯。</p></div>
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
                <div><h3 className="text-sm font-medium">语义风格</h3><p className="text-xs text-muted-foreground">学习不同场景下适合怎么接话。</p></div>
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
          <p className="text-sm text-muted-foreground">全局表情标签、Bot 场景例子和人设不属于本群学习成果，在这里单独维护。</p>
          {!botReady ? <AiScopeHint>请先在顶部工具条选择 Bot。</AiScopeHint> : <>
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">全局表情标签</CardTitle>
                  <Badge variant="outline">全局</Badge>
                </div>
                <CardDescription>跨群缓存统计；不随当前 Bot 或群范围变化。</CardDescription>
              </CardHeader>
              <CardContent>
                <StateBlock loading={stickerLabelQ.isLoading} error={stickerLabelQ.error}>
                  {stickerLabelQ.data ? (
                    <StickerLabelCard
                      data={stickerLabelQ.data}
                      busy={stickerLabelMut.isPending}
                      onManage={(action) => void stickerLabelMut.mutate(action)}
                    />
                  ) : null}
                </StateBlock>
              </CardContent>
            </Card>

            <SceneDialogueExamplesCard botId={botReady ? bot : null} defaultOpen={false} />

            <Card>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <CardTitle className="text-base">人设导出</CardTitle>
                    <CardDescription>编译后发给模型的人设文本，需填写 Bot QQ。</CardDescription>
                  </div>
                  <CollapseToggle open={exportOpen} onToggle={() => setExportOpen((v) => !v)} label="人设导出" />
                </div>
              </CardHeader>
              {exportOpen ? (
                <CardContent>
                  <StateBlock loading={exportQ.isLoading && botReady} error={exportQ.error}>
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

          </>}
        </TabsContent>
      </SegTabs>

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
              将删除 {scopeLabel} 范围内已整理的数据，此操作不能恢复。请选择清空后的学习模式。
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
