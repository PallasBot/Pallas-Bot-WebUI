import { useSearchParams } from "react-router-dom";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";
import AiSectionNav from "@/components/ai/AiSectionNav";
import {
  MEDIA_PANEL_ITEMS,
  normalizeMediaPanel,
  type MediaPanelId,
} from "@/config/mediaPanels";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";

export default function MediaPage() {
  const [params, setParams] = useSearchParams();
  const activePanel = normalizeMediaPanel(params.get("panel") || "");
  const navItems = MEDIA_PANEL_ITEMS.map(({ id, label, icon }) => {
    const next = new URLSearchParams(params);
    next.set("panel", id);
    return { id, label, icon, to: `/media?${next.toString()}` };
  });

  const setPanel = (id: MediaPanelId) => {
    preserveShellMainScroll(() => {
      setParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("panel", id);
        return next;
      }, { replace: true });
    }, ".media-panel-nav");
  };

  return (
    <AiConfigChromeProvider search="" setSearch={() => undefined}>
      <div className="console-hub-page page-viewport">
        <PageMasthead
          title="媒体"
          responsiveActions
          actions={<AiConfigPageActions />}
          description="管理唱歌、语音、画画与点歌设置"
        />
        <AiSectionNav
          className="media-panel-nav"
          ariaLabel="媒体配置分区"
          activeId={activePanel}
          items={navItems}
          onSelect={(id) => setPanel(normalizeMediaPanel(id))}
        />
        <div className="page-viewport__body">
          <section aria-label={MEDIA_PANEL_ITEMS.find((item) => item.id === activePanel)?.label}
            className="min-h-[30rem] min-w-0 rounded-pallas-lg border bg-card p-3 sm:p-5">
            <AiConfigMediaSection />
          </section>
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}
