import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Brain, Database, Gauge, MessagesSquare, SlidersHorizontal, Smile } from "lucide-react";
import { fetchConversationKernelKnowledgeSources, fetchLlmToolsCatalog } from "@/api/console";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import AiConfigCard from "@/components/ai/AiConfigCard";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";
import CommonConfigForm from "@/components/CommonConfigForm";
import ConfigFieldsCard from "@/components/config/ConfigFieldsCard";
import KnowledgeSourcesTable from "@/components/ai/KnowledgeSourcesTable";
import StateBlock from "@/components/StateBlock";
import AiToolsWorkspace from "./AiToolsWorkspace";
import AiChatBudgetUsage from "./AiChatBudgetUsage";
import AiConfigPersonaSection from "./AiConfigPersonaSection";
import AiEmbeddingStatusCard from "./AiEmbeddingStatusCard";
import LlmPanelSettings from "./LlmPanelSettings";

export default function ConfigSectionBody({ activeId, models, onSaveState }: { activeId: string; models: ReactNode; onSaveState?: AiConfigSaveStateHandler }) {
  if (activeId === "models") {
    return <>{models}</>;
  }
  if (activeId === "dialogue") {
    return <ConfigFieldsCard><CommonConfigForm sectionId="llm" mode="form" savedMessage="对话配置已保存" inlineSave={!onSaveState} onSaveState={onSaveState} /></ConfigFieldsCard>;
  }
  if (activeId === "persona") {
    return <AiConfigPersonaSection onSaveState={onSaveState} />;
  }
  if (activeId === "session") {
    return <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="session" icon={MessagesSquare} savedMessage="会话配置已保存" />;
  }
  if (activeId === "memory") {
    return (
      <div className="space-y-4">
        <AiGovernanceScope><AiEmbeddingStatusCard /></AiGovernanceScope>
        <p className="text-xs text-muted-foreground">下方参数全局生效，向量状态可按群检查</p>
        <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="memory" icon={Brain} savedMessage="记忆配置已保存" saveTarget="memory" />
      </div>
    );
  }
  if (activeId === "tools") {
    return <ToolsConfigSection onSaveState={onSaveState} />;
  }
  if (activeId === "knowledge") {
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
  if (activeId === "sticker") {
    return (
      <>
        <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="sticker" icon={Smile} savedMessage="表情设置已保存" />
        <SectionLink to="/ai/sticker-labels" label="全局表情标注（图库与统计）" />
      </>
    );
  }
  if (activeId === "budget") {
    return (
      <>
        <div className="mb-4"><AiChatBudgetUsage /></div>
        <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="budget" icon={Gauge} savedMessage="调用限额已保存" />
        <SectionLink to="/ai/learning" label="打开学习页（分群采集与注入设置）" />
      </>
    );
  }
  if (activeId === "advanced") {
    return (
      <>
        <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="advanced" icon={SlidersHorizontal} savedMessage="高级配置已保存" />
        <AdvancedRawEditor />
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
          <Link to="/ai/diagnostics" className="console-route-link underline underline-offset-2">
            打开回复诊断（Prompt 组装与流水线）
          </Link>
          <Link to="/media" className="console-route-link underline underline-offset-2">
            打开媒体页（唱歌 / 语音 / 画画）
          </Link>
        </div>
      </>
    );
  }
  return <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId={activeId} icon={SlidersHorizontal} savedMessage="配置已保存" />;
}

function SectionLink({ to, label }: { to: string; label: string }) {
  const workspaceLink = useAiWorkspaceLink();
  return (
    <div className="mt-4 text-xs">
      <Link to={workspaceLink(to)} className="console-route-link underline underline-offset-2">{label}</Link>
    </div>
  );
}

function ToolsConfigSection({onSaveState}: {onSaveState?: AiConfigSaveStateHandler}) {
  const toolsQ = useQuery({
    queryKey: ["llm-tools-catalog"],
    queryFn: fetchLlmToolsCatalog,
  });
  return (
    <AiToolsWorkspace embeddedNav onSaveState={onSaveState} loading={toolsQ.isLoading} error={toolsQ.error} data={toolsQ.data} />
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


function AdvancedRawEditor() {
  const [opened, setOpened] = useState(false);
  return (
    <details className="mt-5 rounded-pallas-lg border border-pallas-border bg-card px-3 py-2 sm:px-4"
      onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="cursor-pointer select-none py-1 text-sm font-medium">原始 TOML（直接编辑 llm 段）</summary>
      <p className="mb-3 text-xs leading-5 text-muted-foreground">
        包含未在表单中展示的内部选项；保存会替换整段配置
      </p>
      {opened && <CommonConfigForm sectionId="llm" mode="raw" savedMessage="对话 TOML 已保存" inlineSave />}
    </details>
  );
}
