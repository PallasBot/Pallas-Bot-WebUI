import { describe, expect, it } from "vitest";
import { mergeCommunityVersionRows } from "@/utils/versionDisplay";

describe("mergeCommunityVersionRows", () => {
  it("merges v-prefixed and plain versions into one v-prefixed row", () => {
    expect(
      mergeCommunityVersionRows([
        { version: "4.4.7", count: 2 },
        { version: "v4.4.7", count: 1 },
        { version: "4.4.6", count: 3 },
      ]),
    ).toEqual([
      { version: "v4.4.7", count: 3 },
      { version: "v4.4.6", count: 3 },
    ]);
  });

  it("keeps non-semver and missing labels visible and skips invalid counts", () => {
    expect(
      mergeCommunityVersionRows([
        { version: "unknown", count: 2 },
        { version: "", count: 1 },
        { version: "V4.4.7", count: 1 },
        { version: "invalid", count: -2 },
      ]),
    ).toEqual([
      { version: "unknown", count: 2 },
      { version: "", count: 1 },
      { version: "v4.4.7", count: 1 },
    ]);
  });

  it("returns an empty list for missing data", () => {
    expect(mergeCommunityVersionRows(undefined)).toEqual([]);
  });
});
