import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchLlmLocalRoutingConfig, fetchLlmProviderModels, putLlmLocalRoutingConfig, type LlmLocalRoutingConfig } from "@/api/console";
import { axiosErrorDetail } from "@/api/http";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import StateBlock from "@/components/StateBlock";
import { applyLocalTiers, foldLocalTiers } from "@/utils/llmTierRouting";
import { pushConsoleToast } from "@/utils/consoleToast";
import OllamaRoutingPanel from "./OllamaRoutingPanel";

function routingFields(value: LlmLocalRoutingConfig): LlmLocalRoutingConfig {
  const { provider_id: _, application: __, ...fields } = value;
  return fields;
}

export default function ScopedOllamaRoutingPanel({
  providerId, providerAddress, models, onDirtyChange, onBusyChange,
}: {
  providerId: string;
  providerAddress: string;
  models: string[];
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const qc = useQueryClient();
  const queryKey = ["llm-local-routing", providerId];
  const query = useQuery({ queryKey, queryFn: () => fetchLlmLocalRoutingConfig(providerId), retry: false });
  const verified = query.data?.provider_id === providerId;
  const modelQuery = useQuery({ queryKey: ["llm-ollama-models", providerId, providerAddress], queryFn: () => fetchLlmProviderModels(providerId, { kind: "local", base_url: providerAddress }), enabled: verified && Boolean(providerAddress.trim()), retry: false });
  const modelOptions = [...new Set([...models, ...(modelQuery.data?.ok && (!modelQuery.data.provider_id || modelQuery.data.provider_id === providerId) ? modelQuery.data.models ?? [] : [])])];
  const [draft, setDraft] = useState<LlmLocalRoutingConfig | null>(null);
  const [baseline, setBaseline] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = draft !== null && JSON.stringify(draft) !== baseline;
  const tiers = useMemo(() => foldLocalTiers(draft ?? {}), [draft]);
  useEffect(() => {
    if (!query.data || !verified || dirty || saving) return;
    const fields = routingFields(query.data);
    const snapshot = JSON.stringify(fields);
    if (draft === null || snapshot !== baseline) {
      setDraft(fields);
      setBaseline(snapshot);
    }
  }, [baseline, dirty, draft, query.data, saving, verified]);

  useLayoutEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);
  useLayoutEffect(() => {
    onBusyChange(saving);
    return () => onBusyChange(false);
  }, [onBusyChange, saving]);

  async function save() {
    if (!verified || query.isError || query.isFetching || !draft || !dirty || saving) return;
    setSaving(true);
    setError("");
    try {
      const normalized = applyLocalTiers(draft, foldLocalTiers(draft));
      const model = String(normalized.llm_model || normalized.moe_models?.medium || normalized.moe_models?.complex || "").trim();
      if (!model) throw new Error("请选择默认模型，或为复杂档与中等档选择模型");
      const submitted = { ...normalized, llm_model: model };
      const saved = await putLlmLocalRoutingConfig(submitted, providerId);
      if (saved.provider_id !== providerId) throw new Error("保存结果未确认所属 Ollama 实例");
      const fields = routingFields(saved);
      setBaseline(JSON.stringify(fields));
      setDraft((latest) => latest === draft ? fields : latest);
      qc.setQueryData(queryKey, saved);
      const reloadFailed = saved.application?.runtime_status === "reload_failed";
      pushConsoleToast(`${providerId} · 模型分档已保存${reloadFailed ? "；运行重载失败" : ""}`, reloadFailed ? "warn" : "ok");
      if (reloadFailed) setError("分档配置已保存，运行重载失败");
    } catch (e) {
      setError(axiosErrorDetail(e) || "保存失败；草稿仍保留");
      pushConsoleToast(axiosErrorDetail(e) || "保存失败", "err");
    } finally {
      setSaving(false);
    }
  }

  return (
    <StateBlock loading={query.isLoading} error={(!draft || !verified ? query.error : null) || (query.data && !verified ? new Error("当前 Bot 未确认所选 Ollama 实例；更新 Bot 后重试") : null)}>
      {draft && verified ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Switch id="scoped-ollama-multi-model" aria-label="启用 Ollama 多模型" checked={Boolean(draft.local_multi_model_enabled)}
              disabled={saving} onCheckedChange={(checked) => setDraft((old) => old && ({ ...old, local_multi_model_enabled: checked }))} />
            <Label htmlFor="scoped-ollama-multi-model">启用多模型</Label>
          </div>
          {query.isError ? <p role="alert" className="text-sm text-destructive">{axiosErrorDetail(query.error)}；当前分档草稿仍保留，重新核对后再保存</p> : null}
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <OllamaRoutingPanel localDoc={draft} localTiers={tiers} ollamaModels={modelOptions} ollamaPane workspaceNavigation
            localDirty={dirty} localSaving={saving} saveDisabled={query.isFetching || query.isError} onSave={() => void save()}
            patchLocalTiers={(patch) => setDraft((old) => old && applyLocalTiers(old, patch(foldLocalTiers(old))))}
            onDefaultModelChange={(value) => setDraft((old) => old && ({ ...old, llm_model: value }))} />
        </div>
      ) : null}
    </StateBlock>
  );
}
