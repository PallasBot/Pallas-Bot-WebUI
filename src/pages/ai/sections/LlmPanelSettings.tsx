import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { fetchCommonConfig } from "@/api/console";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import StateBlock from "@/components/StateBlock";
import ConfigFieldsCard from "@/components/config/ConfigFieldsCard";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";

export default function LlmPanelSettings({
  panelId,
  onSaveState,
  inlineSave = true,
  icon,
  savedMessage,
  saveTarget = "llm",
  fieldGroupLayout = "grid",
  fieldGroupHeading = "section",
}: {
  panelId: string;
  onSaveState?: AiConfigSaveStateHandler;
  inlineSave?: boolean;
  icon: LucideIcon;
  savedMessage: string;
  saveTarget?: "llm" | "memory";
  fieldGroupLayout?: "rows" | "grid";
  fieldGroupHeading?: "plain" | "section";
}) {
  const llmQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const panel = llmQ.data?.llm_ui?.panels?.find((item) => item.id === panelId);
  if (!panel) {
    return (
      <ConfigFieldsCard>
        <StateBlock loading={llmQ.isLoading} error={llmQ.error} empty emptyText="暂无可编辑字段">
          {null}
        </StateBlock>
      </ConfigFieldsCard>
    );
  }
  return (
    <ConfigFieldsCard>
    <AiLlmFieldPanel
      key={panelId}
      flatGateway
      icon={icon}
      title={panel.title}
      lead={panel.lead || ""}
      masterKey={panel.master_field || undefined}
      masterLabel={panel.master_label || undefined}
      disabledHint={panel.disabled_hint || undefined}
      showFieldsWhenMasterOff={Boolean(panel.show_fields_when_master_off)}
      detailKeys={panel.field_names ?? []}
      fieldGroups={panel.groups?.length ? panel.groups : undefined}
      fieldGroupLayout={fieldGroupLayout}
      fieldGroupHeading={fieldGroupHeading}
      gatewayGroupId={panel.gateway_group_id || undefined}
      saveOnlyChanged
      saveTarget={saveTarget}
      panelId={panelId}
      savedMessage={savedMessage}
      onSaveState={onSaveState}
      showApplicationFeedback={Boolean(panel.show_application_feedback)}
      inlineSave={inlineSave}
    />
    </ConfigFieldsCard>
  );
}
