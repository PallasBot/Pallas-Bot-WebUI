import { Smile } from "lucide-react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import LlmPanelSettings from "./LlmPanelSettings";
import SectionLink from "./SectionLink";

export default function StickerConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return (
    <>
      <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="sticker" icon={Smile} savedMessage="表情设置已保存" />
      <SectionLink to="/ai/sticker-labels" label="全局表情标注（图库与统计）" />
    </>
  );
}
