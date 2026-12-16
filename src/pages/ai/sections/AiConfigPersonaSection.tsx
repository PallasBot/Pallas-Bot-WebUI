import { Link, useLocation } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeTools from "@/components/ChromeTools";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import BasePromptGovernanceSection from "./BasePromptGovernanceSection";

export default function AiConfigPersonaSection() {
  const { pathname, search } = useLocation();
  return (
    <div className="console-panel-stack">
      <BasePromptGovernanceSection />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">群内人设</CardTitle>
          <CardDescription>选择 Bot 和群后，可在回复诊断的人设阶段预览并编辑仅对该群生效的覆盖。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <AiGovernanceScope>
            <ChromeTools wrapOnNarrow>
              <AiGovernanceScopeFields />
            </ChromeTools>
          </AiGovernanceScope>
          <Link className="console-route-link inline-flex min-h-9 items-center px-3 text-sm font-medium"
            to={aiWorkspaceLink("/ai/diagnostics", pathname, search)}>查看群内人设与回复流水线</Link>
        </CardContent>
      </Card>
    </div>
  );
}
