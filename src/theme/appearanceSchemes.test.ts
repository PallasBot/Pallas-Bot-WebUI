// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { APPEARANCE_SCHEMES, activeAppearanceScheme } from "./appearanceSchemes";
import { readPrefs, writePrefs } from "./applyShellTheme";
import { WALLPAPER_KEY } from "./wallpaperPrefs";

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

it("applies a scheme without changing other personal preferences or wallpaper", () => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  localStorage.setItem(WALLPAPER_KEY, JSON.stringify({ preset: "slate" }));
  writePrefs({ accentPreset: "rose", sidebarWidth: "wide", workspaceSwitchMode: "tabs", motionPreference: "gentle" });
  writePrefs(APPEARANCE_SCHEMES.immersive.prefs);
  expect(activeAppearanceScheme(readPrefs())).toBe("immersive");
  expect(readPrefs()).toMatchObject({ accentPreset: "rose", sidebarWidth: "wide", workspaceSwitchMode: "tabs", motionPreference: "gentle" });
  expect(JSON.parse(localStorage.getItem(WALLPAPER_KEY) ?? "{}")).toEqual({ preset: "slate" });
  writePrefs({ theme: "light" });
  expect(activeAppearanceScheme(readPrefs())).toBeNull();
});
