import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./console-hub.css", import.meta.url)), "utf8");

it("keeps the AI config toolbar on a horizontally scrollable row on narrow screens", () => {
  const ruleIndex = css.indexOf(".ai-config-chrome-tools > .console-hub-page__chrome-row");
  const mobileRule = css.lastIndexOf("@media (max-width: 560px) {", ruleIndex);
  expect(mobileRule).toBeGreaterThan(-1);
  expect(ruleIndex).toBeGreaterThan(mobileRule);
  const mobileStyles = css.slice(mobileRule);
  expect(mobileStyles).toContain(".ai-config-chrome-tools > .console-hub-page__chrome-row");
  expect(mobileStyles).toContain("flex-wrap: nowrap;");
  expect(mobileStyles).toContain("overflow: visible;");
  expect(mobileStyles).toContain(".ai-config-chrome-tools__scroll");
  expect(mobileStyles).toContain("overflow-x: auto;");
  expect(mobileStyles).toContain(":is(.ai-config-chrome-tools, .ai-observation-layout__tools) .console-hub-page__chrome-row > .chrome-tools__trailing");
  expect(mobileStyles).toContain("position: static;");
  expect(mobileStyles).toContain("flex: 0 0 auto;");
  expect(mobileStyles).toContain(".ai-observation-layout__scroll");
});

it("frosts the pinned actions instead of painting an opaque chip on glass", () => {
  const glassPinned = css.match(
    /html\[data-layout="hub"\]\[data-surface="glass"\] \.console-hub-page__chrome-row > \.chrome-tools__trailing\s*\{([^}]+)\}/,
  )?.[1] ?? "";
  expect(glassPinned).toContain("var(--surface-glass-fill)");
  expect(glassPinned).toContain("color-mix(in srgb, var(--text) 5%, transparent)");
  expect(glassPinned).toContain("blur(calc(var(--surface-blur, 10px) * 2.2))");
  expect(glassPinned).not.toContain("backdrop-filter: none;");
});

it("keeps trailing toolbar actions pinned over scrolling controls with an inset background", () => {
  const actionRule = css.match(/\.console-hub-page__chrome-row > \.chrome-tools__trailing\s*\{([^}]+)\}/)?.[1] ?? "";
  expect(actionRule).toContain("position: sticky;");
  expect(actionRule).toContain("right: 0;");
  expect(actionRule).toContain("padding: 0.375rem 0.5rem;");
  expect(actionRule).toContain("margin-block: -0.375rem;");
  expect(actionRule).toContain("border-radius: var(--radius-control, 10px);");
  expect(actionRule).toContain("background: var(--bg-card);");

  const mobileRules = css.slice(css.lastIndexOf("@media (max-width: 560px) {"));
  expect(mobileRules).not.toContain(".plugins-page, .instances-page, .protocol-page, .database-page");
});
