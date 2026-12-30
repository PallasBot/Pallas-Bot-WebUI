import { Link, useSearchParams } from "react-router-dom";
import { ListTodo, ScrollText } from "lucide-react";
import { AiConfigChromeProvider } from "@/components/ai/AiConfigChromeContext";
import { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";
import AiSectionNav from "@/components/ai/AiSectionNav";
import { Button } from "@/components/ui/button";
import {
  MEDIA_PANEL_ITEMS,
  normalizeMediaPanel,
  type MediaPanelId,
} from "@/config/mediaPanels";
import DrawArchivePanel from "./DrawArchivePanel";
import AiConfigMediaSection from "@/pages/ai/sections/AiConfigMediaSection";
import { preserveShellMainScroll } from "@/utils/preserveShellScroll";
import "./media-page.css";

export default function MediaPage() {
  const [params, setParams] = useSearchParams();
  const activePanel = normalizeMediaPanel(params.get("panel") || "");
  const logsTo = (activePanel === "draw" || activePanel === "draw-archive") ? "/logs"
    : activePanel === "sing" || activePanel === "tts" ? "/ai/logs?kind=celery-media"
      : activePanel === "ncm" ? "/ai/logs?kind=celery-fast" : "/ai/logs";
  const capability = ({ sing: "sing", tts: "tts", draw: "draw", "draw-archive": "draw", ncm: "request" } as Record<string, string>)[activePanel];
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
      <div className="console-hub-page page-viewport media-page">
        <PageMasthead
          title="媒体"
          responsiveActions
          actions={(
            <AiConfigPageActions
              trailing={(
                <>
                  <Button asChild variant="outline">
                    <Link to={logsTo} aria-label="运行日志" title="运行日志" className="media-page__shortcut">
                      <ScrollText className="size-4" aria-hidden />
                      <span className="media-page__shortcut-label">运行日志</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link to={`/tasks?tab=media${capability ? `&capability=${capability}` : ""}`} aria-label="媒体任务" title="媒体任务" className="media-page__shortcut">
                      <ListTodo className="size-4" aria-hidden />
                      <span className="media-page__shortcut-label">媒体任务</span>
                    </Link>
                  </Button>
                </>
              )}
            />
          )}
        />
        <AiSectionNav
          className="media-panel-nav"
          ariaLabel="媒体配置分区"
          activeId={activePanel}
          items={navItems}
          onSelect={(id) => setPanel(normalizeMediaPanel(id))}
        />
        <div className="page-viewport__body">
          <section
            aria-label={MEDIA_PANEL_ITEMS.find((item) => item.id === activePanel)?.label}
            className="media-page__section min-w-0"
          >
            {activePanel === "draw-archive" ? <DrawArchivePanel /> : <AiConfigMediaSection />}
          </section>
        </div>
      </div>
    </AiConfigChromeProvider>
  );
}
