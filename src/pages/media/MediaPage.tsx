import { useState } from "react";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import AiConfigChromeTools, { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";
import LlmPanelSettings from "@/pages/ai/sections/LlmPanelSettings";
import { SlidersHorizontal } from "lucide-react";

export default function MediaPage() {
  const [search, setSearch] = useState("");

  return (
    <AiConfigChromeProvider search={search} setSearch={setSearch}>
      <div className="console-hub-page">
        <PageMasthead
          title="媒体"
          responsiveActions
          actions={<AiConfigPageActions />}
          description="设置唱歌、语音、画画与点歌功能，管理媒体服务和模型文件。"
        />
        <AiConfigChromeTools
          section="media"
          onSectionChange={() => undefined}
          hideSectionSelect
        />
        <AiConfigMediaSection />
        <div className="mt-4">
          <LlmPanelSettings panelId="drink" icon={SlidersHorizontal} savedMessage="酒后对话设置已保存" />
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}
