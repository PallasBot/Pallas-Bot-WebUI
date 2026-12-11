import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./console-hub.css", import.meta.url)), "utf8");

it("wraps AI config actions beneath the selectors on narrow screens", () => {
  const ruleIndex = css.indexOf(".ai-config-chrome-tools > .console-hub-page__chrome-row");
  const mobileRule = css.lastIndexOf("@media (max-width: 560px) {", ruleIndex);
  expect(mobileRule).toBeGreaterThan(-1);
  expect(ruleIndex).toBeGreaterThan(mobileRule);
  const mobileStyles = css.slice(mobileRule, ruleIndex + 500);
  expect(mobileStyles).toContain(".ai-config-chrome-tools > .console-hub-page__chrome-row");
  expect(mobileStyles).toContain("flex-wrap: wrap;");
  expect(mobileStyles).toContain(".ai-config-chrome-tools > .console-hub-page__chrome-row > .chrome-tools__trailing");
  expect(mobileStyles).toContain("position: static;");
  expect(mobileStyles).toContain("flex: 1 0 100%;");
});
