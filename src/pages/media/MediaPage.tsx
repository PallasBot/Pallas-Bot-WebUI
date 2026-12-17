import { useSearchParams } from "react-router-dom";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import ConfigSectionSidebar from "@/components/config/ConfigSectionSidebar";
import PageMasthead from "@/components/PageMasthead";
import {
  MEDIA_PANEL_ITEMS,
  normalizeMediaPanel,
  type MediaPanelId,
} from "@/config/mediaPanels";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";

const SIDEBAR_ITEMS = MEDIA_PANEL_ITEMS.map((item) => ({
  id: item.id,
  label: item.label,
  icon: item.icon,
  path: `/media?panel=${item.id}`,
}));

export default function MediaPage() {
  const [params, setParams] = useSearchParams();
  const activePanel = normalizeMediaPanel(params.get("panel") || "");

  const setPanel = (id: MediaPanelId) => {
    preserveShellMainScroll(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("panel", id);
        return next;
      }, { replace: true });
    });
  };

  return (
    <AiConfigChromeProvider search="" setSearch={() => undefined}>
      <div className="console-hub-page">
        <PageMasthead
          title="媒体"
          responsiveActions
          actions={<AiConfigPageActions />}
          description="设置唱歌、语音、画画与点歌功能，管理媒体服务和模型文件。"
        />
        <div className="flex min-h-[30rem] overflow-hidden rounded-pallas-lg border bg-card">
          <ConfigSectionSidebar
            ariaLabel="媒体配置分区"
            items={SIDEBAR_ITEMS}
            activeId={activePanel}
            onSelect={(item) => setPanel(item.id as MediaPanelId)}
          />
          <div className="min-w-0 flex-1 p-3 sm:p-5">
            <AiConfigMediaSection />
          </div>
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}
