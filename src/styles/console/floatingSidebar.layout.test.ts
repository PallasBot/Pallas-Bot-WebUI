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
  expect(desktop).toContain("@media (min-width: 861px)");
  expect(desktop).toMatch(/\.shell\[data-sidebar-layout="floating"\]\.shell--sidebar-collapsed\s*\{[^}]*grid-template-columns: calc\(3\.5rem \+ 12px\)/);
  expect(desktop).toMatch(/\.shell\[data-sidebar-layout="floating"\]:not\(\.shell--sidebar-collapsed\) > \.shell__sidebar\s*\{\s*margin: var\(--floating-sidebar-inset-block\) var\(--floating-sidebar-inset-end\) var\(--floating-sidebar-inset-block\) var\(--floating-sidebar-inset-start\);/);
});
