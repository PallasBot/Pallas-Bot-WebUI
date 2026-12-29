// Verify actual computed SVG geometry against the shared source styles.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const css = await Promise.all([
  "../src/styles/console/motion.css",
  "../src/styles/gs-trend-chart.css",
  "../src/styles/bot-restart-dialog.css",
  "../src/styles/task-progress-track.css",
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
        <svg width="300" height="130" viewBox="0 0 300 130">
          <line data-axis x1="0" x2="300" y1="120" y2="120" stroke="gray"/>
          <g class="chart-enter--trend">
            <path class="gs-trend-chart__area" d="M0 120 L0 80 L300 20 L300 120 Z" fill="blue"/>
            <path class="gs-trend-chart__line" d="M0 80 L300 20" stroke="blue" fill="none"/>
          </g>
          <g class="chart-enter--bars"><rect x="20" y="60" width="40" height="60" fill="red"/>
            <rect x="70" y="20" width="40" height="100" fill="blue"/></g>
          <g class="chart-enter--donut"><circle cx="220" cy="60" r="25" stroke="blue" stroke-width="12" fill="none"/></g>
          <rect data-hit x="0" y="0" width="300" height="120" fill="transparent"/>
        </svg>
        <div class="chart-enter--rank" style="width:200px;height:8px;background:blue"></div>
        </body></html>`);
      const state = () => page.evaluate(() => {
        const groups = Object.fromEntries(["trend", "bars", "rank", "donut"].map(type => {
          const el = document.querySelector(`.chart-enter--${type}`);
          const style = getComputedStyle(el);
          return [type, { opacity: Number(style.opacity), animation: style.animationName,
            duration: style.animationDuration, clip: style.clipPath, transform: style.transform }];
        }));
        const line = getComputedStyle(document.querySelector(".gs-trend-chart__line"));
        return { groups, dash: line.strokeDasharray, axis: getComputedStyle(document.querySelector("[data-axis]")).animationName,
          hit: getComputedStyle(document.querySelector("[data-hit]")).animationName };
      });

      await page.evaluate(() => {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = 0;
        }
      });
      const initial = await state();
      assert.equal(initial.dash, "none");
      assert.equal(initial.axis, "none");
      assert.equal(initial.hit, "none");
      const staticMode = mode === "off" || reducedMotion === "reduce";
      if (staticMode) {
        for (const group of Object.values(initial.groups)) {
          assert.equal(group.opacity, 1);
          assert.equal(group.animation, "none");
          assert.equal(group.clip, "none");
          assert.equal(group.transform, "none");
        }
      } else if (mode === "gentle") {
        for (const group of Object.values(initial.groups)) {
          assert.equal(group.animation, "chart-data-fade-in");
          assert.ok(group.opacity >= 0.72 - 0.001 && group.opacity < 1);
          assert.equal(group.clip, "none");
          assert.equal(group.transform, "none");
        }
      } else {
        assert.equal(initial.groups.trend.duration, "0.6s");
        assert.equal(initial.groups.bars.duration, "0.7s");
        assert.match(initial.groups.trend.clip, /100%/);
        assert.equal(initial.groups.bars.transform, "matrix(1, 0, 0, 0, 0, 0)");
        assert.equal(initial.groups.rank.transform, "matrix(0, 0, 0, 1, 0, 0)");
        assert.match(initial.groups.donut.transform, /0\.88/);
        // The next sample must not be at either end (no instant snap/bounce).
        await page.evaluate(() => {
          for (const animation of document.getAnimations()) animation.currentTime = 250;
        });
        const mid = await state();
        assert.notEqual(mid.groups.trend.clip, initial.groups.trend.clip);
        assert.notEqual(mid.groups.bars.transform, initial.groups.bars.transform);
        assert.notEqual(mid.groups.rank.transform, initial.groups.rank.transform);
        assert.notEqual(mid.groups.donut.transform, initial.groups.donut.transform);
      }
      await page.evaluate(() => {
        for (const animation of document.getAnimations()) animation.finish();
      });
      await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState === "finished"));
      const final = await state();
      for (const group of Object.values(final.groups)) {
        assert.equal(group.opacity, 1);
        assert.equal(group.clip, "none");
        assert.equal(group.transform, "none");
      }
      // Updating values in the existing DOM shouldn't start over.
      await page.evaluate(() => {
        document.querySelector(".gs-trend-chart__line").setAttribute("d", "M0 60 L300 30");
        document.querySelector(".chart-enter--bars rect").setAttribute("height", "50");
        document.querySelector(".chart-enter--rank").style.width = "140px";
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await page.evaluate(() => document.getAnimations().every(animation => animation.playState === "finished")));
      // Desktop-style restart orbit and common operation rail, measured in the actual browser.
      await page.setContent(`<!doctype html><html data-motion="${mode}"><head>
        <style>:root{--accent:#4874dc;--text:#172132}${css.join("\n")}</style></head><body>
        <div class="operation-progress-dialog__orbit"><img width="54" height="54" alt=""></div>
        <div class="task-progress-track" style="width:200px"><span class="task-progress-track__fill task-progress-track__fill--busy"></span></div>
        <div class="task-progress-track" style="width:200px"><span data-known class="task-progress-track__fill" style="width:2%"></span></div>
        </body></html>`);
      const operation = await page.evaluate(() => {
        const orbit = document.querySelector(".operation-progress-dialog__orbit");
        const ring = getComputedStyle(orbit, "::before");
        const busy = document.querySelector(".task-progress-track__fill--busy");
        const busyStyle = getComputedStyle(busy);
        const known = document.querySelector("[data-known]");
        return {
          ring: { name: ring.animationName, time: ring.animationDuration, border: ring.borderTopColor, size: orbit.getBoundingClientRect().width, img: orbit.querySelector("img").getBoundingClientRect().width },
          busy: { name: busyStyle.animationName, time: busyStyle.animationDuration, width: busy.getBoundingClientRect().width },
          known: { width: known.getBoundingClientRect().width, transition: getComputedStyle(known).transitionDuration, height: known.parentElement.getBoundingClientRect().height },
        };
      });
      assert.equal(operation.ring.size, 88);
      assert.equal(operation.ring.img, 54);
      assert.equal(operation.ring.border, "rgb(72, 116, 220)");
      assert.equal(operation.busy.width, 76);
      assert.equal(operation.known.width, 4);
      assert.equal(operation.known.height, 6);
      if (mode === "standard" && reducedMotion === "no-preference") {
        assert.equal(operation.ring.name, "operation-progress-spin");
        assert.equal(operation.ring.time, "1.2s");
        assert.equal(operation.busy.name, "task-progress-sweep");
        assert.equal(operation.busy.time, "1.35s");
        assert.equal(operation.known.transition, "0.25s");
      } else {
        assert.equal(operation.ring.name, "none");
        assert.equal(operation.busy.name, "none");
        assert.equal(operation.known.transition, "0s");
      }
      console.log(`PASS ${mode} / ${reducedMotion}`);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
