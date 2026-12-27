import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Save, type LucideIcon } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchCommonConfig, putCommonConfig, type PluginConfigField } from "@/api/console";
import { putLlmMemoryOpsConfig } from "@/api/consoleApi";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import ConfigSwitchRows, { isSwitchField } from "@/components/config/ConfigSwitchRows";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import PluginConfigFormSection from "@/components/config/PluginConfigFormSection";
import ProviderGatewayPanel from "@/components/provider/ProviderGatewayPanel";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { ChipSelectGroup } from "@/components/ui/chip-select-group";
import { Switch } from "@/components/ui/switch";
import { aiDialoguePanelFromSearch } from "@/config/aiConfigSections";
import { fieldDisplayTitle } from "@/utils/configFieldDisplay";
import { collectFieldValues, fieldValuesFromConfig } from "@/utils/pluginConfigFieldModel";
import { llmFieldState } from "@/utils/llmFieldDependencies";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConfigTarget } from "@/hooks/useConfigTargetReveal";
import { useDraftProtection, type DraftNavigation } from "@/components/DraftProtection";
import AiConfigPresetTabs from "./AiConfigPresetTabs";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";
import {
  normalizeProviderGatewayBinding,
  providerGatewayBoundFieldNames,
  type ProviderGatewayBinding,
} from "@/utils/providerGateways";

