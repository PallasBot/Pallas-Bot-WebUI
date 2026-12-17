import "./llm-providers-desktop.css";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import TaskRoutingOverview from "./TaskRoutingOverview";
import ProviderWorkspaceDirectory from "./ProviderWorkspaceDirectory";
import { summarizeTaskRouting } from "@/utils/llmRoutingOverview";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchLlmLocalRoutingConfig,
  fetchLlmProviderModels,
  fetchLlmProvidersConfig,
  postLlmProviderTest,
  putLlmLocalRoutingConfig,
  putLlmProvider,
  putLlmProvidersConfig,
  renameLlmProvider,
  type LlmLocalRoutingConfig,
  type LlmProviderCapability,
  type LlmProviderPricingRule,
  type LlmProviderRow,
  type LlmProvidersConfig,
} from "@/api/console";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigField, { AiModelSelect } from "@/components/ai/AiConfigField";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import TierPairCards, { TierCard } from "@/components/ai/TierPairCards";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import TagsInput, { type TagsInputHandle } from "@/components/config/TagsInput";
import { Badge } from "@/components/ui/badge";
import SegTabs from "@/components/SegTabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { aiProviderPanel, type AiProviderPanel } from "@/config/aiWorkspaceNav";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import {
  modelAfterProviderChange,
  modelDiscoveryOptionsForProvider,
  providerCommonModels,
  modelOptionsForProvider as listModelsForProvider,
} from "@/utils/llmProviderModels";
import { cn } from "@/lib/utils";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import { AlertTriangle, AudioLines, Check, ChevronDown, ChevronRight, Cloud, Copy, Cpu, GitBranch, HardDrive, ImageIcon, Key, Layers, ListTree, MoreHorizontal, Pencil, Plus, Save, Search, Server, SlidersHorizontal, Trash2, Type, Unplug, Video, X, type LucideIcon } from "lucide-react";
import { pushConsoleToast } from "@/utils/consoleToast";
import { normalizeDrawCostCurrency } from "@/utils/drawGateways";
import { decimalInputDraft, formatDecimalInput } from "@/utils/decimalInput";
import {
  LLM_BASE_URL_SUGGESTIONS,
  LLM_LOCAL_BASE_URL_SUGGESTIONS,
  LLM_PROVIDER_CAPABILITIES,
  LLM_PROVIDER_CAPABILITIES_EDITABLE,
  LLM_PROVIDER_MODEL_EFFORTS,
  LLM_PROVIDER_REQUEST_METHODS,
  LLM_PROVIDER_PRESETS,
  applyPresetToDraft,
  baseUrlHasTrailingSlash,
  blankProvider,
  findPresetByBaseUrl,
  pruneRoutingForProvider,
  type LlmProviderPresetId,
} from "@/config/llmProviderPresets";
import AiModelAdminPanel from "@/pages/ai/sections/AiModelAdminPanel";
import {
  ALL_ROUTABLE_TASKS,
  applyLocalTiers,
  applyTaskRoutes,
  applyTaskTiers,
  foldLocalTiers,
  foldTaskRoutes,
  foldTaskTiers,
  TASK_ROUTE_META,
  type LocalTierState,
  type RoutableTask,
  type TaskRoutesState,
  type TaskTierState,
  type TierProviderSlot,
} from "@/utils/llmTierRouting";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { useDraftProtection } from "@/components/DraftProtection";

type Tab = AiProviderPanel;
type ProviderNavigationState = { llmProviderId?: string; llmCreateProvider?: boolean };
type TasksViewMode = "overview" | "tiers" | "all";
type LlmSaveStep = "providers" | "embedding_provider" | "local_routing";
type LlmRuntimeStatus = "unknown" | "reload_failed";
type SaveNotice = { message: string; failed: boolean };

const PROVIDER_ID_MAX_LENGTH = 64;
const LLM_SAVE_STEPS = new Set<LlmSaveStep>(["providers", "embedding_provider", "local_routing"]);
const EMBEDDING_REFERENCE_REVIEW_KEY = "pallas.llm-provider.embedding-reference-review";

function readEmbeddingReferenceReviewRequired(): boolean {
  try {
    return sessionStorage.getItem(EMBEDDING_REFERENCE_REVIEW_KEY) === "required";
  } catch {
    return false;
  }
}

function persistEmbeddingReferenceReviewRequired(required: boolean): void {
  try {
    if (required) sessionStorage.setItem(EMBEDDING_REFERENCE_REVIEW_KEY, "required");
    else sessionStorage.removeItem(EMBEDDING_REFERENCE_REVIEW_KEY);
  } catch {
    // Keep the current view blocked if session storage is unavailable.
  }
}

const PROVIDER_TABS: Array<{ id: Tab; label: string; icon: LucideIcon; lead: string }> = [
  {
    id: "upstream",
    label: "提供方",
    icon: Cloud,
    lead: "管理云端模型与本机 Ollama 连接",
  },
  {
    id: "tasks",
    label: "任务编排",
    icon: ListTree,
    lead: "为各任务指定主用与备用模型",
  },
  {
    id: "runtime",
    label: "Ollama 运行",
    icon: Cpu,
    lead: "切换本机运行模型与参数",
  },
  {
    id: "routing",
    label: "Ollama 分档",
    icon: GitBranch,
    lead: "为高低档选择不同的本机模型",
  },
];

function cloneDoc(doc: LlmProvidersConfig): LlmProvidersConfig {
  return JSON.parse(JSON.stringify(doc)) as LlmProvidersConfig;
}

function providerEditorSignature(
  draft: LlmProviderRow,
  apiKeys: string[],
  keepStoredApiKey: boolean,
  useEnvVar: boolean,
  apiKeyDraftPending: boolean,
): string {
  return JSON.stringify([draft, apiKeys, keepStoredApiKey, useEnvVar, apiKeyDraftPending]);
}

function replaceProviderReferences(
  routing: LlmProvidersConfig["routing"],
  oldId: string,
  newId: string,
): LlmProvidersConfig["routing"] {
  const replace = (id: string) => id === oldId ? newId : id;
  const replaceRecord = (ids: Record<string, string>) =>
    Object.fromEntries(Object.entries(ids).map(([key, id]) => [key, replace(id)]));
  return {
    ...routing,
    chain_fallback: routing.chain_fallback.map(replace),
    tasks: replaceRecord(routing.tasks),
    ...(routing.tier_backups ? {
      tier_backups: {
        ...routing.tier_backups,
        high: routing.tier_backups.high ? replace(routing.tier_backups.high) : undefined,
        low: routing.tier_backups.low ? replace(routing.tier_backups.low) : undefined,
      },
    } : {}),
    ...(routing.task_backups ? { task_backups: replaceRecord(routing.task_backups) } : {}),
  };
}

function emptyDoc(): LlmProvidersConfig {
  return {
    providers: [],
    routing: { chain_fallback: [], tasks: {}, cost_currency: "" },
    providers_file: "",
    file_exists: false,
  };
}

function providerIdLengthError(id: string): string {
  return id.length > PROVIDER_ID_MAX_LENGTH
    ? `提供方 ID 最多 ${PROVIDER_ID_MAX_LENGTH} 个字符`
    : "";
}

function llmSaveFailure(error: unknown): {
  writeState: "written" | "partial" | "unknown";
  savedSteps: LlmSaveStep[];
  failedStep: string;
} | null {
  if (!error || typeof error !== "object" || !("response" in error)) return null;
  const response = (error as { response?: unknown }).response;
  if (!response || typeof response !== "object" || !("data" in response)) return null;
  const data = (response as { data?: unknown }).data;
  if (!data || typeof data !== "object" || !("detail" in data)) return null;
  const detail = (data as { detail?: unknown }).detail;
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null;

  const value = detail as Record<string, unknown>;
  if (
    value.code !== "LLM_CONFIG_SAVE_UNCONFIRMED"
    || (value.save_state !== "partial" && value.save_state !== "unknown")
    || (value.write_state !== "written" && value.write_state !== "partial" && value.write_state !== "unknown")
    || !Array.isArray(value.saved_steps)
    || !value.saved_steps.every((step) => typeof step === "string" && LLM_SAVE_STEPS.has(step as LlmSaveStep))
    || typeof value.failed_step !== "string"
    || ![
      "providers_write",
      "providers_store_response",
      "provider_cache_refresh",
      "embedding_provider",
      "local_routing_write",
      "local_routing_store_response",
      "runtime_model",
    ].includes(value.failed_step)
  ) return null;

  return {
    writeState: value.write_state,
    savedSteps: value.saved_steps as LlmSaveStep[],
    failedStep: value.failed_step,
  };
}

function llmSaveFailureNotice(error: unknown): SaveNotice {
  const failure = llmSaveFailure(error);
  const failedStep = failure?.failedStep === "providers_write"
    ? "提供方配置写入"
    : failure?.failedStep === "providers_store_response"
      ? "提供方保存结果确认"
      : failure?.failedStep === "provider_cache_refresh"
        ? "提供方缓存刷新"
        : failure?.failedStep === "embedding_provider"
          ? "Embedding 配置应用"
          : failure?.failedStep === "local_routing_write"
            ? "本地路由写入"
            : failure?.failedStep === "local_routing_store_response"
              ? "本地路由保存结果确认"
              : failure?.failedStep === "runtime_model"
                ? "运行时模型应用"
                : "";
  const savedSteps = failure?.savedSteps.map((step) => ({
    providers: "提供方配置",
    embedding_provider: "Embedding 配置",
    local_routing: "本地路由",
  })[step]);
  const completion = savedSteps?.length
    ? `已完成：${savedSteps.join("、")}；`
    : failure?.writeState === "written"
      ? "配置已写入；"
      : "";
  return {
    message: failure
      ? `${completion}${failedStep || "后续步骤"}未完成；草稿已保留；请刷新核对后再继续`
      : "配置保存结果未能确认；草稿已保留；请刷新核对后再继续",
    failed: true,
  };
}

function llmRuntimeStatus(result: unknown): LlmRuntimeStatus | undefined {
  if (!result || typeof result !== "object" || !("application" in result)) return undefined;
  const application = (result as { application?: unknown }).application;
  if (!application || typeof application !== "object" || !("runtime_status" in application)) return undefined;
  const status = (application as { runtime_status?: unknown }).runtime_status;
  return status === "unknown" || status === "reload_failed" ? status : undefined;
}

function llmSaveNotice(label: string, status: LlmRuntimeStatus | undefined): SaveNotice {
  return {
    message: `${label}；${status === "reload_failed" ? "运行时重载失败" : "运行状态未知"}`,
    failed: false,
  };
}

function llmRuntimeLabel(status: LlmRuntimeStatus | undefined): string {
  return status === "reload_failed" ? "运行时重载失败" : "运行状态未知";
}

const COST_CURRENCY_OPTIONS = [
  { value: "CNY", label: "CNY · 人民币" },
  { value: "USD", label: "USD · 美元" },
  { value: "EUR", label: "EUR · 欧元" },
  { value: "JPY", label: "JPY · 日元" },
];

