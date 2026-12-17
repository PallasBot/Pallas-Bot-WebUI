import { AiGovernanceScope, useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import PageMasthead from "@/components/PageMasthead";
import GovernancePipelineTab from "./GovernancePipelineTab";
import "./AiGovernancePage.css";

function ScopedPipeline() {
  const { scope } = useAiGovernanceScope();
  return <GovernancePipelineTab key={`${scope?.botId}:${scope?.groupId}`} />;
}

export default function AiGovernancePage() {
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" className="console-hub-page ai-governance-page w-full page-viewport">
        <PageMasthead title="回复诊断" description="复现回复流程，检查注入并预览试答"
          responsiveActions className="ai-scope-masthead"
          actions={<section aria-label="诊断范围" className="ai-scope-masthead__scope"><AiGovernanceScopeFields /></section>} />
      <div className="page-viewport__body">
        <ScopedPipeline />
      </div>
      </div>
    </AiGovernanceScope>
  );
}
