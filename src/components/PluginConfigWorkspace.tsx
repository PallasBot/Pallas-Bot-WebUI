import { queryKeys } from "@/api/queryKeys";
import { isInboundFilterField } from "@/config/inboundFilterFields";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";
import {
  forwardRef,
  Fragment,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { configTarget, useConfigTargetReveal } from "@/hooks/useConfigTargetReveal";
import GlobalConfigSearchResults from "@/components/GlobalConfigSearchResults";
import { FrequencyPicker, frequencyPresets, SettingsDirectory, SettingsGuide, settingsSections, SpeechPicker, speechPresets } from "@/components/config/SettingsDirectory";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileText, Layers, Save, Shield, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchPluginConfig,
  fetchPluginConfigRawSnapshot,
  putPluginConfig,
  putPluginConfigRaw,
} from "@/api/console";
import {
  fetchPluginBundledReadme,
  fetchPluginStoreReadme,
  fetchPlugins,
  postPluginConfigCheck,
} from "@/api/fullConsole";
import type { PluginRow } from "@/api/pallasTypes";
import SearchInput from "@/components/SearchInput";
import HelpImagePreview from "@/components/HelpImagePreview";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SELECT_TRIGGER, CHROME_TOOLS_TRAILING } from "@/components/ChromeTools";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import { invalidatePluginCatalogQueries } from "@/utils/catalogQueryInvalidation";
import DynamicConfigPanel from "@/components/config/DynamicConfigPanel";
import ConfigHistory from "@/components/config/ConfigHistory";
import ConfigFieldsCard from "@/components/config/ConfigFieldsCard";
import RepeaterChecks from "@/components/config/RepeaterChecks";
import { TargetGroup } from "@/components/config/RepeaterGroups";
import {
  DRAW_GATEWAY_PANEL_FIELD_NAMES,
} from "@/components/draw/DrawProviderGatewayPanel";
import ProviderGatewayPanel from "@/components/provider/ProviderGatewayPanel";
import HelpTagOverridesPanel, {
  HELP_TAG_OVERRIDES_FIELD,
} from "@/components/help/HelpTagOverridesPanel";
import PluginHelpTagField from "@/components/help/PluginHelpTagField";
import PluginGovernancePanel from "@/components/PluginGovernancePanel";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";
import ReadmeMarkdown from "@/components/ReadmeMarkdown";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { NativeTextarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { PluginReadmeTarget } from "@/utils/pluginReadmeTarget";
import { normalizeBundledReadmeMarkdown, readmeMarkdownToSafeHtml } from "@/utils/pluginReadme";
import { cn } from "@/lib/utils";
import { collectFieldValues, fieldValuesFromConfig, parsePluginConfigField } from "@/utils/pluginConfigFieldModel";
import { pushConsoleToast } from "@/utils/consoleToast";
import type { PluginConfigField } from "@/api/console";
import { useDraftProtection, type DraftNavigation } from "@/components/DraftProtection";
import {
  DRAW_PROVIDER_GATEWAY_BINDING,
  normalizeProviderGatewayBinding,
  providerGatewayBoundFieldNames,
  type ProviderGatewayBinding,
} from "@/utils/providerGateways";

const HELP_TAG_OVERRIDE_FIELD_SET = new Set<string>([HELP_TAG_OVERRIDES_FIELD]);

function pluginPartialSaveMessage(error: unknown): string | null {
  if (!error || typeof error !== "object" || !("response" in error)) return null;
  const response = (error as { response?: unknown }).response;
  if (
    !response
    || typeof response !== "object"
    || !("data" in response)
    || !("status" in response)
    || (response as { status?: unknown }).status !== 500
  ) return null;
  const data = (response as { data?: unknown }).data;
  if (!data || typeof data !== "object" || !("detail" in data)) return null;
  const detail = (data as { detail?: unknown }).detail;
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null;
  const result = detail as Record<string, unknown>;
  if (
    result.code !== "PLUGIN_CONFIG_PARTIAL_SAVE"
    || typeof result.message !== "string"
    || (result.save_state !== "partial" && result.save_state !== "unknown")
    || !Array.isArray(result.saved_sections)
    || !result.saved_sections.every((section) => typeof section === "string")
    || !(result.failed_section === null || typeof result.failed_section === "string")
  ) {
    return null;
  }
  if ("write_state" in result && !["partial", "written", "unknown"].includes(String(result.write_state))) {
    return "配置保存结果不完整，写入状态未知；草稿仍保留，请刷新核对后再操作";
  }
  if (result.write_state === "written") {
    return "配置已写入，运行状态未知；草稿仍保留，请刷新核对";
  }
  return result.save_state === "partial"
    ? "部分配置已保存，其余配置状态未确认；草稿仍保留，请检查后再重试"
    : "配置保存结果不完整，部分内容可能已保存；草稿仍保留，请刷新配置并核对后重试";
}

type ConfigTab = "governance" | "config" | "readme";

const WORKSPACE_TAB_ICONS: Record<ConfigTab, LucideIcon> = {
  governance: Shield,
  config: SlidersHorizontal,
  readme: FileText,
};

/** 画画配置提交体：表单字段 + 网关面板键（schema 尚未热载到新键时也写入）。 */
function collectDrawPluginValues(
  fields: PluginConfigField[],
  fieldValues: Record<string, string>,
): Record<string, unknown> {
  const values = collectFieldValues(fields, fieldValues);
  const byName = new Map(fields.map((f) => [f.name, f]));
  for (const key of DRAW_GATEWAY_PANEL_FIELD_NAMES) {
    if (!(key in fieldValues)) continue;
    const field = byName.get(key);
    if (field) {
      values[key] = parsePluginConfigField(field, fieldValues[key] ?? "");
      continue;
    }
    const raw = fieldValues[key] ?? "";
    if (key === "pallas_image_cost_per_image") {
      const n = Number(raw);
      values[key] = Number.isFinite(n) && n > 0 ? n : 0;
      continue;
    }
    if (key === "pallas_image_stats_cost_currency") {
      values[key] = String(raw || "").trim().toUpperCase();
      continue;
    }
    if (key === "pallas_image_api_backends") {
      try {
        values[key] = JSON.parse(raw || "[]");
      } catch {
        values[key] = [];
      }
      continue;
    }
    if (
      key === "pallas_image_ai_runtime_fallback_to_plugin" ||
      key.endsWith("_enabled")
    ) {
      values[key] = ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
      continue;
    }
    if (
      key === "pallas_image_ai_runtime_open_circuit_failures" ||
      key === "pallas_image_ai_runtime_circuit_cooldown_sec"
    ) {
      const n = Number(raw);
      values[key] = Number.isFinite(n) ? n : 0;
      continue;
    }
    values[key] = raw;
  }
  return values;
}

export type PluginConfigWorkspaceHandle = {
  save: () => Promise<void>;
  runConfigCheck: () => Promise<void>;
  openDraft: (source: "form" | "raw") => void;
  getFieldValue: (fieldName: string) => string;
  setFieldValue: (fieldName: string, value: string) => void;
  dirty: boolean;
  saveDirty: boolean;
  saving: boolean;
  checking: boolean;
  loading: boolean;
  hasData: boolean;
  supportsConfigCheck: boolean;
  inactiveDraft?: "form" | "raw";
  governance?: boolean;
  feedback?: { message: string; failed: boolean; occurredAt?: number };
};

export type PluginConfigWorkspaceStatus = Omit<
  PluginConfigWorkspaceHandle,
  "save" | "runConfigCheck" | "openDraft" | "getFieldValue" | "setFieldValue"
>;

type Props = {
  pluginName: string;
  presentation?: "page" | "dialog";
  initialPluginRow?: PluginRow | null;
  readmeTarget?: PluginReadmeTarget | null;
  onStatusChange?: (status: PluginConfigWorkspaceStatus) => void;
  shouldBlockNavigation?: (transition: DraftNavigation) => boolean;
  /** 仅展示这些表单字段；未传则展示全部（网关绑定键仍隐藏） */
  includeFields?: string[];
  /**
   * 是否展示网关面板。
   * 默认：未限制字段时展示；传入 includeFields 后默认不展示（除非显式 true）。
   */
  includeGateways?: boolean;
  /** 紧凑嵌入：只保留配置表单，隐藏治理 / README / 模式切换 */
  compact?: boolean;
  /** 独立治理页面与基础配置复用同一份核心配置表单，但各自只展示并写入所属字段。 */
  coreSection?: "message_scrub";
  /** group.id 或 group.title → 分组标题覆盖 */
  groupTitles?: Record<string, string>;
  /** group.id → 副文案覆盖 */
  groupSubtitles?: Record<string, string>;
  /** 嵌入外层分区时去掉内部分组标题 */
  hideGroupHeaders?: boolean;
  workspaceSlot?: HTMLDivElement | null;
};

function PluginBundledReadme({
  name,
  readmeTarget,
}: {
  name: string;
  readmeTarget?: PluginReadmeTarget | null;
}) {
  const readmeQ = useQuery({
    queryKey: ["plugin-bundled-readme", name, readmeTarget?.kind, readmeTarget?.id],
    queryFn: async () => {
      try {
        const bundled = await fetchPluginBundledReadme(name);
        if (bundled.markdown.trim()) {
          return normalizeBundledReadmeMarkdown(bundled.markdown, name);
        }
      } catch {
        // fall through
      }
      if (!readmeTarget) throw new Error("暂无 README 来源");
      return fetchPluginStoreReadme(readmeTarget.kind, readmeTarget.id, {
        repositoryUrl: readmeTarget.repositoryUrl,
      });
    },
  });

  const html = useMemo(() => {
    const md = readmeQ.data?.trim();
    if (!md) return "";
    return readmeMarkdownToSafeHtml(md, readmeTarget?.repositoryUrl || name);
  }, [readmeQ.data, readmeTarget, name]);

  return (
    <StateBlock
      loading={readmeQ.isLoading}
      error={readmeQ.error}
      empty={!html}
      emptyText={readmeQ.error ? undefined : "暂无 README 内容"}
    >
      <ReadmeMarkdown
        html={html}
        className="plugin-readme-panel__body readme-markdown markdown-body"
      />
    </StateBlock>
  );
}

const PluginConfigWorkspace = forwardRef<PluginConfigWorkspaceHandle, Props>(function PluginConfigWorkspace(
  {
    pluginName,
    presentation = "page",
    initialPluginRow,
    readmeTarget,
    onStatusChange,
    shouldBlockNavigation,
    includeFields,
    includeGateways,
    compact = false,
    coreSection,
    groupTitles,
    groupSubtitles: groupSubtitlesProp,
    hideGroupHeaders = false,
    workspaceSlot,
  },
  ref,
) {
  const qc = useQueryClient();
  const name = pluginName.trim();
  const isDialog = presentation === "dialog";
  const supportsConfigCheck = name === "draw" && !compact;
  const isHelpPlugin = name === "help";
  const pluginResolvedId = (initialPluginRow?.resolved_plugin_id || name).trim();
  const showDrawAiConfigHint = pluginResolvedId === "draw" && !compact;
  const fieldAllowSet = useMemo(
    () => (includeFields ? new Set(includeFields) : null),
    [includeFields],
  );
  const embeddedCoreSection = name === "pb_core" && coreSection === "message_scrub";
  const showGateways = includeGateways ?? (!embeddedCoreSection && fieldAllowSet == null);

  const [mode, setMode] = useState<"form" | "raw">("form");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [formBaseline, setFormBaseline] = useState("");
  const [formReady, setFormReady] = useState(false);
  const [raw, setRaw] = useState("");
  const [rawBaseline, setRawBaseline] = useState("");
  const [rawReady, setRawReady] = useState(false);
  const [checking, setChecking] = useState(false);
  const runningAction = useRef(false);
  const [checkErr, setCheckErr] = useState("");
  const [checkLines, setCheckLines] = useState<string[]>([]);
  const [saveFeedback, setSaveFeedback] = useState<{
    pluginName: string;
    source: "form" | "raw";
    snapshot: string;
    message: string;
    failed: boolean;
    occurredAt?: number;
  } | null>(null);
  const [saveSuccessAt, setSaveSuccessAt] = useState(0);
  const [saveError, setSaveError] = useState<{
    pluginName: string;
    source: "form" | "raw";
    snapshot: string;
    message: string;
    occurredAt: number;
  } | null>(null);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const locationTarget = configTarget(location.search, location.hash, location.key);
  const configRoot = useRef<HTMLDivElement>(null);
  const requestedField = params.get("field") || "";
  const [manualSearch, setManualSearch] = useState("");
  const fieldSearch = requestedField || manualSearch;
  function changeSearch(value: string) {
    setManualSearch(value);
    if (!requestedField) return;
    const next = new URLSearchParams(params);
    next.delete("field");
    setParams(next, { replace: true });
  }
  const searchInput = useRef<HTMLInputElement>(null);
  const [detailTab, setDetailTab] = useState<ConfigTab>("config");
  useEffect(() => {
    if (!requestedField) return;
    setManualSearch("");
    setDetailTab("config");
    setMode("form");
  }, [name, requestedField, location.key]);
  const fieldValuesRef = useRef(fieldValues);
  fieldValuesRef.current = fieldValues;
  const rawRef = useRef(raw);
  rawRef.current = raw;
  const formBaselineRef = useRef(formBaseline);
  const formRevision = useRef<string | null>(null);
  const rawRevision = useRef<string | null>(null);
  formBaselineRef.current = formBaseline;
  const rawBaselineRef = useRef(rawBaseline);
  rawBaselineRef.current = rawBaseline;
  const formNameRef = useRef("");
  const rawNameRef = useRef("");
  const formSaveRefreshAtRef = useRef(0);
  const formSaveRefreshPendingRef = useRef(false);
  const canUseRaw = name !== "pb_core";

  const cfgQ = useQuery({
    queryKey: ["plugin-config", name],
    queryFn: () => fetchPluginConfig(name),
    enabled: Boolean(name),
  });
  const rawQ = useQuery({
    queryKey: ["plugin-config-raw", name],
    queryFn: () => fetchPluginConfigRawSnapshot(name),
    enabled: Boolean(name) && canUseRaw && mode === "raw",
  });
  const pluginRowQ = useQuery({
    queryKey: queryKeys.pluginRow(name),
    queryFn: async () => {
      const rows = await fetchPlugins();
      return rows.find((r) => (r.resolved_plugin_id || r.name) === name) ?? null;
    },
    enabled: Boolean(name) && !initialPluginRow,
    initialData: initialPluginRow ?? undefined,
  });

  const pluginRow = initialPluginRow ?? pluginRowQ.data ?? null;
  const pluginMetadataExtra = pluginRow?.metadata?.extra;
  const pluginMetadataExtraRecord =
    pluginMetadataExtra !== null && typeof pluginMetadataExtra === "object" && !Array.isArray(pluginMetadataExtra)
      ? pluginMetadataExtra as Record<string, unknown>
      : null;
  const hasConfigFields = Boolean(cfgQ.data?.fields.length);
  const editorMode = canUseRaw ? mode : "form";
  const hasGovernanceTab = Boolean(pluginResolvedId) && !compact;
  const showReadmeTab = isDialog && !compact;

  const fields = cfgQ.data?.fields || [];
  function ownsCoreField(field: string) {
    return name !== "pb_core" || isInboundFilterField(field, cfgQ.data?.field_groups) === embeddedCoreSection;
  }

  useEffect(() => {
    setMode("form");
  }, [name]);
  const gatewayWidgets = useMemo(() => {
    const fromSchema: Array<{ anchor: string; binding: ProviderGatewayBinding }> = [];
    for (const field of fields) {
      if (field.ui_widget !== "provider_gateway") continue;
      const binding = normalizeProviderGatewayBinding(field.ui_gateway, {
        anchorField: field.name,
      });
      if (binding) fromSchema.push({ anchor: field.name, binding });
    }
    if (fromSchema.length) return fromSchema;
    if (name === "draw") {
      return [{ anchor: "pallas_image_api_backends", binding: DRAW_PROVIDER_GATEWAY_BINDING }];
    }
    return [];
  }, [fields, name]);

  const gatewayHiddenFieldSet = useMemo(() => {
    const set = new Set<string>();
    for (const widget of gatewayWidgets) {
      for (const key of providerGatewayBoundFieldNames(widget.binding, widget.anchor)) {
        set.add(key);
      }
    }
    if (name === "draw") {
      for (const key of DRAW_GATEWAY_PANEL_FIELD_NAMES) set.add(key);
    }
    return set;
  }, [gatewayWidgets, name]);

  useEffect(() => {
    if (!cfgQ.data?.fields) return;
    if (formSaveRefreshPendingRef.current || cfgQ.dataUpdatedAt === formSaveRefreshAtRef.current) return;
    const nameChanged = formNameRef.current !== name;
    if (nameChanged || !formReady || JSON.stringify(fieldValuesRef.current) === formBaselineRef.current) {
      let next: Record<string, string>;
      try {
        next = fieldValuesFromConfig(cfgQ.data.fields);
      } catch (e) {
        pushConsoleToast(e instanceof Error ? e.message : "无法读取配置内容，请检查格式", "err");
        next = {};
      }
      const nextBaseline = JSON.stringify(next);
      formNameRef.current = name;
      formRevision.current = cfgQ.data.revision ?? null;
      fieldValuesRef.current = next;
      formBaselineRef.current = nextBaseline;
      setFieldValues(next);
      setFormBaseline(nextBaseline);
      setFormReady(true);
      if (nameChanged) setMode("form");
    }
  }, [cfgQ.data, cfgQ.dataUpdatedAt, formReady, name]);

  useEffect(() => {
    setSaveFeedback(null);
    setSaveSuccessAt(0);
    setSaveError(null);
  }, [name]);

  useEffect(() => {
    if (!saveSuccessAt) return;
    const timer = window.setTimeout(() => setSaveSuccessAt(0), 900);
    return () => window.clearTimeout(timer);
  }, [saveSuccessAt]);

  useEffect(() => {
    const snapshot = JSON.stringify(fieldValues);
    if (saveFeedback?.pluginName === name && saveFeedback.source === "form" && snapshot !== saveFeedback.snapshot) {
      setSaveFeedback(null);
    }
    if (saveError?.pluginName === name && saveError.source === "form" && snapshot !== saveError.snapshot) {
      setSaveError(null);
    }
  }, [fieldValues, name, saveError, saveFeedback]);

  useEffect(() => {
    if (saveFeedback?.pluginName === name && saveFeedback.source === "raw" && raw !== saveFeedback.snapshot) {
      setSaveFeedback(null);
    }
    if (saveError?.pluginName === name && saveError.source === "raw" && raw !== saveError.snapshot) {
      setSaveError(null);
    }
  }, [name, raw, saveError, saveFeedback]);

  useEffect(() => {
    if (saveFeedback?.pluginName === name && saveFeedback.source === "form" && cfgQ.data?.fields) {
      if (cfgQ.dataUpdatedAt === formSaveRefreshAtRef.current) {
        formSaveRefreshAtRef.current = 0;
        return;
      }
      const current = JSON.stringify(fieldValuesFromConfig(cfgQ.data.fields));
      if (current !== saveFeedback.snapshot) setSaveFeedback(null);
    }
  }, [cfgQ.data, cfgQ.dataUpdatedAt, name, saveFeedback]);

  useEffect(() => {
    setCheckErr("");
    setCheckLines([]);
  }, [name]);

  useEffect(() => {
    if (rawQ.data == null) return;
    if (
      saveFeedback?.pluginName === name
      && saveFeedback.source === "raw"
      && rawQ.data.toml !== saveFeedback.snapshot
    ) {
      setSaveFeedback(null);
    }
    const nameChanged = rawNameRef.current !== name;
    if (nameChanged || !rawReady || rawRef.current === rawBaselineRef.current) {
      rawNameRef.current = name;
      rawRevision.current = rawQ.data.revision ?? null;
      rawRef.current = rawQ.data.toml;
      rawBaselineRef.current = rawQ.data.toml;
      setRaw(rawQ.data.toml);
      setRawBaseline(rawQ.data.toml);
      setRawReady(true);
    }
  }, [name, rawQ.data, rawReady, saveFeedback]);

  useEffect(() => {
    if (detailTab === "governance" && !hasGovernanceTab) setDetailTab("config");
    if (detailTab === "readme" && !showReadmeTab) {
      setDetailTab(hasGovernanceTab ? "governance" : "config");
    }
  }, [detailTab, hasGovernanceTab, showReadmeTab]);

  async function submitForm(values: Record<string, unknown>) {
    const revision = formRevision.current;
    const response = revision
      ? await putPluginConfig(name, values, revision)
      : await putPluginConfig(name, values);
    if (name !== "draw") return response;
    const switches = fields.filter(f => f.kind === "bool" && typeof values[f.name] === "boolean");
    if (!switches.length) return response;

    // PUT echoes the validated input. Only a separate read can confirm what the plugin sees.
    const current = await fetchPluginConfig(name).catch(() => {
      throw new Error("无法核对画画配置，请刷新后确认");
    });
    const mismatch = switches.find(f => current.fields.find(row => row.name === f.name)?.current !== values[f.name]);
    if (mismatch) throw new Error(`「${mismatch.label || mismatch.name}」与保存后的配置不一致，请刷新后核对`);
    return response;
  }

  const saveForm = useMutation({
    mutationFn: (snapshot: Record<string, string>) => {
      const fields = (cfgQ.data?.fields || []).filter(field => (name !== "greeting" || field.name !== "enable_kick_ban") && ownsCoreField(field.name));
      if (name === "pb_core" || name === "repeater") {
        const original: Record<string, string> = JSON.parse(formBaselineRef.current);
        const inherit = fields.filter(f => (!fieldAllowSet || fieldAllowSet.has(f.name)) &&
          f.can_inherit && snapshot[`inherit:${f.name}`]).map(f => f.name);
        const changed = fields.filter(({ name: key }) => !inherit.includes(key) &&
          (!fieldAllowSet || fieldAllowSet.has(key)) && snapshot[key] !== original[key]);
        const values = collectFieldValues(changed, snapshot);
        if (inherit.length) values.__inherit__ = inherit;
        return submitForm(values);
      }
      if (name === "draw") {
        const original: Record<string, string> = JSON.parse(formBaselineRef.current);
        const changed = Object.keys(snapshot).filter(key => snapshot[key] !== original[key]);
        const switches = fields.filter(f => f.kind === "bool" && changed.includes(f.name));
        if (switches.length && switches.length === changed.length) {
          return submitForm(collectFieldValues(switches, snapshot));
        }
      }
      const payload =
        name === "draw"
          ? collectDrawPluginValues(fields, snapshot)
          : collectFieldValues(fields, snapshot);
      return submitForm(payload);
    },
    onMutate: () => {
      setSaveFeedback(null);
      setSaveSuccessAt(0);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      formRevision.current = response?.revision ?? null;
      const result = configApplicationMessage(response, "配置已保存");
      if (!result.failed) setSaveSuccessAt(Date.now());
      setSaveError(null);
      pushConsoleToast(result.message, result.failed ? "err" : "ok");
      const saved = { ...snapshot };
      const pending = { ...fieldValuesRef.current };
      const inherited = Object.keys(snapshot).filter(key => key.startsWith("inherit:"));
      const restored = inherited.length ? fieldValuesFromConfig(response.fields ?? []) : {};
      for (const key of inherited) {
        const field = key.slice(8);
        delete saved[key];
        saved[field] = restored[field] ?? snapshot[field];
        if (pending[key]) {
          delete pending[key];
          pending[field] = saved[field];
        }
      }
      if (JSON.stringify(pending) !== JSON.stringify(fieldValuesRef.current)) {
        fieldValuesRef.current = pending;
        setFieldValues(pending);
      }
      const nextBaseline = JSON.stringify(saved);
      formBaselineRef.current = nextBaseline;
      setFormBaseline(nextBaseline);
      formSaveRefreshPendingRef.current = true;
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-config", name] }),
        qc.invalidateQueries({ queryKey: ["plugin-config-raw", name] }),
        ...(embeddedCoreSection ? [qc.invalidateQueries({ queryKey: ["common-config", "message_scrub"] })] : []),
        invalidatePluginCatalogQueries(qc),
      ]);
      formSaveRefreshAtRef.current = qc.getQueryState(["plugin-config", name])?.dataUpdatedAt ?? 0;
      formSaveRefreshPendingRef.current = false;
      if (result.persistent && JSON.stringify(fieldValuesRef.current) === nextBaseline) {
        setSaveFeedback({ ...result, occurredAt: result.failed ? Date.now() : undefined, pluginName: name, source: "form", snapshot: nextBaseline });
      }
    },
    onError: (e) => {
      const message = pluginPartialSaveMessage(e)
        || axiosErrorDetail(e)
        || (e instanceof Error ? e.message : "保存失败");
      setSaveFeedback(null);
      setSaveError({
        pluginName: name,
        occurredAt: Date.now(),
        source: "form",
        snapshot: JSON.stringify(fieldValuesRef.current),
        message: message.includes("草稿仍保留") ? message : `${message}；草稿仍保留`,
      });
      pushConsoleToast(message, "err");
    },
  });

  const saveGatewayPatch = useMutation({
    mutationFn: async (snapshot: Record<string, string>) => {
      const fields = cfgQ.data?.fields || [];
      const payload =
        name === "draw"
          ? collectDrawPluginValues(fields, snapshot)
          : collectFieldValues(fields, snapshot);
      return submitForm(payload);
    },
    onSuccess: async (response, snapshot) => {
      formRevision.current = response?.revision ?? null;
      const nextBaseline = JSON.stringify(snapshot);
      formBaselineRef.current = nextBaseline;
      setFormBaseline(nextBaseline);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-config", name] }),
        qc.invalidateQueries({ queryKey: ["plugin-config-raw", name] }),
        invalidatePluginCatalogQueries(qc),
      ]);
    },
  });

  const saveRaw = useMutation({
    mutationFn: (snapshot: string) => rawRevision.current
      ? putPluginConfigRaw(name, snapshot, rawRevision.current) : putPluginConfigRaw(name, snapshot),
    onMutate: () => {
      setSaveFeedback(null);
      setSaveSuccessAt(0);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      rawRevision.current = response?.revision ?? null;
      const result = configApplicationMessage(response, "原始配置已保存");
      if (!result.failed) setSaveSuccessAt(Date.now());
      setSaveError(null);
      pushConsoleToast(result.message, result.failed ? "err" : "ok");
      rawBaselineRef.current = snapshot;
      setRawBaseline(snapshot);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["plugin-config", name] }),
        qc.invalidateQueries({ queryKey: ["plugin-config-raw", name] }),
        invalidatePluginCatalogQueries(qc),
      ]);
      if (result.persistent && rawRef.current === snapshot) {
        setSaveFeedback({ ...result, occurredAt: result.failed ? Date.now() : undefined, pluginName: name, source: "raw", snapshot });
      }
    },
    onError: (e) => {
      const message = pluginPartialSaveMessage(e)
        || axiosErrorDetail(e)
        || (e instanceof Error ? e.message : "保存失败");
      setSaveFeedback(null);
      setSaveError({
        pluginName: name,
        occurredAt: Date.now(),
        source: "raw",
        snapshot: rawRef.current,
        message: message.includes("草稿仍保留") ? message : `${message}；草稿仍保留`,
      });
      pushConsoleToast(message, "err");
    },
  });

  const saving = saveForm.isPending || saveRaw.isPending || saveGatewayPatch.isPending;
  const loading = cfgQ.isLoading;
  const hasData = Boolean(cfgQ.data);
  const formDirty = formReady && JSON.stringify(fieldValues) !== formBaseline;
  const rawDirty = rawReady && raw !== rawBaseline;
  const dirty = formDirty || (canUseRaw && rawDirty);
  const activeEditor = detailTab === "config";
  const saveDirty = activeEditor && (editorMode === "raw" ? rawDirty : formDirty);
  const inactiveDraft: PluginConfigWorkspaceStatus["inactiveDraft"] = dirty && !saveDirty
    ? rawDirty && (editorMode === "raw" || !formDirty) ? "raw" : "form"
    : undefined;
  const feedback = useMemo(() => {
    if (saveError?.pluginName === name) return { message: saveError.message, failed: true, occurredAt: saveError.occurredAt };
    if (saveFeedback?.pluginName === name) return { message: saveFeedback.message, failed: saveFeedback.failed, occurredAt: saveFeedback.occurredAt };
    return undefined;
  }, [name, saveError, saveFeedback]);
  useDraftProtection(dirty, shouldBlockNavigation);
  const usesHelpTagOverridesPanel = isHelpPlugin;
  const formFields = (() => {
    let list = fields;
    if (gatewayHiddenFieldSet.size) {
      list = list.filter((f) => !gatewayHiddenFieldSet.has(f.name));
    }
    if (usesHelpTagOverridesPanel) list = list.filter((f) => !HELP_TAG_OVERRIDE_FIELD_SET.has(f.name));
    if (name === "greeting") list = list.filter(field => field.name !== "enable_kick_ban");
    if (name === "pb_core") list = list.filter(field => ownsCoreField(field.name));
    if (fieldAllowSet) list = list.filter((f) => fieldAllowSet.has(f.name));
    return list;
  })();
  const visibleGatewayWidgets = showGateways ? gatewayWidgets : [];

  async function patchFieldValuesAndPersist(patch: Record<string, string>) {
    if (runningAction.current) throw new Error("配置正在处理，请稍后重试");
    runningAction.current = true;
    const snapshot = { ...fieldValuesRef.current, ...patch };
    fieldValuesRef.current = snapshot;
    setFieldValues(snapshot);
    try {
      await saveGatewayPatch.mutateAsync(snapshot);
    } finally {
      runningAction.current = false;
    }
  }

  async function runConfigCheck() {
    if (!cfgQ.data || !supportsConfigCheck || runningAction.current) return;
    runningAction.current = true;
    setChecking(true);
    setCheckErr("");
    setCheckLines([]);
    try {
      const fields = cfgQ.data.fields;
      const values =
        name === "draw"
          ? collectDrawPluginValues(fields, fieldValues)
          : collectFieldValues(fields, fieldValues);
      const r = await postPluginConfigCheck(name, values);
      setCheckLines(r.lines || []);
    } catch (e) {
      setCheckErr(axiosErrorDetail(e));
    } finally {
      runningAction.current = false;
      setChecking(false);
    }
  }

  async function save() {
    if (!cfgQ.data || !saveDirty || runningAction.current) return;
    runningAction.current = true;
    try {
      if (editorMode === "raw") await saveRaw.mutateAsync(rawRef.current);
      else await saveForm.mutateAsync({ ...fieldValuesRef.current });
    } catch {
      // mutation 自己呈现错误并保留草稿。
    } finally {
      runningAction.current = false;
    }
  }

  useImperativeHandle(ref, () => ({
    save,
    runConfigCheck,
    openDraft: (source) => {
      setDetailTab("config");
      setMode(source);
    },
    getFieldValue: (fieldName: string) => fieldValues[fieldName] ?? "",
    setFieldValue: (fieldName: string, value: string) => {
      setFieldValues((prev) => {
        if (prev[fieldName] === value) return prev;
        const next = { ...prev, [fieldName]: value };
        fieldValuesRef.current = next;
        return next;
      });
    },
    dirty,
    saveDirty,
    saving,
    checking,
    loading,
    hasData,
    supportsConfigCheck,
    inactiveDraft,
    feedback,
  }));

  useLayoutEffect(() => {
    onStatusChange?.({ dirty, saveDirty, saving, checking, loading, hasData, supportsConfigCheck, inactiveDraft, feedback, governance: detailTab === "governance" });
  }, [dirty, saveDirty, saving, checking, loading, hasData, supportsConfigCheck, inactiveDraft, feedback, onStatusChange, detailTab]);

  const tabButtons: Array<{ id: ConfigTab; label: string; show: boolean }> = [
    { id: "governance", label: "治理", show: hasGovernanceTab },
    { id: "config", label: "插件配置", show: true },
    { id: "readme", label: "README", show: showReadmeTab },
  ];

  const workspaceTabOptions = tabButtons
    .filter((t) => t.show)
    .map((t) => ({ value: t.id, label: t.label }));

  const currentWorkspaceLabel =
    workspaceTabOptions.find((t) => t.value === detailTab)?.label ?? "插件配置";

  const workspaceSelect = (
    <Select
      value={detailTab}
      onValueChange={(v) => {
        preserveShellMainScroll(() => setDetailTab(v as ConfigTab));
      }}
    >
      <SelectTrigger
        className={CHROME_SELECT_TRIGGER}
        aria-label="工作区"
      >
        <SelectValue placeholder="工作区">{currentWorkspaceLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start">
        {workspaceTabOptions.map((t) => (
          <SelectItem key={t.value} value={t.value}>
            <ChromeOptionLabel icon={WORKSPACE_TAB_ICONS[t.value]}>
              {t.label}
            </ChromeOptionLabel>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  const modeToggle = detailTab === "config" && hasConfigFields && canUseRaw ? (
    <SegTabs
      className="plugin-config-page__mode-toggle"
      size="toolbar"
      tone="inset"
      ariaLabel="配置编辑模式"
      value={mode}
      onValueChange={(v) => setMode(v === "raw" ? "raw" : "form")}
      options={[
        { value: "form", label: "表单" },
        { value: "raw", label: "Raw TOML", className: "plugin-config-page__mode-tab--raw" },
      ]}
    />
  ) : null;
  const inConfigDialog = workspaceSlot !== undefined && !compact;
  const standaloneConfig = compact && (name === "repeater" || name === "pb_core") && !isDialog && !embeddedCoreSection;
  const showSearch = (inConfigDialog || standaloneConfig) && activeEditor && editorMode === "form" && formFields.length > 0;
  const target = (showSearch || embeddedCoreSection) && requestedField && formFields.some(f => f.name === requestedField) ? requestedField : undefined;
  const query = showSearch && !target && !gatewayHiddenFieldSet.has(fieldSearch) ? fieldSearch.trim().toLowerCase() : "";
  const core = name === "pb_core";
  const sections = settingsSections(standaloneConfig ? formFields : [], standaloneConfig ? cfgQ.data?.field_groups ?? [] : [], core);
  const targetSection = target && Array.from(sections.values()).find(s => s.id !== "common" && s.names.has(target));
  const requested = targetSection ? targetSection.id : params.get("section") || (sections.has("common") ? "common" : "all");
  const section = sections.get(requested) ?? sections.get("all")!;
  const sectionFields = standaloneConfig && !query ? formFields.filter(field => section.names.has(field.name)) : formFields;
  const showPresets = !core && section.id === "common" && !query && !target;
  const presets = showPresets ? frequencyPresets(sectionFields) : [];
  const speech = showPresets ? speechPresets(sectionFields) : [];
  const presetFields = new Set<string>();
  if (presets.length) {
    presetFields.add("answer_threshold");
    presetFields.add("answer_threshold_weights");
    presetFields.add("repeater_answer_enabled");
  }
  if (speech.length) {
    presetFields.add("repeater_speak_enabled");
    presetFields.add("speak_threshold");
  }
  const displayedFields = sectionFields.filter(f => !presetFields.has(f.name));
  function applyPreset(patch: Record<string, string>) {
    setFieldValues(prev => {
      const next = { ...prev, ...patch };
      for (const key of Object.keys(patch)) delete next[`inherit:${key}`];
      return next;
    });
  }
  useConfigTargetReveal(configRoot, { ...locationTarget, field: target ?? "" }, Boolean(target) && !loading);
  const baseline = (standaloneConfig || embeddedCoreSection) && formDirty ? JSON.parse(formBaseline) : null;
  const modified = baseline ? formFields.filter(f => fieldValues[`inherit:${f.name}`] || fieldValues[f.name] !== baseline[f.name]) : [];

  const ConfigSurface = standaloneConfig ? ConfigFieldsCard : Fragment;
  const configBody = (
    <>
      {!isDialog && feedback ? (
        <ConfigApplicationFeedback message={feedback.message} failed={feedback.failed} />
      ) : null}
      {!compact && isDialog && workspaceSlot && createPortal(workspaceSelect, workspaceSlot)}
      {!compact && !inConfigDialog && (
        <ChromeTools className="plugin-config-workspace__chrome">
          <ChromeField label="工作区" icon={Layers} className="shrink-0">{workspaceSelect}</ChromeField>
          {modeToggle && <div className={CHROME_TOOLS_TRAILING}>{modeToggle}</div>}
        </ChromeTools>
      )}
      {isDialog && name === "repeater" && (
        <Link className="mb-3 inline-block text-sm underline" to="/repeater">复读概览与消息查询</Link>
      )}
      {isDialog && name === "pb_core" && <Link className="mb-3 inline-block text-sm underline" to="/settings">基础配置</Link>}
      {standaloneConfig && showSearch ? (
        <ChromeTools wrapOnNarrow className="config-editor-tools">
          <SearchInput ref={searchInput} aria-label="搜索配置项" clearLabel="清除配置搜索"
            className="min-w-[6rem] flex-1" placeholder={core ? "搜索全局配置与页面" : "搜索所有分区"}
            value={fieldSearch} onValueChange={changeSearch} />
          {sections.size > 1 && <SettingsDirectory sections={sections} active={section.id} core={core} onSelect={() => setManualSearch("")} />}
          <Button className="shrink-0" size="sm" disabled={saving || !saveDirty} onClick={() => void save()} icon={saveSuccessAt ? Check : Save}
            data-save-state={saveSuccessAt ? "success" : saving ? "saving" : undefined}>
            {saving ? "保存中…" : saveSuccessAt ? "已保存" : "保存配置"}
          </Button>
        </ChromeTools>
      ) : inConfigDialog && (showSearch || modeToggle) ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {showSearch && (
            <SearchInput ref={searchInput} aria-label="搜索配置项" clearLabel="清除配置搜索"
              className="flex-[1_1_14rem]" placeholder="搜索配置项、键名或说明"
              value={fieldSearch} onValueChange={changeSearch} />
          )}
          {modeToggle}
        </div>
      ) : null}

      {standaloneConfig && query && core && fieldSearch !== requestedField ? <GlobalConfigSearchResults query={fieldSearch} /> : null}
      <ConfigSurface>
      {activeEditor && hasConfigFields && <ConfigHistory key={name} plugin={name} blocked={dirty || saving || checking}
        revision={cfgQ.dataUpdatedAt} version={cfgQ.data?.revision}
        fieldNames={embeddedCoreSection ? new Set(formFields.map(f => f.name)) : undefined}
        trailing={modified.length > 0 && <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-2 gap-y-1" role="status">
          <span className="text-xs font-medium">未保存 {modified.length} 项</span>
          <Button type="button" size="sm" variant="ghost" disabled={saving}
            onClick={() => setFieldValues(baseline)}>撤销修改</Button>
        </div>} />}
      {standaloneConfig && <>
        {!core && <RepeaterChecks values={fieldValues} first={showPresets && fields.every(f => f.value_source !== "webui")} />}
        {modified.length > 0 && <p className="mb-3 text-xs text-muted-foreground">
          保存将提交所有分区的修改
          {modified.some(f => f.restart_required) && " · 含需重启 Bot 的配置"}
          {modified.filter(f => fieldValues[`inherit:${f.name}`]).map(f =>
            <span key={f.name}> · 取消覆盖：{f.label || f.name}</span>)}
        </p>}
        {!query && <>
          {requested !== section.id && <p role="status">该分区当前不可用，已显示全部配置</p>}
          {presets.length > 0 && <FrequencyPicker presets={presets} values={fieldValues} onChange={applyPreset} />}
          {speech.length > 0 && <SpeechPicker presets={speech} values={fieldValues} onChange={applyPreset} />}
          <SettingsGuide core={core} section={section.id} />
        </>}
      </>}

      {showDrawAiConfigHint && !isDialog ? (
        <p className="muted plugin-config-dialog__ai-hint">
          推荐在 <Link to="/media?panel=draw">媒体配置 · 画画</Link>
          管理网关，两处修改的是同一份配置
        </p>
      ) : null}

      {detailTab === "governance" && hasGovernanceTab ? (
        <section className={isDialog ? "plugin-config-page__governance-dialog" : "plugin-config-page__tab-panel"}>
          <PluginGovernancePanel
            pluginName={pluginRow?.name || name}
            presentation={isDialog ? "dialog" : "page"}
          />
        </section>
      ) : null}

      {detailTab === "readme" && showReadmeTab ? (
        <section className="plugin-config-page__tab-panel plugin-readme-panel">
          <header className="plugin-config-page__panel-head">
            <div>
              <h3 className="plugin-config-page__panel-title">README</h3>
              <p className="muted plugin-config-page__panel-desc">
                以下是插件仓库的说明；要修改设置，请切换到「插件配置」
              </p>
            </div>
          </header>
          <PluginBundledReadme name={pluginResolvedId} readmeTarget={readmeTarget} />
        </section>
      ) : null}

      {detailTab === "config" ? (
        <>
          {isHelpPlugin && editorMode === "form" && !compact && !query ? (
            <HelpImagePreview embedded={isDialog} defaultPlugin={name} />
          ) : null}
          {!hasConfigFields && !isHelpPlugin ? (
            <p className="muted plugin-config-page__fields-lead">没有可用的插件配置表单</p>
          ) : null}
          {checkErr ? <p className="text-sm text-destructive">{checkErr}</p> : null}
          {checkLines.length ? (
            <pre className="plugin-config-page__check-output">{checkLines.join("\n")}</pre>
          ) : null}
          {editorMode === "form" ? (
            <>
              {pluginResolvedId && !compact && !query ? (
                <PluginHelpTagField
                  className="mb-4"
                  selectClassName={isDialog ? "plugin-config-dialog__help-tag-select" : undefined}
                  pluginId={pluginResolvedId}
                  aliasIds={[
                    name,
                    pluginRow?.name,
                    pluginRow?.nb_plugin_name,
                    pluginRow?.resolved_plugin_id,
                  ].filter((x): x is string => Boolean(x && String(x).trim()))}
                  metadataExtra={pluginMetadataExtraRecord}
                  onOverridesSynced={
                    isHelpPlugin
                      ? (serialized) =>
                          setFieldValues((prev) => ({
                            ...prev,
                            [HELP_TAG_OVERRIDES_FIELD]: serialized,
                          }))
                      : undefined
                  }
                />
              ) : null}
              {hasConfigFields ? (
                <StateBlock
                  loading={loading}
                  error={cfgQ.error}
                  empty={false}
                  emptyText="此插件没有可编辑的设置"
                >
                  {!query && visibleGatewayWidgets.map((widget) => (
                    <ProviderGatewayPanel
                      key={widget.anchor}
                      className="mb-4"
                      fieldValues={fieldValues}
                      onFieldsPatch={patchFieldValuesAndPersist}
                      busy={saveGatewayPatch.isPending}
                      binding={widget.binding}
                    />
                  ))}
                  {usesHelpTagOverridesPanel && !compact && !query ? (
                    <HelpTagOverridesPanel
                      className="mb-4"
                      fieldValues={fieldValues}
                      onFieldChange={(fieldName, value) =>
                        setFieldValues((prev) => ({ ...prev, [fieldName]: value }))
                      }
                    />
                  ) : null}
                  {name === "greeting" && !query && fields.some(field => field.name === "enable_kick_ban") ? (
                    <Button asChild variant="outline" size="sm" className="mb-3">
                      <Link to="/blacklist?tab=rules">被踢时自动拉黑规则</Link>
                    </Button>
                  ) : null}
                  {embeddedCoreSection && !displayedFields.length ? <p role="alert" className="text-sm text-muted-foreground">消息审查配置不可用，请检查 PALLAS_MESSAGE_SCRUB_ENABLED</p> : null}
                  {displayedFields.length ? (
                    <TargetGroup.Provider value={target === "repeater_group_overrides" ? params.get("group") ?? "" : ""}>
                    <DynamicConfigPanel
                      search={query}
                      targetField={target}
                      targetVisit={location.key}
                      searchSource={({ pb_core: "pb_core 基础配置", repeater: "repeater 牛牛复读" })[name] ?? name}
                      fields={displayedFields}
                      dependencyFields={formFields}
                      guided={standaloneConfig || embeddedCoreSection}
                      fieldGroups={cfgQ.data?.field_groups}
                      fieldValues={fieldValues}
                      onFieldChange={(key, value) => {
                        if (!key.startsWith("inherit:")) return applyPreset({ [key]: value });
                        setFieldValues(prev => {
                          const next = { ...prev };
                          if (value) next[key] = value;
                          else delete next[key];
                          return next;
                        });
                      }}
                      groupTitles={groupTitles}
                      groupSubtitles={
                        groupSubtitlesProp ??
                        (cfgQ.data?.field_groups?.length
                          ? undefined
                          : {
                              // 仅单组「配置项」时保留原先说明；多 ui_group 用默认「共 N 项」
                              "ui:配置项": `共 ${formFields.length} 项设置，保存后会显示是否需要重启`,
                              all: `共 ${formFields.length} 项设置，保存后会显示是否需要重启`,
                            })
                      }
                      hideGroupHeaders={hideGroupHeaders}
                    />
                    </TargetGroup.Provider>
                  ) : null}
                  {!isDialog && !embeddedCoreSection && !(standaloneConfig && showSearch) ? (
                    <div className="mt-4">
                      <Button type="button" size="sm" disabled={saving || !saveDirty} onClick={() => void save()}>
                        {saving ? "保存中…" : "保存配置"}
                      </Button>
                    </div>
                  ) : null}
                </StateBlock>
              ) : isHelpPlugin ? null : (
                <p className="muted plugin-config-page__fields-lead">此插件没有可编辑的设置</p>
              )}
            </>
          ) : (
            <StateBlock loading={rawQ.isLoading} error={rawQ.error}>
              <NativeTextarea
                autoComplete="off"
                className="inp textarea plugin-config-page__raw-toml min-h-[22rem] w-full font-mono text-xs leading-relaxed"
                value={raw}
                onChange={(e) => {
                  rawRef.current = e.target.value;
                  setRaw(e.target.value);
                }}
                spellCheck={false}
              />
              {!isDialog ? (
                <div className="mt-3">
                  <Button type="button" size="sm" disabled={saving || !saveDirty} onClick={() => void save()}>
                    {saving ? "保存中…" : "保存 TOML"}
                  </Button>
                </div>
              ) : null}
            </StateBlock>
          )}
        </>
      ) : null}
      </ConfigSurface>
    </>
  );

  const shellClass = isDialog ? "plugin-config-workspace__body" : "plugin-config-page__card";

  let body: ReactNode;
  if (loading) {
    body = (
      <div className="plugin-config-page__card-bd">
        <ConfigSurface><ConsoleBlockSkeleton lines={5} label="加载配置" /></ConfigSurface>
      </div>
    );
  } else if (cfgQ.error && !cfgQ.data) {
    body = (
      <div className="plugin-config-page__card-bd">
        <ConfigSurface><div className="alert alert--err">{axiosErrorDetail(cfgQ.error)}</div></ConfigSurface>
      </div>
    );
  } else if (cfgQ.data || detailTab === "governance" || detailTab === "readme") {
    body = <div className="plugin-config-page__card-bd">{configBody}</div>;
  } else {
    body = null;
  }

  const editor = (
    <div
      ref={configRoot}
      className={cn(
        "plugin-config-page plugin-config-workspace",
        standaloneConfig && "config-editor",
        embeddedCoreSection && "plugin-config-workspace--embedded-core",
        isDialog && "plugin-config-workspace--dialog",
      )}
    >
      {embeddedCoreSection ? body : <div className={shellClass}>{body}</div>}
    </div>
  );
  return editor;
});

export default PluginConfigWorkspace;
