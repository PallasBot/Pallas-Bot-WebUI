import { useSearchParams } from "react-router-dom";
import { aiProviderPanel } from "@/config/aiWorkspaceNav";
import LlmProvidersForm from "@/pages/ai/LlmProvidersForm";

export default function AiConfigProviderSection() {
  const [params] = useSearchParams();
  return (
    <div className="console-panel-stack">
      <LlmProvidersForm key={aiProviderPanel(params)} workspaceNavigation />
    </div>
  );
}
