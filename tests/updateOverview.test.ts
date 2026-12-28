import { describe, expect, it } from "vitest";
import { aiRuntimeUpdateOverview, releaseCheckState } from "@/utils/updateOverview";

describe("aiRuntimeUpdateOverview", () => {
  it("compares independent source checkouts without granting update permission", () => {
    const source = { layout: "sibling", can_update: false, installed_ref: "abc", latest_ref: "abc" };
    expect(aiRuntimeUpdateOverview({ ...source, has_update: false }).state).toBe("current");
    expect(aiRuntimeUpdateOverview({ ...source, latest_ref: "def", has_update: true }).state).toBe("update_available");
    expect(aiRuntimeUpdateOverview(source).state).toBe("unknown");
  });
  it("marks a managed runtime behind its upstream as updateable", () => {
    expect(
      aiRuntimeUpdateOverview({
        can_update: true,
        has_update: true,
        installed_ref: "abc123",
        latest_ref: "def456",
      }),
    ).toEqual({
      state: "update_available",
      label: "有更新",
      current: "abc123",
      remote: "def456",
    });
  });

  it("keeps an up-to-date managed runtime visually quiet", () => {
    expect(
      aiRuntimeUpdateOverview({
        can_update: true,
        has_update: false,
        installed_ref: "abc123",
        latest_ref: "abc123",
      }),
    ).toMatchObject({ state: "current", label: "已是最新" });
  });

  it("does not offer updates for externally managed runtimes", () => {
    expect(
      aiRuntimeUpdateOverview({ deployment: "docker", layout: "docker" }),
    ).toMatchObject({ state: "external", label: "外部管理" });
  });

  it("reports a failed update check without claiming the runtime is current", () => {
    expect(
      aiRuntimeUpdateOverview({ can_update: true, update_check_error: "network down" }),
    ).toMatchObject({ state: "unknown", label: "待检查" });
  });
});

describe("releaseCheckState", () => {
  const flags = { checking: false, failed: false };
  it("distinguishes loading, failure and unknown from a verified current release", () => {
    expect(releaseCheckState(undefined, { ...flags, checking: true })).toBe("checking");
    expect(releaseCheckState(undefined, flags)).toBe("unknown");
    expect(releaseCheckState({ has_update: false, error: "network down" }, flags)).toBe("failed");
    expect(releaseCheckState({ has_update: false }, flags)).toBe("unknown");
    expect(releaseCheckState({ has_update: false, latest_tag: "v4.4.8" }, flags)).toBe("unknown");
    expect(releaseCheckState({ has_update: false, latest_tag: "v4.4.8", current_tag: "v4.4.8" }, flags)).toBe("current");
  });
  it("supports branch comparisons and distinguishes development builds from available updates", () => {
    expect(releaseCheckState({ has_update: false }, { ...flags, comparisonRef: "abcdef", currentRef: "abcdef" })).toBe("current");
    expect(releaseCheckState({ has_update: true }, flags)).toBe("available");
    expect(releaseCheckState({ development_build: true }, { ...flags, development: true })).toBe("development");
  });
});
