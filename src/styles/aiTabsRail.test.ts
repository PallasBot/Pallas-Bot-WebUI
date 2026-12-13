// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const observationCss = readFileSync(fileURLToPath(new URL("./console/console-hub.css", import.meta.url)), "utf8");
const governanceCss = readFileSync(fileURLToPath(new URL("../pages/ai/governance/AiGovernancePage.css", import.meta.url)), "utf8");
const governancePage = readFileSync(fileURLToPath(new URL("../pages/ai/governance/AiGovernancePage.tsx", import.meta.url)), "utf8");
const parityCss = readFileSync(fileURLToPath(new URL("./react-parity-pass.css", import.meta.url)), "utf8");
const indexCss = readFileSync(fileURLToPath(new URL("../index.css", import.meta.url)), "utf8");

it("keeps accent tabs emphasized on glass and compact toolbars horizontally scrollable", () => {
  expect(observationCss).toMatch(/data-surface="glass"\] \.seg-tabs--accent\[role="tablist"\] > \[role="tab"\]\[data-state="active"\]\s*\{[^}]*background:\s*var\(--accent\) !important;[^}]*color:\s*var\(--accent-contrast, #fff\) !important;/);
  expect(observationCss).toMatch(/\.ai-observation-statistics-tabs \.seg-tabs__indicator\s*\{[^}]*background:\s*var\(--accent\) !important;/);
  expect(indexCss).toMatch(/\.seg-tabs__indicator\s*\{[^}]*position:\s*absolute;[^}]*pointer-events:\s*none;/);
  expect(governanceCss).toMatch(/\[role="tab"\]\[data-state="active"\]\s*\{[^}]*background:\s*var\(--accent\) !important;[^}]*color:\s*var\(--accent-contrast, #fff\) !important;/);
  expect(observationCss).not.toMatch(/ai-observation-layout__tools--statistics \.console-hub-page__chrome-row\s*\{\s*flex-wrap:\s*wrap;/);
  expect(observationCss).toContain("transform: translateY(-1px);");
  expect(governanceCss).toContain(".ai-memory-page__tabs-scroll .seg-tabs--accent {\n  border-radius: 999px;");
  expect(governanceCss).toContain(".ai-memory-page__tabs-scroll .seg-tabs--accent > [role=\"tab\"] {\n  border-radius: 999px;");
});

it("shows a muted rail on the three scoped tab groups", () => {
  const rail = "color-mix(in srgb, var(--foreground) 4%, var(--background))";
  expect(observationCss).toMatch(/\.ai-observation-statistics-tabs \.seg-tabs__list\s*\{[^}]*background:/);
  expect(observationCss).toMatch(/\.ai-observation-statistics-tabs \.seg-tabs__list > \[role="tab"\]\s*\{[^}]*border-radius:\s*999px;/);
  expect(observationCss).toContain('html[data-layout="hub"][data-surface] .ai-observation-statistics-tabs .seg-tabs__list.seg-tabs--accent > [role="tab"][data-state="active"]');
  expect(observationCss).toContain(rail);
  expect(governanceCss).toContain(rail);
  expect(governanceCss).toContain(".ai-governance-page__tabs .ai-memory-page__tabs-scroll");
  expect(governancePage).toContain("ai-governance-page__tab-list");
  expect(governanceCss).toContain("width: max-content;");
  expect(governanceCss).toContain("max-width: 100%;");
  expect(governanceCss).toContain("flex: 0 0 auto;");
  expect(parityCss).toMatch(/\.plugin-config-workspace__mode-tabs \.tabs__list\s*\{[^}]*background:/);
  expect(parityCss).toMatch(/\.plugin-config-workspace__mode-tabs \.tabs__list\s*\{[^}]*border-radius:\s*999px;/);
  expect(parityCss).toContain(rail);
});
