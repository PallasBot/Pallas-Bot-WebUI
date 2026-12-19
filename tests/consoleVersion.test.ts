import { describe, expect, it } from "vitest";
import { resolveConsoleVersionMetadata } from "../scripts/write-console-version.mjs";

describe("console version metadata", () => {
  it.each([
    ["v1.0.2", " M src/main.ts", "modified"],
    ["preview", "", "development"],
    ["", "", "unknown"],
  ])("classifies tag %s and status %s", async (tag, status, channel) => {
    const result = await resolveConsoleVersionMetadata({
      packageVersion: "1.0.2", env: {},
      runGit: async ([cmd]: string[]) => {
        if (cmd === "status") return status;
        if (cmd === "rev-parse") return tag ? "a".repeat(40) : "";
        return tag;
      },
    });
    expect(result.channel).toBe(channel);
  });

  it("marks an untagged manual build with its short commit", async () => {
    await expect(
      resolveConsoleVersionMetadata({
        packageVersion: "0.6.49",
        env: {},
        runGit: async (args: string[]) =>
          args[0] === "rev-parse" ? "310ccb8f86ea64bc465f7ee5f1e10189ecf05f82" : "",
      }),
    ).resolves.toMatchObject({
      channel: "development",
      version: "0.6.49-dev+310ccb8",
      commit: "310ccb8f86ea64bc465f7ee5f1e10189ecf05f82",
    });
  });

  it("keeps an exact Git tag as the manual build version", async () => {
    await expect(
      resolveConsoleVersionMetadata({
        packageVersion: "0.6.49",
        env: {},
        runGit: async (args: string[]) =>
          args[0] === "status" ? "" : args[0] === "tag" ? "v0.6.49" : "310ccb8f86ea64bc465f7ee5f1e10189ecf05f82",
      }),
    ).resolves.toMatchObject({
      channel: "release",
      version: "v0.6.49",
      commit: "310ccb8f86ea64bc465f7ee5f1e10189ecf05f82",
    });
  });
});
