// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";

const tokens = readFileSync(new URL("./console/tokens.css", import.meta.url), "utf8");
const foundation = readFileSync(new URL("./console/control-foundation.css", import.meta.url), "utf8");

it("uses fixed 40px and 36px tokens for both standalone buttons and tabs", () => {
  expect(tokens).toMatch(/--console-row-height:\s*40px;/);
  expect(tokens).toMatch(/--console-compact-row-height:\s*36px;/);
  for (const size of ["default", "lg", "icon"] as const) {
    expect(buttonVariants({ size })).toContain("h-[var(--console-row-height,40px)]");
    expect(buttonVariants({ size })).toContain("min-h-[var(--console-row-height,40px)]");
  }
  expect(buttonVariants({ size: "sm" })).toContain("h-[var(--console-compact-row-height,36px)]");
  expect(buttonVariants({ size: "sm" })).toContain("min-h-[var(--console-compact-row-height,36px)]");
  expect(buttonVariants({ size: "icon" })).toContain("w-[var(--console-row-height,40px)]");
  expect(buttonVariants({ size: "icon-sm" })).toContain("w-[var(--console-compact-row-height,36px)]");
  expect(foundation).toContain("--tab-rail-default: var(--console-row-height, 40px)");
  expect(foundation).toContain("--tab-rail-compact: var(--console-compact-row-height, 36px)");
});

it("uses the same height inside normal and compact control rows", () => {
  expect(foundation).toContain("--console-row-control-height: var(--console-row-height, 40px)");
  expect(foundation).toContain("--console-row-control-height: var(--console-compact-row-height, 36px)");
  expect(foundation).toContain("--tab-rail-size: var(--console-row-control-height)");
  expect(foundation).toContain("height: var(--console-row-control-height, var(--console-row-height, 40px)) !important");
});
