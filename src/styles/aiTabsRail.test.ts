// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const observationCss = readFileSync(fileURLToPath(new URL("./console/console-hub.css", import.meta.url)), "utf8");
const statisticsPage = readFileSync(fileURLToPath(new URL("../pages/ai/AiStatisticsPage.tsx", import.meta.url)), "utf8");
const memoryCss = readFileSync(fileURLToPath(new URL("../pages/ai/governance/AiMemoryWorkspace.css", import.meta.url)), "utf8");
const memoryPage = readFileSync(fileURLToPath(new URL("../pages/ai/governance/GovernanceMemoryTab.tsx", import.meta.url)), "utf8");
const governanceCss = readFileSync(fileURLToPath(new URL("../pages/ai/governance/AiGovernancePage.css", import.meta.url)), "utf8");
const governancePage = readFileSync(fileURLToPath(new URL("../pages/ai/governance/AiGovernancePage.tsx", import.meta.url)), "utf8");
const parityCss = readFileSync(fileURLToPath(new URL("./react-parity-pass.css", import.meta.url)), "utf8");
const indexCss = readFileSync(fileURLToPath(new URL("../index.css", import.meta.url)), "utf8");

it("offers AI configuration routes as tabs and a compact selector", () => {
  const page = readFileSync(new URL("../pages/ai/AiConfigPage.tsx", import.meta.url), "utf8");
  expect(page).toContain('<AiSectionNav ariaLabel="AI 配置分区"');
  const nav = readFileSync(new URL("../components/ai/AiSectionNav.tsx", import.meta.url), "utf8");
  expect(nav).toContain('<nav aria-label={ariaLabel} className="seg-tabs--routes');
  expect(nav).toContain('<SelectTrigger aria-label={ariaLabel}');
  expect(page).not.toContain("ConfigSectionSidebar");
});

it("keeps accent tabs emphasized on glass and compact toolbars horizontally scrollable", () => {
  expect(observationCss).toMatch(/data-surface="glass"\] \.seg-tabs--accent\[role="tablist"\] > \[role="tab"\]\[data-state="active"\]\s*\{[^}]*background:\s*var\(--accent\) !important;[^}]*color:\s*var\(--accent-contrast, #fff\) !important;/);
  expect(indexCss).toMatch(/\.seg-tabs__indicator\s*\{[^}]*position:\s*absolute;[^}]*pointer-events:\s*none;/);
  expect(governanceCss).not.toMatch(/\.ai-memory-page__tabs-scroll/);
  expect(observationCss).not.toMatch(/ai-observation-layout__tools--statistics \.console-hub-page__chrome-row\s*\{\s*flex-wrap:\s*wrap;/);
  expect(memoryPage).toContain('className="seg-tabs--routes ui-tabs-list--compact seg-tabs--inset ai-growth-tabs ai-memory-panel-links"');
  expect(memoryPage).toMatch(/<Link key=\{id\} to=\{panelHref\(id\)\} aria-current=\{id === activePanel \? "page" : undefined\}/);
  expect(memoryCss).toMatch(/\.ai-memory-panel-links\s*\{[^}]*width:\s*fit-content;[^}]*max-width:\s*100%;/);
  expect(observationCss).toMatch(/data-theme="light"\]\[data-surface="solid"\] \.seg-tabs--routes\.seg-tabs--inset\s*\{[^}]*background:\s*#F4F4F5/);

});

it("reuses the shared accent tabs for statistics, with a responsive layout only", () => {
  expect(statisticsPage).toMatch(/<SegTabs[\s\S]*?ariaLabel="AI 统计分类"\s+tone="accent"[\s\S]*?listClassName="ai-observation-statistics-tabs"/);
  expect(observationCss).toMatch(/\.ai-observation-statistics-tabs\[role="tablist"\]\s*\{[^}]*width:\s*100%;/);
  expect(observationCss).not.toMatch(/\.ai-observation-statistics-tabs[^{}]*\{[^}]*\b(?:background(?:-color)?|border-radius|box-shadow)\s*:/);
});

it("keeps reply diagnostics free of the old governance tabs and preserves plugin modes", () => {
  const rail = "color-mix(in srgb, var(--foreground) 4%, var(--background))";
  expect(governancePage).not.toContain("ai-governance-page__tab-list");
  expect(parityCss).toMatch(/\.plugin-config-workspace__mode-tabs \.tabs__list\s*\{[^}]*background:/);
  expect(parityCss).toMatch(/\.plugin-config-workspace__mode-tabs \.tabs__list\s*\{[^}]*border-radius:\s*999px;/);
  expect(parityCss).toContain(rail);
});

it("keeps the plain page strip and inset strip distinct without changing the selected ink", () => {
  expect(observationCss).toMatch(/\.seg-tabs--routes\s*\{[^}]*background:\s*var\(--bg-card\)/);
  expect(observationCss).toMatch(/\.seg-tabs--accent\.seg-tabs--inset\[role="tablist"\]\s*\{[^}]*background:\s*color-mix/);
  expect(observationCss).toMatch(/\.seg-tabs--routes > :is\(a\[aria-current="page"\], button\[aria-pressed="true"\]\)\s*\{[^}]*background:\s*var\(--accent\);[^}]*color:\s*var\(--accent-contrast, #fff\)/);
});

it("uses the global glass card color for primary rails, without a second dark overlay", () => {
  expect(observationCss).toMatch(/data-surface="glass"\] \.seg-tabs--routes\s*\{[^}]*background:\s*var\(--surface-glass-fill\)/);
  expect(observationCss).toMatch(/data-surface="glass"\] \[role="tablist"\]\s*\{[^}]*background:\s*var\(--surface-glass-fill\)[^}]*backdrop-filter:\s*none/);
  expect(observationCss).toMatch(/data-surface="glass"\] \.seg-tabs--accent\.seg-tabs--inset\[role="tablist"\]\s*\{[^}]*color-mix\(in srgb, var\(--surface-glass-fill\) 98%, var\(--foreground\) 2%\)/);
});
