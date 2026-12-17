import { AiGovernanceScope, useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeTools from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import GovernancePipelineTab from "./GovernancePipelineTab";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";
import { SlidersHorizontal } from "lucide-react";
import "./AiGovernancePage.css";

function ScopedPipeline() {
  const { scope } = useAiGovernanceScope();
  return <GovernancePipelineTab key={`${scope?.botId}:${scope?.groupId}`} />;
}

export default function AiGovernancePage() {
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" className="console-hub-page ai-governance-page w-full">
        <PageMasthead title="回复诊断" description="复现一条消息的回复流水线，检查注入顺序，或试答但不发到群里。" />
        <ChromeTools className="ai-governance-page__scope">
          <AiGovernanceScopeFields />
        </ChromeTools>
        <ScopedPipeline />
        <div className="mt-4">
          <LlmPanelSettings panelId="diagnostics" icon={SlidersHorizontal} savedMessage="调试配置已保存" />
        </div>
      </div>
    </AiGovernanceScope>
  );
}
