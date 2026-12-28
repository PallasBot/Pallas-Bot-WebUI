import { Brain } from "lucide-react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiEmbeddingStatusCard from "./AiEmbeddingStatusCard";
import LlmPanelSettings from "./LlmPanelSettings";

export default function MemoryConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return (
    <div className="space-y-4">
      <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
      <p className="text-xs text-muted-foreground">下方参数全局生效，向量状态可按群检查</p>
      <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="memory" icon={Brain} savedMessage="记忆配置已保存" saveTarget="memory" />
    </div>
  );
}
