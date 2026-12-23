import useAiConfigSaveRegistration from "@/components/ai/useAiConfigSaveRegistration";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  GitBranch,
  Globe2,
  Layers,
  ListOrdered,
  Save,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchCommonConfig, putCommonConfig, type PluginConfigField } from "@/api/console";
import AiSectionHeader from "@/components/ai/AiSectionHeader";
import { useDraftProtection } from "@/components/DraftProtection";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import StateBlock from "@/components/StateBlock";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChipSelectGroup, type ChipSelectOption } from "@/components/ui/chip-select-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fieldDisplayTitle } from "@/utils/configFieldDisplay";
import { collectFieldValues, fieldValuesFromConfig } from "@/utils/pluginConfigFieldModel";
import { pushConsoleToast } from "@/utils/consoleToast";
import { cn } from "@/lib/utils";

const SEARCH_FIELD_NAMES = new Set([
  "web_search_provider",
  "web_search_strategy",
  "web_search_fallback_order",
  "keenable_api_key",
  "deepseek_search_api_key",
  "web_search_api_url",
  "tavily_api_key",
]);

const DEFAULT_FALLBACK = ["deepseek", "tavily"];

const PROVIDER_META: Record<string, { label: string; icon: LucideIcon; configuredHint: string }> = {
  keenable: { label: "Keenable", icon: Search, configuredHint: "填写 Keenable 搜索密钥后生效" },
  deepseek: { label: "DeepSeek 搜索", icon: Sparkles, configuredHint: "填写 DeepSeek Search API 密钥后生效" },
  tavily: { label: "Tavily / 兼容接口", icon: Globe2, configuredHint: "接口地址与密钥都填写后生效" },
};

const PROVIDER_FIELDS: Record<string, readonly string[]> = {
  keenable: ["keenable_api_key"],
  deepseek: ["deepseek_search_api_key"],
  tavily: ["web_search_api_url", "tavily_api_key"],
};

function parseFallbackOrder(raw: string | undefined): string[] {
  if (!raw) return [...DEFAULT_FALLBACK];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.map(String).filter((name) => name in PROVIDER_META);
    }
  } catch {
    // ignore invalid draft and fall back to defaults
  }
  return [...DEFAULT_FALLBACK];
}

function pickSearchValues(fields: PluginConfigField[]): Record<string, string> {
  const all = fieldValuesFromConfig(fields.filter((field) => SEARCH_FIELD_NAMES.has(field.name)));
  const out: Record<string, string> = {};
  for (const field of fields) {
    if (SEARCH_FIELD_NAMES.has(field.name)) out[field.name] = all[field.name] ?? "";
  }
  return out;
}

function PolicyRow({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] sm:items-start sm:gap-5 sm:px-4">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-sm font-medium">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>{title}</span>
        </div>
        <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0 sm:pt-0.5">{children}</div>
    </div>
  );
}

