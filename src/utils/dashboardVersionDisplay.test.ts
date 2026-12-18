import { describe, expect, it } from "vitest";
import { dashboardVersionDisplay } from "./dashboardVersionDisplay";

describe("dashboardVersionDisplay", () => {
  it("keeps the release tag before six known git hash digits and marks dirty builds", () => {
    expect(dashboardVersionDisplay("v4.5.0-102-g9d9ad3e2-dirty")).toEqual({
      raw: "v4.5.0-102-g9d9ad3e2-dirty",
      version: "v4.5.0", hash: "9d9ad3", dirty: true, development: true,
    });
  });
  it("preserves prerelease and arbitrary versions, without inventing a hash", () => {
    expect(dashboardVersionDisplay("v1.0.0-rc.1+build.2").version).toBe("v1.0.0-rc.1+build.2");
    expect(dashboardVersionDisplay("v1.0.0-rc.1-12-gabcdef123").version).toBe("v1.0.0-rc.1");
    expect(dashboardVersionDisplay("v1.0.0", { development: true, commit: "bad" }).hash).toBeUndefined();
    expect(dashboardVersionDisplay("v1.0.0", { development: true, commit: "fedcba98" }).hash).toBe("fedcba");
  });
});
