// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { scrollShellMainToElement } from "./preserveShellScroll";

afterEach(() => {
  document.body.innerHTML = "";
  delete document.documentElement.dataset.motion;
  vi.unstubAllGlobals();
});

it("scrolls only the main content container and resets the hidden shell", () => {
  document.body.innerHTML = `
    <div class="shell__main">
      <div class="shell__main-inner">
        <div id="target"></div>
      </div>
    </div>`;
  const shell = document.querySelector<HTMLElement>(".shell__main")!;
  const inner = document.querySelector<HTMLElement>(".shell__main-inner")!;
  const target = document.getElementById("target")!;
  shell.scrollTop = 120;
  inner.scrollTop = 20;
  inner.getBoundingClientRect = () => ({ top: 0 } as DOMRect);
  target.getBoundingClientRect = () => ({ top: 300 } as DOMRect);

  scrollShellMainToElement(target);

  expect(shell.scrollTop).toBe(0);
  expect(inner.scrollTop).toBe(320);
});

it("scrolls the pinned body without moving its fixed header", () => {
  document.body.innerHTML = `
    <div class="shell__main">
      <div class="shell__main-inner">
        <h1>配置</h1>
        <div class="page-viewport__body" style="overflow-y: auto">
          <div id="target"></div>
        </div>
      </div>
    </div>`;
  const shell = document.querySelector<HTMLElement>(".shell__main")!;
  const inner = document.querySelector<HTMLElement>(".shell__main-inner")!;
  const body = document.querySelector<HTMLElement>(".page-viewport__body")!;
  const target = document.getElementById("target")!;
  // Model an old native hash jump: the hidden wrappers were displaced.
  shell.scrollTop = 197;
  inner.scrollTop = 31;
  body.scrollTop = 20;
  body.getBoundingClientRect = () => ({ top: 100 } as DOMRect);
  target.getBoundingClientRect = () => ({ top: 300 } as DOMRect);

  scrollShellMainToElement(target);

  expect(shell.scrollTop).toBe(0);
  expect(inner.scrollTop).toBe(0);
  expect(body.scrollTop).toBe(220);
});

it.each([
  ["standard", false, true],
  ["gentle", false, true],
  ["off", false, false],
  ["standard", true, false],
])("respects motion %s and system reduction %s when scrolling to an anchor", (motion, systemReduced, smooth) => {
  document.documentElement.dataset.motion = motion;
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: systemReduced })));
  document.body.innerHTML = '<div class="shell__main-inner"><div id="target"></div></div>';
  const inner = document.querySelector<HTMLElement>(".shell__main-inner")!;
  const target = document.getElementById("target")!;
  inner.getBoundingClientRect = () => ({ top: 0 } as DOMRect);
  target.getBoundingClientRect = () => ({ top: 300 } as DOMRect);
  inner.scrollTo = vi.fn();
  scrollShellMainToElement(target, { smooth: true });
  if (smooth) expect(inner.scrollTo).toHaveBeenCalledWith({ top: 300, behavior: "smooth" });
  else {
    expect(inner.scrollTo).not.toHaveBeenCalled();
    expect(inner.scrollTop).toBe(300);
  }
});


it("aligns mobile anchors below the fixed top bar without moving the shell", () => {
  document.body.innerHTML = `
    <div class="shell__mobile-topbar"></div>
    <div class="shell__main"><div class="shell__main-inner"><div id="target"></div></div></div>`;
  const shell = document.querySelector<HTMLElement>(".shell__main")!;
  const inner = document.querySelector<HTMLElement>(".shell__main-inner")!;
  const topbar = document.querySelector<HTMLElement>(".shell__mobile-topbar")!;
  const target = document.getElementById("target")!;
  inner.scrollTop = 20;
  shell.scrollTop = 120;
  topbar.getBoundingClientRect = () => ({ bottom: 44 } as DOMRect);
  inner.getBoundingClientRect = () => ({ top: 0 } as DOMRect);
  target.getBoundingClientRect = () => ({ top: 300 } as DOMRect);
  scrollShellMainToElement(target);
  expect(shell.scrollTop).toBe(0);
  expect(inner.scrollTop).toBe(268);
});
