// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

function* sourceFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (entry.isFile() && path.endsWith(".tsx") && !path.endsWith(".test.tsx")) yield path;
  }
}

it("local lists delegate pagination visibility to the active pager instead of a fixed row count", () => {
  const violations: string[] = [];
  for (const path of sourceFiles(fileURLToPath(new URL("../src", import.meta.url)))) {
    const source = readFileSync(path, "utf8");
    if (!source.includes("useConsoleLocalPager")) continue;
    // A local pager may also be rendered unconditionally inside a nonempty result
    // container, but a list-length threshold can conceal its active navigation.
    if (/\{[\w.]+\s*>\s*(?:\d+|[A-Z_]+)\s*&&\s*(?:<div[^>]*>\s*)?<ConsolePagerBar\b/.test(source.replace(/\{[\w.]+\s*>\s*0\s*&&/g, "{nonempty &&"))) {
      violations.push(path);
    }
  }
  expect(violations).toEqual([]);
});
