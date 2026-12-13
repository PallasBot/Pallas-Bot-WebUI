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
  expect(mobileStyles).toContain("html[data-layout=\"hub\"][data-surface=\"glass\"]");
  expect(mobileStyles).toContain("background: var(--bg-card);");
});
