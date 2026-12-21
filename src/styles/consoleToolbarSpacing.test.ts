// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("uses the scroll body gap for in-body toolbars on desktop and mobile", () => {
  const css = readFileSync(new URL("./console/console-hub.css", import.meta.url), "utf8");
  const zeroMarginRules = [...css.matchAll(/([^{}]+)\{\s*margin-bottom:\s*0;\s*\}/g)];
  const selector = ".page-viewport__body > :is(.console-hub-page__chrome-tools, .chrome-tools)";
  expect(zeroMarginRules.filter(([, selectors]) => selectors.includes(selector))).toHaveLength(2);
});

it("does not carry the toolbar margin through the file operations group", () => {
  const css = readFileSync(new URL("../pages/fileManager.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.file-manager__operations > \.chrome-tools\s*\{\s*margin-bottom:\s*0;/);
});

it("does not let the scroll body bleed upward over fixed page controls", () => {
  const css = readFileSync(new URL("./console/console-hub.css", import.meta.url), "utf8");
  const body = [...css.matchAll(/\.page-viewport__body\s*\{([^{}]+)\}/g)]
    .map(match => match[1])
    .find(rule => rule.includes("overflow: auto;"));
  expect(body).toMatch(/padding:\s*0\s/);
  expect(body).toMatch(/margin:\s*0\s/);
});
