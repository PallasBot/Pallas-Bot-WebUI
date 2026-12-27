import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchUpdateCheckAll } from "./consoleApi";

const network = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("./consoleOpenapiClient", () => ({
  consoleOpenapiDelete: vi.fn(),
  consoleOpenapiGet: network.get,
  consoleOpenapiPatch: vi.fn(),
  consoleOpenapiPost: vi.fn(),
  consoleOpenapiPut: vi.fn(),
}));

const webui = { checked_at: 20, current_tag: "v0.9.37" };
const bot = { checked_at: 30, current_tag: "v4.5.0" };
const result = { webui, bot, checked_at: 30 };
const apiError = (status: number) =>
  Object.assign(new Error("HTTP failure"), { isAxiosError: true, response: { status } });

describe("combined update read", () => {
  beforeEach(() => { network.get.mockReset(); });

  it("shares one in-flight request between concurrent consumers", async () => {
    network.get.mockResolvedValueOnce(result);
    await expect(Promise.all([fetchUpdateCheckAll(), fetchUpdateCheckAll()])).resolves.toEqual([result, result]);
    expect(network.get.mock.calls).toEqual([["/update/check-all", { timeout: 150_000 }]]);
  });

  it("does not reuse a cached read for an explicit remote check", async () => {
    network.get.mockResolvedValue(result);
    await Promise.all([fetchUpdateCheckAll("cached"), fetchUpdateCheckAll("fresh"), fetchUpdateCheckAll("fresh")]);
    expect(network.get.mock.calls).toEqual([
      ["/update/check-all", { params: { mode: "cached" }, timeout: 150_000 }],
      ["/update/check-all", { params: { mode: "fresh" }, timeout: 150_000 }],
    ]);
  });

  it.each([404, 405])("falls back to old Bot routes for HTTP %s", async (status) => {
    network.get.mockRejectedValueOnce(apiError(status)).mockResolvedValueOnce(webui).mockResolvedValueOnce(bot);
    await expect(fetchUpdateCheckAll()).resolves.toEqual(result);
    expect(network.get.mock.calls).toEqual([["/update/check-all", { timeout: 150_000 }], ["/update/check", { timeout: 150_000 }], ["/update/bot/check", { timeout: 150_000 }]]);
  });

  it.each([401, 403, 500])("propagates HTTP %s without starting other reads", async (status) => {
    const error = apiError(status);
    network.get.mockRejectedValueOnce(error);
    await expect(fetchUpdateCheckAll()).rejects.toBe(error);
    expect(network.get.mock.calls).toEqual([["/update/check-all", { timeout: 150_000 }]]);
  });
});