function boolFromField(value: string | undefined): boolean {
  const raw = String(value ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

/** Embedding 线路仅远程（openai / 自动且模型非 stub）需要。 */
function retrievalMode(values: Record<string, string>) {
  const provider = String(values.llm_embedding_provider ?? "").trim().toLowerCase();
  if (provider === "openai" || provider === "openai_compatible") return "openai";
  if (provider === "local" || provider === "fastembed") return "local";
  if (provider === "stub") return "stub";
  const model = String(values.llm_embedding_model ?? "stub").trim().toLowerCase();
  return model && model !== "stub" ? "openai" : "stub";
}

const EMBEDDING_GATEWAY_ONLY_KEYS = new Set([
  "llm_embedding_provider_id",
  "llm_embedding_base_url",
  "llm_embedding_api_key",
  "llm_embedding_api_backends",
]);

function fieldsByNames(fields: PluginConfigField[], names: readonly string[]): PluginConfigField[] {
  const byName = new Map(fields.map((f) => [f.name, f]));
  const out: PluginConfigField[] = [];
  for (const name of names) {
    const field = byName.get(name);
    if (field) out.push(field);
  }
  return out;
}

type FieldGroup = {
  id: string;
  title: string;
  description?: string;
  tier?: string;
  field_names: readonly string[];
  summary?: ReactNode;
};

function RetrievalModeField({
  field,
  value,
  onChange,
}: {
  field: PluginConfigField;
  value: string;
  onChange: (value: string) => void;
}) {
  const current = value === "vector" ? "embedding" : value || "keyword";
  const title = fieldDisplayTitle(field);
  return (
    <fieldset data-config-field={field.name} className="col-span-full min-w-0 space-y-2">
      <legend className="text-sm font-medium">{title}</legend>
      <p className="text-xs leading-5 text-muted-foreground">
        语义检索需要可用的向量服务；不可用时自动回落关键词查找
      </p>
      <ChipSelectGroup
        ariaLabel={title}
        options={[
          { value: "keyword", label: "仅关键词" },
          { value: "hybrid", label: "关键词 + 向量（推荐）" },
          { value: "embedding", label: "纯向量" },
        ]}
        value={[current]}
        mode="single"
        onValueChange={(next) => onChange(next[0] || "keyword")}
      />
    </fieldset>
  );
}

/** 对话子面板：总开关 + 左边线从属字段，读写 common-config/llm。 */
export default function AiLlmFieldPanel({
  icon,
  title,
  lead,
  masterKey,
  masterLabel,
  disabledHint,
  detailKeys,
  savedMessage,
  inlineSave = true,
  showApplicationFeedback = false,
  onSaveState,
  navigationPanel,
  saveOnlyChanged = true,
  fieldGroups,
  fieldCopy,
  fieldGroupLayout = "rows",
  fieldGroupHeading = "plain",
  gatewayGroupId,
  flatGateway = false,
  showFieldsWhenMasterOff = false,
  saveTarget = "llm",
  panelId = "",
}: {
  icon: LucideIcon;
  title: string;
  lead: string;
  masterKey?: string;
  masterLabel?: string;
  disabledHint?: string;
  detailKeys: readonly string[];
  savedMessage: string;
  /** false 时隐藏面板内保存按钮（改由顶栏触发） */
  inlineSave?: boolean;
  showApplicationFeedback?: boolean;
  onSaveState?: AiConfigSaveStateHandler;
  navigationPanel?: string;
  saveOnlyChanged?: boolean;
  fieldGroups?: readonly FieldGroup[];
  fieldCopy?: Partial<Record<string, Pick<PluginConfigField, "label" | "description">>>;
  fieldGroupLayout?: "rows" | "grid";
  fieldGroupHeading?: "plain" | "section";
  gatewayGroupId?: string;
  flatGateway?: boolean;
  showFieldsWhenMasterOff?: boolean;
  saveTarget?: "llm" | "memory";
  panelId?: string;
}) {
  const qc = useQueryClient();
  const groupPrefix = useId();
  const target = useConfigTarget();
  const sectionHeadings = fieldGroupHeading === "section";
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState("");
  const [saveFeedback, setSaveFeedback] = useState<{
    message: string;
    failed: boolean;
    snapshot: string;
    sourceData: unknown;
  } | null>(null);
  const [saveError, setSaveError] = useState<{ message: string; sourceData: unknown } | null>(null);
  const [ready, setReady] = useState(false);
  const fieldValuesRef = useRef(fieldValues);
  fieldValuesRef.current = fieldValues;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;

  const cfgQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });

  useEffect(() => {
    if (!cfgQ.data?.fields) return;
    const next = fieldValuesFromConfig(cfgQ.data.fields);
    const nextBaseline = JSON.stringify(next);
    if (
      saveFeedback
      && cfgQ.data !== saveFeedback.sourceData
      && nextBaseline !== saveFeedback.snapshot
    ) {
      setSaveFeedback(null);
    }
    if (
      saveError
      && cfgQ.data !== saveError.sourceData
      && nextBaseline === JSON.stringify(fieldValuesRef.current)
    ) {
      setSaveError(null);
    }
    if (!ready || JSON.stringify(fieldValuesRef.current) === baselineRef.current) {
      fieldValuesRef.current = next;
      baselineRef.current = nextBaseline;
      setFieldValues(next);
      setBaseline(nextBaseline);
      setReady(true);
    }
  }, [cfgQ.data, ready, saveError, saveFeedback]);

  const dirty = ready && JSON.stringify(fieldValues) !== baseline;
  const changedFields = useMemo(() => {
    if (!ready || !dirty || !cfgQ.data?.fields) return [];
    const before = JSON.parse(baseline || "{}") as Record<string, string>;
    return cfgQ.data.fields.filter((field) => (fieldValues[field.name] ?? "") !== (before[field.name] ?? ""));
  }, [ready, dirty, cfgQ.data?.fields, fieldValues, baseline]);
  const fieldLabel = useCallback(
    (field: PluginConfigField) => fieldCopy?.[field.name]?.label ?? field.label ?? field.name,
    [fieldCopy],
  );
  const shouldBlockNavigation = useCallback(
    ({ currentLocation, nextLocation }: DraftNavigation) => {
      if (currentLocation.pathname !== nextLocation.pathname) return true;
      if (currentLocation.pathname !== "/ai/config/dialogue" || !navigationPanel) return false;
      const currentPanel = aiDialoguePanelFromSearch(currentLocation.search);
      const nextPanel = aiDialoguePanelFromSearch(nextLocation.search);
      return currentPanel === navigationPanel && nextPanel !== navigationPanel;
    },
    [navigationPanel],
  );
  useDraftProtection(dirty, shouldBlockNavigation);
  const masterOn = masterKey ? boolFromField(fieldValues[masterKey]) : true;
  const retrieval = retrievalMode(fieldValues);
  const showEmbeddingGateway = retrieval === "openai";

  const gatewayWidgets = useMemo(() => {
    if (!showEmbeddingGateway) return [];
    const detailSet = new Set(detailKeys);
    const out: Array<{ anchor: string; binding: ProviderGatewayBinding }> = [];
    for (const field of cfgQ.data?.fields || []) {
      if (!detailSet.has(field.name)) continue;
      if (field.ui_widget !== "provider_gateway") continue;
      const binding = normalizeProviderGatewayBinding(field.ui_gateway, {
        anchorField: field.name,
      });
      if (binding) out.push({ anchor: field.name, binding: gatewayGroupId === "vector" && binding.mode === "split" ? { ...binding, backends: undefined, title: "远程向量线路" } : binding });
    }
    return out;
  }, [cfgQ.data?.fields, detailKeys, showEmbeddingGateway, gatewayGroupId]);

  const gatewayHidden = useMemo(() => {
    const set = new Set<string>();
    for (const widget of gatewayWidgets) {
      for (const key of providerGatewayBoundFieldNames(widget.binding, widget.anchor)) {
        set.add(key);
      }
    }
    // 非远程时仍隐藏线路散字段，避免占位/本机时露出无用的地址密钥
    if (!showEmbeddingGateway) {
      for (const key of EMBEDDING_GATEWAY_ONLY_KEYS) set.add(key);
    }
    return set;
  }, [gatewayWidgets, showEmbeddingGateway]);

  const detailFields = useMemo(() => {
    const listed = fieldsByNames(cfgQ.data?.fields || [], detailKeys);
    return listed.filter(
      (f) => f.ui_widget !== "provider_gateway" && !gatewayHidden.has(f.name),
    );
  }, [cfgQ.data?.fields, detailKeys, gatewayHidden]);
  const fieldDependencies = cfgQ.data?.llm_ui?.field_dependencies;
  const panelPresets = panelId
    ? (cfgQ.data?.llm_ui?.presets ?? []).filter((preset) => preset.panel === panelId)
    : [];

  const saveMut = useMutation({
    mutationFn: (snapshot: Record<string, string>) => {
      const allFields = cfgQ.data?.fields || [];
      const previous = saveOnlyChanged
        ? JSON.parse(baselineRef.current || "{}") as Record<string, string>
        : null;
      const fields = previous
        ? allFields.filter((field) => snapshot[field.name] !== previous[field.name])
        : allFields;
      const values = collectFieldValues(fields, snapshot);
      return saveTarget === "memory" ? putLlmMemoryOpsConfig(values) : putCommonConfig("llm", values);
    },
    onMutate: () => {
      setSaveFeedback(null);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      const feedback = showApplicationFeedback
        ? configApplicationMessage(response, savedMessage)
        : { message: savedMessage, failed: false, persistent: false };
      if (gatewayGroupId === "vector" && !feedback.persistent && retrievalMode(snapshot) === "local"
        && changedFields.some((field) => ["llm_embedding_provider", "llm_embedding_model"].includes(field.name))) {
        feedback.message = "已保存本地检索配置，可在上方查看准备进度";
      }
      const snapshotText = JSON.stringify(snapshot);
      const currentDraftSaved = JSON.stringify(fieldValuesRef.current) === snapshotText;
      setSaveFeedback(
        showApplicationFeedback && currentDraftSaved && feedback.persistent
          ? { ...feedback, snapshot: snapshotText, sourceData: cfgQ.data }
          : null,
      );
      pushConsoleToast(
        currentDraftSaved ? feedback.message : `${feedback.message}；有较新的未保存修改`,
        feedback.failed ? "err" : "ok",
      );
      const nextBaseline = JSON.stringify(snapshot);
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      await qc.invalidateQueries({ queryKey: ["common-config", "llm"] });
      await qc.invalidateQueries({ queryKey: ["common-config-raw", "llm"] });
      if (saveTarget === "memory") await qc.invalidateQueries({ queryKey: ["llm-embedding-status"] });
      if (panelId === "budget") await qc.invalidateQueries({ queryKey: ["llm-chat-budget-usage"] });
    },
    onError: (e) => {
      const detail = axiosErrorDetail(e) || "保存失败";
      setSaveError({ message: `${detail}；草稿仍保留`, sourceData: cfgQ.data });
      pushConsoleToast(detail, "err");
    },
  });

  function setFieldValue(name: string, value: string) {
    setSaveFeedback(null);
    setSaveError(null);
    setFieldValues((prev) => ({ ...prev, [name]: value }));
  }

  async function patchGatewayFields(patch: Record<string, string>) {
    setSaveFeedback(null);
    setSaveError(null);
    setFieldValues((prev) => ({ ...prev, ...patch }));
  }

  const saveMutRef = useRef(saveMut);
  saveMutRef.current = saveMut;

  const save = useCallback(() => {
    void saveMutRef.current.mutateAsync({ ...fieldValuesRef.current }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!onSaveState) return;
    onSaveState({ dirty, saving: saveMut.isPending, save });
  }, [onSaveState, dirty, saveMut.isPending, save]);

  useEffect(() => {
    if (!onSaveState) return;
    return () => onSaveState(null);
  }, [onSaveState]);

  function chooseRetrieval(mode: string) {
    const saved = JSON.parse(baseline || "{}") as Record<string, string>;
    if (mode === retrievalMode(saved)) {
      for (const key of ["llm_embedding_provider", "llm_embedding_model", "llm_vector_retrieve"]) {
        setFieldValue(key, saved[key] ?? "");
      }
      return;
    }
    setFieldValue("llm_embedding_provider", mode);
    setFieldValue("llm_embedding_model", mode === "local" ? "BAAI/bge-small-zh-v1.5" : mode === "openai" ? "text-embedding-3-small" : "stub");
    setFieldValue("llm_vector_retrieve", mode === "stub" ? "keyword" : "hybrid");
  }

  function renderField(field: PluginConfigField) {
    if (field.name === "llm_embedding_provider") {
      return (
        <fieldset key={field.name} data-config-field={field.name} className="col-span-full min-w-0 space-y-2">
          <legend className="sr-only">检索方式</legend>
          {[
            ["stub", "仅关键词", "按原文查找，无需安装模型"],
            ["local", "本地语义检索", "在本机按意思查找，记忆不会发往远程向量服务"],
            ["openai", "远程语义检索", "使用兼容 OpenAI 的服务；记忆会发送到所选线路，可能计费"],
          ].map(([mode, label, hint]) => (
            <label key={mode} className="flex cursor-pointer items-start gap-2 py-1 text-sm">
              <input type="radio" name="memory-retrieval" className="mt-1 shrink-0" checked={retrieval === mode}
                onChange={() => chooseRetrieval(mode)} />
              <span>{label}<span className="block text-xs leading-5 text-muted-foreground">{hint}</span></span>
            </label>
          ))}
          {retrieval === "local" && <p className="break-words text-xs leading-5 text-muted-foreground">
            保存后自动安装组件并下载 BGE 中文小模型，无需重启 Bot；首次准备期间仍可按关键词查找
          </p>}
          {retrieval === "openai" && <p className="text-xs text-muted-foreground">未指定线路时可能沿用对话网关；请确认线路支持向量模型</p>}
        </fieldset>
      );
    }
    const embeddingModel = field.name === "llm_embedding_model";
    if (retrieval === "stub" && (embeddingModel || field.name === "llm_vector_retrieve")) return null;
    const value = fieldValues[field.name] ?? "";
    const fieldState = llmFieldState(field.name, fieldValues, fieldDependencies);
    if (fieldState.hidden) return null;
    if (field.name === "llm_vector_retrieve") {
      return (
        <RetrievalModeField
          key={field.name}
          field={field}
          value={value}
          onChange={(next) => setFieldValue(field.name, next)}
        />
      );
    }
    const spanFull = field.kind === "json" || (field.kind === "string" && Boolean(field.multiline));
    const control = (
      <PluginConfigFieldShell
        key={field.name}
        className={spanFull ? "col-span-full" : undefined}
        field={fieldCopy?.[field.name] ? { ...field, ...fieldCopy[field.name] } : field}
        modelValue={embeddingModel && (!value || value === "stub")
          ? retrieval === "local" ? "BAAI/bge-small-zh-v1.5" : "text-embedding-3-small" : value}
        disabled={fieldState.disabled}
        onValueChange={(value) => setFieldValue(field.name, value)}
      />
    );
    if (!embeddingModel || retrieval !== "local") return control;
    return (
      <details key={field.name} className="col-span-full min-w-0">
        <summary className="cursor-pointer break-all text-sm">高级设置 · {value && value !== "stub" ? value : "BAAI/bge-small-zh-v1.5"}</summary>
        {control}
      </details>
    );
  }

  const gateways = gatewayWidgets.map((widget) => (
    <ProviderGatewayPanel key={widget.anchor} sectionHeading={flatGateway} binding={widget.binding} fieldValues={fieldValues}
      onFieldsPatch={patchGatewayFields} busy={saveMut.isPending} />
  ));

  return (
    <div className="space-y-5">
      <AiSectionHeader
        icon={icon}
        title={title}
        lead={lead}
        action={
          masterKey && ready ? (
            <div data-config-field={masterKey} className="flex items-center gap-2">
              {masterLabel ? <span className={showFieldsWhenMasterOff ? "max-w-16 text-xs text-muted-foreground sm:max-w-none" : "hidden text-xs text-muted-foreground sm:inline"}>{masterLabel}</span> : null}
              <Switch
                checked={masterOn}
                onCheckedChange={(checked) => setFieldValue(masterKey, checked ? "true" : "false")}
                aria-label={masterLabel || title}
              />
            </div>
          ) : undefined
        }
      />

      <StateBlock
        loading={cfgQ.isLoading}
        error={cfgQ.error}
        empty={!cfgQ.data?.fields?.length}
        emptyText="暂无可编辑字段"
      >
        {saveFeedback ? (
          <ConfigApplicationFeedback message={saveFeedback.message} failed={saveFeedback.failed} />
        ) : null}
        {saveError ? <ConfigApplicationFeedback message={saveError.message} failed /> : null}
        {changedFields.length ? (
          <p role="status" className="rounded-md border border-pallas-border bg-pallas-muted/30 px-3 py-2 text-xs text-muted-foreground">
            待保存 {changedFields.length} 项：{changedFields.slice(0, 4).map(fieldLabel).join("、")}
            {changedFields.length > 4 ? " 等" : ""}
          </p>
        ) : null}
        {masterKey && !masterOn && (
          <div className="flex items-center gap-2 rounded-pallas-lg border border-pallas-border/40 bg-pallas-muted/20 p-4 text-sm text-muted-foreground">
            <ChevronRight className="size-4 shrink-0" aria-hidden />
            <span>{disabledHint || "已关闭；开启后可调整下方参数"}</span>
          </div>
        )}
        {(!masterKey || masterOn || showFieldsWhenMasterOff) && (
          <div className="space-y-4">
            <AiConfigPresetTabs title={title} presets={panelPresets} fieldValues={fieldValues}
              onApply={(values) => setFieldValues((prev) => ({ ...prev, ...values }))} />
            {!gatewayGroupId && gateways}
            {fieldGroups ? (
              <div className={sectionHeadings ? "space-y-5" : "divide-y divide-[var(--surface-divider)] overflow-hidden rounded-pallas-lg border border-[var(--foundation-panel-edge)]"}>
                {fieldGroups.map((group, index) => {
                  const fields = detailFields.filter(
                    (field) => group.field_names.includes(field.name)
                      && !llmFieldState(field.name, fieldValues, fieldDependencies).hidden,
                  );
                  const headingId = `${groupPrefix}-${group.id}`;
                  const allSwitch = fields.length > 0 && fields.every(isSwitchField);
                  const disabledFields = new Set(
                    fields.filter(
                      (field) => llmFieldState(field.name, fieldValues, fieldDependencies).disabled,
                    ).map((field) => field.name),
                  );
                  const gridClass =
                    fieldGroupLayout === "grid"
                      ? "plugin-config-form-grid !grid-cols-1 !gap-3 sm:!grid-cols-2"
                      : "plugin-config-form-grid !grid-cols-1 !gap-y-2.5";
                  const summaryNode = group.summary;
                  const emptyNode =
                    group.id !== gatewayGroupId || !gateways.length ? (
                      <p className="text-sm text-muted-foreground">当前 Bot 未提供这组配置字段</p>
                    ) : null;
                  const gatewaysNode = group.id === gatewayGroupId ? gateways : null;
                  const groupBody = (
                    <>
                      {summaryNode}
                      {fields.length ? (
                        allSwitch ? (
                          <ConfigSwitchRows
                            fields={fields}
                            fieldValues={fieldValues}
                            disabledFields={disabledFields}
                            onValueChange={setFieldValue}
                          />
                        ) : (
                          <div className={gridClass}>{fields.map(renderField)}</div>
                        )
                      ) : emptyNode}
                      {gatewaysNode}
                    </>
                  );
                  if (sectionHeadings && group.tier === "advanced") {
                    return (
                      <PluginConfigFormSection
                        key={group.id}
                        id={`llm-group-${group.id}`}
                        configFields={group.field_names}
                        revealKey={group.field_names.includes(target.field) || target.anchor === group.id || target.anchor === `llm-group-${group.id}` ? `${target.field}:${target.visit}` : undefined}
                        title={group.title}
                        subtitle={group.description}
                        defaultOpen={false}
                        sectionHeading
                        grid={!allSwitch}
                        bodyClassName={allSwitch ? undefined : gridClass}
                      >
                        {summaryNode}
                        {fields.length ? (
                          allSwitch ? (
                            <ConfigSwitchRows
                              fields={fields}
                              fieldValues={fieldValues}
                              disabledFields={disabledFields}
                              onValueChange={setFieldValue}
                            />
                          ) : (
                            fields.map(renderField)
                          )
                        ) : emptyNode}
                        {gatewaysNode}
                      </PluginConfigFormSection>
                    );
                  }
                  return (
                    <section id={`llm-group-${group.id}`} data-config-search-fields={group.field_names.join(" ")} aria-labelledby={headingId} key={group.id}
                      className={sectionHeadings
                        ? "min-w-0 space-y-3"
                        : "grid min-w-0 gap-3 px-3 py-3 sm:px-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"}>
                      {sectionHeadings ? (
                        <ConfigSectionHeading id={headingId} title={group.title} description={group.description} />
                      ) : <div className="flex min-w-0 items-start gap-2.5">
                        {fieldGroupLayout === "rows" && <span className="inline-grid size-7 shrink-0 place-items-center rounded-pallas-sm border text-xs tabular-nums text-muted-foreground" aria-hidden>{index + 1}</span>}
                        <div className="min-w-0">
                          <h3 id={headingId} className="text-sm font-semibold">{group.title}</h3>
                          <p className="mt-1 text-xs leading-5 text-muted-foreground">{group.description}</p>
                        </div>
                      </div>}
                      <div className="min-w-0 space-y-3">
                        {groupBody}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="plugin-config-form-grid">{detailFields.map(renderField)}</div>
            )}
          </div>
        )}

        {inlineSave ? (
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              icon={Save}
              iconMotion="scale"
              iconBusy={saveMut.isPending}
              disabled={!dirty || saveMut.isPending}
              onClick={save}
            >
              {saveMut.isPending ? "保存中…" : dirty ? "保存" : "已是最新"}
            </Button>
          </div>
        ) : null}
      </StateBlock>
    </div>
  );
}
