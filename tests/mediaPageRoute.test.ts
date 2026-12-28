import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
const config = readFileSync(resolve(process.cwd(), "src/pages/ai/sections/AdvancedConfigSection.tsx"), "utf8");
const configSections = readFileSync(resolve(process.cwd(), "src/config/aiConfigSections.ts"), "utf8");
const nav = readFileSync(resolve(process.cwd(), "src/config/mainNav.ts"), "utf8");
const page = readFileSync(resolve(process.cwd(), "src/pages/media/MediaPage.tsx"), "utf8");
const redirects = readFileSync(resolve(process.cwd(), "src/utils/commonConfigRedirects.ts"), "utf8");

describe("媒体配置独立页面", () => {
  it("registers a standalone media route and page shell", () => {
    expect(app).toContain('<Route path="media" element={<MediaPage />} />');
    expect(nav).toContain('{ to: "/media", label: "媒体"');
    expect(page).toContain('title="媒体"');
    expect(page).toContain('ariaLabel="媒体配置分区"');
    expect(page).toContain("<AiSectionNav");
    expect(page).toContain("activeId={activePanel}");
    expect(page).toContain("onSelect={(id) => setPanel(normalizeMediaPanel(id))}");
  });

  it("keeps media settings reachable from AI config and legacy gateway links", () => {
    expect(configSections).toContain('media: "/ai/config/advanced#adv-drink"');
    expect(config).toContain('panelId="advanced"');
    expect(config).toContain('to="/media"');
    expect(configSections).toContain('learning: "/ai/config/budget"');
    expect(configSections).toContain('diagnostics: "/ai/config/advanced#adv-request"');
    expect(redirects).toContain('return "/media?panel=draw";');
  });
});
