import type { LlmLocalRoutingConfig } from "@/api/console";
import AiConfigField, { AiModelSelect } from "@/components/ai/AiConfigField";
import TierPairCards, { TierCard } from "@/components/ai/TierPairCards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Save } from "lucide-react";
import type { LocalTierState } from "@/utils/llmTierRouting";

export default function OllamaRoutingPanel({
  localDoc, localTiers, ollamaModels, ollamaPane, workspaceNavigation, localDirty, localSaving, onSave,
  onDefaultModelChange, patchLocalTiers, saveDisabled = false,
}: {
  localDoc: LlmLocalRoutingConfig;
  localTiers: LocalTierState;
  ollamaModels: string[];
  ollamaPane: boolean;
  workspaceNavigation: boolean;
  localDirty: boolean;
  localSaving: boolean;
  saveDisabled?: boolean;
  onSave: () => void;
  onDefaultModelChange: (value: string) => void;
  patchLocalTiers: (patch: (prev: LocalTierState) => LocalTierState) => void;
}) {
  return (
<div className="space-y-4">
      {!localDoc.local_multi_model_enabled ? (
        <AiConfigField label={ollamaPane ? "默认模型" : "默认 Ollama 模型"} description="关闭多模型时统一使用此模型">
          <AiModelSelect
            value={localDoc.llm_model || ""}
            options={ollamaModels}
            onValueChange={(value) => onDefaultModelChange(value)}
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
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-t-[var(--surface-divider)] pt-3">
          {localDirty ? <Badge variant="warn" className="mr-auto">未保存</Badge> : null}
          <Button type="button" size="sm" icon={Save} iconMotion="scale" disabled={!localDirty || localSaving || saveDisabled}
            aria-label="保存 Ollama 分档" onClick={onSave}>
            {localSaving ? "保存中…" : "保存"}
          </Button>
        </div>
      ) : localDirty ? <Badge variant="warn">Ollama 分档未保存</Badge> : null}
    </div>

  );
}
