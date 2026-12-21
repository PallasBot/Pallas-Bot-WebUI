import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync(new URL("./console-hub.css", import.meta.url), "utf8");

it("gives the expanded floating sidebar more vertical breathing room without overriding user width", () => {
  const rule = css.match(/\.shell\[data-sidebar-layout="floating"\]:not\(\.shell--sidebar-collapsed\)\s*\{([^}]+)\}/)?.[1] ?? "";
  expect(rule).not.toContain("--shell-sidebar-w:");
  expect(rule).toContain("--floating-sidebar-inset-block: clamp(32px, 6vh, 48px);");
  expect(rule).toContain("--floating-sidebar-inset-end: 4px;");
  expect(rule).toContain("--floating-sidebar-inset-start: calc(clamp(14px, 1.25vw, 18px) + clamp(8px, 0.8vw, 12px) - var(--floating-sidebar-inset-end));");
  expect(rule).toContain("grid-template-columns: calc(var(--shell-sidebar-w) + var(--floating-sidebar-inset-start) + var(--floating-sidebar-inset-end))");
  expect(css).toContain('.shell[data-sidebar-width="compact"] { --shell-sidebar-w: 228px; }');
  expect(css).toContain('.shell[data-sidebar-width="wide"] { --shell-sidebar-w: 288px; }');
});

it("scopes expanded margins to desktop floating mode and preserves collapsed rail sizing", () => {
  const desktop = css.slice(css.indexOf("/* Desktop navigation preferences"), css.indexOf(".shell__workspace-action {"));
  expect(desktop).toContain("@media (min-width: 64rem)");
  expect(desktop).toMatch(/\.shell\[data-sidebar-layout="floating"\]\.shell--sidebar-collapsed\s*\{[^}]*grid-template-columns: calc\(3\.5rem \+ 12px\)/);
  expect(desktop).toMatch(/\.shell\[data-sidebar-layout="floating"\]:not\(\.shell--sidebar-collapsed\) > \.shell__sidebar\s*\{\s*margin: var\(--floating-sidebar-inset-block\) var\(--floating-sidebar-inset-end\) var\(--floating-sidebar-inset-block\) var\(--floating-sidebar-inset-start\);/);
});

it("gives both desktop floating rail states a theme-aware rim and intensity-scaled highlights and shadows", () => {
  const rule = css.match(/html\[data-layout="hub"\]\[data-theme\]\[data-surface\] \.shell\[data-sidebar-layout="floating"\] > \.shell__sidebar\s*\{([^}]+)\}/)?.[1] ?? "";
  expect(rule).toContain("--floating-rim-edge: rgb(0 0 0 / 0.13);");
  expect(rule).toContain("border-color: var(--floating-rim-edge);");
  expect(rule.match(/var\(--shadow-intensity, 0\.55\)/g)).toHaveLength(5);
  expect(rule).toContain("0 2px 6px rgb(0 0 0 /");
  expect(rule).toContain("0 12px 32px -6px rgb(0 0 0 /");
  expect(rule).not.toMatch(/--accent|background:|backdrop-filter:|width:|margin:|border-radius:/);
  expect(css).toMatch(/html\[data-layout="hub"\]\[data-theme="dark"\]\[data-surface\] \.shell\[data-sidebar-layout="floating"\] > \.shell__sidebar\s*\{[^}]*--floating-rim-edge: rgb\(255 255 255 \/ 0\.16\);/);
});

it("tints the edge and inner highlight from the chosen accent only in the colorful preset", () => {
  const selector = /html\[data-layout="hub"\]\[data-theme\]\[data-surface\]\[data-ui-preset="gs"\] \.shell\[data-sidebar-layout="floating"\] > \.shell__sidebar\s*\{([^}]+)\}/;
  const rule = css.match(selector)?.[1] ?? "";
  expect(rule).toContain("var(--accent) 35%");
  expect(rule).toContain("--floating-rim-ink: color-mix(in srgb, #fff 80%, var(--accent) 20%);");
  expect(rule).not.toMatch(/box-shadow:|background:|width:|margin:/);
});
