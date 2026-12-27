import { useConfigTarget } from "@/hooks/useConfigTargetReveal";
import useAiConfigSaveRegistration from "@/components/ai/useAiConfigSaveRegistration";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  GitBranch,
  Layers,
  ListOrdered,
  Save,
  Search,
  type LucideIcon,
} from "lucide-react";
import { axiosErrorDetail, http } from "@/api/http";
import type { components } from "@/api/generated/pallasConsoleOpenapi";
import RefreshIconButton from "@/components/RefreshIconButton";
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
import { Combobox } from "@/components/ui/combobox";
import SearchServiceRow, { serviceStatus } from "./SearchServiceRow";
import { fieldDisplayTitle } from "@/utils/configFieldDisplay";
import { collectFieldValues, fieldValuesFromConfig } from "@/utils/pluginConfigFieldModel";
import { pushConsoleToast } from "@/utils/consoleToast";

// 旧版 Bot 尚未标注 search-<服务名> 分组。
const LEGACY_FIELDS: Record<string, readonly string[]> = {
  keenable: ["keenable_api_key"],
  deepseek: ["deepseek_search_api_key"],
  tavily: ["web_search_api_url", "tavily_api_key"],
  tinyfish: ["tinyfish_api_key"],
};

const LEGACY_SEARCH_FIELDS = new Set([
  "web_search_provider",
  "web_search_strategy",
  "web_search_fallback_order",
  ...Object.values(LEGACY_FIELDS).flat(),
]);

async function fetchSearchHealth() {
  const { data } = await http.get<components["schemas"]["_ApiOkResponse_dict_str__SearchServiceHealth__"]>(
    "/llm/tools/search/health",
  );
  if (!data.ok || !data.data) throw new Error("invalid_search_health");
  return data.data;
}

function searchServices(fields: PluginConfigField[]) {
  const primary = fields.find((field) => field.name === "web_search_provider");
  const choices = primary?.choices ?? Object.keys(LEGACY_FIELDS);
  return choices.flatMap((value) => {
    const grouped = fields.filter((field) => field.ui_group === `search-${value}`);
    const inputs = grouped.length ? grouped : fields.filter((field) => LEGACY_FIELDS[value]?.includes(field.name));
    if (!inputs.length) return [];
    const label = primary?.choice_labels?.[value] ?? (value === "tinyfish" ? "TinyFish" : value);
    return [{ value, label, inputs, canProbe: grouped.length > 0 }];
  });
}

function parseFallbackOrder(raw: string | undefined, providers: string[]): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return [...new Set(parsed.map(String).filter((name) => providers.includes(name)))];
    }
  } catch {
    // 无效草稿不自动启用额外服务。
  }
  return [];
}

