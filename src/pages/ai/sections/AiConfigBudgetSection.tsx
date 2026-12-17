import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { fetchCommonConfig } from "@/api/console";
import StateBlock from "@/components/StateBlock";
import type { AiConfigSaveState } from "@/components/ai/aiConfigSaveState";
import { useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigSectionCard from "@/components/ai/AiConfigSectionCard";
import AiChatBudgetUsage from "./AiChatBudgetUsage";
import AiLlmFieldPanel from "@/pages/ai/sections/AiLlmFieldPanel";
import { Button } from "@/components/ui/button";

const BUDGET_PANEL_ID = "budget";

export default function AiConfigBudgetSection() {
  const llmQ = useQuery({
    queryKey: ["common-config", "llm"],
    queryFn: () => fetchCommonConfig("llm"),
  });
  const panel = llmQ.data?.llm_ui?.panels?.find((item) => item.id === BUDGET_PANEL_ID);
  const groups = useMemo(
    () => (panel?.groups ?? []).map((group) => ({
      ...group,
      summary: group.id === "chat" ? <AiChatBudgetUsage /> : undefined,
    })),
    [panel],
  );
  const [saveState, setSaveState] = useState<AiConfigSaveState | null>(null);
  const onSaveState = useCallback((state: AiConfigSaveState | null) => {
    setSaveState((prev) => {
      if (state == null) return null;
      if (
        prev &&
        prev.dirty === state.dirty &&
        prev.saving === state.saving &&
        prev.save === state.save
      ) {
        return prev;
      }
      return state;
    });
  }, []);

  const chromeTrailing = useMemo(
    () => (
      <Button
        type="button"
        size="sm"
        className="shrink-0"
        disabled={!saveState?.dirty || Boolean(saveState?.saving)}
        onClick={() => saveState?.save()}
      >
        {saveState?.saving ? "保存中…" : "保存调用限额"}
      </Button>
    ),
    [saveState],
  );

  useRegisterAiConfigChrome({ trailing: chromeTrailing });

  return (
    <AiConfigSectionCard>
      {panel ? (
        <AiLlmFieldPanel
          icon={SlidersHorizontal}
          title={panel.title}
          lead={panel.lead || ""}
          detailKeys={panel.field_names ?? []}
          fieldGroups={groups}
          fieldGroupLayout="grid"
          fieldGroupHeading="section"
          saveOnlyChanged={Boolean(panel.save_only_changed)}
          showApplicationFeedback={Boolean(panel.show_application_feedback)}
          savedMessage="调用限额已保存"
          inlineSave={false}
          onSaveState={onSaveState}
        />
      ) : (
        <StateBlock loading={llmQ.isLoading} error={llmQ.error} empty emptyText="暂无可编辑字段">{null}</StateBlock>
      )}
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        其他任务预算已迁到对应功能页：
        <Link className="mx-1 underline underline-offset-2" to="/ai/learning">学习标注预算</Link>
        <Link className="mx-1 underline underline-offset-2" to="/ai/sticker-labels">表情标注预算</Link>
        <Link className="mx-1 underline underline-offset-2" to="/ai/memory?view=settings">好感度判定预算</Link>
        。
      </p>
    </AiConfigSectionCard>
  );
}
