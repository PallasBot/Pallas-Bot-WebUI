import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Brain } from "lucide-react";
import { useLocation } from "react-router-dom";
import { fetchCommonConfig } from "@/api/console";
import AiEmbeddingStatusCard from "@/pages/ai/sections/AiEmbeddingStatusCard";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";
import StateBlock from "@/components/StateBlock";

const MEMORY_PANEL_ID = "memory";

export default function MemorySettingsTab() {
  const llmQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const panel = llmQ.data?.llm_ui?.panels?.find((item) => item.id === MEMORY_PANEL_ID);
  const location = useLocation();

  useEffect(() => {
    if (!panel || !location.hash) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    target?.scrollIntoView({ block: "start" });
  }, [panel, location.hash]);

  if (!panel) {
    return (
      <StateBlock loading={llmQ.isLoading} error={llmQ.error} empty emptyText="暂无可编辑字段">
        {null}
      </StateBlock>
    );
  }

  return (
    <div className="space-y-4">
      <AiEmbeddingStatusCard />
      <AiLlmFieldPanel
        icon={Brain}
        title={panel.title}
        lead={panel.lead || ""}
        masterKey={panel.master_field || undefined}
        masterLabel={panel.master_label || undefined}
        disabledHint={panel.disabled_hint || undefined}
        showFieldsWhenMasterOff={Boolean(panel.show_fields_when_master_off)}
        detailKeys={panel.field_names ?? []}
        fieldGroups={panel.groups ?? []}
        fieldGroupLayout="grid"
        fieldGroupHeading="section"
        gatewayGroupId={panel.gateway_group_id || undefined}
        saveOnlyChanged={Boolean(panel.save_only_changed)}
        saveTarget="memory"
        panelId={MEMORY_PANEL_ID}
        savedMessage="记忆配置已保存"
        showApplicationFeedback={Boolean(panel.show_application_feedback)}
        inlineSave
      />
    </div>
  );
}
