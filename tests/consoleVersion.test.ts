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

describe("downloadable development builds", () => {
  const commit = "310ccb8f86ea64bc465f7ee5f1e10189ecf05f82";
  const runGit = (status = "") => async ([cmd]: string[]) => (
    cmd === "rev-parse" ? commit : cmd === "status" ? status : "v0.6.49"
  );

  it("rejects a stable tag absent from HEAD", async () => {
    await expect(resolveConsoleVersionMetadata({
      packageVersion: "0.0.0",
      env: { CONSOLE_VERSION: "v2.0.0" },
      runGit: runGit(),
    })).rejects.toThrow("matching clean source commit");
  });

  it("keeps the exact development tag even when HEAD also has a stable tag", async () => {
    await expect(resolveConsoleVersionMetadata({
      packageVersion: "0.6.49",
      env: { CONSOLE_VERSION: `dev-${commit}`, BUILD_TIME: "2026-12-21T00:00:00Z" },
      runGit: runGit(),
    })).resolves.toEqual({
      version: `dev-${commit}`, commit, channel: "development", build_time: "2026-12-21T00:00:00Z",
    });
  });

  it.each([
    [`dev-${"b".repeat(40)}`, ""],
    [`dev-${commit}`, " M src/main.ts"],
  ])("refuses to package %s with mismatched or dirty source", async (tag, status) => {
    await expect(resolveConsoleVersionMetadata({
      packageVersion: "0.6.49",
      env: { CONSOLE_VERSION: tag },
      runGit: runGit(status),
    })).rejects.toThrow("matching clean source commit");
  });
});
