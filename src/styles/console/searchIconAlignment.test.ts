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
