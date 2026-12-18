// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { acquirePluginAsset, clearPluginAssetCache, decodePluginAsset, peekPluginAsset, publicPluginImageKey, rejectPluginAsset } from "./pluginAssetCache";

const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
const key = (n: string | number) => publicPluginImageKey(`/pallas/plugin-assets/p${n}/cover.png?pb_thumb=128`)!;
const response = (bytes = png, control = "public, no-cache") => ({
  ok: true, headers: { get: () => control }, arrayBuffer: async () => bytes.buffer,
});
function mockUrls() {
  let i = 0;
  const create = vi.fn(() => `blob:test-${++i}`);
  const revoke = vi.fn();
  vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }));
  return { create, revoke };
}
async function fetchAndRelease(url: string) {
  const lease = acquirePluginAsset(url);
  const value = await lease.promise;
  lease.release();
  return value;
}
afterEach(() => { clearPluginAssetCache(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("public plugin asset cache", () => {
  it("only accepts public same-origin image paths and recognized query arguments", () => {
    expect(publicPluginImageKey("/pallas/store-assets/x/a.webp?pb_thumb=128")).toBeTruthy();
    expect(publicPluginImageKey("/pallas/plugin-assets/x/a.jpg?pb_icon_v=2")).toBeTruthy();
    expect(publicPluginImageKey("/pallas/plugin-assets/x/a.png?token=secret")).toBeNull();
    expect(publicPluginImageKey("https://example.test/pallas/plugin-assets/x/a.png")).toBeNull();
    expect(publicPluginImageKey("/pallas/api/avatar/qq/1.png")).toBeNull();
    expect(publicPluginImageKey("/pallas/plugin-assets/x/a.svg")).toBeNull();
  });

  it("accepts actual PNG thumbnails for JPEG/WebP source URLs and original legacy formats", async () => {
    const { create } = mockUrls();
    const jpeg = Uint8Array.from([255, 216, 1, 255, 217]);
    const webp = Uint8Array.from([82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80]);
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response(jpeg))
      .mockResolvedValueOnce(response(webp)));
    for (const name of ["a.jpg", "b.webp", "c.jpg", "d.webp"]) {
      const url = publicPluginImageKey(`/pallas/plugin-assets/test/${name}?pb_thumb=128`)!;
      expect(await fetchAndRelease(url)).toBeTruthy();
    }
    expect(create.mock.calls.map((call) => (call as unknown as [Blob])[0].type)).toEqual(["image/png", "image/png", "image/jpeg", "image/webp"]);
  });

  it("reuses across releases, but not if version changes or TTL expires", async () => {
    const { revoke } = mockUrls();
    const fetcher = vi.fn().mockResolvedValue(response());
    vi.stubGlobal("fetch", fetcher);
    vi.useFakeTimers();
    const first = await fetchAndRelease(key(1));
    expect(peekPluginAsset(key(1))).toBe(first);
    expect(await fetchAndRelease(key(1))).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][1].credentials).toBe("omit");
    const versioned = key(1) + "&pb_icon_v=new";
    expect(await fetchAndRelease(versioned)).not.toBe(first);
    vi.advanceTimersByTime(120_001);
    expect(peekPluginAsset(key(1))).toBeNull();
    expect(await fetchAndRelease(key(1))).not.toBe(first);
    expect(revoke).toHaveBeenCalledWith(first);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("bounds idle entries by LRU count and never revokes active leases", async () => {
    const { revoke } = mockUrls();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    const active = acquirePluginAsset(key("active"));
    const activeUrl = await active.promise;
    const first = await fetchAndRelease(key(0));
    for (let i = 1; i < 128; i++) await fetchAndRelease(key(i));
    expect(await fetchAndRelease(key(0))).toBe(first); // touch first
    const oldest = peekPluginAsset(key(1));
    await fetchAndRelease(key(128));
    expect(peekPluginAsset(key(1))).toBeNull();
    expect(revoke).toHaveBeenCalledWith(oldest);
    expect(peekPluginAsset(key(0))).toBe(first);
    expect(revoke).not.toHaveBeenCalledWith(activeUrl);
    active.release();
  });

  it("bounds idle bytes even with legacy large PNGs", async () => {
    const { revoke } = mockUrls();
    const big = new Uint8Array(9 * 1024 * 1024);
    big.set(png.slice(0, 8), 0);
    big.set(png.slice(-12), big.length - 12);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(big)));
    const first = await fetchAndRelease(key(1));
    await fetchAndRelease(key(2));
    expect(revoke).toHaveBeenCalledWith(first);
    expect(peekPluginAsset(key(1))).toBeNull();
    expect(peekPluginAsset(key(2))).toBeTruthy();
  });

  it("never retains private/no-store responses and retries failures on a new mount", async () => {
    const { revoke } = mockUrls();
    const fetcher = vi.fn()
      .mockResolvedValueOnce(response(png, "private"))
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce(response());
    vi.stubGlobal("fetch", fetcher);
    const first = await fetchAndRelease(key(1));
    expect(revoke).toHaveBeenCalledWith(first);
    expect(await fetchAndRelease(key(1))).toBeNull();
    expect(peekPluginAsset(key(1))).toBeNull();
    expect(await fetchAndRelease(key(1))).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("shares browser decode checks and evicts rejected images on release", async () => {
    mockUrls();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response()));
    const lease = acquirePluginAsset(key(1));
    const url = (await lease.promise)!;
    const decode = vi.fn().mockResolvedValue(undefined);
    await decodePluginAsset(key(1), url, { decode } as unknown as HTMLImageElement);
    await decodePluginAsset(key(1), url, { decode } as unknown as HTMLImageElement);
    expect(decode).toHaveBeenCalledTimes(1);
    rejectPluginAsset(key(1), url);
    lease.release();
    expect(peekPluginAsset(key(1))).toBeNull();
  });
});
