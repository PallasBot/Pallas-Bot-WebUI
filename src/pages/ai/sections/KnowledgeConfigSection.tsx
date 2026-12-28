import { useQuery } from "@tanstack/react-query";
import { BookOpen, Database } from "lucide-react";
import { fetchConversationKernelKnowledgeSources } from "@/api/console";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import AiConfigCard from "@/components/ai/AiConfigCard";
import CommonConfigForm from "@/components/CommonConfigForm";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import StateBlock from "@/components/StateBlock";

export default function KnowledgeConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return (
    <div className="space-y-4">
      <AiConfigCard icon={BookOpen} title="方舟知识库" description="知识库资料查询与同步">
        <CommonConfigForm sectionId="arknights_kb" fieldsCard savedMessage="方舟知识库配置已保存" inlineSave={!onSaveState} onSaveState={onSaveState} />
      </AiConfigCard>
      <AiConfigCard icon={Database} title="语料源" description="可供接话的已登记语料">
        <KnowledgeSourcesPanel />
      </AiConfigCard>
    </div>
  );
}

function KnowledgeSourcesPanel() {
  const sourcesQ = useQuery({
    queryKey: ["conversation-kernel-knowledge-sources"],
    queryFn: fetchConversationKernelKnowledgeSources,
  });
  return (
    <StateBlock
      loading={sourcesQ.isLoading}
      error={sourcesQ.error}
      empty={!sourcesQ.data?.items?.length}
      emptyText="暂无已配置的语料源"
    >
      <KnowledgeSourcesTable items={sourcesQ.data?.items || []} />
    </StateBlock>
  );
}
