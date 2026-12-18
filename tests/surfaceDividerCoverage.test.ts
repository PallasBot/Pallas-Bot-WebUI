import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = resolve(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(name);
    return entry.name.endsWith(".tsx") && !entry.name.endsWith(".test.tsx") ? [name] : [];
  });
}

it("gives static console list dividers an explicit surface color", () => {
  const uncolored: string[] = [];
  for (const file of sourceFiles(resolve("src"))) {
    const src = readFileSync(file, "utf8");
    // Only check static className values; intentional semantic colors remain allowed.
    for (const match of src.matchAll(/className="([^"\n]*)"/g)) {
      const tokens = match[1].split(/\s+/);
      if (tokens.some(t => t === "divide-y" || t === "divide-x") &&
          !tokens.some(t => t.startsWith("divide-") && t !== "divide-y" && t !== "divide-x")) {
        uncolored.push(file + ":" + match[1]);
      }
    }
  }
  expect(uncolored).toEqual([]);
});
