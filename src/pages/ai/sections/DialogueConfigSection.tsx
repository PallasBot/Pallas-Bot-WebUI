import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import CommonConfigForm from "@/components/CommonConfigForm";
import ConfigFieldsCard from "@/components/config/ConfigFieldsCard";

export default function DialogueConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return <ConfigFieldsCard><CommonConfigForm sectionId="llm" mode="form" savedMessage="对话配置已保存" inlineSave={!onSaveState} onSaveState={onSaveState} /></ConfigFieldsCard>;
}
