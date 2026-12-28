import { MessagesSquare } from "lucide-react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import LlmPanelSettings from "./LlmPanelSettings";

export default function SessionConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="session" icon={MessagesSquare} savedMessage="会话配置已保存" />;
}