function PolicyRow({
  icon: Icon,
  title,
  fieldName,
  fallbackFields,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  fieldName: string;
  fallbackFields?: string;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <div data-config-field={fieldName} data-config-search-fields={fallbackFields} className="grid gap-2 px-3 py-3 sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] sm:items-start sm:gap-5 sm:px-4">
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
  const fields = useMemo(() => (cfgQ.data?.fields ?? []).filter((field) =>
    field.ui_surface === "search" || String(field.ui_group).startsWith("search-") || LEGACY_SEARCH_FIELDS.has(field.name),
  ), [cfgQ.data?.fields]);
  const fieldsByName = useMemo(() => new Map(fields.map((field) => [field.name, field])), [fields]);
  const supportsHealth = fieldsByName.get("web_search_strategy")?.choices?.includes("round_robin") ?? false;
  const health = useQuery({
    queryKey: ["search-service-health"],
    queryFn: fetchSearchHealth,
    enabled: supportsHealth,
    retry: false,
    refetchInterval: ({ state }) => state.data && Object.values(state.data).some((row) => row.cooldown_seconds > 0)
      ? 10000 : false,
  });
  const [values, setValues] = useState<Record<string, string>>({});
  const [baseline, setBaseline] = useState("");
  const [ready, setReady] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; failed: boolean } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState("");
  const target = useConfigTarget();
  const valuesRef = useRef(values);
  valuesRef.current = values;
  const baselineRef = useRef(baseline);
  baselineRef.current = baseline;

  useEffect(() => {
    if (!fields.length) return;
    const next = fieldValuesFromConfig(fields);
    const nextBaseline = JSON.stringify(next);
    if (!ready || JSON.stringify(valuesRef.current) === baselineRef.current) {
      valuesRef.current = next;
      baselineRef.current = nextBaseline;
      setValues(next);
      setBaseline(nextBaseline);
      setReady(true);
    }
  }, [fields, ready]);

  const dirty = ready && JSON.stringify(values) !== baseline;
  const changedFields = useMemo(() => {
    if (!ready || !dirty) return [];
    const before = JSON.parse(baseline || "{}") as Record<string, string>;
    return fields.filter(
      (field) => (values[field.name] ?? "") !== (before[field.name] ?? ""),
    );
  }, [ready, dirty, fields, values, baseline]);

  useDraftProtection(dirty);

  const saveMut = useMutation({
    mutationFn: (snapshot: Record<string, string>) => {
      const previous = JSON.parse(baselineRef.current || "{}") as Record<string, string>;
      const changed = fields.filter(
        (field) => snapshot[field.name] !== previous[field.name],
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

  const services = searchServices(fields);
  const targetService = services.find(service => service.inputs.some(field => field.name === target.field))?.value;
  useEffect(() => {
    if (targetService) setExpanded(targetService);
  }, [targetService, target.field, target.visit]);
  const providers = services.map((service) => service.value);
  const provider = providers.includes(values.web_search_provider)
    ? values.web_search_provider
    : providers[0];
  const strategy = values.web_search_strategy || "error_switch";
  const rotating = strategy === "round_robin";
  const fallbackOrder = parseFallbackOrder(values.web_search_fallback_order, providers);
  const effectiveFallback = fallbackOrder.filter((name) => name !== provider);
  const configuredCount = services.filter(({ inputs }) => serviceStatus(inputs, values) !== "未配置").length;
  const fallbackOptions: ChipSelectOption[] = services.map(({ value, label }) => ({
    value,
    label: value === provider ? `${label}（主用）` : label,
    disabled: value === provider,
  }));
  const strategyOptions: ChipSelectOption[] = [
    {
      value: "error_switch",
      label: "失败时切换备用",
      icon: <GitBranch className="size-3.5" />,
    },
    { value: "primary_only", label: "仅使用主用", icon: <Ban className="size-3.5" /> },
  ];
  if (fieldsByName.get("web_search_strategy")?.choices?.includes("empty_switch")) {
    strategyOptions.push({ value: "empty_switch", label: "失败或无结果时切换" });
  }
  if (supportsHealth) strategyOptions.push({ value: "round_robin", label: "自动轮询" });

  function changeProvider(next: string) {
    if (next === provider) return;
    setValue("web_search_provider", next);
    if (fallbackOrder.includes(next)) {
      setValue("web_search_fallback_order", JSON.stringify(fallbackOrder.filter((name) => name !== next)));
    }
    setExpanded(next);
  }

  return (
    <StateBlock
      loading={cfgQ.isLoading}
      error={cfgQ.error}
      empty={!services.length}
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
            fieldName="web_search_provider"
            description={rotating ? "主用与选中的备用服务轮流优先" : "每次搜索优先尝试这个服务"}
          >
            <Combobox
              ariaLabel="主用搜索服务"
              options={services}
              value={provider}
              onValueChange={changeProvider}
            />
          </PolicyRow>
          <PolicyRow
            icon={GitBranch}
            title="多源搜索策略"
            fieldName="web_search_strategy"
            fallbackFields={strategy === "primary_only" ? "web_search_fallback_order" : undefined}
            description="选择搜索顺序与切换条件"
          >
            <ChipSelectGroup
              ariaLabel="多源搜索策略"
              options={strategyOptions}
              value={[strategy]}
              onValueChange={(next) => setValue("web_search_strategy", next[0] || strategy)}
              mode="single"
            />
          </PolicyRow>
          {strategy !== "primary_only" ? (
            <PolicyRow
              icon={ListOrdered}
              title="备用搜索顺序"
              fieldName="web_search_fallback_order"
              description={rotating ? "按选中顺序加入轮询，失败时尝试下一家" : "按选中顺序依次回退；主用服务不重复参与"}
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
              {strategy === "empty_switch" && (
                <p className="mt-2 text-xs text-muted-foreground">无结果时也会向备用服务发送相同搜索词，可能额外计费</p>
              )}
              {rotating && (
                <p className="mt-2 text-xs text-muted-foreground">不同搜索词会发给不同服务商，空结果视为成功</p>
              )}
            </PolicyRow>
          ) : (
            <div className="px-3 py-3 text-xs text-muted-foreground sm:px-4">
              仅使用主用服务；主用失败或未配置时直接返回搜索失败，不会切换备用
            </div>
          )}
        </div>

        <section aria-label="搜索服务配置" className="space-y-3 border-t border-pallas-border/50 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{supportsHealth ? "服务配置与健康状态" : "服务配置"}</h3>
            {supportsHealth && (
              <RefreshIconButton label="刷新统计" showLabel busy={health.isFetching} onClick={() => health.refetch()} />
            )}
          </div>
          {supportsHealth && (
            <p className="text-xs leading-5 text-muted-foreground">
              统计自 Bot 启动以来的搜索请求，空结果计为成功，手动测试只更新状态
              <br />连续失败 3 次暂停 60 秒，测试成功可提前恢复
            </p>
          )}
          {supportsHealth && health.isError && (
            <p role="alert" className="text-xs text-destructive">
              {health.data ? "刷新失败，仍显示上次统计" : "暂时无法读取服务状态，可重试刷新"}
            </p>
          )}
          {services.some((service) => service.canProbe) && (
            <p className="text-xs leading-5 text-muted-foreground">
              测试使用已保存的配置，向所选服务搜索「Python」，可能消耗额度
            </p>
          )}
          <div className="divide-y divide-[var(--surface-divider)]">
            {services.map(({ value, label, inputs, canProbe }) => (
              <SearchServiceRow
                key={value}
                name={value}
                label={label}
                status={serviceStatus(inputs, values)}
                primary={value === provider}
                position={strategy === "primary_only" ? 0 : effectiveFallback.indexOf(value) + 1}
                expanded={expanded === value}
                onToggle={() => setExpanded(expanded === value ? "" : value)}
                canProbe={canProbe}
                health={supportsHealth ? health.data?.[value] : undefined}
                onProbed={supportsHealth ? () => void health.refetch() : undefined}
                dirty={inputs.some((field) => changedFields.includes(field))}
              >
                {inputs.map((field) => (
                  <PluginConfigFieldShell
                    key={field.name}
                    field={field}
                    modelValue={values[field.name] ?? ""}
                    onValueChange={(next) => setValue(field.name, next)}
                  />
                ))}
              </SearchServiceRow>
            ))}
          </div>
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
