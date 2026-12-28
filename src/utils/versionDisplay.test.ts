import { expect, it } from "vitest";
import { compactShellVersion } from "./versionDisplay";

it("keeps the stable or development version visible without long commit suffixes", () => {
  expect(compactShellVersion("v1.2.1-dev+139ca01")).toBe("v1.2.1-dev");
  expect(compactShellVersion("v4.8.1-7-g6f6960c-dirty")).toBe("v4.8.1-dev");
  expect(compactShellVersion("4.8.1")).toBe("v4.8.1");
  expect(compactShellVersion("dev-" + "a".repeat(40))).toBe("dev-aaaaaaa");
  expect(compactShellVersion(undefined)).toBe("—");
});
