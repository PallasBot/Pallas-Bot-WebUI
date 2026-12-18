// @vitest-environment jsdom
import { waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UiPreferences, UiPreferencesPatch } from "@/api/uiPreferences";
import { PREFS_DEFAULTS, readLocalPrefs, readPrefs, writePrefs } from "./applyShellTheme";
import { WALLPAPER_DEFAULTS, WALLPAPER_KEY, readWallpaperSnapshot, readWallpaperView, writeWallpaper } from "./wallpaperPrefs";
import { deleteServerWallpaper, readUiPreferencesSync, retryUiPreferences, startUiPreferencesSync, uploadServerWallpaper } from "./uiPreferencesSync";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: toast }));
const api = vi.hoisted(() => ({ fetch: vi.fn(), patch: vi.fn(), upload: vi.fn(), remove: vi.fn(), image: vi.fn() }));
vi.mock("@/api/uiPreferences", () => ({
  fetchUiPreferences: api.fetch, patchUiPreferences: api.patch, uploadUiWallpaper: api.upload,
  deleteUiWallpaper: api.remove, fetchUiWallpaperImage: api.image,
}));
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=";
const image = { revision: "image-r1", mime: "image/png", size: 68 };
const fail = (status: number) => Object.assign(new Error("request failed"), { isAxiosError: true, response: { status } });
function data(patch: Partial<UiPreferences> = {}): UiPreferences {
  return { initialized: true, revision: "r1", prefs: { ...PREFS_DEFAULTS }, wallpaper: { ...WALLPAPER_DEFAULTS, image: null }, ...patch };
}
let stop: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:wallpaper"), revokeObjectURL: vi.fn() });
  api.fetch.mockResolvedValue(data());
  api.image.mockResolvedValue(new Blob(["image"], { type: "image/png" }));
});
afterEach(() => { stop?.(); stop = undefined; vi.unstubAllGlobals(); });

