import { useSearchParams } from "react-router-dom";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";
import SegTabs from "@/components/SegTabs";
import { TabsContent } from "@/components/ui/tabs";
import {
  MEDIA_PANEL_ITEMS,
  normalizeMediaPanel,
  type MediaPanelId,
} from "@/config/mediaPanels";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";

const MEDIA_TABS = MEDIA_PANEL_ITEMS.map(({ id, label, icon: Icon }) => ({
  value: id,
  label,
  icon: <Icon className="hidden size-4 sm:block" aria-hidden />,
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
      <div className="console-hub-page page-viewport-chain">
        <PageMasthead
          title="媒体"
          responsiveActions
          actions={<AiConfigPageActions />}
          description="管理唱歌、语音、画画与点歌设置"
        />
        <SegTabs
          className="page-viewport"
          ariaLabel="媒体配置分区"
          tone="accent"
          value={activePanel}
          options={MEDIA_TABS}
          onValueChange={(value) => setPanel(normalizeMediaPanel(value))}
          listClassName="grid h-auto w-full grid-cols-3 lg:grid-cols-6"
        >
          <div className="page-viewport__body">
          <TabsContent value={activePanel} className="min-h-[30rem] min-w-0 rounded-pallas-lg border bg-card p-3 sm:p-5">
            <AiConfigMediaSection />
          </TabsContent>
          </div>
        </SegTabs>
      </div>
    </AiConfigChromeProvider>
  );
}
