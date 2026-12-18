// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PluginIcon, { isCompletePng } from "./PluginIcon";
import { clearPluginAssetCache } from "@/utils/pluginAssetCache";

afterEach(() => { cleanup(); clearPluginAssetCache(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const pngBytes = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
const pngResponse = (bytes: Uint8Array) => ({ ok: true, arrayBuffer: async () => bytes.buffer });

describe("PluginIcon", () => {
  it("identifies incomplete PNG data even when a browser might decode it", () => {
    expect(isCompletePng(pngBytes)).toBe(true);
    expect(isCompletePng(pngBytes.slice(0, -1))).toBe(false);
    expect(isCompletePng(Uint8Array.from([1, 2, 3]))).toBe(false);
  });

  it("shares a verified fetch across local icons and page remounts", async () => {
    const fetcher = vi.fn().mockResolvedValue(pngResponse(pngBytes));
    vi.stubGlobal("fetch", fetcher);
    const create = vi.fn(() => "blob:test");
    const revoke = vi.fn();
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: create, revokeObjectURL: revoke }));
    const src = "/pallas/plugin-assets/pb_core/assets/cover.png";
    const { container, unmount } = render(<><PluginIcon iconUrl={src} verifyLocalPng /><PluginIcon iconUrl={src} verifyLocalPng /></>);
    await waitFor(() => expect(container.querySelectorAll("img")).toHaveLength(2));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.get("pb_thumb")).toBe("128");
    expect(create).toHaveBeenCalledTimes(1);
    unmount();
    expect(revoke).not.toHaveBeenCalled();
    const returned = render(<PluginIcon iconUrl={src} verifyLocalPng />);
    expect(returned.container.querySelector("img")?.getAttribute("src")).toBe("blob:test");
    expect(fetcher).toHaveBeenCalledTimes(1);
    returned.unmount();
    clearPluginAssetCache();
    expect(revoke).toHaveBeenCalledWith("blob:test");
  });

  it("retries one incomplete local PNG then uses fallback without fetching remote icons", async () => {
    const fetcher = vi.fn().mockResolvedValue(pngResponse(pngBytes.slice(0, -1)));
    vi.stubGlobal("fetch", fetcher);
    const src = "/pallas/store-assets/pb_foo/assets/cover.png";
    const { container, rerender } = render(<PluginIcon iconUrl={src} verifyLocalPng />);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(fetcher.mock.calls.map((call) => call[1].cache)).toEqual(["default", "reload"]);
    expect(container.querySelector("img")).toBeNull();
    rerender(<PluginIcon iconUrl="https://example.test/cover.png" verifyLocalPng />);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://example.test/cover.png");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("recovers when the retry returns a complete PNG", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(pngResponse(pngBytes.slice(0, -1))).mockResolvedValueOnce(pngResponse(pngBytes));
    vi.stubGlobal("fetch", fetcher);
    vi.stubGlobal("URL", Object.assign(class extends URL {}, { createObjectURL: vi.fn(() => "blob:recovered"), revokeObjectURL: vi.fn() }));
    const { container } = render(<PluginIcon iconUrl="/pallas/plugin-assets/a/cover.png" verifyLocalPng />);
    await waitFor(() => expect(container.querySelector("img")?.getAttribute("src")).toBe("blob:recovered"));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("aborts an in-flight request on unmount without retrying", async () => {
    let signal: AbortSignal | undefined;
    const fetcher = vi.fn((_url, options: RequestInit) => {
      signal = options.signal!;
      return new Promise((_, reject) => signal!.addEventListener("abort", () => reject(new Error("aborted"))));
    });
    vi.stubGlobal("fetch", fetcher);
    const { unmount } = render(<PluginIcon iconUrl="/pallas/plugin-assets/a/cover.png" verifyLocalPng />);
    unmount();
    expect(signal?.aborted).toBe(true);
    await Promise.resolve();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("sets a square intrinsic image box for large source files", () => {
    const { container } = render(<PluginIcon pluginId="pb_core" iconUrl="/pallas/plugin-assets/pb_core/assets/cover.png" size="md" />);
    const image = container.querySelector("img")!;
    expect(image.getAttribute("width")).toBe("22");
    expect(image.getAttribute("height")).toBe("22");
    expect(image.getAttribute("src")).toBe("/pallas/plugin-assets/pb_core/assets/cover.png?pb_thumb=128");
  });

  it("falls back if a successful image response fails decoding", async () => {
    const { container, rerender } = render(<PluginIcon pluginId="a" iconUrl="/partial.png" />);
    const image = container.querySelector("img")!;
    Object.defineProperty(image, "decode", { configurable: true, value: vi.fn().mockRejectedValue(new Error("incomplete image")) });
    fireEvent.load(image);
    await waitFor(() => expect(container.querySelector(".plugin-icon__fallback")).toBeTruthy());
    expect(container.querySelector("img")).toBeNull();
    rerender(<PluginIcon pluginId="b" iconUrl="/complete.png" />);
    expect(screen.queryByAltText("b")).toBeTruthy();
  });

  it("ignores stale decode rejection after switching images", async () => {
    const { container, rerender } = render(<PluginIcon pluginId="a" iconUrl="/old.png" />);
    let reject!: (error: Error) => void;
    const pending = new Promise<void>((_, fail) => { reject = fail; });
    const image = container.querySelector("img")!;
    Object.defineProperty(image, "decode", { configurable: true, value: () => pending });
    fireEvent.load(image);
    rerender(<PluginIcon pluginId="b" iconUrl="/new.png" />);
    reject(new Error("old image"));
    await pending.catch(() => undefined);
    expect(container.querySelector("img")?.getAttribute("src")).toBe("/new.png");
  });

  it("uses the fallback for an unavailable image", () => {
    const { container } = render(<PluginIcon pluginId="a" iconUrl="/404.png" />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector(".plugin-icon__fallback")).toBeTruthy();
  });
});