export default function AiSearchSettings({onSaveState}: {onSaveState?: AiConfigSaveStateHandler} = {}) {
  const queryClient = useQueryClient();
  const cfgQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const fields = useMemo(() => cfgQ.data?.fields ?? [], [cfgQ.data?.fields]);
  const fieldsByName = useMemo(() => new Map(fields.map((field) => [field.name, field])), [fields]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState("");
  const [ready, setReady] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; failed: boolean } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("keenable");
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;

  useEffect(() => {
    if (!cfgQ.data?.fields || !cfgQ.data.fields.length) return;
    const next = pickSearchValues(cfgQ.data.fields);
    const nextBaseline = JSON.stringify(next);
    if (!ready || JSON.stringify(valuesRef.current) === baselineRef.current) {
      valuesRef.current = next;
      baselineRef.current = nextBaseline;
      setValues(next);
      setBaseline(nextBaseline);
      setReady(true);
    }
  }, [cfgQ.data, ready]);

  const dirty = ready && JSON.stringify(values) !== baseline;
  const changedFields = useMemo(() => {
    if (!ready || !dirty) return [];
    const before = JSON.parse(baseline || "{}") as Record<string, string>;
    return fields.filter(
      (field) => SEARCH_FIELD_NAMES.has(field.name) && (values[field.name] ?? "") !== (before[field.name] ?? ""),
    );
  }, [ready, dirty, fields, values, baseline]);

  useDraftProtection(dirty);

  const saveMut = useMutation({
    mutationFn: (snapshot: Record<string, string>) => {
      const previous = JSON.parse(baselineRef.current || "{}") as Record<string, string>;
      const changed = fields.filter(
        (field) => SEARCH_FIELD_NAMES.has(field.name) && snapshot[field.name] !== previous[field.name],
      );
      return putCommonConfig("llm", collectFieldValues(changed, snapshot));
    },
    onMutate: () => {
      setFeedback(null);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      const result = configApplicationMessage(response, "搜索设置已保存");
      const text = JSON.stringify(snapshot);
      valuesRef.current = snapshot;
      baselineRef.current = text;
      setValues(snapshot);
      setBaseline(text);
      setFeedback(result.persistent ? result : null);
      pushConsoleToast(result.message, result.failed ? "err" : "ok");
      await queryClient.invalidateQueries({ queryKey: ["common-config", "llm"] });
      await queryClient.invalidateQueries({ queryKey: ["common-config-raw", "llm"] });
    },
    onError: (error) => {
      const detail = axiosErrorDetail(error) || "保存失败";
      setSaveError(`${detail}；草稿仍保留`);
      pushConsoleToast(detail, "err");
    },
  });

  const save = useCallback(() => {
    void saveMut.mutateAsync({ ...valuesRef.current }).catch(() => undefined);
  }, [saveMut]);

  useAiConfigSaveRegistration(onSaveState, { dirty, saving: saveMut.isPending, save, label: "保存搜索设置" });

  function setValue(name: string, value: string) {
    setFeedback(null);
    setSaveError(null);
    setValues((previous) => ({ ...previous, [name]: value }));
  }

  const provider = values.web_search_provider && values.web_search_provider in PROVIDER_META
    ? values.web_search_provider
    : "keenable";
  const strategy = values.web_search_strategy === "primary_only" ? "primary_only" : "error_switch";
  const fallbackOrder = parseFallbackOrder(values.web_search_fallback_order);
  const effectiveFallback = fallbackOrder.filter((name) => name !== provider);
  const providerOrder = strategy === "primary_only" ? [provider] : [provider, ...effectiveFallback];

  useEffect(() => {
    if (!providerOrder.includes(activeTab)) setActiveTab(provider);
  }, [providerOrder.join(","), activeTab, provider]);

  const providerConfigured = (name: string) => {
    if (name === "tavily") {
      return Boolean((values.web_search_api_url || "").trim() && (values.tavily_api_key || "").trim());
    }
    const key = name === "keenable" ? "keenable_api_key" : "deepseek_search_api_key";
    return Boolean((values[key] || "").trim());
  };

  const configuredCount = Object.keys(PROVIDER_META).filter(providerConfigured).length;
  const providerOptions: ChipSelectOption[] = Object.entries(PROVIDER_META).map(([value, meta]) => ({
    value,
    label: meta.label,
    icon: <meta.icon className="size-3.5" />,
  }));
  const fallbackOptions: ChipSelectOption[] = providerOptions.map((option) => ({
    ...option,
    label: option.value === provider ? `${PROVIDER_META[option.value].label}（主用）` : option.label,
    disabled: option.value === provider,
  }));
  const strategyOptions: ChipSelectOption[] = [
    {
      value: "error_switch",
      label: "失败时切换备用",
      icon: <GitBranch className="size-3.5" />,
    },
    { value: "primary_only", label: "仅使用主用", icon: <Ban className="size-3.5" /> },
  ];

  function changeProvider(next: string) {
    if (next === provider) return;
    setValue("web_search_provider", next);
    setValue(
      "web_search_fallback_order",
      JSON.stringify(fallbackOrder.filter((name) => name !== next)),
    );
    setActiveTab(next);
  }

  return (
    <StateBlock
      loading={cfgQ.isLoading}
      error={cfgQ.error}
      empty={!fields.length}
      emptyText="暂无可编辑的搜索设置"
    >
      <div className="space-y-5">
        <AiSectionHeader
          icon={Search}
          title="联网搜索"
          lead="搜索时自动跳过未配置的服务"
          action={
            <Badge variant={configuredCount ? "success" : "secondary"} size="compact">
              {configuredCount ? `已配置 ${configuredCount} 个服务` : "尚未配置"}
            </Badge>
          }
        />

        {feedback ? <ConfigApplicationFeedback message={feedback.message} failed={feedback.failed} /> : null}
        {saveError ? <ConfigApplicationFeedback message={saveError} failed /> : null}
        {changedFields.length ? (
          <p
            role="status"
            className="rounded-md border border-pallas-border bg-pallas-muted/30 px-3 py-2 text-xs text-muted-foreground"
          >
            待保存 {changedFields.length} 项：
            {changedFields.slice(0, 4).map((field) => fieldDisplayTitle(field)).join("、")}
            {changedFields.length > 4 ? " 等" : ""}
          </p>
        ) : null}

        <div className="divide-y divide-[var(--surface-divider)] overflow-hidden rounded-pallas-lg border border-[var(--foundation-panel-edge)] bg-pallas-muted/10">
          <PolicyRow
            icon={Layers}
            title="主用搜索服务"
            description="每次搜索优先尝试这个服务"
          >
            <ChipSelectGroup
              ariaLabel="主用搜索服务"
              options={providerOptions}
              value={[provider]}
              onValueChange={(next) => changeProvider(next[0] || provider)}
              mode="single"
            />
          </PolicyRow>
          <PolicyRow
            icon={GitBranch}
            title="多源搜索策略"
            description="主用失败时是否自动尝试备用服务"
          >
            <ChipSelectGroup
              ariaLabel="多源搜索策略"
              options={strategyOptions}
              value={[strategy]}
              onValueChange={(next) => {
                const nextStrategy = next[0] === "primary_only" ? "primary_only" : "error_switch";
                setValue("web_search_strategy", nextStrategy);
              }}
              mode="single"
            />
          </PolicyRow>
          {strategy === "error_switch" ? (
            <PolicyRow
              icon={ListOrdered}
              title="备用搜索顺序"
              description="按选中顺序依次回退；主用服务不重复参与"
            >
              <ChipSelectGroup
                ariaLabel="备用搜索顺序"
                options={fallbackOptions}
                value={effectiveFallback}
                onValueChange={(next) =>
                  setValue(
                    "web_search_fallback_order",
                    JSON.stringify(next.filter((name) => name !== provider)),
                  )
                }
                mode="multiple"
                allowEmpty
                showOrderIndex
              />
            </PolicyRow>
          ) : (
            <div className="px-3 py-3 text-xs text-muted-foreground sm:px-4">
              仅使用主用服务；主用失败或未配置时直接返回搜索失败，不会切换备用
            </div>
          )}
        </div>

        <section aria-label="搜索服务配置" className="space-y-3 border-t border-pallas-border/50 pt-4">
          <div>
            <h3 className="text-sm font-semibold">服务配置</h3>
          </div>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="min-w-0 gap-3">
            <TabsList aria-label="搜索服务配置" className="h-auto flex-wrap justify-start gap-1">
              {providerOrder.map((name, index) => {
                const meta = PROVIDER_META[name];
                const Icon = meta.icon;
                const configured = providerConfigured(name);
                return (
                  <TabsTrigger key={name} value={name} className="gap-1.5">
                    <Icon className="size-3.5" aria-hidden />
                    <span>{meta.label}</span>
                    {index === 0 ? (
                      <Badge variant="outline" size="compact" className="h-4 px-1 text-[10px]">
                        主用
                      </Badge>
                    ) : (
                      <Badge variant="outline" size="compact" className="h-4 px-1 text-[10px]">
                        {index}
                      </Badge>
                    )}
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        configured ? "bg-emerald-500" : "bg-muted-foreground/35",
                      )}
                      title={configured ? "已配置" : "未配置"}
                      aria-hidden
                    />
                  </TabsTrigger>
                );
              })}
            </TabsList>
            {providerOrder.map((name) => {
              const meta = PROVIDER_META[name];
              const providerFieldNames = PROVIDER_FIELDS[name] ?? [];
              const configured = providerConfigured(name);
              return (
                <TabsContent key={name} value={name} className="space-y-3 focus-visible:outline-none">
                  {!configured ? (
                    <p className="text-xs text-muted-foreground">尚未配置：{meta.configuredHint}</p>
                  ) : null}
                  <div
                    className={cn(
                      "grid gap-4",
                      providerFieldNames.length > 1 && "sm:grid-cols-2",
                    )}
                  >
                    {providerFieldNames.map((fieldName) => {
                      const field = fieldsByName.get(fieldName);
                      if (!field) return null;
                      return (
                        <PluginConfigFieldShell
                          key={fieldName}
                          field={field}
                          modelValue={values[fieldName] ?? ""}
                          onValueChange={(value) => setValue(fieldName, value)}
                        />
                      );
                    })}
                  </div>
                </TabsContent>
              );
            })}
          </Tabs>
        </section>

        {!onSaveState && <div className="flex justify-end pt-1">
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
        </div>}
      </div>
    </StateBlock>
  );
}
