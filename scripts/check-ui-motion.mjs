// Verify real computed SVG visibility against the shared source styles.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const css = await Promise.all([
  "../src/styles/console/motion.css",
  "../src/styles/gs-trend-chart.css",
].map(file => readFile(new URL(file, import.meta.url), "utf8")));
const browser = await chromium.launch({
  ...(process.env.UI_TEST_CHROMIUM_PATH ? { executablePath: process.env.UI_TEST_CHROMIUM_PATH } : {}),
  headless: true,
});
try {
  for (const [mode, reducedMotion] of [
    ["off", "no-preference"],
    ["gentle", "no-preference"],
    ["standard", "reduce"],
    ["standard", "no-preference"],
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion });
    try {
      const page = await context.newPage();
      await page.setContent(`<!doctype html><html data-motion="${mode}"><head><style>${css.join("\n")}</style></head><body>
        <svg width="300" height="120" viewBox="0 0 300 120">
          <path class="gs-trend-chart__area" d="M0 120 L0 80 L300 20 L300 120 Z" fill="blue"/>
          <path class="gs-trend-chart__line gs-trend-chart__line--animate" d="M0 80 L300 20" stroke="blue" fill="none"/>
        </svg></body></html>`);
      const state = () => page.evaluate(() => {
        const area = getComputedStyle(document.querySelector(".gs-trend-chart__area"));
        const line = getComputedStyle(document.querySelector(".gs-trend-chart__line--animate"));
        return { area: Number(area.opacity), line: Number(line.opacity), areaAnimation: area.animationName,
          lineAnimation: line.animationName, dash: line.strokeDasharray };
      });
      const initial = await state();
      assert.equal(initial.dash, "none");
      if (mode !== "standard" || reducedMotion === "reduce") {
        assert.equal(initial.area, 1);
        assert.equal(initial.line, 1);
        assert.equal(initial.areaAnimation, "none");
        assert.equal(initial.lineAnimation, "none");
      } else {
        assert.ok(initial.line >= 0.68 - 0.001);
        await page.waitForFunction(() => Array.from(document.getAnimations()).every(animation => animation.playState === "finished"));
        const final = await state();
        assert.equal(final.area, 1);
        assert.equal(final.line, 1);
      }
      console.log(`PASS ${mode} / ${reducedMotion}`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