function parseModelPrice(raw: string): number {
  const text = String(raw ?? "").trim();
  if (!text || text === ".") return 0;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function DecimalPriceInput({ value, onValueChange, ...props }: Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
  value: number | undefined;
  onValueChange: (value: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [raw, setRaw] = useState(() => formatDecimalInput(value));

  useEffect(() => {
    if (document.activeElement !== inputRef.current) setRaw(formatDecimalInput(value));
  }, [value]);

  return <Input
    {...props}
    ref={inputRef}
    type="text"
    inputMode="decimal"
    value={raw}
    onChange={(event) => {
      const next = decimalInputDraft(event.target.value);
      if (next === null) return;
      setRaw(next.raw);
      onValueChange(next.value);
    }}
    onBlur={() => setRaw(formatDecimalInput(value))}
  />;
}

function ModelPriceField({
  label,
  currency,
  basisId,
  value,
  onValueChange,
}: {
  label: string;
  currency: string;
  basisId: string;
  value: number | undefined;
  onValueChange: (value: number) => void;
}) {
  const inputId = useId();
  const currencyId = inputId + "-currency";
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={inputId} className="text-xs text-muted-foreground">{label}</Label>
      <div className="llm-model-price-control">
        <DecimalPriceInput
          id={inputId}
          aria-describedby={currency ? `${currencyId} ${basisId}` : basisId}
          className="h-8 font-mono text-xs"
          value={value}
          placeholder="0"
          onValueChange={onValueChange}
        />
        {currency ? <span id={currencyId} className="llm-model-price-control__currency" title={currency}>{currency}</span> : null}
      </div>
    </div>
  );
}

function ProviderConnectionSection({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section className="llm-provider-form-group" aria-labelledby={headingId}>
      <ConfigSectionHeading as="h4" id={headingId} title={title} />
      {children}
    </section>
  );
}

function fmtPrice(v: number | undefined): string {
  if (v == null || !Number.isFinite(v)) return "0";
  return String(parseFloat(v.toFixed(6)));
}

/** 兼容读取：优先 daily_ranges，缺失时回退旧的 daily_start/daily_end 单段 */
function rangesOf(rule: LlmProviderPricingRule): [string, string][] {
  if (rule.daily_ranges?.length) return rule.daily_ranges;
  if (rule.daily_start || rule.daily_end) {
    return [[rule.daily_start || "00:00", rule.daily_end || "24:00"]];
  }
  return [];
}

function formatPricingRuleSummary(rule: LlmProviderPricingRule, currency: string): string {
  const unit = normalizeDrawCostCurrency(currency);
  const prefix = unit ? `${unit} ` : "";
  const parts: string[] = [];
  if (rule.kind === "per_request") {
    parts.push(
      rule.price_per_request != null && rule.price_per_request > 0
        ? `按次 ${prefix}${fmtPrice(rule.price_per_request)}`
        : "按次",
    );
  } else {
    const hasTokenPrice = (rule.price_in ?? 0) > 0 || (rule.price_out ?? 0) > 0;
    if (hasTokenPrice) {
      parts.push(`${prefix}${fmtPrice(rule.price_in)} / ${fmtPrice(rule.price_out)}（百万 Token）`);
    }
    if ((rule.cache_price_in ?? 0) > 0 || (rule.cache_price_out ?? 0) > 0) {
      parts.push(`缓存 ${prefix}${fmtPrice(rule.cache_price_in)} / ${fmtPrice(rule.cache_price_out)}`);
    }
    if (!hasTokenPrice && !(rule.cache_price_in ?? 0) && !(rule.cache_price_out ?? 0)) {
      parts.push("按 Token");
    }
  }
  if (rule.input_tokens_min != null || rule.input_tokens_max != null) {
    parts.push(`[${rule.input_tokens_min ?? ""}-${rule.input_tokens_max ?? ""}]`);
  }
  const ranges = rangesOf(rule);
  parts.push(ranges.length ? ranges.map(([s, e]) => `${s}~${e}`).join("、") : "全天默认");
  return parts.join(" · ");
}

function DailyTimeSelect({ value, onValueChange, label }: { value?: string; onValueChange: (value: string) => void; label: string }) {
  const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
  return <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" className="h-8 justify-between text-xs"><span>{value || label}</span></Button>
    </PopoverTrigger>
    <PopoverContent className="w-56 p-2" align="start">
      <Button type="button" variant="ghost" className="h-8 w-full justify-start text-xs" onClick={() => onValueChange("")}>全天</Button>
      <div className="grid grid-cols-4 gap-1">
        {hours.map((time) => <Button key={time} type="button" size="sm" variant={value === time ? "secondary" : "ghost"} className="h-7 px-1 font-mono text-xs" onClick={() => onValueChange(time)}>{time}</Button>)}
      </div>
    </PopoverContent>
  </Popover>;
}

function DailyRangesEditor({ ranges, onChange }: { ranges: [string, string][]; onChange: (ranges: [string, string][]) => void }) {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [open, setOpen] = useState(false);
  const add = () => {
    const next = [...ranges, [start || "00:00", end || "24:00"] as [string, string]];
    next.sort((a, b) => a[0].localeCompare(b[0]));
    onChange(next);
    setStart("");
    setEnd("");
    setOpen(false);
  };
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] text-muted-foreground">每日时段（不选 = 全天默认，其余时间用此价）</Label>
      <div className="flex flex-wrap items-center gap-1">
        {ranges.map(([s, e], i) => (
          <span key={`${s}-${e}-${i}`} className="inline-flex items-center gap-1 rounded border px-1.5 font-mono text-[11px]">
            {s}~{e}
            <button
              type="button"
              className="text-muted-foreground hover:text-pallas-foreground"
              aria-label={`删除时段 ${s}~${e}`}
              onClick={() => onChange(ranges.filter((_, idx) => idx !== i))}
            >
              ×
            </button>
          </span>
        ))}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="outline" className="h-6 px-1.5 text-[11px]">
              {ranges.length ? "添加时段" : "选择时段"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 space-y-2 p-2" align="start">
            <div className="grid grid-cols-2 gap-2">
              <DailyTimeSelect label="开始" value={start} onValueChange={setStart} />
              <DailyTimeSelect label="结束" value={end} onValueChange={setEnd} />
            </div>
            <Button type="button" size="sm" className="h-7 w-full text-xs" onClick={add}>添加时段</Button>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

export default function LlmProvidersForm({ workspaceNavigation = false }: { workspaceNavigation?: boolean }) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [providerSearch, setProviderSearch] = useState("");
  const [localTab, setLocalTab] = useState<Tab>("upstream");
  const [params, setSearchParams] = useSearchParams();
  const location = useLocation();
  const initialNavigation = useRef(location.state as ProviderNavigationState | null);
  const tab = workspaceNavigation ? aiProviderPanel(params) : localTab;
  const ollamaPane = workspaceNavigation && (tab === "runtime" || tab === "routing");
  const setTab = useCallback((next: Tab, state?: ProviderNavigationState) => {
    if (!workspaceNavigation) {
      setLocalTab(next);
      return;
    }
    setSearchParams((previous) => {
      const params = new URLSearchParams(previous);
      if (next === "upstream") params.delete("panel");
      else params.set("panel", next);
      return params;
    }, { replace: true, state });
  }, [setSearchParams, workspaceNavigation]);
  const [tasksViewMode, setTasksViewMode] = useState<TasksViewMode>("overview");
  const [doc, setDoc] = useState<LlmProvidersConfig>(emptyDoc());
  const [baseline, setBaseline] = useState(() => JSON.stringify(emptyDoc()));
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const [saveNotice, setSaveNotice] = useState<SaveNotice | null>(null);
  const [embeddingReferenceReviewRequired, setEmbeddingReferenceReviewRequired] = useState(
    readEmbeddingReferenceReviewRequired,
  );
  const [testBusy, setTestBusy] = useState<string>("");
  const [testHint, setTestHint] = useState<Record<string, string>>({});
  const initializedProviderDirectory = useRef(false);

  const [editing, setEditing] = useState(false);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  // 编辑时进入表单的原始 ID；与 draft.id 不同即视为改名，保存时走 rename 同步引用
  const [editOriginalId, setEditOriginalId] = useState("");
  const [draft, setDraft] = useState<LlmProviderRow>(blankProvider());
  const formPriceHintId = useId();
  const [providerView, setProviderView] = useState<"connection" | "library">("connection");
  const [librarySearch, setLibrarySearch] = useState("");
  const [draftApiKeys, setDraftApiKeys] = useState<string[]>([]);
  const [keepStoredApiKey, setKeepStoredApiKey] = useState(false);
  const apiKeysInputRef = useRef<TagsInputHandle>(null);
  const [useEnvVar, setUseEnvVar] = useState(false);
  const [editErr, setEditErr] = useState("");
  const [editBaseline, setEditBaseline] = useState("");
  const [apiKeyDraftPending, setApiKeyDraftPending] = useState(false);
  const [registeredModelDraft, setRegisteredModelDraft] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const discoveryId = useRef(0);
  const [declaredInputs, setDeclaredInputs] = useState<Record<string, LlmProviderCapability[]>>({});
  const [discoveryHint, setDiscoveryHint] = useState("");
  const [providerModels, setProviderModels] = useState<Record<string, string[]>>({});

  const [localDoc, setLocalDoc] = useState<LlmLocalRoutingConfig>({});
  const [localBaseline, setLocalBaseline] = useState(() => JSON.stringify({}));
  const [localSaving, setLocalSaving] = useState(false);
  // chrome 保存按钮包在 useMemo 里，用 ref 避免 localDirty 已为 true 后改模型仍闭包到旧 localDoc
  const localDocRef = useRef(localDoc);
  localDocRef.current = localDoc;
  const docRef = useRef(doc);
  docRef.current = doc;
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const dirty = useMemo(() => ready && JSON.stringify(doc) !== baseline, [doc, baseline, ready]);
  const localDirty = useMemo(() => ready && JSON.stringify(localDoc) !== localBaseline, [localDoc, localBaseline, ready]);
  const currentEditorSignature = providerEditorSignature(
    draft,
    draftApiKeys,
    keepStoredApiKey,
    useEnvVar,
    apiKeyDraftPending,
  );
  const currentEditorSignatureRef = useRef(currentEditorSignature);
  currentEditorSignatureRef.current = currentEditorSignature;
  const providerDraftDirty = editing && currentEditorSignature !== editBaseline;
  useDraftProtection(dirty || localDirty || providerDraftDirty, ({ currentLocation, nextLocation }) =>
    currentLocation.pathname !== nextLocation.pathname
      || (workspaceNavigation && aiProviderPanel(currentLocation.search) !== aiProviderPanel(nextLocation.search)),
  );
  useEffect(() => {
    if (dirty || localDirty || providerDraftDirty) setSaveNotice(null);
  }, [dirty, localDirty, providerDraftDirty]);
  const providerIds = doc.providers.map((p) => p.id);
  const ollamaModels = useMemo(() => {
    const values = new Set<string>();
    for (const p of doc.providers) {
      if (p.kind !== "local" && p.id !== "local") continue;
      if (p.default_model?.trim()) values.add(p.default_model.trim());
      for (const model of Object.values(p.task_models || {})) {
        const t = String(model || "").trim();
        if (t) values.add(t);
      }
      for (const model of providerModels[p.id] || []) {
        const t = String(model || "").trim();
        if (t) values.add(t);
      }
    }
    return [...values];
  }, [doc.providers, providerModels]);

  const taskTiers = useMemo(() => foldTaskTiers(doc), [doc]);
  const taskRoutes = useMemo(() => foldTaskRoutes(doc), [doc]);
  const routingOverview = useMemo(() => summarizeTaskRouting(doc, localDoc), [doc, localDoc]);
  const localTiers = useMemo(() => foldLocalTiers(localDoc), [localDoc]);

  async function load(opts?: { quiet?: boolean }) {
    const quiet = Boolean(opts?.quiet);
    if (!quiet) setLoading(true);
    if (!quiet) setErr("");
    try {
      const [providers, local] = await Promise.all([
        fetchLlmProvidersConfig(),
        fetchLlmLocalRoutingConfig().catch(() => ({}) as LlmLocalRoutingConfig),
      ]);
      const next = cloneDoc(providers);
      setDoc(next);
      setBaseline(JSON.stringify(next));
      setLocalDoc(local);
      setLocalBaseline(JSON.stringify(local));
      if (workspaceNavigation && tab === "upstream" && !initializedProviderDirectory.current) {
        initializedProviderDirectory.current = true;
        const requested = initialNavigation.current;
        if (requested?.llmCreateProvider === true) {
          setProviderEditor(blankProvider(), null, "", [], false, false);
        } else {
          const requestedIndex = next.providers.findIndex((provider) => provider.id === requested?.llmProviderId);
          const enabledIndex = next.providers.findIndex((provider) => provider.enabled);
          const index = requestedIndex >= 0 ? requestedIndex : Math.max(0, enabledIndex);
          const row = next.providers[index];
          if (row) {
            populateProviderEditor(row, index);
            setProviderView("library");
          }
        }
      }
    } catch (e) {
      const detail = axiosErrorDetail(e);
      setErr(detail);
      if (quiet) pushConsoleToast(detail || "刷新失败", "err");
    } finally {
      setReady(true);
      if (!quiet) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (tab !== "routing" && tab !== "tasks") return;
    const targets =
      tab === "routing"
        ? doc.providers.filter((p) => p.kind === "local" || p.id === "local")
        : doc.providers;
    for (const provider of targets) {
      if (providerModels[provider.id]) continue;
      void fetchLlmProviderModels(provider.id, {
        base_url: provider.base_url,
        api_key_env: provider.api_key_env,
        kind: provider.kind === "local" || provider.id === "local" ? "local" : "remote",
        request_method: provider.request_method || "",
      })
        .then((result) => {
          if (result.ok) {
            setProviderModels((prev) => ({ ...prev, [provider.id]: result.models || [] }));
          }
        })
        .catch(() => undefined);
    }
  }, [tab, doc.providers, providerModels]);

  async function saveProviders() {
    if (embeddingReferenceReviewRequired) return;
    if (!dirty || saving) return;
    const snapshot = cloneDoc(docRef.current);
    const snapshotSignature = JSON.stringify(snapshot);
    setSaving(true);
    setErr("");
    setSaveNotice(null);
    try {
      const result = await putLlmProvidersConfig(snapshot);
      const label =
        tabRef.current === "tasks"
          ? "已保存任务编排"
          : "已保存提供方配置";
      setBaseline(snapshotSignature);
      try {
        // 只静默拉回提供方文档，避免整页 loading，也不误伤 Ollama 分档未保存草稿
        const providers = await fetchLlmProvidersConfig();
        const next = cloneDoc(providers);
        if (JSON.stringify(docRef.current) === snapshotSignature) {
          setDoc(next);
          setBaseline(JSON.stringify(next));
        }
        const notice = llmSaveNotice(label, llmRuntimeStatus(result));
        setSaveNotice(notice);
        pushConsoleToast(notice.message, llmRuntimeStatus(result) === "reload_failed" ? "warn" : "ok");
      } catch {
        setSaveNotice({
          message: `${label}；${llmRuntimeLabel(llmRuntimeStatus(result))}；刷新配置失败，当前编辑内容已保留，请稍后刷新核对`,
          failed: true,
        });
        pushConsoleToast("配置已写入，但刷新核对失败", "warn");
      }
    } catch (e) {
      const notice = llmSaveFailureNotice(e);
      setSaveNotice(notice);
      pushConsoleToast(notice.message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function saveLocal() {
    if (!localDirty || localSaving) return;
    setLocalSaving(true);
    setErr("");
    setSaveNotice(null);
    try {
      const current = localDocRef.current;
      // 保存前再折叠一轮：补齐空备用档，并用档位主模型兜底 llm_model
      const normalized = applyLocalTiers(current, foldLocalTiers(current));
      const llmModel =
        String(normalized.llm_model || "").trim() ||
        String(normalized.moe_models?.medium || "").trim() ||
        String(normalized.moe_models?.complex || "").trim();
      const payload = { ...normalized, llm_model: llmModel };
      if (!payload.llm_model && !payload.local_multi_model_enabled) {
        throw new Error("请先选择默认 Ollama 模型");
      }
      if (!payload.llm_model && payload.local_multi_model_enabled) {
        throw new Error("请先为「复杂」或「中等」档选择模型");
      }
      const saved = await putLlmLocalRoutingConfig(payload);
      const runtimeStatus = llmRuntimeStatus(saved);
      const savedConfig = { ...saved };
      delete savedConfig.application;
      setLocalBaseline(JSON.stringify(savedConfig));
      if (JSON.stringify(localDocRef.current) === JSON.stringify(current)) {
        localDocRef.current = savedConfig;
        setLocalDoc(savedConfig);
      }
      const notice = llmSaveNotice("Ollama 分档已保存", runtimeStatus);
      setSaveNotice(notice);
      pushConsoleToast(notice.message, runtimeStatus === "reload_failed" ? "warn" : "ok");
    } catch (e) {
      const notice = llmSaveFailureNotice(e);
      setSaveNotice(notice);
      pushConsoleToast(notice.message, "err");
    } finally {
      setLocalSaving(false);
    }
  }

  async function confirmDiscardProviderDraft() {
    if (saving) return false;
    if (!providerDraftDirty) return true;
    return confirm({
      title: "放弃提供方草稿？",
      subtitle: "当前提供方的更改尚未保存",
      confirmLabel: "放弃草稿",
      confirmVariant: "default",
    });
  }

  function setProviderEditor(
    next: LlmProviderRow,
    index: number | null,
    originalId: string,
    keys: string[],
    keepStored: boolean,
    envVar: boolean,
  ) {
    setEditIndex(index);
    setEditOriginalId(originalId);
    setDraft(next);
    setDraftApiKeys(keys);
    setKeepStoredApiKey(keepStored);
    setUseEnvVar(envVar);
    setEditBaseline(providerEditorSignature(next, keys, keepStored, envVar, false));
    setApiKeyDraftPending(false);
    setEditErr("");
    discoveryId.current++;
    setModelsBusy(false);
    setDeclaredInputs({});
    setDiscoveryHint("");
    setModels([]);
    setLibrarySearch("");
    setRegisteredModelDraft("");
    if (index === null) setProviderView("connection");
    setEditing(true);
  }

  function closeEditor() {
    setEditing(false);
    setEditIndex(null);
    setEditOriginalId("");
    setEditBaseline("");
    setApiKeyDraftPending(false);
    setEditErr("");
    setProviderView("connection");
    setLibrarySearch("");
  }

  async function requestCloseEditor() {
    if (saving || !(await confirmDiscardProviderDraft())) return;
    closeEditor();
  }

  async function openAdd() {
    if (saving) return;
    if (!(await confirmDiscardProviderDraft())) return;
    setProviderEditor(blankProvider(), null, "", [], false, false);
  }

  async function duplicateProvider(index: number) {
    if (saving) return;
    if (!(await confirmDiscardProviderDraft())) return;
    const row = doc.providers[index];
    if (!row) return;
    const next = JSON.parse(JSON.stringify(row)) as LlmProviderRow;
    if (!Array.isArray(next.capabilities)) next.capabilities = ["text"];
    if (typeof next.model_effort !== "string") next.model_effort = "";
    if (!next.request_method) next.request_method = "chat_completions";
    if (!next.model_pricing || typeof next.model_pricing !== "object") next.model_pricing = {};
    next.id = `${row.id}-副本`;
    if (!next.enabled) next.enabled = true;
    const keys = Array.isArray(row.api_keys) ? row.api_keys.map((k) => String(k || "").trim()).filter(Boolean) : [];
    if (!keys.length && row.api_key?.trim()) keys.push(row.api_key.trim());
    setProviderEditor(
      next,
      null,
      "",
      keys,
      Boolean(row.api_key_set) && keys.length === 0,
      Boolean(row.api_key_env?.trim()) && !row.api_key_set && keys.length === 0,
    );
  }

  async function openEdit(index: number) {
    if (saving || (workspaceNavigation && editing && editIndex === index)) return;
    if (!(await confirmDiscardProviderDraft())) return;
    const row = doc.providers[index];
    if (!row) return;
    populateProviderEditor(row, index);
    if (workspaceNavigation && (!editing || editIndex === null)) setProviderView("library");
  }

  function populateProviderEditor(row: LlmProviderRow, index: number) {
    const next = JSON.parse(JSON.stringify(row)) as LlmProviderRow;
    if (!Array.isArray(next.capabilities)) next.capabilities = ["text"];
    if (typeof next.model_effort !== "string") next.model_effort = "";
    if (!next.request_method) next.request_method = "chat_completions";
    if (!next.model_pricing || typeof next.model_pricing !== "object") next.model_pricing = {};
    const keys = Array.isArray(row.api_keys) ? row.api_keys.map((k) => String(k || "").trim()).filter(Boolean) : [];
    if (!keys.length && row.api_key?.trim()) keys.push(row.api_key.trim());
    setProviderEditor(
      next,
      index,
      String(row.id || "").trim(),
      keys,
      Boolean(row.api_key_set) && keys.length === 0,
      Boolean(row.api_key_env?.trim()) && !row.api_key_set && keys.length === 0,
    );
    if (row.enabled && row.id && (row.kind === "local" || row.base_url)) {
      void discoverModels(row.id, true);
    }
  }

  function registerProviderModel(nameRaw: string) {
    const name = nameRaw.trim();
    if (!name) {
      setRegisteredModelDraft("");
      return;
    }
    setDraft((d) => (d.models || []).some((model) => model.name === name) ? d : {
      ...d,
      models: [
        ...(d.models || []),
        { model_id: `model-${Date.now()}-${name}`, name, capabilities: [], model_effort: "", pricing_rules: [] },
      ],
    });
    setRegisteredModelDraft("");
  }

  function removeRegisteredProviderModel(name: string) {
    if (draft.default_model.trim() === name) {
      setEditErr("请先切换默认调用模型，再删除该模型");
      return;
    }
    setDraft((d) => ({ ...d, models: (d.models || []).filter((model) => model.name !== name) }));
  }

  function newPricingRule(kind: LlmProviderPricingRule["kind"]): LlmProviderPricingRule {
    return {
      id: `rule-${Date.now()}`,
      kind,
      ...(kind === "per_request"
        ? { price_per_request: 0 }
        : { price_in: 0, price_out: 0, cache_price_in: 0, cache_price_out: 0 }),
    };
  }

  function addPricingRule(modelName: string, kind: LlmProviderPricingRule["kind"]) {
    setDraft((d) => ({ ...d, models: (d.models || []).map((model) => model.name !== modelName ? model : {
      ...model, pricing_rules: [...(model.pricing_rules || []), newPricingRule(kind)],
    }) }));
  }

  function setPricingRuleKind(modelName: string, ruleId: string, kind: LlmProviderPricingRule["kind"]) {
    setDraft((d) => ({ ...d, models: (d.models || []).map((model) => model.name !== modelName ? model : {
      ...model, pricing_rules: (model.pricing_rules || []).map((rule) => rule.id !== ruleId ? rule : { ...newPricingRule(kind), id: rule.id, input_tokens_min: rule.input_tokens_min, input_tokens_max: rule.input_tokens_max, daily_ranges: rule.daily_ranges }),
    }) }));
  }

  function setPricingRuleValue(
    modelName: string,
    ruleId: string,
    field: "price_in" | "price_out" | "cache_price_in" | "cache_price_out" | "price_per_request" | "priority" | "input_tokens_min" | "input_tokens_max",
    value: number,
  ) {
    setDraft((d) => ({
      ...d,
      models: (d.models || []).map((model) => model.name !== modelName ? model : {
        ...model,
        pricing_rules: (model.pricing_rules || []).map((rule) => rule.id === ruleId ? { ...rule, [field]: value } : rule),
      }),
    }));
  }

  function setPricingRuleRanges(modelName: string, ruleId: string, ranges: [string, string][]) {
    setDraft((d) => ({ ...d, models: (d.models || []).map((model) => model.name !== modelName ? model : {
      ...model,
      pricing_rules: (model.pricing_rules || []).map((rule) => rule.id === ruleId ? { ...rule, daily_ranges: ranges, daily_start: undefined, daily_end: undefined } : rule),
    }) }));
  }

  function removePricingRule(modelName: string, ruleId: string) {
    setDraft((d) => ({ ...d, models: (d.models || []).map((model) => model.name !== modelName ? model : {
      ...model, pricing_rules: (model.pricing_rules || []).filter((rule) => rule.id !== ruleId),
    }) }));
  }

  function toggleCapability(cap: LlmProviderCapability) {
    setDraft((prev) => {
      const current = new Set(prev.capabilities || []);
      if (current.has(cap)) current.delete(cap);
      else current.add(cap);
      return { ...prev, capabilities: [...current] as LlmProviderCapability[] };
    });
  }

  function setRegisteredModelCapability(modelName: string, cap: LlmProviderCapability) {
    setDraft((prev) => ({
      ...prev,
      models: (prev.models || []).map((model) => {
        if (model.name !== modelName) return model;
        const capabilities = new Set(model.capabilities || []);
        if (capabilities.has(cap)) capabilities.delete(cap);
        else capabilities.add(cap);
        return { ...model, capabilities: [...capabilities] as LlmProviderCapability[] };
      }),
    }));
  }

  function setRegisteredModelEffort(modelName: string, value: string) {
    setDraft((prev) => ({
      ...prev,
      models: (prev.models || []).map((model) =>
        model.name === modelName ? { ...model, model_effort: value === "default" ? "" : value } : model,
      ),
    }));
  }

  function applyPreset(id: LlmProviderPresetId) {
    setDraft((prev) => {
      const next = applyPresetToDraft(id, prev);
      // 只有新建时预设才覆盖配置名称；编辑中不覆盖，避免干扰改名
      if (editIndex === null) {
        next.id = id === "custom" ? "" : id;
      }
      return next;
    });
  }

  async function submitEdit() {
    if (embeddingReferenceReviewRequired) return;
    const wasNew = editIndex === null;
    const originalId = editOriginalId.trim();
    const id = draft.id.trim();
    const renamed = !wasNew && Boolean(originalId) && id !== originalId;
    if (!id) {
      setEditErr("请填写提供方 ID");
      return;
    }
    const idError = (wasNew || renamed) ? providerIdLengthError(id) : "";
    if (idError) {
      setEditErr(idError);
      return;
    }
    if ((wasNew || renamed) && providerIds.includes(id)) {
      setEditErr(`提供方 ID「${id}」已存在`);
      return;
    }
    const kind = draft.kind === "local" ? "local" : draft.kind || "remote";
    if (kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程提供方需要填写 Base URL");
      return;
    }
    // 保存前把 TagsInput 未回车的草稿一并提交，避免密钥只在输入框里却未入库
    const flushedKeys = (apiKeysInputRef.current?.flush() ?? draftApiKeys)
      .map((k) => k.trim())
      .filter(Boolean);
    const apiKeys = flushedKeys;
    const apiKeyEnv = useEnvVar ? draft.api_key_env.trim() : "";
    if (kind !== "local") {
      if (!apiKeys.length && !apiKeyEnv && !keepStoredApiKey) {
        setEditErr("请填写至少一个 API Key，或改用环境变量");
        return;
      }
    }
    const row: LlmProviderRow = {
      ...draft,
      id,
      kind,
      base_url: draft.base_url.trim(),
      api_key: apiKeys[0] || "",
      api_keys: apiKeys,
      api_key_env: apiKeyEnv,
      api_key_set: apiKeys.length > 0 || Boolean(apiKeyEnv) || keepStoredApiKey,
      api_keys_count: apiKeys.length || (keepStoredApiKey ? draft.api_keys_count || 1 : 0),
      default_model: draft.default_model.trim(),
      models: [...(draft.models || [])],
      task_models: { ...(draft.task_models || {}) },
      capabilities: [...(draft.capabilities || [])],
      model_effort: draft.model_effort || "",
      model_pricing: { ...(draft.model_pricing || {}) },
      request_method:
        draft.kind === "local" ? "chat_completions" : draft.request_method || "chat_completions",
    };
    const keepStoredAfterSave = apiKeys.length === 0 && (keepStoredApiKey || Boolean(apiKeyEnv));
    const submittedEditorSignature = providerEditorSignature(
      row,
      apiKeys,
      keepStoredAfterSave,
      useEnvVar,
      false,
    );
    const docAtStart = cloneDoc(docRef.current);
    const baselineAtStart = baseline;
    const nextIndex = wasNew ? doc.providers.length : editIndex!;
    setEditIndex(nextIndex);
    setDraft(row);
    setDraftApiKeys(apiKeys);
    setKeepStoredApiKey(keepStoredAfterSave);
    setApiKeyDraftPending(false);
    currentEditorSignatureRef.current = submittedEditorSignature;
    setEditing(true);
    setSaving(true);
    setErr("");
    setEditErr("");
    setSaveNotice(null);
    let renameConfirmed = false;
    let upsertConfirmed = false;
    let runtimeStatus: LlmRuntimeStatus | undefined;
    let phase: "rename" | "upsert" | "providers_get" | "providers_put" | "providers_get_after_put" = "upsert";
    try {
      // 改名先行：后端按新 ID 同步该行与 routing / 主配置引用，随后的 upsert 落在新 ID 上
      if (renamed) {
        phase = "rename";
        const result = await renameLlmProvider(originalId, id);
        runtimeStatus = llmRuntimeStatus(result);
        renameConfirmed = true;
      }
      // 单条 upsert：不整表回写，避免把其他提供方的脱敏空密钥写盘擦掉
      phase = "upsert";
      const upsertResult = await putLlmProvider(row);
      const upsertRuntimeStatus = llmRuntimeStatus(upsertResult);
      if (upsertRuntimeStatus === "reload_failed" || runtimeStatus === undefined) {
        runtimeStatus = upsertRuntimeStatus ?? runtimeStatus;
      }
      upsertConfirmed = true;
      phase = "providers_get";
      let providers = await fetchLlmProvidersConfig();
      let next = cloneDoc(providers);
      // 新增后跟一次整页保存，同步路由等整表侧效应
      if (wasNew) {
        phase = "providers_put";
        const result = await putLlmProvidersConfig(next);
        const resultStatus = llmRuntimeStatus(result);
        if (resultStatus === "reload_failed" || runtimeStatus === undefined) {
          runtimeStatus = resultStatus ?? runtimeStatus;
        }
        phase = "providers_get_after_put";
        providers = await fetchLlmProvidersConfig();
        next = cloneDoc(providers);
      }
      let displayedDoc = next;
      if (JSON.stringify(docAtStart) !== baselineAtStart) {
        let savedBaseline: LlmProvidersConfig;
        try {
          savedBaseline = JSON.parse(baselineAtStart) as LlmProvidersConfig;
        } catch {
          savedBaseline = docAtStart;
        }
        const locallyDeleted = new Set(
          savedBaseline.providers
            .filter((provider) => !docAtStart.providers.some((local) => local.id === provider.id))
            .map((provider) => provider.id),
        );
        const enabledOverrides = new Map(
          docAtStart.providers.flatMap((provider) => {
            const saved = savedBaseline.providers.find((item) => item.id === provider.id);
            return saved && saved.enabled !== provider.enabled ? [[provider.id, provider.enabled] as const] : [];
          }),
        );
        displayedDoc = {
          ...next,
          providers: next.providers
            .filter((provider) => !locallyDeleted.has(provider.id))
            .map((provider) => {
              const enabled = enabledOverrides.get(provider.id);
              return enabled === undefined ? provider : { ...provider, enabled };
            }),
          routing: JSON.stringify(docAtStart.routing) !== JSON.stringify(savedBaseline.routing)
            ? renamed
              ? replaceProviderReferences(docAtStart.routing, originalId, id)
              : docAtStart.routing
            : next.routing,
        };
      }
      setDoc(displayedDoc);
      setBaseline(JSON.stringify(next));
      setEditOriginalId(id);
      const savedRow = next.providers.find((p) => p.id === id);
      if (savedRow) {
        const savedKeys = Array.isArray(savedRow.api_keys)
          ? savedRow.api_keys.map((k) => String(k || "").trim()).filter(Boolean)
          : [];
        if (!savedKeys.length && savedRow.api_key?.trim()) savedKeys.push(savedRow.api_key.trim());
        const savedDraft = {
          ...row,
          ...savedRow,
          api_key: savedKeys[0] || "",
          api_keys: savedKeys,
          api_key_set: Boolean(savedRow.api_key_set) || savedKeys.length > 0,
          api_keys_count: savedKeys.length || savedRow.api_keys_count || 0,
        };
        const savedKeepStored = Boolean(savedRow.api_key_set) && savedKeys.length === 0;
        const savedUseEnv = Boolean(String(savedRow.api_key_env || "").trim()) && savedKeys.length === 0;
        const savedSignature = providerEditorSignature(savedDraft, savedKeys, savedKeepStored, savedUseEnv, false);
        const editedWhileSaving = currentEditorSignatureRef.current !== submittedEditorSignature;
        setEditBaseline(savedSignature);
        if (!editedWhileSaving) {
          setDraft(savedDraft);
          setDraftApiKeys(savedKeys);
          setKeepStoredApiKey(savedKeepStored);
          setUseEnvVar(savedUseEnv);
          setApiKeyDraftPending(false);
          currentEditorSignatureRef.current = savedSignature;
        }
        const idx = next.providers.findIndex((p) => p.id === id);
        if (idx >= 0) setEditIndex(idx);
      }
      const message = wasNew
        ? "提供方已添加并保存"
        : "提供方已保存";
      const notice = llmSaveNotice(message, runtimeStatus);
      setSaveNotice(notice);
      pushConsoleToast(notice.message, runtimeStatus === "reload_failed" ? "warn" : "ok");
    } catch (e) {
      const failure = llmSaveFailure(e);
      if (failure?.savedSteps.includes("providers")) {
        if (phase === "rename") renameConfirmed = true;
        if (phase === "upsert" || phase === "providers_get" || phase === "providers_put" || phase === "providers_get_after_put") {
          upsertConfirmed = true;
        }
      }
      setEditOriginalId(renameConfirmed || upsertConfirmed ? id : originalId);
      if (
        renameConfirmed
        && failure?.savedSteps.includes("providers")
        && failure.failedStep === "embedding_provider"
      ) {
        const renamedDoc = cloneDoc(docRef.current);
        renamedDoc.providers = renamedDoc.providers.map((provider) =>
          provider.id === originalId ? { ...provider, id } : provider,
        );
        renamedDoc.routing = replaceProviderReferences(renamedDoc.routing, originalId, id);
        let savedBaseline: LlmProvidersConfig;
        try {
          savedBaseline = cloneDoc(JSON.parse(baselineAtStart) as LlmProvidersConfig);
        } catch {
          savedBaseline = cloneDoc(docAtStart);
        }
        savedBaseline.providers = savedBaseline.providers.map((provider) =>
          provider.id === originalId ? { ...provider, id } : provider,
        );
        savedBaseline.routing = replaceProviderReferences(savedBaseline.routing, originalId, id);
        setDoc(renamedDoc);
        setBaseline(JSON.stringify(savedBaseline));
        persistEmbeddingReferenceReviewRequired(true);
        setEmbeddingReferenceReviewRequired(true);
        setSaveNotice(null);
        pushConsoleToast("提供方已改名；Embedding 引用待核对，提供方保存已阻断", "warn");
        return;
      }

      let notice: SaveNotice;
      if (renameConfirmed && !upsertConfirmed) {
        notice = {
          message: "提供方已改名，但后续配置更新未完成；新 ID 草稿已保留；请刷新核对后再继续",
          failed: true,
        };
      } else if (upsertConfirmed) {
        setEditBaseline(submittedEditorSignature);
        const message = phase === "providers_put"
          ? "提供方已写入，但后续配置同步未完成；草稿已保留；请刷新核对后再继续"
          : phase === "providers_get_after_put"
            ? "提供方已写入，配置同步已完成，但刷新核对失败；草稿已保留；请刷新核对后再继续"
            : "提供方已写入，但刷新核对失败；已提交内容已保留；请刷新核对后再继续";
        notice = phase === "upsert" && failure ? llmSaveFailureNotice(e) : { message, failed: true };
      } else {
        notice = llmSaveFailureNotice(e);
      }
      setSaveNotice(notice);
      pushConsoleToast(notice.message, "err");
    } finally {
      setSaving(false);
    }
  }

  async function removeProvider(index: number) {
    if (saving) return;
    const row = doc.providers[index];
    if (!row) return;
    if (editing && editIndex === index && !(await confirmDiscardProviderDraft())) return;
    if (
      !(await confirm({
        title: "删除提供方",
        subtitle: `删除提供方「${row.id}」？`,
        confirmLabel: "删除",
      }))
    )
      return;
    setDoc((prev) => {
      const next = cloneDoc(prev);
      next.providers = next.providers.filter((_, i) => i !== index);
      next.routing = pruneRoutingForProvider(next.routing, row.id);
      return next;
    });
    closeEditor();
    setDraft(blankProvider());
    setDraftApiKeys([]);
    setKeepStoredApiKey(false);
    setModels([]);
  }

  function toggleProviderEnabled(index: number, enabled: boolean) {
    setDoc((prev) => {
      const next = cloneDoc(prev);
      const row = next.providers[index];
      if (!row) return prev;
      next.providers[index] = { ...row, enabled };
      return next;
    });
    if (editing && editIndex === index) {
      setDraft((d) => ({ ...d, enabled }));
    }
  }

  async function testProvider(
    id: string,
    opts?: {
      quiet?: boolean;
      base_url?: string;
      api_key?: string;
      api_key_env?: string;
      kind?: string;
      request_method?: string;
    },
  ) {
    const quiet = Boolean(opts?.quiet);
    const pid = id.trim();
    if (!pid) {
      if (!quiet) pushConsoleToast("请先填写提供方 ID", "warn");
      return false;
    }
    if (!quiet) setTestBusy(pid);
    setTestHint((h) => ({ ...h, [pid]: "测试中…" }));
    try {
      const r = await postLlmProviderTest(pid, {
        base_url: opts?.base_url ?? "",
        api_key: opts?.api_key ?? "",
        api_key_env: opts?.api_key_env ?? "",
        kind: opts?.kind ?? "",
        request_method: opts?.request_method ?? "",
      });
      if (r.reachable) {
        const latency =
          r.latency_ms != null ? `，延迟 ${Math.round(r.latency_ms)}ms` : "";
        const disabledNote = r.enabled === false ? "（当前已禁用，仅探测）" : "";
        const hint = `可达${r.latency_ms != null ? ` ${Math.round(r.latency_ms)}ms` : ""}${disabledNote}`;
        setTestHint((h) => ({ ...h, [pid]: hint }));
        if (!quiet) pushConsoleToast(`「${pid}」连接成功${latency}${disabledNote}`, "ok");
        return true;
      }
      const detail = String(r.error || "").trim() || "不可达";
      setTestHint((h) => ({ ...h, [pid]: detail }));
      if (!quiet) pushConsoleToast(`「${pid}」连接失败：${detail}`, "err");
      return false;
    } catch (e) {
      const detail = axiosErrorDetail(e);
      setTestHint((h) => ({ ...h, [pid]: detail }));
      if (!quiet) pushConsoleToast(`「${pid}」测试失败：${detail}`, "err");
      return false;
    } finally {
      if (!quiet) setTestBusy("");
    }
  }

  function draftDiscoverOpts() {
    const flushedKeys = (apiKeysInputRef.current?.flush() ?? draftApiKeys)
      .map((k) => k.trim())
      .filter(Boolean);
    if (flushedKeys.length) setDraftApiKeys(flushedKeys);
    return {
      base_url: draft.base_url,
      api_key: flushedKeys[0] || "",
      api_key_env: useEnvVar ? draft.api_key_env : "",
      kind: draft.kind === "local" ? "local" : "remote",
      request_method: draft.request_method || "",
    };
  }

  async function testDraftProvider() {
    const id = draft.id.trim();
    const idError = (editIndex === null || id !== editOriginalId.trim())
      ? providerIdLengthError(id)
      : "";
    if (idError) {
      setEditErr(idError);
      return;
    }
    if (!id) {
      setEditErr("请先填写提供方 ID");
      pushConsoleToast("请先填写提供方 ID", "warn");
      return;
    }
    if (draft.kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程提供方需要填写 Base URL");
      pushConsoleToast("远程提供方需要填写 Base URL", "warn");
      return;
    }
    await testProvider(id, draftDiscoverOpts());
  }

  async function testAllProviders() {
    const targets = doc.providers.filter((p) => {
      const id = p.id.trim();
      if (!id) return false;
      if (p.enabled === false) return false;
      if (p.kind === "local") return true;
      return Boolean(p.base_url.trim());
    });
    if (!targets.length) {
      pushConsoleToast("暂无已启用的提供方可测", "warn");
      return;
    }
    setTestBusy("__all__");
    let okCount = 0;
    try {
      for (const provider of targets) {
        const ok = await testProvider(provider.id, {
          quiet: true,
          base_url: provider.base_url,
          api_key_env: provider.api_key_env,
          kind: provider.kind === "local" ? "local" : "remote",
          request_method: provider.request_method || "",
        });
        if (ok) okCount += 1;
      }
    } finally {
      setTestBusy("");
    }
    const total = targets.length;
    const failed = total - okCount;
    if (failed === 0) {
      pushConsoleToast(`全部连接成功（${okCount}/${total}）`, "ok");
    } else if (okCount === 0) {
      pushConsoleToast(`全部连接失败（0/${total}）`, "err");
    } else {
      pushConsoleToast(`连接测试完成：${okCount} 成功，${failed} 失败`, "warn");
    }
  }

  async function refreshModels() {
    const id = draft.id.trim();
    const idError = (editIndex === null || id !== editOriginalId.trim())
      ? providerIdLengthError(id)
      : "";
    if (idError) {
      setEditErr(idError);
      return;
    }
    if (!id) {
      setEditErr("请先填写提供方 ID");
      pushConsoleToast("请先填写提供方 ID", "warn");
      return;
    }
    if (draft.kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程提供方需要填写 Base URL");
      pushConsoleToast("远程提供方需要填写 Base URL", "warn");
      return;
    }
    await discoverModels(id, false);
  }

  async function discoverModels(id: string, automatic: boolean) {
    const request = ++discoveryId.current;
    setModelsBusy(true);
    setDiscoveryHint("");
    if (!automatic) setEditErr("");
    try {
      const r = automatic ? await fetchLlmProviderModels(id) : await fetchLlmProviderModels(id, draftDiscoverOpts());
      if (request !== discoveryId.current) return;
      if (!r.ok) {
        const detail = r.error || "读取可用模型失败";
        if (automatic) {
          setDiscoveryHint("自动读取失败，可手动刷新或输入模型名");
          return;
        }
        setEditErr(detail);
        setModels([]);
        setDeclaredInputs({});
        pushConsoleToast(`刷新模型列表失败：${detail}`, "err");
      } else {
        const list = r.models || [];
        setModels(list);
        setDeclaredInputs(r.capabilities || {});
        setDiscoveryHint(list.length ? `已发现 ${list.length} 个模型` : "未发现模型，可手动输入");
        setProviderModels((prev) => ({ ...prev, [id]: list }));
        if (!automatic) pushConsoleToast(
          list.length ? `已发现 ${list.length} 个模型` : "未发现可用模型",
          list.length ? "ok" : "warn",
        );
      }
    } catch (e) {
      if (request !== discoveryId.current) return;
      if (automatic) {
        setDiscoveryHint("自动读取失败，可手动刷新或输入模型名");
        return;
      }
      const detail = axiosErrorDetail(e);
      setEditErr(detail);
      pushConsoleToast(`刷新模型列表失败：${detail}`, "err");
    } finally {
      if (request === discoveryId.current) setModelsBusy(false);
    }
  }

  function loadTaskProviderModels(provider: LlmProviderRow | undefined) {
    if (!provider || providerModels[provider.id]) return;
    void fetchLlmProviderModels(provider.id, {
      base_url: provider.base_url,
      api_key_env: provider.api_key_env,
      kind: provider.kind === "local" ? "local" : "remote",
      request_method: provider.request_method || "",
    }).then((result) => {
      if (result.ok) setProviderModels((prev) => ({ ...prev, [provider.id]: result.models || [] }));
    }).catch(() => undefined);
  }

  function patchTaskTiers(patch: (prev: TaskTierState) => TaskTierState) {
    setDoc((prev) => applyTaskTiers(cloneDoc(prev), patch(foldTaskTiers(prev))));
  }

  function patchTaskRoutes(patch: (prev: TaskRoutesState) => TaskRoutesState) {
    setDoc((prev) => applyTaskRoutes(cloneDoc(prev), patch(foldTaskRoutes(prev))));
  }

  function updateTaskSlot(
    tier: "high" | "low",
    role: "primary" | "backup",
    patch: Partial<TierProviderSlot>,
  ) {
    patchTaskTiers((prev) => {
      const current = prev[tier][role];
      const nextSlot = { ...current, ...patch };
      if (
        Object.prototype.hasOwnProperty.call(patch, "providerId") &&
        patch.providerId !== current.providerId &&
        !Object.prototype.hasOwnProperty.call(patch, "model")
      ) {
        // 换提供方时清空模型，避免沿用上一提供方的模型名
        nextSlot.model = "";
      }
      return {
        ...prev,
        [tier]: {
          ...prev[tier],
          [role]: nextSlot,
        },
      };
    });
  }

  function updateRoutableTaskSlot(
    task: RoutableTask,
    role: "primary" | "backup",
    patch: Partial<TierProviderSlot>,
  ) {
    patchTaskRoutes((prev) => {
      const current = prev[task][role];
      const nextSlot = { ...current, ...patch };
      if (
        Object.prototype.hasOwnProperty.call(patch, "providerId") &&
        patch.providerId !== current.providerId &&
        !Object.prototype.hasOwnProperty.call(patch, "model")
      ) {
        nextSlot.model = "";
      }
      return {
        ...prev,
        [task]: {
          ...prev[task],
          [role]: nextSlot,
        },
      };
    });
  }

  function renderProviderModelSlot(opts: {
    providerId: string;
    model: string;
    providerAria: string;
    modelPlaceholder: string;
    onProviderChange: (providerId: string) => void;
    onModelChange: (model: string) => void;
    requiredCapability?: LlmProviderCapability;
  }) {
    const requiredCapability = opts.requiredCapability;
    const eligibleProviders = requiredCapability
      ? doc.providers.filter((provider) => provider.capabilities?.includes(requiredCapability))
      : doc.providers;
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
        <AiOptionSelect
          value={opts.providerId}
          onValueChange={(providerId) => {
            opts.onProviderChange(providerId);
            // update*Slot 换提供方时会先清空 model；此处按新提供方决定保留或维持清空
            opts.onModelChange(
              modelAfterProviderChange(providerId, opts.model, doc.providers, providerModels),
            );
            loadTaskProviderModels(doc.providers.find((p) => p.id === providerId));
          }}
          options={eligibleProviders.map((p) => ({
            value: p.id,
            label: p.enabled ? p.id : `${p.id} (停用)`,
          }))}
          placeholder="选择提供方"
          emptyLabel="（未指定）"
          ariaLabel={opts.providerAria}
        />
        <AiModelSelect
          value={opts.model}
          disabled={!opts.providerId}
          options={modelOptionsForProvider(opts.providerId)}
          presetOptions={providerCommonModels(opts.providerId, doc.providers)}
          placeholder={opts.modelPlaceholder}
          onValueChange={opts.onModelChange}
        />
      </div>
    );
  }

  function renderRoutableTaskCard(task: RoutableTask, className?: string, hideHeader = false) {
    const meta = TASK_ROUTE_META[task];
    const slot = taskRoutes[task];
    return (
      <TierCard
        key={task}
        kind={meta.kind}
        title={meta.title}
        description={meta.description}
        className={className}
        hideHeader={hideHeader}
        // 后台任务未指定时沿用全局兜底，属正常状态，不标红
        primaryInvalid={!slot.primary.providerId}
        primary={renderProviderModelSlot({
          providerId: slot.primary.providerId,
          model: slot.primary.model,
          providerAria: `${meta.title}主提供方`,
          modelPlaceholder: "任务模型（可空）",
          requiredCapability: meta.capability,
          onProviderChange: (providerId) => updateRoutableTaskSlot(task, "primary", { providerId }),
          onModelChange: (model) => updateRoutableTaskSlot(task, "primary", { model }),
        })}
        backup={renderProviderModelSlot({
          providerId: slot.backup.providerId,
          model: slot.backup.model,
          providerAria: `${meta.title}备用提供方`,
          modelPlaceholder: "备用模型（可空）",
          requiredCapability: meta.capability,
          onProviderChange: (providerId) => updateRoutableTaskSlot(task, "backup", { providerId }),
          onModelChange: (model) => updateRoutableTaskSlot(task, "backup", { model }),
        })}
      />
    );
  }

  function patchLocalTiers(patch: (prev: LocalTierState) => LocalTierState) {
    setLocalDoc((prev) => applyLocalTiers(prev, patch(foldLocalTiers(prev))));
  }

  function modelOptionsForProvider(providerId: string): string[] {
    return listModelsForProvider(providerId, doc.providers, providerModels);
  }

  const selectedPreset =
    draft.kind === "local" ? "custom" : findPresetByBaseUrl(draft.base_url)?.id ?? "custom";

  const activeTabMeta = PROVIDER_TABS.find((t) => t.id === tab) || PROVIDER_TABS[0];

  const chromeMiddle = useMemo(
    () => (
      <>
        {!workspaceNavigation ? <ChromeField label="接入分区" icon={Layers}>
          <Select
            value={tab}
            disabled={saving}
            onValueChange={(v) => {
              preserveShellMainScroll(() => setTab(v as Tab));
            }}
          >
            <SelectTrigger aria-label="接入分区" className={CHROME_SELECT_TRIGGER}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              {PROVIDER_TABS.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  <ChromeOptionLabel icon={t.icon}>{t.label}</ChromeOptionLabel>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ChromeField> : null}
        {tab === "upstream" ? (
          <ChromeField label="费用币种">
            <AiOptionSelect
              className="h-9 min-h-9 w-[7.5rem] shrink-0 sm:w-[8.5rem]"
              value={normalizeDrawCostCurrency(doc.routing.cost_currency)}
              onValueChange={(v) => {
                setDoc((prev) => {
                  const next = cloneDoc(prev);
                  next.routing = {
                    ...next.routing,
                    cost_currency: normalizeDrawCostCurrency(v),
                  };
                  return next;
                });
              }}
              options={COST_CURRENCY_OPTIONS}
              placeholder="币种"
              allowEmpty
              emptyLabel="未设置"
            />
          </ChromeField>
        ) : null}

      </>
    ),
    [tab, doc.routing.cost_currency, saving, setTab, workspaceNavigation],
  );

  /** 标题旁的操作按当前接入分区标明保存或测试范围 */
  const chromeTrailing = useMemo(() => {
    if (tab === "runtime") return null;
    if (tab === "routing") {
      if (workspaceNavigation) return null;
      return (
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Save}
          iconMotion="scale"
          disabled={!localDirty || localSaving}
          onClick={() => void saveLocal()}
        >
          {localSaving ? "保存中…" : "保存 Ollama 分档"}
        </Button>
      );
    }
    if (tab === "tasks" || dirty || saving) {
      return (
        <Button
          type="button"
          size="sm"
          className="shrink-0"
          icon={Save}
          iconMotion="scale"
          disabled={!dirty || saving || embeddingReferenceReviewRequired}
          onClick={() => void saveProviders()}
        >
          {saving ? "保存中…" : tab === "tasks" ? "保存任务编排" : "保存提供方"}
        </Button>
      );
    }
    if (doc.providers.length === 0) return null;
    return (
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        icon={Unplug}
        variant={workspaceNavigation ? "outline" : "default"}
        aria-label={testBusy === "__all__" ? "正在测试所有提供方" : "测试所有提供方"}
        title="测试所有提供方"
        disabled={Boolean(testBusy)}
        onClick={() => void testAllProviders()}
      >
        <span className={workspaceNavigation ? "hidden sm:inline" : undefined}>
          {testBusy === "__all__" ? "测试中…" : "测试所有提供方"}
        </span>
      </Button>
    );
  }, [
    tab,
    localDirty,
    localSaving,
    dirty,
    saving,
    testBusy,
    workspaceNavigation,
    doc.providers.length,
    embeddingReferenceReviewRequired,
  ]);

  const chromeRefresh = useCallback(async () => {
    if (saving || localSaving) return;
    if (
      (dirty || localDirty || providerDraftDirty) &&
      !(await confirm({
        title: "刷新并丢弃未保存草稿？",
        subtitle: "刷新会重新载入提供方与 Ollama 分档配置",
        confirmLabel: "刷新并丢弃",
        confirmVariant: "default",
      }))
    ) {
      return;
    }
    closeEditor();
    await Promise.all([load(), qc.invalidateQueries({ queryKey: ["llm-model-admin"] })]);
  }, [qc, saving, localSaving, dirty, localDirty, providerDraftDirty, confirm, closeEditor]);

  useRegisterAiConfigChrome({
    middle: workspaceNavigation && tab !== "upstream" ? null : chromeMiddle,
    trailing: chromeTrailing,
    onRefresh: chromeRefresh,
  });

  if (loading) {
    return (
      <>
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">正在加载配置...</CardContent>
        </Card>
        {confirmDialog}
      </>
    );
  }

  const workspaceSidebar = workspaceNavigation ? (
    <aside className="llm-provider-workspace__rail" aria-label="提供方与本地运行">
      <ProviderWorkspaceDirectory
        providers={doc.providers}
        selectedIndex={tab === "upstream" && editing ? editIndex : null}
        creating={tab === "upstream" && editing && editIndex === null}
        busy={saving || localSaving}
        onChoose={(index) => {
          if (tab === "upstream") void openEdit(index);
          else setTab("upstream", { llmProviderId: doc.providers[index]?.id });
        }}
        onAdd={() => {
          if (tab === "upstream") void openAdd();
          else setTab("upstream", { llmCreateProvider: true });
        }}
      />
      <Card className="llm-provider-workspace__ollama-card">
        <button type="button" className="llm-provider-workspace__ollama-entry" aria-pressed={ollamaPane}
          disabled={saving || localSaving}
          onClick={() => { if (!ollamaPane) setTab("runtime"); }}>
          <Cpu size={19} aria-hidden="true" />
          <span className="min-w-0"><strong>Ollama 运行</strong></span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </Card>
    </aside>
  ) : null;

  const visibleLibraryModels = (draft.models || []).filter((model) =>
    model.name.toLowerCase().includes(librarySearch.trim().toLowerCase()),
  );
  const term = providerSearch.trim().toLowerCase();
  const matchesProvider = (provider: LlmProviderRow) =>
    [provider.id, provider.default_model, provider.base_url].some((value) => value?.toLowerCase().includes(term));

  const dependentTasks = editOriginalId ? routingOverview.filter((row) =>
    row.assignedProvider === editOriginalId || row.candidates.some((candidate) => candidate.providerId === editOriginalId),
  ) : [];

  function openRoutingOverview() {
    preserveShellMainScroll(() => {
      setTasksViewMode("overview");
      setTab("tasks");
    });
  }

  const statusPending = workspaceNavigation && editIndex !== null && draft.enabled !== doc.providers[editIndex]?.enabled;
  const providersFileName = doc.providers_file
    ? doc.providers_file.replace(/\\/g, "/").split("/").pop() || doc.providers_file
    : "";

  return (
    <div className="console-panel-stack">
      {embeddingReferenceReviewRequired ? (
        <section className="flex flex-wrap items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="alert">
          <div className="min-w-0 flex-1">
            <p className="font-medium">提供方名称已改，但 Embedding 引用未确认</p>
            <p className="mt-1 text-muted-foreground">
              请在新标签页打开「AI 配置 → 记忆与向量」检查 Embedding 线路；返回此页确认前，提供方保存会被阻断
            </p>
          </div>
          <Button asChild type="button" size="sm" variant="outline">
            <Link to="/ai/config/memory" target="_blank" rel="noreferrer">
              在新标签页核对 Embedding 线路
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              persistEmbeddingReferenceReviewRequired(false);
              setEmbeddingReferenceReviewRequired(false);
              setSaveNotice({ message: "已确认向量设置所用的提供方，可以继续保存", failed: false });
            }}
          >
            已核对 Embedding 线路
          </Button>
        </section>
      ) : null}
      {saveNotice ? (
        <p
          className={saveNotice.failed ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
          role={saveNotice.failed ? "alert" : "status"}
          aria-live={saveNotice.failed ? "assertive" : "polite"}
        >
          {saveNotice.message}
        </p>
      ) : null}
      {err ? <p className="text-sm text-destructive" role="alert">{err}</p> : null}

      {tab === "upstream" ? (
        <div className={cn("llm-provider-workspace", workspaceNavigation && "llm-provider-workspace--directory")}
          data-has-editor={workspaceNavigation || editing || doc.providers.length > 0}>
          {workspaceNavigation ? workspaceSidebar : <Card className="llm-provider-workspace__list">
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <AiSectionHeader
                  icon={Cloud}
                  title="模型提供方"
                  lead="选择提供方，管理连接与模型"
                />
                <div className="flex shrink-0 items-center gap-2 pt-0.5">
                  <span className="text-xs tabular-nums text-muted-foreground">{doc.providers.length} 个</span>
                  {dirty ? <Badge variant="warn">未保存</Badge> : null}
                </div>
              </div>
              <Link
                to="/ai/config/tools?panel=search"
                className="w-fit text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                配置 Bot 联网搜索
              </Link>
            </CardHeader>
            <CardContent className="llm-provider-workspace__items grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {doc.providers.length ? (
                <div className="llm-provider-workspace__list-tools">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                    <Input type="search" className="pl-9" aria-label="搜索提供方" placeholder="搜索名称、模型或地址"
                      value={providerSearch} onChange={(event) => setProviderSearch(event.target.value)} />
                  </div>
                  <Button type="button" size="sm" variant="secondary" icon={Plus} disabled={saving} onClick={openAdd}>
                    添加提供方
                  </Button>
                </div>
              ) : null}
              {term && !doc.providers.some(matchesProvider) ? (
                <p className="llm-provider-workspace__no-results text-sm text-muted-foreground" role="status">
                  没有符合条件的提供方
                </p>
              ) : null}
              {doc.providers.map((p, index) => (
                <div
                  key={p.id}
                  role="button"
                  aria-pressed={editIndex === index && editing}
                  data-desktop-filtered={!matchesProvider(p)}
                  tabIndex={0}
                  className={cn(
                    "llm-provider-workspace__row min-w-0 cursor-pointer overflow-hidden rounded-pallas-lg border p-4 text-left transition-colors",
                    editIndex === index && editing
                      ? "border-primary bg-primary/10"
                      : "border-pallas-border hover:border-primary/50",
                  )}
                  onClick={() => openEdit(index)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openEdit(index);
                    }
                  }}
                >
                  <div className="llm-provider-workspace__row-heading mb-3 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {p.kind === "local" ? (
                        <HardDrive className="size-5 shrink-0" />
                      ) : (
                        <Cloud className="size-5 shrink-0" />
                      )}
                      <span className="min-w-0 truncate font-medium">{p.id}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        title={`复制 ${p.id} 为新提供方`}
                        aria-label={`复制 ${p.id} 为新提供方`}
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateProvider(index);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <Copy className="size-4" />
                      </Button>
                      <Switch
                        checked={p.enabled}
                        aria-label={`${p.id} 启用`}
                        disabled={saving}
                        onCheckedChange={(checked) => toggleProviderEnabled(index, checked)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      />
                    </div>
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {p.base_url || "本地推理端点"}
                  </div>
                  <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="max-w-full truncate font-medium text-foreground" title={p.default_model || undefined}>
                      {p.default_model || "无默认模型"}
                    </span>
                    {p.capabilities?.length ? (
                      <span>{p.capabilities.map((cap) => LLM_PROVIDER_CAPABILITIES.find((c) => c.id === cap)?.label ?? cap).join("、")}</span>
                    ) : null}
                    {p.kind !== "local" && !p.api_key_set && !String(p.api_key_env || "").trim() ? (
                      <Badge variant="warn">未配置密钥</Badge>
                    ) : null}
                    {p.api_key_hints?.length ? (
                      <span className="min-w-0 break-all" title={`已保存密钥：${p.api_key_hints.join(" · ")}`}>
                        密钥 {p.api_key_hints.join(" · ")}
                      </span>
                    ) : null}
                    {testHint[p.id] ? (
                      <span className="max-w-full min-w-0 whitespace-normal break-all leading-snug" role="status">
                        {testHint[p.id]}
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
              {!doc.providers.length ? (
                <div className="col-span-full">
                  <Button type="button" icon={Plus} onClick={openAdd}>
                    添加提供方
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  className={cn(
                    "llm-provider-workspace__add-tile p-4 rounded-pallas-lg border-2 border-dashed transition-all text-left",
                    editing && editIndex === null
                      ? "border-primary bg-primary/10"
                      : "border-pallas-border hover:border-primary/50",
                  )}
                  onClick={openAdd}
                >
                  <Plus className="mb-3 size-5" />
                  <div className="font-medium">添加提供方</div>
                  <div className="mt-1 text-xs text-muted-foreground">新增配置</div>
                </button>
              )}
            </CardContent>
          </Card>}

          {editing || doc.providers.length > 0 ? <Card className="llm-provider-workspace__editor">
            {!editing ? (
              <CardContent className="flex min-h-60 items-center justify-center text-sm text-muted-foreground">
                请选择提供方或点击添加
              </CardContent>
            ) : (
              <>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <CardTitle className="flex items-center gap-2">
                        {editIndex === null ? <Plus className="size-5 shrink-0" /> : draft.kind === "local"
                          ? <HardDrive className="size-5 shrink-0" aria-hidden />
                          : <Cloud className="size-5 shrink-0" aria-hidden />}
                        <span className="min-w-0 break-words">
                          {editIndex === null ? "新增提供方" : workspaceNavigation ? (draft.id || "未命名提供方") : `编辑 ${draft.id}`}
                        </span>
                      </CardTitle>
                      <CardDescription className="break-all">
                        {workspaceNavigation && editIndex !== null
                          ? draft.kind === "local" ? "本机 Ollama" : draft.base_url || "未填写接口地址"
                          : draft.kind === "local" ? "配置本地 Ollama 接口地址" : "配置云端大模型接口与密钥"}
                      </CardDescription>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge size="compact" variant={statusPending ? "pending" : draft.enabled ? "success" : "secondary"}>
                        {statusPending
                          ? draft.enabled ? "待启用" : "待停用"
                          : draft.enabled ? "已启用" : "已停用"}
                      </Badge>
                      {editIndex !== null ? (
                        <span className="llm-provider-workspace__editor-more">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="icon" variant="ghost" icon={MoreHorizontal} aria-label="更多提供方操作" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {workspaceNavigation ? (
                                <>
                                  <DropdownMenuItem disabled={saving} onSelect={() => setDraft((provider) => ({ ...provider, enabled: !provider.enabled }))}>
                                    {draft.enabled ? "停用提供方" : "启用提供方"}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem disabled={saving} onSelect={() => void duplicateProvider(editIndex)}>
                                    <Copy className="mr-2 size-4" />复制为新提供方
                                  </DropdownMenuItem>
                                </>
                              ) : null}
                              <DropdownMenuItem disabled={saving} onSelect={() => void removeProvider(editIndex)}>
                                <Trash2 className="mr-2 size-4 text-destructive" />删除提供方
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </span>
                      ) : null}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {editErr ? <p className="text-destructive">{editErr}</p> : null}
                  {workspaceNavigation && editIndex !== null && testHint[editOriginalId]
                    ? <p className="break-words text-xs text-muted-foreground" role="status">{testHint[editOriginalId]}</p>
                    : null}
                  <SegTabs
                    ariaLabel="提供方配置视图"
                    tone="inset"
                    size="toolbar"
                    listClassName="max-[560px]:w-full"
                    value={providerView}
                    onValueChange={(value) => setProviderView(value === "library" ? "library" : "connection")}
                    options={workspaceNavigation && editIndex !== null ? [
                      { value: "library", label: "模型列表" },
                      { value: "connection", label: "连接与密钥" },
                    ] : [
                      { value: "connection", label: "连接配置" },
                      { value: "library", label: "模型库" },
                    ]}
                  >
                    <TabsContent value="connection" forceMount hidden={providerView !== "connection"} className="space-y-4">
                  <div className="llm-provider-workspace__connection-guide">
                    {editIndex === null ? (
                      <p className="text-xs text-muted-foreground">填好地址和密钥后先测试连接，保存后再为任务分配模型</p>
                    ) : dependentTasks.length ? (
                      <details className="min-w-0 text-xs">
                        <summary className="cursor-pointer font-medium">被 {dependentTasks.length} 项任务引用（含备用）</summary>
                        <p className="mt-2 break-words text-muted-foreground">{dependentTasks.map(({ task }) => TASK_ROUTE_META[task].title).join(" · ")}</p>
                        <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={openRoutingOverview}>查看任务线路</Button>
                      </details>
                    ) : <p className="text-xs text-muted-foreground">未出现在当前任务线路中</p>}
                    <Button type="button" size="sm" variant="outline" icon={Unplug} disabled={Boolean(testBusy)} onClick={() => void testDraftProvider()}>
                      {testBusy ? "测试中…" : "测试连接"}
                    </Button>
                  </div>

                  <ProviderConnectionSection title="提供方">
                  <div className="space-y-2">
                    <Label className="font-semibold">类型</Label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1 gap-2"
                        variant={draft.kind !== "local" ? "default" : "outline"}
                        icon={Cloud}
                        onClick={() =>
                          setDraft((d) =>
                            d.kind === "local"
                              ? { ...d, kind: "remote", base_url: d.base_url || "https://api.openai.com/v1" }
                              : d,
                          )
                        }
                      >
                        服务商
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="flex-1 gap-2"
                        variant={draft.kind === "local" ? "default" : "outline"}
                        icon={HardDrive}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            kind: "local",
                            // 切到本地时丢掉云端预设地址，避免误连；已有本机地址则保留
                            base_url: findPresetByBaseUrl(d.base_url) ? "" : d.base_url,
                          }))
                        }
                      >
                        本地
                      </Button>
                    </div>
                    {draft.kind !== "local" ? (
                      <div className="llm-provider-presets flex flex-wrap gap-1.5 pt-0.5" role="group" aria-label="服务商预设">
                        {LLM_PROVIDER_PRESETS.filter((p) => p.id !== "custom").map((p) => (
                          <Button
                            key={p.id}
                            type="button"
                            size="sm"
                            className="llm-choice-control h-8 px-3 text-xs"
                            variant={selectedPreset === p.id ? "default" : "outline"}
                            aria-pressed={selectedPreset === p.id}
                            onClick={() => applyPreset(p.id)}
                          >
                            {p.label}
                          </Button>
                        ))}
                        <Button
                          type="button"
                          size="sm"
                          className="llm-choice-control h-8 px-3 text-xs"
                          variant={selectedPreset === "custom" ? "default" : "outline"}
                          aria-pressed={selectedPreset === "custom"}
                          onClick={() => applyPreset("custom")}
                        >
                          自定义
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label className="font-semibold" htmlFor="llm-provider-id">
                      配置名称
                    </Label>
                    <Input
                      id="llm-provider-id"
                      value={draft.id}
                      maxLength={PROVIDER_ID_MAX_LENGTH}
                      placeholder={draft.kind === "local" ? "例如 local / ollama" : "例如 deepseek / openai"}
                      onChange={(e) => setDraft((d) => ({ ...d, id: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">最多 {PROVIDER_ID_MAX_LENGTH} 个字符</p>
                    {editIndex !== null && draft.id.trim() !== editOriginalId.trim() ? (
                      <p className="text-xs text-muted-foreground">
                        保存后路由与引用会一并改为新名称
                      </p>
                    ) : null}
                  </div>

                  </ProviderConnectionSection>

                  <ProviderConnectionSection title="连接地址">
                  <div className="space-y-2">
                    <Label className="font-semibold" htmlFor="llm-provider-base">
                      {draft.kind === "local" ? "Ollama 地址" : "API 基础 URL"}
                    </Label>
                    <Input
                      id="llm-provider-base"
                      list="llm-provider-base-suggestions"
                      value={draft.base_url}
                      placeholder={
                        draft.kind === "local"
                          ? "http://127.0.0.1:11434"
                          : "https://api.openai.com/v1"
                      }
                      className={
                        draft.kind !== "local" && baseUrlHasTrailingSlash(draft.base_url)
                          ? "border-destructive text-destructive focus-visible:ring-destructive/30"
                          : undefined
                      }
                      onChange={(e) => setDraft((d) => ({ ...d, base_url: e.target.value }))}
                    />
                    <datalist id="llm-provider-base-suggestions">
                      {(draft.kind === "local"
                        ? LLM_LOCAL_BASE_URL_SUGGESTIONS
                        : LLM_BASE_URL_SUGGESTIONS
                      ).map((url) => (
                        <option key={url} value={url} />
                      ))}
                    </datalist>
                    {draft.kind === "local" ? (
                      <p className="text-xs text-muted-foreground">直连本地 Ollama 服务</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        未填写接口路径时会补 /v1；若提供方要求 /v4 或 /openai 等路径，请填写完整地址
                      </p>
                    )}
                    {draft.kind !== "local" && baseUrlHasTrailingSlash(draft.base_url) ? (
                      <p className="flex items-center gap-1 text-xs text-destructive">
                        <AlertTriangle className="size-3.5 shrink-0" />
                        Base URL 末尾带有斜杠「/」，可能导致请求失败，建议移除
                      </p>
                    ) : null}
                  </div>

                  </ProviderConnectionSection>

                  {draft.kind !== "local" ? (
                    <ProviderConnectionSection title="身份验证">
                      {!useEnvVar ? (
                        <div className="space-y-2">
                            <Label className="flex items-center gap-2 font-semibold">
                            <Key className="size-4" />
                            API 密钥
                          </Label>
                          <TagsInput
                            ref={apiKeysInputRef}
                            variant="embedded"
                            sortable
                            showPrimaryBadge
                            value={draftApiKeys}
                            onPendingChange={setApiKeyDraftPending}
                            readOnlyValues={keepStoredApiKey ? draft.api_key_hints : []}
                            onChange={(keys) => {
                              setDraftApiKeys(keys);
                              if (keys.some((k) => k.trim())) setKeepStoredApiKey(false);
                            }}
                            placeholder={
                              keepStoredApiKey
                                ? "已保存密钥，留空则保留；输入新密钥后回车替换"
                                : "输入 API 密钥后回车添加"
                            }
                          />
                          <p className="text-xs text-muted-foreground">
                            {keepStoredApiKey
                              ? `已保存密钥${draft.api_key_hints?.length ? `（${draft.api_key_hints.join(" · ")}）` : ""}，留空保存不会清空`
                              : "可以拖动调整密钥顺序；优先使用第一把，失败时按顺序尝试备用密钥"}
                          </p>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between gap-3">
                        <Label htmlFor="llm-provider-env" className="text-muted-foreground">
                          使用环境变量存放密钥
                        </Label>
                        <Switch id="llm-provider-env" checked={useEnvVar} onCheckedChange={setUseEnvVar} />
                      </div>
                      {useEnvVar ? (
                        <div className="space-y-2">
                          <Label className="font-semibold" htmlFor="llm-provider-env-name">
                            环境变量名
                          </Label>
                          <Input
                            id="llm-provider-env-name"
                            value={draft.api_key_env}
                            placeholder="OPENAI_API_KEY"
                            onChange={(e) => setDraft((d) => ({ ...d, api_key_env: e.target.value }))}
                          />
                        </div>
                      ) : null}
                    </ProviderConnectionSection>
                  ) : null}

                  {draft.kind !== "local" ? (
                    <details className="llm-model-library__advanced llm-provider-form-group llm-provider-form-group--advanced">
                      <summary className="llm-provider-form-group__heading"><ChevronDown className="size-3.5" aria-hidden />连接高级选项</summary>
                    <div className="space-y-2">
                      <Label className="font-semibold" htmlFor="llm-provider-request-method">
                        请求方式
                      </Label>
                      <Select
                        value={draft.request_method || "chat_completions"}
                        onValueChange={(value) => setDraft((d) => ({ ...d, request_method: value }))}
                      >
                        <SelectTrigger id="llm-provider-request-method">
                          <SelectValue placeholder="Chat Completions" />
                        </SelectTrigger>
                        <SelectContent>
                          {LLM_PROVIDER_REQUEST_METHODS.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    </details>
                  ) : null}
                    </TabsContent>
                    <TabsContent value="library" className="space-y-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-1">
                        <h3 className="font-semibold">已注册模型 <span className="text-xs font-normal tabular-nums text-muted-foreground">{draft.models?.length ?? 0} 个</span></h3>
                        <p className="text-xs text-muted-foreground">当前提供方 · {draft.id || "未命名"}</p>
                      </div>
                      <div className="llm-model-library__toolbar">
                        <Input type="search" aria-label="搜索已注册模型" placeholder="搜索已注册模型" value={librarySearch}
                          onChange={(event) => setLibrarySearch(event.target.value)} />
                        <div className="llm-model-library__discovery">
                          <AiModelSelect value={registeredModelDraft}
                            options={modelDiscoveryOptionsForProvider(draft.id, [draft], { [draft.id]: models })}
                            presetOptions={providerCommonModels(draft.id, [draft])}
                            isFetching={modelsBusy} onDiscover={() => void refreshModels()}
                            placeholder="选择或输入模型名以添加" onValueChange={registerProviderModel} />
                          {modelsBusy ? (
                            <p role="status" className="llm-model-library__discovery-status">正在读取模型列表…</p>
                          ) : Object.keys(declaredInputs).length > 0 ? (
                            <details key={draft.id} className="llm-model-library__discovery-details">
                              <summary title="由上游声明，非实际测试结果">
                                <span role="status" className="llm-model-library__discovery-status">{discoveryHint || `已发现 ${models.length} 个模型`}</span>
                                <span className="llm-model-library__discovery-toggle">
                                  上游输入能力
                                  {Object.keys(declaredInputs).length !== models.length && <span> · {Object.keys(declaredInputs).length}</span>}
                                  <ChevronDown size={14} aria-hidden="true" />
                                </span>
                              </summary>
                              <ul className="llm-model-library__discovery-list" aria-label="上游声明的输入能力">
                                {Object.entries(declaredInputs).map(([name, caps]) => (
                                  <li key={name}>
                                    <span className="llm-model-library__discovery-name">{name}</span>
                                    <span className="llm-model-library__discovery-caps">
                                      {LLM_PROVIDER_CAPABILITIES.filter((cap) => caps.includes(cap.id)).map((cap) => {
                                        const Icon = { text: Type, image: ImageIcon, audio: AudioLines, video: Video }[cap.id];
                                        return <Badge key={cap.id} variant="outline" size="compact"><Icon size={12} aria-hidden="true" />{cap.label}</Badge>;
                                      })}
                                      {!LLM_PROVIDER_CAPABILITIES.some((cap) => caps.includes(cap.id)) && <span className="text-muted-foreground">未声明</span>}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </details>
                          ) : (
                            <>
                              {discoveryHint && <p role="status" className="llm-model-library__discovery-status">{discoveryHint}</p>}
                              {models.length > 0 && <p className="llm-model-library__discovery-status">上游未声明输入能力，可在注册后手动设置</p>}
                            </>
                          )}
                        </div>
                      </div>
                      {!draft.models?.length ? (
                        <p className="llm-model-library__empty text-xs text-muted-foreground">还没有注册模型；可以输入已有模型名，也可以先从提供方拉取列表</p>
                      ) : null}
                      {draft.models?.length && !visibleLibraryModels.length ? (
                        <p className="llm-model-library__empty text-xs text-muted-foreground" role="status">没有匹配的已注册模型</p>
                      ) : null}
                      {visibleLibraryModels.length > 0 && (
                      <div className="llm-model-library__list-shell">
                      <div className="llm-model-library__column-headings" aria-hidden="true">
                        <span>模型 / 能力</span>
                        <span>计费</span>
                        <span>操作</span>
                      </div>
                      <ul aria-label="已注册模型" className="llm-model-library__list">
                        {visibleLibraryModels.map((model) => {
                          const isDefault = model.name === draft.default_model;
                          const rules = model.pricing_rules || [];
                          return (
                            <li key={model.model_id || model.name} className="llm-model-library__row">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="break-all font-mono text-xs font-medium">{model.name}</span>
                                  {isDefault && <span className="text-xs text-muted-foreground">默认</span>}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                  {(model.capabilities || []).map((cap) => LLM_PROVIDER_CAPABILITIES.find((item) => item.id === cap)?.label ?? cap).join("、") || "未单独设置能力"}
                                  {model.model_effort ? ` · ${LLM_PROVIDER_MODEL_EFFORTS.find((item) => item.id === model.model_effort)?.label ?? model.model_effort}` : ""}
                                </p>
                              </div>
                              <p className="min-w-0 break-words text-xs text-muted-foreground">
                                <span className="sr-only">计费：</span>
                                {rules.length > 1 ? `${rules.length} 条价格规则` : rules[0] ? formatPricingRuleSummary(rules[0], doc.routing.cost_currency || "") : "未单独配置价格"}
                              </p>
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button type="button" variant="outline" size="sm" icon={Pencil} aria-label={`编辑模型 ${model.name}`}>编辑</Button>
                                </DialogTrigger>
                                <DialogContent className="llm-model-library__dialog llm-model-library__dialog--price-sequence">
                                  <DialogHeader className="llm-model-library__dialog-header">
                                    <p aria-hidden="true" className="llm-model-library__dialog-kicker">模型库 <span aria-hidden="true">/</span> {draft.id}</p>
                                    <DialogTitle className="llm-model-library__dialog-title">
                                      <span className="sr-only">编辑模型：</span>{model.name}
                                    </DialogTitle>
                                    <DialogDescription>更改暂存在草稿，返回模型库后保存提供方才会生效</DialogDescription>
                                  </DialogHeader>
                                  <div className="min-h-0 space-y-3 overflow-y-auto px-0.5 py-1">
                                    <div className="llm-model-library__editor-grid">
                                      <section aria-label="模型信息与能力" className="llm-model-library__setting-group">
                                        <div className="llm-model-library__dialog-context llm-model-price-sequence__heading">
                                          <h4>模型</h4>
                                          {isDefault ? <span className="text-xs font-medium text-muted-foreground">默认调用模型</span> : (
                                            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft((d) => ({ ...d, default_model: model.name }))}>设为默认</Button>
                                          )}
                                        </div>
                                        <dl className="llm-model-price-sequence__identity">
                                          <dt>提供方</dt><dd>{draft.id}</dd>
                                          <dt>模型标识符</dt><dd className="font-mono">{model.name}</dd>
                                        </dl>
                                        <h4 className="llm-model-price-sequence__heading">模型能力</h4>
                                        <div className="space-y-2">
                                          <Label className="text-xs font-semibold">支持的输入</Label>
                                          <div className="flex flex-wrap gap-1.5">
                                            {LLM_PROVIDER_CAPABILITIES_EDITABLE.map((cap) => {
                                              const active = (model.capabilities || []).includes(cap.id);
                                              return (
                                                <Button
                                                  key={cap.id}
                                                  type="button"
                                                  size="sm"
                                                  className="llm-model-library__capability"
                                                  variant={active ? "default" : "outline"}
                                                  aria-pressed={active}
                                                  onClick={() => setRegisteredModelCapability(model.name, cap.id)}
                                                >
                                                  <Check className="llm-model-library__capability-check" aria-hidden />
                                                  {cap.label}
                                                </Button>
                                              );
                                            })}
                                          </div>
                                          <p className="text-xs text-muted-foreground">{(model.capabilities || []).length
                                            ? "此模型使用上面的能力设置"
                                            : `未单独指定，沿用提供方${(draft.capabilities || []).length ? "：" + (draft.capabilities || []).map((cap) => LLM_PROVIDER_CAPABILITIES.find((item) => item.id === cap)?.label ?? cap).join("、") : "默认设置"}`}</p>
                                        </div>
                                        <details className="llm-model-library__advanced llm-model-library__rule">
                                          <summary><ChevronDown className="size-3.5" aria-hidden />进阶参数
                                            {model.model_effort ? <span className="text-muted-foreground">· 思考强度已单独设置</span> : null}
                                          </summary>
                                          <div className="space-y-2">
                                            <Label className="text-xs font-semibold">模型思考强度</Label>
                                            <Select
                                              value={model.model_effort || "default"}
                                              onValueChange={(value) => setRegisteredModelEffort(model.name, value)}
                                            >
                                              <SelectTrigger className="h-8 text-xs" aria-label="模型思考强度">
                                                <SelectValue placeholder="沿用提供方" />
                                              </SelectTrigger>
                                              <SelectContent>
                                                {LLM_PROVIDER_MODEL_EFFORTS.map((item) => (
                                                  <SelectItem key={item.id || "default"} value={item.id || "default"}>
                                                    {item.id ? item.label : `沿用提供方${draft.model_effort ? "：" + (LLM_PROVIDER_MODEL_EFFORTS.find((preset) => preset.id === draft.model_effort)?.label ?? draft.model_effort) : "默认"}`}
                                                  </SelectItem>
                                                ))}
                                              </SelectContent>
                                            </Select>
                                          </div>
                                        </details>
                                      </section>
                                      <section aria-label="计费规则" className="llm-model-library__setting-group">
                                        <div className="llm-model-library__price-heading llm-model-price-sequence__heading">
                                          <div>
                                            <h4>价格</h4>
                                          </div>
                                          <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                              <Button type="button" size="sm" variant="outline" icon={Plus}>添加价格</Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                              <DropdownMenuItem onSelect={() => addPricingRule(model.name, "token")}>按 Token 添加</DropdownMenuItem>
                                              <DropdownMenuItem onSelect={() => addPricingRule(model.name, "per_request")}>按次添加</DropdownMenuItem>
                                            </DropdownMenuContent>
                                          </DropdownMenu>
                                        </div>
                                        {!rules.length && <p className="llm-model-library__empty text-xs text-muted-foreground">还没有单独的价格规则；可按 Token 或按次添加</p>}
                                        {rules.map((rule, index) => {
                                          const priceCurrency = normalizeDrawCostCurrency(doc.routing.cost_currency);
                                          const timeRanges = rangesOf(rule);
                                          const hasTokenLimit = Boolean(rule.input_tokens_min || rule.input_tokens_max);
                                          const hasCondition = hasTokenLimit || timeRanges.length > 0;
                                          const basisId = `llm-price-${formPriceHintId}-${encodeURIComponent(model.name)}-${index}`;
                                          return (
                                          <section key={rule.id} className="llm-model-library__price-rule text-xs text-muted-foreground" aria-label={`价格规则 ${index + 1}`}>
                                            <div className="llm-model-price-rule__head">
                                              <div className="llm-model-price-rule__identity">
                                                <span className="llm-model-price-sequence__rule-title font-medium text-foreground">
                                                  {hasCondition ? "条件价格" : "默认价格"}
                                                </span>
                                                <Select value={rule.kind} onValueChange={(value) => setPricingRuleKind(model.name, rule.id, value as LlmProviderPricingRule["kind"])}>
                                                <SelectTrigger aria-label={`规则 ${index + 1} 计费方式`} className="h-8 min-w-0 w-28 text-xs"><SelectValue /></SelectTrigger>
                                                <SelectContent><SelectItem value="token">按 Token</SelectItem><SelectItem value="per_request">按次</SelectItem></SelectContent>
                                              </Select>
                                              </div>
                                              <Button type="button" size="sm" variant="ghost" className="llm-model-price-rule__remove h-7 px-2 text-xs" icon={Trash2} aria-label={`删除价格规则 ${index + 1}`} onClick={() => removePricingRule(model.name, rule.id)}>删除</Button>
                                            </div>
                                            <p id={basisId} className="llm-model-price-basis">
                                              {rule.kind === "per_request" ? "按每次请求计价" : "按每百万 Token 计价"}
                                              {!priceCurrency ? " · 未设置币种" : ""}
                                            </p>
                                            {rule.kind === "per_request" ? (
                                              <ModelPriceField currency={priceCurrency} basisId={basisId} label="每次请求单价" value={rule.price_per_request} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_per_request", value)} />
                                            ) : (
                                              <div className="grid grid-cols-2 gap-2">
                                                <ModelPriceField currency={priceCurrency} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.prompt} value={rule.price_in} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_in", value)} />
                                                <ModelPriceField currency={priceCurrency} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.completion} value={rule.price_out} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_out", value)} />
                                              </div>
                                            )}
                                            {rule.kind === "token" ? (
                                              <details className="llm-model-library__advanced llm-model-library__rule">
                                                <summary><ChevronDown className="size-3.5" aria-hidden />缓存计价
                                                  {(rule.cache_price_in || rule.cache_price_out) ? "（已设置）" : ""}
                                                </summary>
                                                <div className="grid grid-cols-2 gap-2">
                                                  <ModelPriceField currency={priceCurrency} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.cacheRead} value={rule.cache_price_in} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "cache_price_in", value)} />
                                                  <ModelPriceField currency={priceCurrency} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.cacheWrite} value={rule.cache_price_out} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "cache_price_out", value)} />
                                                </div>
                                              </details>
                                            ) : null}
                                            <details className="llm-model-library__advanced llm-model-library__rule">
                                              <summary>
                                                <ChevronDown className="size-3.5" aria-hidden />
                                                分时与适用条件
                                                <span className="llm-model-price-sequence__hint">
                                                  {timeRanges.length ? `${timeRanges.length} 个时段` : "全天"}
                                                  {hasTokenLimit ? " · 有输入长度限制" : ""}
                                                </span>
                                              </summary>
                                              <div className="grid grid-cols-2 gap-2">
                                              <Input className="h-8 font-mono text-xs" inputMode="numeric" value={rule.input_tokens_min || ""} placeholder="最少输入 Token（选填）" onChange={(event) => setPricingRuleValue(model.name, rule.id, "input_tokens_min", parseModelPrice(event.target.value))} />
                                              <Input className="h-8 font-mono text-xs" inputMode="numeric" value={rule.input_tokens_max || ""} placeholder="最多输入 Token（选填）" onChange={(event) => setPricingRuleValue(model.name, rule.id, "input_tokens_max", parseModelPrice(event.target.value))} />
                                            </div>
                                              <p className="text-xs">不填输入长度或时段，对应条件不限</p>
                                              <DailyRangesEditor ranges={timeRanges} onChange={(ranges) => setPricingRuleRanges(model.name, rule.id, ranges)} />
                                            </details>
                                          </section>
                                          );
                                        })}
                                      </section>
                                    </div>
                                  </div>
                                  <DialogFooter className="llm-model-library__dialog-footer">
                                    <DialogClose asChild>
                                      <Button type="button" size="sm" variant="ghost" icon={Trash2} disabled={isDefault}
                                        onClick={() => removeRegisteredProviderModel(model.name)}>从模型库移除</Button>
                                    </DialogClose>
                                    <DialogClose asChild><Button type="button" size="sm" variant="outline">返回模型库</Button></DialogClose>
                                  </DialogFooter>
                                </DialogContent>
                              </Dialog>
                            </li>
                          );
                        })}
                      </ul>
                      </div>
                      )}
                    </div>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2 font-semibold" htmlFor="llm-provider-model">
                      <Server className="size-4" />
                      默认调用模型
                    </Label>
                    <AiModelSelect
                      id="llm-provider-model"
                      value={draft.default_model}
                      options={modelDiscoveryOptionsForProvider(draft.id, [draft], { [draft.id]: models })}
                      presetOptions={providerCommonModels(draft.id, [draft])}
                      isFetching={modelsBusy}
                      onDiscover={() => void refreshModels()}
                      placeholder="选择或输入模型名称"
                      onValueChange={(value) => setDraft((d) => ({ ...d, default_model: value }))}
                    />
                  </div>

                    <details className="llm-model-library__advanced">
                      <summary><ChevronDown className="size-3.5" aria-hidden />提供方默认设置</summary>
                  <div className="space-y-2">
                    <Label className="flex items-center gap-2 font-semibold">
                      <span className="inline-flex size-4 items-center justify-center text-xs font-semibold">✦</span>
                       默认模型支持能力
                    </Label>
                    <div className="flex flex-wrap gap-2">
                      {LLM_PROVIDER_CAPABILITIES_EDITABLE.map((cap) => {
                        const active = (draft.capabilities || []).includes(cap.id);
                        return (
                          <Button
                            key={cap.id}
                            type="button"
                            size="sm"
                            className="llm-choice-control h-8 px-3 text-xs"
                            variant={active ? "default" : "outline"}
                            aria-pressed={active}
                            onClick={() => toggleCapability(cap.id)}
                          >
                            {cap.label}
                          </Button>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      「图像」表示可直接看图；未勾选时含图消息会改文字描述
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-semibold" htmlFor="llm-provider-effort">
                       默认模型思考强度
                    </Label>
                    <Select
                      value={draft.model_effort || "default"}
                      onValueChange={(value) =>
                        setDraft((d) => ({
                          ...d,
                          model_effort: value === "default" ? "" : value,
                        }))
                      }
                    >
                      <SelectTrigger id="llm-provider-effort">
                        <SelectValue placeholder="默认" />
                      </SelectTrigger>
                      <SelectContent>
                        {LLM_PROVIDER_MODEL_EFFORTS.map((item) => (
                          <SelectItem key={item.id || "default"} value={item.id || "default"}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      设置答复前的推理强度；实际效果因提供方而异，不支持的模型会忽略此项
                    </p>
                    {selectedPreset === "deepseek" ? (
                      <p className="text-xs text-muted-foreground">
                        DeepSeek：默认不开启推理，可手动开启并同时使用工具；强制
                        调用工具（tool_choice=required）的那一轮仍关闭推理
                      </p>
                    ) : null}
                  </div>

                    </details>
                    </TabsContent>
                  </SegTabs>

                  {embeddingReferenceReviewRequired ? (
                    <p className="mb-3 w-full rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium">
                      请先核对哪些向量设置引用了这个提供方，再保存
                    </p>
                  ) : null}
                  <div className="llm-provider-workspace__editor-actions flex flex-wrap justify-end gap-2 border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] pt-3">
                    {editing ? (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={cn("llm-provider-workspace__mobile-editor-action", workspaceNavigation && providerView === "library" && "llm-provider-workspace__library-test")}
                          icon={Unplug}
                          disabled={Boolean(testBusy)}
                          onClick={() => void testDraftProvider()}
                        >
                          {testBusy ? "测试中…" : "测试提供方"}
                        </Button>
                        {editIndex !== null && !workspaceNavigation ? (
                          <Button type="button" variant="destructive" size="sm" className="llm-provider-workspace__mobile-editor-action" icon={Trash2} onClick={() => void removeProvider(editIndex)}>
                            删除
                          </Button>
                        ) : null}
                      </>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"

                      icon={X}
                      iconMotion="close"
                      onClick={() => {
                        void requestCloseEditor();
                      }}
                    >
                      取消
                    </Button>
                    <Button
                      type="button"
                      size="sm"

                      icon={Save}
                      iconMotion="scale"
                      disabled={saving || embeddingReferenceReviewRequired
                        || (workspaceNavigation && editIndex !== null && !providerDraftDirty)}
                      onClick={() => void submitEdit()}
                    >
                      {saving ? "保存中…" : "保存提供方"}
                    </Button>
                  </div>
                </CardContent>
                  </>
                )}
            {doc.providers_file ? (
              <CardFooter className="justify-start gap-2 border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] px-5 py-2.5 text-xs text-muted-foreground">
                <span className="shrink-0">配置文件路径</span>
                <code className="min-w-0 truncate font-mono text-[11px]" title={doc.providers_file}>
                  {providersFileName || "llm_providers.json"}
                </code>
              </CardFooter>
            ) : null}
          </Card> : null}
        </div>
      ) : null}

      {tab !== "upstream" ? (
        <div className={cn(ollamaPane && "llm-provider-workspace llm-provider-workspace--directory")} data-has-editor={ollamaPane || undefined}>
          {ollamaPane ? workspaceSidebar : null}
        <AiConfigSectionCard className={ollamaPane ? "min-w-0" : undefined} contentClassName="space-y-5">
          <AiSectionHeader
            icon={ollamaPane ? Cpu : activeTabMeta.icon}
            title={ollamaPane ? "Ollama 运行" : activeTabMeta.label}
            lead={
              ollamaPane ? undefined : tab === "tasks"
                ? "先查看各任务会选哪个模型，再按档位批量调整或单独指定"
                : tab === "runtime"
                  ? "管理当前运行的本机 Ollama 模型，操作立即生效，不会改动分档配置"
                  : activeTabMeta.lead
            }
            help={ollamaPane ? "运行操作即时生效；模型分档须保存后生效" : undefined}
            action={
              tab === "routing" ? (
                <div className="flex items-center gap-2">
                  <Label htmlFor="llm-local-multi-model" className="text-xs font-normal text-muted-foreground">
                    {ollamaPane ? "启用多模型" : "启用 Ollama 多模型"}
                  </Label>
                  <Switch
                    id="llm-local-multi-model"
                    aria-label="启用 Ollama 多模型"
                    checked={Boolean(localDoc.local_multi_model_enabled)}
                    onCheckedChange={(checked) =>
                      setLocalDoc((d) => ({ ...d, local_multi_model_enabled: checked }))
                    }
                  />
                </div>
              ) : tab === "tasks" ? (
                <Button type="button" size="sm" variant="outline" icon={SlidersHorizontal} iconMotion="settings" onClick={() => setTab("upstream")}>
                  管理提供方
                </Button>
              ) : undefined
            }
          />
          {ollamaPane ? (
            <SegTabs value={tab} onValueChange={(value) => setTab(value as Tab)} tone="inset" size="toolbar" ariaLabel="Ollama 配置视图"
              disabled={localSaving} options={[
                { value: "runtime", label: "运行状态", icon: <Cpu size={16} aria-hidden="true" /> },
                { value: "routing", label: "模型分档", icon: <GitBranch size={16} aria-hidden="true" /> },
              ]} />
          ) : null}
          {tab === "tasks" ? (
            <div className="space-y-4">
              {providerIds.length === 0 ? (
                <div className="flex items-start gap-3 rounded-[var(--radius-control,8px)] border border-destructive/40 bg-destructive/5 p-4">
                  <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                  <div className="min-w-0 space-y-2">
                    <p className="text-sm font-medium text-destructive">暂无可用提供方</p>
                    <p className="text-xs text-destructive/80">请先添加模型提供方，再进行任务编排</p>
                    <Button type="button" size="sm" variant="outline" icon={Plus} onClick={() => setTab("upstream")}>
                      前往提供方
                    </Button>
                  </div>
                </div>
              ) : (
                <Tabs value={tasksViewMode} onValueChange={(value) => setTasksViewMode(value as TasksViewMode)}>
                  <TabsList aria-label="任务编排视图" className="llm-task-view-tabs seg-tabs--accent">
                    <TabsTrigger value="overview">任务分工</TabsTrigger>
                    <TabsTrigger value="tiers">高低档</TabsTrigger>
                    <TabsTrigger value="all">逐任务</TabsTrigger>
                  </TabsList>
                  <TabsContent value="overview" className="mt-4">
                    <TaskRoutingOverview
                      rows={routingOverview}
                      draft={dirty || localDirty}
                      renderEditor={(task) => renderRoutableTaskCard(task, "border-0 p-0", true)}
                    />
                  </TabsContent>
                  <TabsContent value="tiers" className="mt-4">
                  <p className="mb-3 text-xs text-muted-foreground">改档会同步组内任务；视觉选图单独配置</p>
                  <TierPairCards
                    high={
                      <TierCard
                        kind="high"
                        title="高级任务"
                        description="对话、酒后聊天"
                        primaryInvalid={!taskTiers.high.primary.providerId}
                        primary={renderProviderModelSlot({
                          providerId: taskTiers.high.primary.providerId,
                          model: taskTiers.high.primary.model,
                          providerAria: "高级任务主提供方",
                          modelPlaceholder: "任务模型（可空）",
                          onProviderChange: (providerId) => updateTaskSlot("high", "primary", { providerId }),
                          onModelChange: (model) => updateTaskSlot("high", "primary", { model }),
                        })}
                        backup={renderProviderModelSlot({
                          providerId: taskTiers.high.backup.providerId,
                          model: taskTiers.high.backup.model,
                          providerAria: "高级任务备用提供方",
                          modelPlaceholder: "备用模型（可空）",
                          onProviderChange: (providerId) => updateTaskSlot("high", "backup", { providerId }),
                          onModelChange: (model) => updateTaskSlot("high", "backup", { model }),
                        })}
                      />
                    }
                    low={
                      <TierCard
                        kind="low"
                        title="低级任务"
                        description="群情感与续聊决策"
                        primaryInvalid={!taskTiers.low.primary.providerId}
                        primary={renderProviderModelSlot({
                          providerId: taskTiers.low.primary.providerId,
                          model: taskTiers.low.primary.model,
                          providerAria: "低级任务主提供方",
                          modelPlaceholder: "任务模型（可空）",
                          onProviderChange: (providerId) => updateTaskSlot("low", "primary", { providerId }),
                          onModelChange: (model) => updateTaskSlot("low", "primary", { model }),
                        })}
                        backup={renderProviderModelSlot({
                          providerId: taskTiers.low.backup.providerId,
                          model: taskTiers.low.backup.model,
                          providerAria: "低级任务备用提供方",
                          modelPlaceholder: "备用模型（可空）",
                          onProviderChange: (providerId) => updateTaskSlot("low", "backup", { providerId }),
                          onModelChange: (model) => updateTaskSlot("low", "backup", { model }),
                        })}
                      />
                    }
                  />
                  <div className="mt-4">{renderRoutableTaskCard("sticker_vision")}</div>
                  </TabsContent>
                  <TabsContent value="all" className="mt-4">
                    <div className="grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-4 max-sm:grid-cols-1">
                      {ALL_ROUTABLE_TASKS.map((task) =>
                        renderRoutableTaskCard(task, task === "sticker_vision" ? "col-span-full" : undefined),
                      )}
                    </div>
                  </TabsContent>
                </Tabs>
              )}
            </div>
          ) : null}

          {tab === "runtime" ? <AiModelAdminPanel embedded /> : null}

          {tab === "routing" ? (
            <div className="space-y-4">
              {!localDoc.local_multi_model_enabled ? (
                <AiConfigField label={ollamaPane ? "默认模型" : "默认 Ollama 模型"} description="关闭多模型时统一使用此模型">
                  <AiModelSelect
                    value={localDoc.llm_model || ""}
                    options={ollamaModels}
                    onValueChange={(value) => setLocalDoc((d) => ({ ...d, llm_model: value }))}
                  />
                </AiConfigField>
              ) : (
                <TierPairCards
                  high={
                    <TierCard
                      kind="high"
                      title="重负载模型"
                      description="复杂推理、识图"
                      primaryLabel="复杂档"
                      backupLabel="视觉档"
                      backupDescription="留空则共用复杂档"
                      primaryInvalid={!localTiers.high.primary}
                      primary={
                        <AiModelSelect
                          value={localTiers.high.primary}
                          options={ollamaModels}
                          placeholder="选择复杂档模型"
                          onValueChange={(primary) =>
                            patchLocalTiers((prev) => ({
                              ...prev,
                              high: { ...prev.high, primary },
                            }))
                          }
                        />
                      }
                      backup={
                        <AiModelSelect
                          value={localTiers.high.backup}
                          options={ollamaModels}
                          placeholder="可选，默认与复杂相同"
                          onValueChange={(backup) =>
                            patchLocalTiers((prev) => ({
                              ...prev,
                              high: { ...prev.high, backup },
                            }))
                          }
                        />
                      }
                    />
                  }
                  low={
                    <TierCard
                      kind="low"
                      title="轻负载模型"
                      description="日常对话、快速响应"
                      primaryLabel="中等档"
                      backupLabel="简单档"
                      backupDescription="留空则共用中等档"
                      primaryInvalid={!localTiers.low.primary}
                      primary={
                        <AiModelSelect
                          value={localTiers.low.primary}
                          options={ollamaModels}
                          placeholder="选择中等档模型"
                          onValueChange={(primary) =>
                            patchLocalTiers((prev) => ({
                              ...prev,
                              low: { ...prev.low, primary },
                            }))
                          }
                        />
                      }
                      backup={
                        <AiModelSelect
                          value={localTiers.low.backup}
                          options={ollamaModels}
                          placeholder="可选，默认与中等相同"
                          onValueChange={(backup) =>
                            patchLocalTiers((prev) => ({
                              ...prev,
                              low: { ...prev.low, backup },
                            }))
                          }
                        />
                      }
                    />
                  }
                />
              )}
              {workspaceNavigation ? (
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                  {localDirty ? <Badge variant="warn" className="mr-auto">未保存</Badge> : null}
                  <Button type="button" size="sm" icon={Save} iconMotion="scale" disabled={!localDirty || localSaving}
                    aria-label="保存 Ollama 分档" onClick={() => void saveLocal()}>
                    {localSaving ? "保存中…" : "保存"}
                  </Button>
                </div>
              ) : localDirty ? <Badge variant="warn">Ollama 分档未保存</Badge> : null}
            </div>
          ) : null}
        </AiConfigSectionCard>
        </div>
      ) : null}
      {confirmDialog}
    </div>
  );
}
