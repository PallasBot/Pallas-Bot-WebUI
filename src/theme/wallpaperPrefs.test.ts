// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { isWallpaperData, normalizeWallpaper, parseWallpaperSnapshot, readWallpaperSnapshot, readWallpaperFile, resetWallpaper, subscribeWallpaper, WALLPAPER_DEFAULTS, WALLPAPER_KEY, writeWallpaper, MAX_WALLPAPER_BYTES } from "./wallpaperPrefs";

const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=";
beforeEach(() => localStorage.clear());
it("normalizes only bounded safe raster data and rejects remote URLs, SVG, and mismatched signatures", () => {
  expect(isWallpaperData(png)).toBe(true);
  expect(isWallpaperData("https://example.invalid/private")).toBe(false);
  expect(isWallpaperData("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  expect(isWallpaperData(png.replace("image/png", "image/jpeg"))).toBe(false);
  expect(isWallpaperData(png + "A".repeat(MAX_WALLPAPER_BYTES * 2))).toBe(false);
  expect(normalizeWallpaper({ image: png, fit: "evil", blur: -3, scrim: 10 })).toEqual({ image: png, preset: "none", fit: "cover", blur: 0, scrim: 10 });
  expect(parseWallpaperSnapshot("{")).toEqual(WALLPAPER_DEFAULTS);
});
it("persists and resets only wallpaper preferences and notifies subscribers", () => {
  localStorage.setItem("pallas_console_prefs_v1", '{"theme":"dark"}');
  const changed = vi.fn();
  const stop = subscribeWallpaper(changed);
  expect(writeWallpaper({ image: png, fit: "contain", scrim: 90 })).toBe(true);
  expect(parseWallpaperSnapshot(readWallpaperSnapshot())).toEqual({ image: png, preset: "none", fit: "contain", blur: 0, scrim: 90 });
  expect(writeWallpaper({ blur: 10 })).toBe(true);
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).image).toEqual(png);
  expect(resetWallpaper()).toBe(true);
  expect(localStorage.getItem(WALLPAPER_KEY)).toBeNull();
  expect(localStorage.getItem("pallas_console_prefs_v1")).toBe('{"theme":"dark"}');
  expect(changed).toHaveBeenCalledTimes(3);
  stop();
});
it("keeps previous image when local storage rejects a replacement", () => {
  expect(writeWallpaper({ image: png })).toBe(true);
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
  try {
    expect(writeWallpaper({ blur: 20 })).toBe(false);
    expect(parseWallpaperSnapshot(readWallpaperSnapshot()).blur).toEqual(0);
  } finally { spy.mockRestore(); }
});
it("rejects unsupported or oversized files before decoding", async () => {
  await expect(readWallpaperFile(new File(["<svg/>"], "x.svg", { type: "image/svg+xml" }))).rejects.toThrow("仅支持");
  await expect(readWallpaperFile(new File([new Uint8Array(MAX_WALLPAPER_BYTES + 1)], "x.png", {type:"image/png"}))).rejects.toThrow("仅支持");
  await expect(readWallpaperFile(new File(["not an image"],"x.png",{type:"image/png"}))).rejects.toThrow("格式无效");
});

it("allows the full 0–100% scrim range and defaults to 80%", () => {
  expect(normalizeWallpaper({}).scrim).toBe(80);
  expect(normalizeWallpaper({ scrim: -1 }).scrim).toBe(0);
  expect(normalizeWallpaper({ scrim: 101 }).scrim).toBe(100);
  expect(normalizeWallpaper({ blur: 49 }).blur).toBe(48);
  expect(normalizeWallpaper({ blur: 0 }).blur).toBe(0);
  expect(writeWallpaper({ scrim: 0 })).toBe(true);
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).scrim).toBe(0);
  expect(writeWallpaper({ scrim: 100 })).toBe(true);
  expect(parseWallpaperSnapshot(readWallpaperSnapshot()).scrim).toBe(100);
});
