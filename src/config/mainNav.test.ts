import { describe, expect, it } from "vitest";
import { AI_OBSERVATION_DEFAULT_PATH, AI_OBSERVATION_SECTIONS } from "@/config/aiObservationSections";
import { isNavActive, mainNavItemForPath } from "@/config/mainNav";

describe("AI observation sidebar matching", () => {
  it.each(AI_OBSERVATION_SECTIONS)("matches configured section $id and its nested paths", ({ path }) => {
    expect(isNavActive(path, AI_OBSERVATION_DEFAULT_PATH)).toBe(true);
    expect(mainNavItemForPath(`${path}/`)?.label).toBe("AI 观测");
    expect(mainNavItemForPath(`${path}/details`)?.label).toBe("AI 观测");
    expect(isNavActive(`${path}-different`, AI_OBSERVATION_DEFAULT_PATH)).toBe(false);
  });

  it.each(["/ai", "/ai/home", "/ai/history", "/ai/wizard"])("preserves the legacy match for %s", (path) => {
    expect(mainNavItemForPath(path)?.label).toBe("AI 观测");
  });

  it.each(["/ai/governance", "/ai/config/dialogue", "/ai/tools", "/media"])("doesn't select observation for %s", (path) => {
    expect(isNavActive(path, AI_OBSERVATION_DEFAULT_PATH)).toBe(false);
  });
});
