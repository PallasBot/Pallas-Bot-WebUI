import { beforeEach, expect, it, vi } from "vitest";
import { fetchWebuiVersions, postUpdateApply } from "./consoleApi";

const network = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("./consoleOpenapiClient", () => ({
  consoleOpenapiDelete: vi.fn(),
  consoleOpenapiGet: network.get,
  consoleOpenapiPatch: vi.fn(),
  consoleOpenapiPost: network.post,
  consoleOpenapiPut: vi.fn(),
}));

beforeEach(() => { vi.resetAllMocks(); });

it("preserves stable version and default update requests for older Bots", async () => {
  const catalog = { repo: "test/webui", versions: [] };
  network.get.mockResolvedValue(catalog);
  expect(await fetchWebuiVersions()).toBe(catalog);
  await postUpdateApply();
  await postUpdateApply("v1.0.2", "stable");
  expect(network.get).toHaveBeenCalledWith("/update/webui/versions", { params: { limit: 20 }, timeout: 120_000 });
  expect(network.post.mock.calls).toEqual([
    ["/update/apply", {}, undefined],
    ["/update/apply", {}, { params: { tag: "v1.0.2" } }],
  ]);
});

it("passes an explicit dev channel for both reads and pinned installs", async () => {
  const tag = "dev-0123456789abcdef0123456789abcdef01234567";
  const catalog = { repo: "test/webui", channel: "dev", versions: [{ tag, compatible: true }] };
  network.get.mockResolvedValue(catalog);
  expect(await fetchWebuiVersions(12, "dev")).toBe(catalog);
  await postUpdateApply(tag, "dev");
  expect(network.get).toHaveBeenCalledWith("/update/webui/versions", {
    params: { limit: 12, channel: "dev" }, timeout: 120_000,
  });
  expect(network.post).toHaveBeenCalledWith("/update/apply", {}, { params: { tag, channel: "dev" } });
});
