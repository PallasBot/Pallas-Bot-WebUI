import { expect, it, vi } from "vitest";
import { http } from "./http";
import { probeRestoreSupport } from "./restoreCapability";

vi.mock("./http", () => ({ http: { options: vi.fn() } }));

it("recognizes only an explicitly advertised POST route", async () => {
  vi.mocked(http.options).mockResolvedValueOnce({ status: 405, headers: { allow: "POST" } });
  expect(await probeRestoreSupport("/draw-archive/restore")).toBe(true);
  vi.mocked(http.options).mockResolvedValueOnce({ status: 405, headers: { allow: "GET, HEAD" } });
  expect(await probeRestoreSupport("/files/restore")).toBe(false);
  vi.mocked(http.options).mockResolvedValueOnce({ status: 200, headers: { allow: "POST" } });
  expect(await probeRestoreSupport("/files/restore")).toBe(false);
  vi.mocked(http.options).mockRejectedValueOnce(new Error("404"));
  expect(await probeRestoreSupport("/files/restore")).toBe(false);
});
