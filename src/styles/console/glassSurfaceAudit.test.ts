import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const hub = readFileSync(new URL("./console-hub.css", import.meta.url), "utf8");
const files = readFileSync(new URL("../../pages/fileManager.css", import.meta.url), "utf8");

it("applies the same alpha to file tiles and breadcrumb without altering the solid theme", () => {
  expect(files).toMatch(/html\[data-surface="glass"\] \.file-manager :is\(\.file-manager__breadcrumb, \.file-manager__item\)\s*\{[^}]*background: var\(--surface-glass-fill\);/);
  expect(files).toMatch(/html\[data-surface="glass"\] \.file-manager \.file-manager__item:hover\s*\{[^}]*var\(--card-glass-opacity, 0\.25\)/);
});

it("preserves accent feedback while preference choices respect glass alpha", () => {
  expect(hub).toMatch(/html\[data-surface="glass"\]\[data-theme\] \.prefs-segment__btn,\s*html\[data-surface="glass"\]\[data-theme\] \.prefs-accent-swatch\s*\{[^}]*background: var\(--surface-glass-fill\)/);
  expect(hub).toMatch(/html\[data-surface="glass"\]\[data-theme\] \.prefs-segment__btn--active,\s*html\[data-surface="glass"\]\[data-theme\] \.prefs-accent-swatch--on\s*\{[^}]*var\(--accent\)[^}]*var\(--card-glass-opacity, 0\.25\)/);
});

it("retains error tint while making the error card opacity follow glass settings", () => {
  const errors = readFileSync(new URL("./log-errors-route.css", import.meta.url), "utf8");
  expect(errors).toMatch(/html\[data-surface="glass"\] \.log-error-card\s*\{[^}]*var\(--danger\)[^}]*var\(--card-glass-opacity, 0\.25\)/);
});
