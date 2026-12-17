import { useState } from "react";
import { Globe2, Users } from "lucide-react";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BasePromptGovernanceSection from "./BasePromptGovernanceSection";
import GroupPersonaSection from "./GroupPersonaSection";
import "./AiPersonaWorkspace.css";

export default function AiConfigPersonaSection() {
  const [panel, setPanel] = useState("base");

  return (
    <Tabs value={panel} onValueChange={setPanel} className="ai-persona-workspace">
      <TabsList aria-label="人格配置范围" className="seg-tabs--accent seg-tabs--inset ai-persona-workspace__tabs">
        <TabsTrigger value="base"><Globe2 className="size-4" aria-hidden="true" />默认人格</TabsTrigger>
        <TabsTrigger value="group"><Users className="size-4" aria-hidden="true" />群聊人格</TabsTrigger>
      </TabsList>
      <TabsContent value="base" forceMount hidden={panel !== "base"}>
        <BasePromptGovernanceSection />
      </TabsContent>
      <TabsContent value="group" forceMount hidden={panel !== "group"}>
        <AiGovernanceScope>
          <GroupPersonaSection visible={panel === "group"} />
        </AiGovernanceScope>
      </TabsContent>
    </Tabs>
  );
}