it("initialized server wins over legacy browser values and applies all fields", async () => {
  writePrefs({ theme: "dark", tablePageSize: 30 });
  writeWallpaper({ image: png });
  api.fetch.mockResolvedValue(data({ prefs: { ...PREFS_DEFAULTS, theme: "light", sidebarCollapsed: true, tablePageSize: 42, botGitHistoryLimit: 20 } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  expect(readPrefs()).toMatchObject({ theme: "light", sidebarCollapsed: true, tablePageSize: 42, botGitHistoryLimit: 20 });
  expect(readLocalPrefs().tablePageSize).toBe(42);
  expect(readWallpaperView().image).toBe("");
  expect(api.patch).not.toHaveBeenCalled();
});

it("debounces explicit fields and retries a stale revision without overwriting concurrent fields", async () => {
  const fresh = data({ revision: "r2", prefs: { ...PREFS_DEFAULTS, accentPreset: "sky" } });
  api.fetch.mockResolvedValueOnce(data()).mockResolvedValueOnce(fresh);
  api.patch.mockRejectedValueOnce(fail(409)).mockResolvedValueOnce(data({ revision: "r3", prefs: { ...fresh.prefs, theme: "dark", tablePageSize: 20 } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  writePrefs({ theme: "dark" });
  writePrefs({ tablePageSize: 20 });
  expect(readPrefs().theme).toBe("dark");
  expect(readLocalPrefs().theme).toBe("system");
  await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
  expect(api.patch.mock.calls[0].slice(0, 2)).toEqual(["r1", { prefs: { theme: "dark", tablePageSize: 20 }, wallpaper: {} }]);
  expect(api.patch.mock.calls[1].slice(0, 2)).toEqual(["r2", { prefs: { theme: "dark", tablePageSize: 20 }, wallpaper: {} }]);
  await waitFor(() => expect(readLocalPrefs().theme).toBe("dark"));
  expect(readPrefs().accentPreset).toBe("sky");
});

it("does not overwrite a concurrently changed preference field after a revision conflict", async () => {
  const fresh = data({ revision: "r2", prefs: { ...PREFS_DEFAULTS, theme: "light" } });
  api.fetch.mockResolvedValueOnce(data()).mockResolvedValueOnce(fresh);
  api.patch.mockRejectedValueOnce(fail(409));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  writePrefs({ theme: "dark" });
  await waitFor(() => expect(readUiPreferencesSync().notice).not.toBe(""));
  expect(api.patch).toHaveBeenCalledTimes(1);
  expect(readPrefs().theme).toBe("light");
  expect(readLocalPrefs().theme).toBe("light");
  expect(readUiPreferencesSync().error).toBe("");
});

it("retries only the non-conflicting fields after a revision conflict", async () => {
  const fresh = data({ revision: "r2", prefs: { ...PREFS_DEFAULTS, theme: "light", tablePageSize: 20 } });
  const saved = data({ revision: "r3", prefs: { ...fresh.prefs, botGitHistoryLimit: 30 } });
  api.fetch.mockResolvedValueOnce(data()).mockResolvedValueOnce(fresh);
  api.patch.mockRejectedValueOnce(fail(409)).mockResolvedValueOnce(saved);
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  writePrefs({ theme: "dark", botGitHistoryLimit: 30 });
  await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
  expect(api.patch.mock.calls[1].slice(0, 2)).toEqual(["r2", { prefs: { botGitHistoryLimit: 30 }, wallpaper: {} }]);
  expect(readPrefs()).toMatchObject({ theme: "light", botGitHistoryLimit: 30 });
  expect(readUiPreferencesSync().notice).not.toBe("");
});

it("only an old endpoint 404 falls back to local writes; 503 remains a visible retryable failure", async () => {
  api.fetch.mockRejectedValue(fail(503));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("error"));
  writePrefs({ theme: "dark" });
  expect(readLocalPrefs().theme).toBe("system");
  expect(api.patch).not.toHaveBeenCalled();
  stop();
  api.fetch.mockRejectedValue(fail(404));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("legacy"));
  writePrefs({ theme: "dark" });
  expect(readLocalPrefs().theme).toBe("dark");
});

it("migrates only when uninitialized, retains old image until server upload succeeds", async () => {
  writePrefs({ theme: "dark" });
  writeWallpaper({ image: png, fit: "contain" });
  api.fetch.mockResolvedValue(data({ initialized: false, revision: null }));
  api.patch.mockImplementation(async (_rev, patch: UiPreferencesPatch) => data({
    revision: "init", prefs: { ...PREFS_DEFAULTS, ...patch.prefs },
    wallpaper: { ...WALLPAPER_DEFAULTS, ...patch.wallpaper, image: null },
  }));
  let finish!: (next: UiPreferences) => void;
  api.upload.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
  expect(api.patch.mock.calls[0][0]).toBeNull();
  expect(api.patch.mock.calls[0][1].prefs.theme).toBe("dark");
  expect(api.patch.mock.calls[0][1].wallpaper.image).toBeUndefined();
  expect(JSON.parse(readWallpaperSnapshot()).image).toBe(png);
  finish(data({ revision: "saved", prefs: { ...PREFS_DEFAULTS, theme: "dark" }, wallpaper: { ...WALLPAPER_DEFAULTS, fit: "contain", image } }));
  await waitFor(() => expect(readWallpaperView().image).toBe("blob:wallpaper"));
  expect(JSON.parse(localStorage.getItem(WALLPAPER_KEY) || "{}").image).toBe("");
  stop();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:wallpaper");
});

it("failed patch does not confirm cache, retry refreshes revision and saves pending only", async () => {
  api.patch.mockRejectedValueOnce(fail(503)).mockResolvedValueOnce(data({ revision: "r2", prefs: { ...PREFS_DEFAULTS, theme: "dark" } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  writePrefs({ theme: "dark" });
  await waitFor(() => expect(readUiPreferencesSync().error).not.toBe(""));
  expect(readLocalPrefs().theme).toBe("system");
  retryUiPreferences();
  await waitFor(() => expect(readLocalPrefs().theme).toBe("dark"));
  expect(readUiPreferencesSync().error).toBe("");
});

it("updates server image revision only via authenticated uploads, revokes URLs on delete", async () => {
  api.upload.mockResolvedValue(data({ revision: "new", wallpaper: { ...WALLPAPER_DEFAULTS, image } }));
  api.remove.mockResolvedValue(data({ revision: "deleted" }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  const file = new File(["GIF89a"], "sample.gif", { type: "image/gif" });
  await uploadServerWallpaper(file);
  expect(api.upload.mock.calls[0].slice(0,2)).toEqual(["r1", file]);
  await waitFor(() => expect(readWallpaperView().image).toBe("blob:wallpaper"));
  await deleteServerWallpaper();
  expect(api.remove.mock.calls[0][0]).toBe("new");
  expect(readWallpaperView().image).toBe("");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:wallpaper");
});

it("resumes interrupted migration only when server revision still matches the marker", async () => {
  writeWallpaper({ image: png });
  localStorage.setItem("pallas_console_wallpaper_migration_v1", "init");
  api.fetch.mockResolvedValue(data({ revision: "init" }));
  api.upload.mockResolvedValue(data({ revision: "done", wallpaper: { ...WALLPAPER_DEFAULTS, image } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  expect(api.upload.mock.calls[0][0]).toBe("init");
  expect(localStorage.getItem("pallas_console_wallpaper_migration_v1")).toBeNull();
  expect(JSON.parse(readWallpaperSnapshot()).image).toBe("");
});

it("does not replay legacy image after another client changes the server revision", async () => {
  writeWallpaper({ image: png });
  localStorage.setItem("pallas_console_wallpaper_migration_v1", "init");
  api.fetch.mockResolvedValue(data({ revision: "external", wallpaper: { ...WALLPAPER_DEFAULTS, image } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  expect(api.upload).not.toHaveBeenCalled();
  expect(JSON.parse(readWallpaperSnapshot()).image).toBe(png);
  expect(localStorage.getItem("pallas_console_wallpaper_migration_v1")).toBeNull();
});

it("refreshes server prefs when another client saves and this window regains focus", async () => {
  api.fetch.mockResolvedValueOnce(data()).mockResolvedValueOnce(data({ revision: "next", prefs: { ...PREFS_DEFAULTS, theme: "dark", botGitHistoryLimit: 30 } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(readPrefs().theme).toBe("dark"));
  expect(readPrefs().botGitHistoryLimit).toBe(30);
  expect(api.patch).not.toHaveBeenCalled();
});

it("checks canonical state after a lost migration response, never replays and retains old local data", async () => {
  writeWallpaper({ image: png });
  localStorage.setItem("pallas_console_wallpaper_migration_v1", "init");
  api.fetch.mockResolvedValueOnce(data({ revision: "init" })).mockResolvedValueOnce(data({ revision: "committed", wallpaper: { ...WALLPAPER_DEFAULTS, image } }));
  api.upload.mockRejectedValueOnce(new Error("connection lost"));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().error).toContain("未重复上传"));
  expect(api.upload).toHaveBeenCalledTimes(1);
  expect(JSON.parse(readWallpaperSnapshot()).image).toBe(png);
  expect(localStorage.getItem("pallas_console_wallpaper_migration_v1")).toBeNull();
});

it("notifies once for an unresolved synchronization failure across focus retries", async () => {
  api.fetch.mockRejectedValue(fail(503));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("error"));
  expect(toast).toHaveBeenCalledTimes(1);
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(readUiPreferencesSync().busy).toBe(false));
  expect(toast).toHaveBeenCalledTimes(1);
  api.fetch.mockResolvedValue(data());
  retryUiPreferences();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  api.fetch.mockRejectedValue(fail(503));
  retryUiPreferences();
  await waitFor(() => expect(readUiPreferencesSync().error).not.toBe(""));
  expect(toast).toHaveBeenCalledTimes(2);
});

it("reports 413 as a single Chinese upload notification without repeating or removing old image", async () => {
  api.fetch.mockResolvedValue(data({ wallpaper: { ...WALLPAPER_DEFAULTS, image } }));
  api.upload.mockRejectedValue(fail(413));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readWallpaperView().image).toBe("blob:wallpaper"));
  await expect(uploadServerWallpaper(new File(["image"], "photo.png", { type: "image/png" }))).rejects.toThrow("反向代理允许的上传大小");
  expect(readWallpaperView().image).toBe("blob:wallpaper");
  expect(toast).toHaveBeenCalledTimes(1);
  expect(toast.mock.calls[0][0]).toContain("若图片小于 20 MB");
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledTimes(2));
  expect(api.upload).toHaveBeenCalledTimes(1);
});

it("server-synchronized wallpaper accepts zero and full scrim values", async () => {
  api.fetch.mockResolvedValue(data({ wallpaper: { ...WALLPAPER_DEFAULTS, preset: "ice", scrim: 0, image: null } }));
  api.patch.mockResolvedValue(data({ revision: "r2", wallpaper: { ...WALLPAPER_DEFAULTS, preset: "ice", scrim: 100, image: null } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readWallpaperView().scrim).toBe(0));
  writeWallpaper({ scrim: 100 });
  await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
  expect(api.patch.mock.calls[0][1].wallpaper.scrim).toBe(100);
  expect(readWallpaperView().scrim).toBe(100);
});

it("server preference synchronizes font fields together and older server migration omits unsupported fields", async () => {
  api.fetch.mockResolvedValue(data({ prefs: { ...PREFS_DEFAULTS, fontMode: "custom", customFontFamily: "Noto Sans" } }));
  api.patch.mockResolvedValue(data({ revision: "r2", prefs: { ...PREFS_DEFAULTS, fontMode: "system", customFontFamily: "Noto Sans" } }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readPrefs().customFontFamily).toBe("Noto Sans"));
  writePrefs({ fontMode: "system", customFontFamily: "Noto Sans" });
  await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(1));
  expect(api.patch.mock.calls[0][1].prefs).toEqual({ fontMode: "system", customFontFamily: "Noto Sans" });
  stop();
  api.patch.mockClear();
  api.fetch.mockResolvedValue(data({ initialized: false, revision: null, fontPreferencesSupported: false }));
  api.patch.mockResolvedValue(data({ fontPreferencesSupported: false }));
  stop = startUiPreferencesSync();
  await waitFor(() => expect(readUiPreferencesSync().mode).toBe("server"));
  expect(api.patch.mock.calls[0][1].prefs).not.toHaveProperty("fontMode");
  expect(api.patch.mock.calls[0][1].prefs).not.toHaveProperty("customFontFamily");
  expect(readUiPreferencesSync().fontPreferencesSupported).toBe(false);
});
