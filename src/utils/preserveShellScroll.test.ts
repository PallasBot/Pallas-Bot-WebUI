// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { scrollShellMainToElement } from "./preserveShellScroll";

afterEach(() => {
  document.body.innerHTML = "";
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
