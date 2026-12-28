import { Gauge } from "lucide-react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import AiChatBudgetUsage from "./AiChatBudgetUsage";
import LlmPanelSettings from "./LlmPanelSettings";
import SectionLink from "./SectionLink";

export default function BudgetConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return (
    <>
      <div className="mb-4"><AiChatBudgetUsage /></div>
      <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="budget" icon={Gauge} savedMessage="调用限额已保存" />
      <SectionLink to="/ai/learning" label="打开学习页（分群采集与注入设置）" />
    </>
  );
}
