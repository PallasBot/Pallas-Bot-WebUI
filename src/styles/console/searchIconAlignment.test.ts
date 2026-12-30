import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./console-hub.css", import.meta.url)), "utf8");

it("centers search glyphs with transform for Safari versions without individual translate", () => {
  const rule = css.match(
    /\.pointer-events-none\.absolute\[class~="top-1\/2"\]\[class~="-translate-y-1\/2"\]\s*\{([^}]+)\}/,
  )?.[1] ?? "";

  expect(rule).toContain("transform: translateY(-50%);");
  expect(rule).toContain("translate: none;");
});

const shell = readFileSync(new URL("./app.css", import.meta.url), "utf8");
const home = readFileSync(new URL("./home-route.css", import.meta.url), "utf8");

it("centers collapsed sidebar actions in 36px square controls", () => {
  const rule = shell.match(/\.shell--sidebar-collapsed \.shell__sidebar-exit,\s*\.shell--sidebar-collapsed \.shell__sidebar-restart,\s*\.shell--sidebar-collapsed \.shell__quick-nav-trigger\s*\{[^}]*justify-content: center;[^}]*height: 36px;/);
  expect(rule).not.toBeNull();
});

it("uses the shared glass fill for account actions and sidebar actions only in glass mode", () => {
  expect(shell).toMatch(/html\[data-surface="glass"\] :is\(\.shell__quick-nav-trigger, \.shell__sidebar-exit, \.shell__sidebar-restart\)\s*\{[^}]*background: var\(--surface-glass-fill\);/);
  expect(home).not.toMatch(/\.home-acct-tile\b[^{]*\{[^}]*background: var\(--surface-glass-fill\)/);
  expect(home).toMatch(/html\[data-layout="hub"\]\[data-surface="glass"\] :is\(\.home-acct-pending-pill, \.home-acct__avatar\)\s*\{[^}]*background: var\(--surface-glass-fill\);/);
});
