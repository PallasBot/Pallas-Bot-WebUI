import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import "./llm-providers-desktop.css";
import { ProviderConnectionSection } from "./ProviderModelPricing";
import ProviderModelLibrary from "./ProviderModelLibrary";
import ProviderTaskRoutingPanel, { type TasksViewMode, type ProviderModelSlotOptions } from "./ProviderTaskRoutingPanel";
import ProviderWorkspaceDirectory from "./ProviderWorkspaceDirectory";
import { summarizeTaskRouting } from "@/utils/llmRoutingOverview";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
import { AiModelSelect } from "@/components/ai/AiConfigField";
import AiOptionSelect from "@/components/ai/AiOptionSelect";
import CostCurrencySelect from "@/components/ai/CostCurrencySelect";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import { TierCard } from "@/components/ai/TierPairCards";
import OllamaRoutingPanel from "./OllamaRoutingPanel";
import ScopedOllamaRoutingPanel from "./ScopedOllamaRoutingPanel";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import TagsInput, { type TagsInputHandle } from "@/components/config/TagsInput";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Badge } from "@/components/ui/badge";
import SegTabs from "@/components/SegTabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { TabsContent } from "@/components/ui/tabs";
import { aiProviderPanel, type AiProviderPanel } from "@/config/aiWorkspaceNav";
import {
  modelAfterProviderChange,
  modelDiscoveryOptionsForProvider,
  providerCommonModels,
  modelOptionsForProvider as listModelsForProvider,
} from "@/utils/llmProviderModels";
import { cn } from "@/lib/utils";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import { AlertTriangle, ChevronDown, Cloud, Copy, Cpu, GitBranch, HardDrive, Key, Layers, ListTree, MoreHorizontal, Plus, Save, SlidersHorizontal, Trash2, Unplug, X, type LucideIcon } from "lucide-react";
import { pushConsoleToast } from "@/utils/consoleToast";
import { normalizeDrawCostCurrency } from "@/utils/drawGateways";
import {
  LLM_BASE_URL_SUGGESTIONS,
  LLM_LOCAL_BASE_URL_SUGGESTIONS,
  LLM_PROVIDER_CAPABILITIES,
  LLM_PROVIDER_CAPABILITIES_EDITABLE,
  providerEfforts,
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
type ProviderNavigationState = { llmProviderId?: string; llmCreateProvider?: boolean; llmProviderView?: "connection" | "library" | "runtime" | "routing" };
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
    label: "服务商",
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
    ? `服务商 ID 最多 ${PROVIDER_ID_MAX_LENGTH} 个字符`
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
    ? "服务商配置写入"
    : failure?.failedStep === "providers_store_response"
      ? "服务商保存结果确认"
      : failure?.failedStep === "provider_cache_refresh"
        ? "服务商缓存刷新"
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
    providers: "服务商配置",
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

function llmSaveNotice(
  label: string,
  status: LlmRuntimeStatus | undefined,
): SaveNotice {
  // Provider and routing saves only confirm persistence. Normal requests read
  // the saved provider document; connection testing is a separate operation.
  // Do not turn an absent live test into a warning on every successful save.
  const suffix = status === "reload_failed" ? "；运行时重载失败" : "";
  return { message: label + suffix, failed: false };
}

const PROVIDER_DIRECTORY_WIDE = "(min-width: 1180px)";

function subscribeProviderDirectoryWidth(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(PROVIDER_DIRECTORY_WIDE);
  if (typeof media.addEventListener !== "function") return () => {};
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function isWideProviderDirectory() {
  return typeof window.matchMedia === "function" && window.matchMedia(PROVIDER_DIRECTORY_WIDE).matches;
}

export default function LlmProvidersForm({ workspaceNavigation = false }: { workspaceNavigation?: boolean }) {
  const wideDirectory = useSyncExternalStore(subscribeProviderDirectoryWidth, isWideProviderDirectory);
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
  const [providerView, setProviderView] = useState<"connection" | "library" | "runtime" | "routing">("connection");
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
  const [scopedDirty, setScopedDirty] = useState(false);
  const [scopedBusy, setScopedBusy] = useState(false);
  const [localByProvider, setLocalByProvider] = useState<Record<string, LlmLocalRoutingConfig>>({});
  const [localMapBaseline, setLocalMapBaseline] = useState("");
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
  useDraftProtection(dirty || localDirty || providerDraftDirty || scopedDirty || scopedBusy, ({ currentLocation, nextLocation }) =>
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
  const routingOverview = useMemo(() => summarizeTaskRouting(doc, localDoc, workspaceNavigation ? (localMapBaseline === baseline ? localByProvider : {}) : undefined), [doc, localDoc, localByProvider, localMapBaseline, baseline, workspaceNavigation]);
  const savedProvider = useMemo(() => (JSON.parse(baseline) as LlmProvidersConfig).providers.find((provider) => provider.id === editOriginalId), [baseline, editOriginalId]);
  const localSaved = editIndex !== null && savedProvider?.kind === "local" && draft.kind === "local";
  const scopedAllowed = localSaved && savedProvider?.enabled !== false && draft.enabled !== false && !providerDraftDirty && !dirty && !saving;
  const scopedView = providerView === "runtime" || providerView === "routing";
  const showLegacyOllama = !doc.providers.some((provider) => provider.kind === "local");
  const scopedModelOptions = localSaved ? [...new Set([savedProvider!.default_model, ...(savedProvider!.models ?? []).map((model) => model.model_id), ...Object.values(savedProvider!.task_models || {})].filter(Boolean))] : [];

  useEffect(() => {
    if (tab !== "tasks" || !workspaceNavigation) return;
    let active = true;
    const localProviders = (JSON.parse(baseline) as LlmProvidersConfig).providers.filter((provider) => provider.kind === "local" && provider.enabled !== false);
    setLocalMapBaseline("");
    setLocalByProvider({});
    void Promise.all(localProviders.map(async ({ id }) => {
      try {
        const config = await fetchLlmLocalRoutingConfig(id);
        return config.provider_id === id ? [id, config] as const : null;
      } catch { return null; }
    })).then((rows) => {
      if (active) {
        setLocalByProvider(Object.fromEntries(rows.filter((row) => row !== null)));
        setLocalMapBaseline(baseline);
      }
    });
    return () => { active = false; };
  }, [tab, workspaceNavigation, baseline]);
  const localTiers = useMemo(() => foldLocalTiers(localDoc), [localDoc]);

  async function load(opts?: { quiet?: boolean }) {
    const quiet = Boolean(opts?.quiet);
    if (!quiet) setLoading(true);
    if (!quiet) setErr("");
    try {
      const providers = await fetchLlmProvidersConfig();
      const local = !workspaceNavigation || !providers.providers.some((provider) => provider.kind === "local")
        ? await fetchLlmLocalRoutingConfig().catch(() => ({}) as LlmLocalRoutingConfig)
        : {};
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
          const row = next.providers[requestedIndex];
          if (row) {
            populateProviderEditor(row, requestedIndex);
            setProviderView(row.kind === "local" ? requested?.llmProviderView ?? "library" : "library");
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
    if (!workspaceNavigation || !ready || loading || !ollamaPane || showLegacyOllama) return;
    const enabledIndex = doc.providers.findIndex((provider) => provider.kind === "local" && provider.enabled !== false);
    const index = enabledIndex >= 0 ? enabledIndex : doc.providers.findIndex((provider) => provider.kind === "local");
    const provider = doc.providers[index];
    if (!provider) return;
    const view = enabledIndex < 0 ? "connection" : tab === "routing" ? "routing" : "runtime";
    // Query panel switches remount the production provider section; retain the specific target in router state.
    populateProviderEditor(provider, index);
    setProviderView(view);
    initializedProviderDirectory.current = true;
    setTab("upstream", { llmProviderId: provider.id, llmProviderView: view });
  }, [workspaceNavigation, ready, loading, ollamaPane, showLegacyOllama, tab, doc.providers, setTab]);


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

  async function saveProviders(): Promise<boolean> {
    if (embeddingReferenceReviewRequired || !dirty || saving) return false;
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
          : "已保存服务商配置";
      setBaseline(snapshotSignature);
      try {
        // 只静默拉回服务商文档，避免整页 loading，也不误伤 Ollama 分档未保存草稿
        const providers = await fetchLlmProvidersConfig();
        const next = cloneDoc(providers);
        if (JSON.stringify(docRef.current) === snapshotSignature) {
          setDoc(next);
          setBaseline(JSON.stringify(next));
        }
        const notice = llmSaveNotice(label, llmRuntimeStatus(result));
        setSaveNotice(llmRuntimeStatus(result) === "reload_failed" ? notice : null);
        pushConsoleToast(notice.message, llmRuntimeStatus(result) === "reload_failed" ? "warn" : "ok");
        return llmRuntimeStatus(result) !== "reload_failed";
      } catch {
        setSaveNotice({
          message: `${llmSaveNotice(label, llmRuntimeStatus(result)).message}；刷新配置失败，当前编辑内容已保留，请稍后刷新核对`,
          failed: true,
        });
        pushConsoleToast("配置已写入，但刷新核对失败", "warn");
        return false;
      }
    } catch (e) {
      const notice = llmSaveFailureNotice(e);
      setSaveNotice(notice);
      pushConsoleToast(notice.message, "err");
      return false;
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
      setSaveNotice(runtimeStatus === "reload_failed" ? notice : { message: "模型加载未验证", failed: false });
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
    if (saving || scopedBusy) return false;
    if (!providerDraftDirty && !scopedDirty) return true;
    return confirm({
      title: "放弃服务商草稿？",
      subtitle: scopedDirty ? "当前 Ollama 分档更改尚未保存" : "当前服务商的更改尚未保存",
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
    else if (scopedView) setProviderView("library");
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

  function setRegisteredModelCurrency(modelName: string, currency: string) {
    setDraft((d) => ({ ...d, models: (d.models || []).map((model) =>
      model.name === modelName ? { ...model, pricing_currency: normalizeDrawCostCurrency(currency) } : model,
    ) }));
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

  function setRegisteredModelEffort(modelName: string, value: string, compatibility?: boolean) {
    setDraft((prev) => ({
      ...prev,
      models: (prev.models || []).map((model) =>
        model.name === modelName ? {
          ...model,
          model_effort: value === "default" ? "" : value,
          ...(compatibility === undefined ? {} : { reasoning_effort_none_on_disable: compatibility }),
        } : model,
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
      setEditErr("请填写服务商 ID");
      return;
    }
    const idError = (wasNew || renamed) ? providerIdLengthError(id) : "";
    if (idError) {
      setEditErr(idError);
      return;
    }
    if ((wasNew || renamed) && providerIds.includes(id)) {
      setEditErr(`服务商 ID「${id}」已存在`);
      return;
    }
    const kind = draft.kind === "local" ? "local" : draft.kind || "remote";
    if (kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程服务商需要填写 Base URL");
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
        draft.kind === "local" ? (draft.request_method === "ollama_chat" ? "ollama_chat" : "chat_completions") : draft.request_method || "chat_completions",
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
      // 单条 upsert：不整表回写，避免把其他服务商的脱敏空密钥写盘擦掉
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
      if (!next.providers.some((provider) => provider.id === id)) {
        throw new Error("saved provider missing from readback");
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
        ? "服务商已添加并保存"
        : "服务商已保存";
      const notice = llmSaveNotice(message, runtimeStatus);
      setSaveNotice(runtimeStatus === "reload_failed" ? notice : null);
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
        pushConsoleToast("服务商已改名；Embedding 引用待核对，服务商保存已阻断", "warn");
        return;
      }

      let notice: SaveNotice;
      if (renameConfirmed && !upsertConfirmed) {
        notice = {
          message: "服务商已改名，但后续配置更新未完成；新 ID 草稿已保留；请刷新核对后再继续",
          failed: true,
        };
      } else if (upsertConfirmed) {
        setEditBaseline(submittedEditorSignature);
        const message = phase === "providers_put"
          ? "服务商已写入，但后续配置同步未完成；草稿已保留；请刷新核对后再继续"
          : phase === "providers_get_after_put"
            ? "服务商已写入，配置同步已完成，但刷新核对失败；草稿已保留；请刷新核对后再继续"
            : "服务商已写入，但刷新核对失败；已提交内容已保留；请刷新核对后再继续";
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
        title: "删除服务商",
        subtitle: `删除服务商「${row.id}」？`,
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
      if (!quiet) pushConsoleToast("请先填写服务商 ID", "warn");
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
      setEditErr("请先填写服务商 ID");
      pushConsoleToast("请先填写服务商 ID", "warn");
      return;
    }
    if (draft.kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程服务商需要填写 Base URL");
      pushConsoleToast("远程服务商需要填写 Base URL", "warn");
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
      pushConsoleToast("暂无已启用的服务商可测", "warn");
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
      setEditErr("请先填写服务商 ID");
      pushConsoleToast("请先填写服务商 ID", "warn");
      return;
    }
    if (draft.kind !== "local" && !draft.base_url.trim()) {
      setEditErr("远程服务商需要填写 Base URL");
      pushConsoleToast("远程服务商需要填写 Base URL", "warn");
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
        setDiscoveryHint(list.length ? `上游模型 ${list.length} 个` : "未发现模型，可手动输入");
        setProviderModels((prev) => ({ ...prev, [id]: list }));
        if (!automatic) pushConsoleToast(
          list.length ? `已读取 ${list.length} 个上游模型` : "未发现可用模型",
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
        // 换服务商时清空模型，避免沿用上一服务商的模型名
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

  function renderProviderModelSlot(opts: ProviderModelSlotOptions) {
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
            // update*Slot 换服务商时会先清空 model；此处按新服务商决定保留或维持清空
            opts.onModelChange(
              modelAfterProviderChange(providerId, opts.model, doc.providers, providerModels),
            );
            loadTaskProviderModels(doc.providers.find((p) => p.id === providerId));
          }}
          options={eligibleProviders.map((p) => ({
            value: p.id,
            label: p.enabled ? p.id : `${p.id} (停用)`,
          }))}
          placeholder="选择服务商"
          emptyLabel="（未指定）"
          ariaLabel={opts.providerAria}
        />
        <AiModelSelect
          value={opts.model}
          ariaLabel={opts.providerAria.replace("服务商", "模型")}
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
        primaryInvalid={task !== "turn_decision" && !slot.primary.providerId}
        primary={renderProviderModelSlot({
          providerId: slot.primary.providerId,
          model: slot.primary.model,
          providerAria: `${meta.title}主服务商`,
          modelPlaceholder: task === "turn_decision" ? "选择模型（未配置不调用）" : "任务模型（可空）",
          requiredCapability: meta.capability,
          onProviderChange: (providerId) => updateRoutableTaskSlot(task, "primary", { providerId }),
          onModelChange: (model) => updateRoutableTaskSlot(task, "primary", { model }),
        })}
        backup={renderProviderModelSlot({
          providerId: slot.backup.providerId,
          model: slot.backup.model,
          providerAria: `${meta.title}备用服务商`,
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

  const currencyControl = useMemo(() => (
    <CostCurrencySelect
      defaultForModels
      value={normalizeDrawCostCurrency(doc.routing.cost_currency)}
      disabled={saving}
      onValueChange={(v) => {
        setDoc((prev) => {
          const next = cloneDoc(prev);
          next.routing = { ...next.routing, cost_currency: normalizeDrawCostCurrency(v) };
          return next;
        });
      }}
    />
  ), [doc.routing.cost_currency, saving]);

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
        {tab === "upstream" && (!workspaceNavigation || wideDirectory) ? (
          <ChromeField label="默认计费币种">{currencyControl}</ChromeField>
        ) : null}

      </>
    ),
    [tab, currencyControl, saving, setTab, workspaceNavigation, wideDirectory],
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
          {saving ? "保存中…" : tab === "tasks" ? "保存任务编排" : "保存服务商"}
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
        aria-label={testBusy === "__all__" ? "正在测试所有服务商" : "测试所有服务商"}
        title="测试所有服务商"
        disabled={Boolean(testBusy)}
        onClick={() => void testAllProviders()}
      >
        <span className={workspaceNavigation ? "hidden sm:inline" : undefined}>
          {testBusy === "__all__" ? "测试中…" : "测试所有服务商"}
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
    if (saving || localSaving || scopedBusy) return;
    if (
      (dirty || localDirty || providerDraftDirty || scopedDirty) &&
      !(await confirm({
        title: "刷新并丢弃未保存草稿？",
        subtitle: "刷新会重新载入服务商与 Ollama 分档配置",
        confirmLabel: "刷新并丢弃",
        confirmVariant: "default",
      }))
    ) {
      return;
    }
    closeEditor();
    await Promise.all([load(), qc.invalidateQueries({ queryKey: ["llm-model-admin"] })]);
  }, [qc, saving, localSaving, dirty, localDirty, providerDraftDirty, scopedDirty, scopedBusy, confirm, closeEditor]);

  useRegisterAiConfigChrome({
    middle: workspaceNavigation && (tab !== "upstream" || !wideDirectory) ? null : chromeMiddle,
    trailing: chromeTrailing,
    onRefresh: chromeRefresh,
  });

  if (loading) {
    return (
      <>
        <Card>
          <CardContent className="py-5"><ConsoleBlockSkeleton lines={5} label="加载模型配置" /></CardContent>
        </Card>
        {confirmDialog}
      </>
    );
  }

  const workspaceSidebar = workspaceNavigation ? (
    <aside className="llm-provider-workspace__rail" aria-label="服务商与本地运行">
      <ProviderWorkspaceDirectory
        providers={doc.providers}
        selectedIndex={tab === "upstream" && editing ? editIndex : null}
        creating={tab === "upstream" && editing && editIndex === null}
        busy={saving || localSaving || scopedBusy}
        currencyControl={tab === "upstream" && !wideDirectory ? currencyControl : undefined}
        onChoose={(index) => {
          if (tab === "upstream") void openEdit(index);
          else setTab("upstream", { llmProviderId: doc.providers[index]?.id });
        }}
        legacyOllama={showLegacyOllama}
        legacySelected={ollamaPane}
        onLegacy={() => void (async () => {
          if (!(await confirmDiscardProviderDraft())) return;
          closeEditor();
          setTab("runtime");
        })()}
        onAdd={() => {
          if (tab === "upstream") void openAdd();
          else setTab("upstream", { llmCreateProvider: true });
        }}
      />

    </aside>
  ) : null;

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

  return (
    <div className="console-panel-stack">
      {embeddingReferenceReviewRequired ? (
        <section className="flex flex-wrap items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm" role="alert">
          <div className="min-w-0 flex-1">
            <p className="font-medium">服务商名称已改，但 Embedding 引用未确认</p>
            <p className="mt-1 text-muted-foreground">
              请在新标签页打开「AI 配置 → 记忆与向量」检查 Embedding 线路；返回此页确认前，服务商保存会被阻断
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
              setSaveNotice({ message: "已确认向量设置所用的服务商，可以继续保存", failed: false });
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
                  title="模型服务商"
                />
                <div className="flex shrink-0 items-center gap-2 pt-0.5">
                  <Badge variant="outline" size="compact" className="tabular-nums">{doc.providers.length}</Badge>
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
                  <AiSearchInput className="w-full" aria-label="搜索服务商" placeholder="搜索名称、模型或地址"
                    value={providerSearch} onValueChange={setProviderSearch} />
                  <Button type="button" size="sm" variant="secondary" icon={Plus} disabled={saving} onClick={openAdd}>
                    添加服务商
                  </Button>
                </div>
              ) : null}
              {term && !doc.providers.some(matchesProvider) ? (
                <p className="llm-provider-workspace__no-results text-sm text-muted-foreground" role="status">
                  暂无匹配服务商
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
                        size="icon-sm"
                        title={`复制 ${p.id} 为新服务商`}
                        aria-label={`复制 ${p.id} 为新服务商`}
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
                    添加服务商
                  </Button>
                </div>
              ) : (
                <button
                  type="button"
                  className={cn(
                    "llm-provider-workspace__add-tile p-4 rounded-pallas-lg border-2 border-dashed transition-colors text-left",
                    editing && editIndex === null
                      ? "border-primary bg-primary/10"
                      : "border-pallas-border hover:border-primary/50",
                  )}
                  onClick={openAdd}
                >
                  <Plus className="mb-3 size-5" />
                  <div className="font-medium">添加服务商</div>
                  <div className="mt-1 text-xs text-muted-foreground">新增配置</div>
                </button>
              )}
            </CardContent>
          </Card>}

          {editing || doc.providers.length > 0 ? <Card className="llm-provider-workspace__editor">
            {!editing ? (
              <CardContent className="flex min-h-24 items-center justify-center text-sm text-muted-foreground min-[1180px]:min-h-60">
                选择服务商查看模型与连接
              </CardContent>
            ) : (
              <>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <CardTitle withIcon>
                        {editIndex === null ? <Plus className="size-5 shrink-0" /> : draft.kind === "local"
                          ? <HardDrive className="size-5 shrink-0" aria-hidden />
                          : <Cloud className="size-5 shrink-0" aria-hidden />}
                        <span className="min-w-0 break-words">
                          {editIndex === null ? "新增服务商" : workspaceNavigation ? (draft.id || "未命名服务商") : `编辑 ${draft.id}`}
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
                              <Button type="button" size="icon" variant="ghost" icon={MoreHorizontal} disabled={scopedBusy || scopedDirty} aria-label="更多服务商操作" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {doc.providers_file ? (
                                <>
                                  <DropdownMenuLabel className="max-w-64 whitespace-normal font-normal text-muted-foreground">
                                    配置文件
                                    <code className="block select-text break-all text-xs">{doc.providers_file}</code>
                                  </DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                </>
                              ) : null}
                              {workspaceNavigation ? (
                                <>
                                  <DropdownMenuItem disabled={saving} onSelect={() => setDraft((provider) => ({ ...provider, enabled: !provider.enabled }))}>
                                    {draft.enabled ? "停用服务商" : "启用服务商"}
                                  </DropdownMenuItem>
                                  <DropdownMenuItem disabled={saving} onSelect={() => void duplicateProvider(editIndex)}>
                                    <Copy className="mr-2 size-4" />复制为新服务商
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                </>
                              ) : null}
                              <DropdownMenuItem disabled={saving} onSelect={() => void removeProvider(editIndex)}>
                                <Trash2 className="mr-2 size-4 text-destructive" />删除服务商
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
                    ariaLabel="服务商配置视图"
                    listClassName={localSaved ? "llm-provider-workspace__scoped-tabs" : undefined}
                    tone="inset"
                    size="toolbar"
                    fullOnNarrow
                    value={providerView}
                    disabled={scopedBusy || saving}
                    onValueChange={(value) => void (async () => {
                      if (scopedBusy) return;
                      if (scopedDirty && !(await confirmDiscardProviderDraft())) return;
                      setProviderView(value as typeof providerView);
                    })()}
                    options={workspaceNavigation && editIndex !== null ? [
                      { value: "library", label: "模型列表" },
                      { value: "connection", label: draft.kind === "local" ? "连接配置" : "连接与密钥" },
                      ...(localSaved ? [{ value: "runtime", label: "运行管理" }, { value: "routing", label: "模型分档" }] : []),
                    ] : [
                      { value: "connection", label: "连接配置" },
                      { value: "library", label: "模型库" },
                      ...(localSaved ? [{ value: "runtime", label: "运行管理" }, { value: "routing", label: "模型分档" }] : []),
                    ]}
                  >
                    <TabsContent value="connection" forceMount hidden={providerView !== "connection"} className="space-y-4">
                  <div className="llm-provider-workspace__connection-guide">
                    {editIndex === null ? (
                      <p className="text-xs text-muted-foreground">保存后即可分配模型给任务</p>
                    ) : dependentTasks.length ? (
                      <details className="min-w-0 text-xs">
                        <summary className="cursor-pointer font-medium">被 {dependentTasks.length} 项任务引用（含备用）</summary>
                        <p className="mt-2 break-words text-muted-foreground">{dependentTasks.map(({ task }) => TASK_ROUTE_META[task].title).join(" · ")}</p>
                        <Button type="button" variant="ghost" size="sm" className="mt-1" onClick={openRoutingOverview}>查看任务线路</Button>
                      </details>
                    ) : <p className="text-xs text-muted-foreground">无任务引用</p>}
                    <Button type="button" size="sm" variant="outline" icon={Unplug} disabled={Boolean(testBusy)} onClick={() => void testDraftProvider()}>
                      {testBusy ? "测试中…" : "测试连接"}
                    </Button>
                  </div>

                  <ProviderConnectionSection title="服务商">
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
                            request_method: d.request_method === "ollama_chat" ? "ollama_chat" : "chat_completions",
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
                        未填写接口路径时会补 /v1；若服务商要求 /v4 或 /openai 等路径，请填写完整地址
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
                            name="provider-api-keys"
                            ariaLabel="API 密钥"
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
                          {LLM_PROVIDER_REQUEST_METHODS.filter((item) => draft.kind !== "local" || item.id === "chat_completions" || item.id === "ollama_chat").map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    </details>
                    </TabsContent>
                    <TabsContent value="library" className="space-y-4">
                    <ProviderModelLibrary draft={draft} costCurrency={doc.routing.cost_currency} pricingCurrencySupported={doc.supports_model_pricing_currency === true} librarySearch={librarySearch}
                      setLibrarySearch={setLibrarySearch} models={models} modelsBusy={modelsBusy} declaredInputs={declaredInputs}
                      discoveryHint={discoveryHint} registeredModelDraft={registeredModelDraft} onDiscover={() => void refreshModels()}
                      registerProviderModel={registerProviderModel} setDefaultModel={(name) => setDraft((d) => ({ ...d, default_model: name }))}
                      setRegisteredModelCapability={setRegisteredModelCapability} setRegisteredModelEffort={setRegisteredModelEffort}
                      setRegisteredModelCurrency={setRegisteredModelCurrency} addPricingRule={addPricingRule} setPricingRuleKind={setPricingRuleKind} setPricingRuleValue={setPricingRuleValue}
                      setPricingRuleRanges={setPricingRuleRanges} removePricingRule={removePricingRule}
                      removeRegisteredProviderModel={removeRegisteredProviderModel} />
                  <div className="space-y-2">
                    <Label className="font-semibold" htmlFor="llm-provider-model">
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
                      <summary><ChevronDown className="size-3.5" aria-hidden />服务商默认设置</summary>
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
                       服务商默认思考强度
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
                        {providerEfforts(draft).options.map((item) => (
                          <SelectItem key={item.id || "default"} value={item.id || "default"}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      选项按默认模型和请求协议显示，其他模型可在模型库单独设置，不支持的档位可能被上游拒绝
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
                    {scopedView && localSaved ? (
                      <TabsContent value={providerView} className="space-y-4">
                        {!scopedAllowed ? (
                          <p role="status" className="text-sm text-muted-foreground">
                            {savedProvider?.enabled !== false && draft.enabled !== false ? "先保存服务商配置，再管理所选实例" : "先启用并保存服务商，再管理所选实例"}
                          </p>
                        ) : providerView === "runtime" ? (
                          <AiModelAdminPanel key={savedProvider!.id + ":" + savedProvider!.base_url} embedded providerId={savedProvider!.id} providerAddress={savedProvider!.base_url} onBusyChange={setScopedBusy} />
                        ) : (
                          <ScopedOllamaRoutingPanel key={savedProvider!.id} providerId={savedProvider!.id} providerAddress={savedProvider!.base_url} models={scopedModelOptions}
                            onDirtyChange={setScopedDirty} onBusyChange={setScopedBusy} />
                        )}
                      </TabsContent>
                    ) : null}
                  </SegTabs>

                  {!scopedView && embeddingReferenceReviewRequired ? (
                    <p className="mb-3 w-full rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium">
                      请先核对哪些向量设置引用了这个服务商，再保存
                    </p>
                  ) : null}
                  {!scopedView ? <div className="llm-provider-workspace__editor-actions flex flex-wrap justify-end gap-2 border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] pt-3">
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
                          {testBusy ? "测试中…" : "测试服务商"}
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
                      {saving ? "保存中…" : "保存服务商"}
                    </Button>
                  </div> : null}
                </CardContent>
                  </>
                )}
          </Card> : null}
        </div>
      ) : null}

      {tab !== "upstream" && (!ollamaPane || showLegacyOllama) ? (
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
                  管理服务商
                </Button>
              ) : undefined
            }
          />
          {ollamaPane ? (
            <SegTabs value={tab} onValueChange={(value) => setTab(value as Tab, initialNavigation.current ?? undefined)} tone="inset" size="toolbar" ariaLabel="Ollama 配置视图" fullOnNarrow
              disabled={localSaving} options={[
                { value: "runtime", label: "运行状态", icon: <Cpu size={16} aria-hidden="true" /> },
                { value: "routing", label: "模型分档", icon: <GitBranch size={16} aria-hidden="true" /> },
              ]} />
          ) : null}
          {tab === "tasks" ? (
            <>
            {workspaceNavigation && doc.providers.some((provider) => provider.kind === "local" && provider.enabled !== false && (localMapBaseline !== baseline || !localByProvider[provider.id])) ? (
              <p role="status" className="text-xs text-muted-foreground">部分本地分档未确认；任务概览暂按相应服务商默认模型预览</p>
            ) : null}
            <ProviderTaskRoutingPanel hasProviders={providerIds.length > 0} onManageProviders={() => setTab("upstream")}
              tasksViewMode={tasksViewMode} setTasksViewMode={setTasksViewMode} routingOverview={routingOverview}
              draft={dirty} saving={saving} canSave={dirty && !saving && !embeddingReferenceReviewRequired}
              onSave={saveProviders} taskTiers={taskTiers} renderRoutableTaskCard={renderRoutableTaskCard}
              renderProviderModelSlot={renderProviderModelSlot} updateTaskSlot={updateTaskSlot} />
            </>
          ) : null}

          {tab === "runtime" ? <AiModelAdminPanel embedded /> : null}

          {tab === "routing" ? (
            <OllamaRoutingPanel localDoc={localDoc} localTiers={localTiers} ollamaModels={ollamaModels}
              ollamaPane={ollamaPane} workspaceNavigation={workspaceNavigation} localDirty={localDirty}
              localSaving={localSaving} onSave={() => void saveLocal()} patchLocalTiers={patchLocalTiers}
              onDefaultModelChange={(value) => setLocalDoc((d) => ({ ...d, llm_model: value }))} />
          ) : null}
        </AiConfigSectionCard>
        </div>
      ) : null}
      {confirmDialog}
    </div>
  );
}
