// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PREFS_DEFAULTS, readMobileDockStyle, readPrefs, subscribeMobileDockStyle, writeMobileDockStyle, readSidebarCollapsed, subscribeSidebarCollapsed, writePrefs, writeSidebarCollapsed } from "./applyShellTheme";

const storageKey = "pallas_console_prefs_v1";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute("style");
});

it("keeps browser-only settings and unrelated preferences when resetting appearance", () => {
  localStorage.setItem(storageKey, JSON.stringify({ tablePageSize: 24 }));
  writePrefs({ theme: "dark", uiPreset: "gs", showUpdateChangelog: false, sidebarCollapsed: true });
  writePrefs({ theme: PREFS_DEFAULTS.theme, uiPreset: PREFS_DEFAULTS.uiPreset });
  expect(readPrefs()).toMatchObject({ theme: "system", uiPreset: "shadcn", showUpdateChangelog: false, sidebarCollapsed: true });
  expect(JSON.parse(localStorage.getItem(storageKey) ?? "{}").tablePageSize).toBe(24);
});

it("notifies sidebar listeners only after a sidebar preference changes", () => {
  const onChange = vi.fn(readSidebarCollapsed);
  const unsubscribe = subscribeSidebarCollapsed(onChange);
  writePrefs({ theme: "dark" });
  writeSidebarCollapsed(false);
  expect(onChange).not.toHaveBeenCalled();
  writePrefs({ sidebarCollapsed: true });
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange.mock.results[0]?.value).toBe(true);
  unsubscribe();
  writeSidebarCollapsed(false);
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("allows the radius preset to reset a manual value in its own range", () => {
  writePrefs({ controlRadius: 20 });
  expect(readPrefs()).toMatchObject({ controlRadius: 20, radius: "round" });
  writePrefs({ radius: "round" });
  expect(readPrefs()).toMatchObject({ controlRadius: 16, radius: "round" });
});

it("allows completely disabling shadows and retains the configured maximum", () => {
  writePrefs({ shadowIntensity: 0 });
  expect(readPrefs().shadowIntensity).toBe(0);
  expect(document.documentElement.style.getPropertyValue("--shadow-intensity")).toBe("0");
  writePrefs({ shadowIntensity: 10 });
  expect(readPrefs().shadowIntensity).toBe(2.5);
});

it("persists valid navigation modes and safely defaults unknown legacy values", () => {
  localStorage.setItem(storageKey, JSON.stringify({ sidebarLayout: "unknown", sidebarWidth: 999, workspaceSwitchMode: "invalid", tablePageSize: 24 }));
  expect(readPrefs()).toMatchObject({ sidebarLayout: "docked", sidebarWidth: "default", workspaceSwitchMode: "dropdown" });
  const listener = vi.fn();
  const unsubscribe = subscribeSidebarCollapsed(listener);
  writePrefs({ sidebarLayout: "floating", sidebarWidth: "wide", workspaceSwitchMode: "dropdown" });
  expect(readPrefs()).toMatchObject({ sidebarLayout: "floating", sidebarWidth: "wide", workspaceSwitchMode: "dropdown" });
  expect(listener).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem(storageKey) ?? "{}").tablePageSize).toBe(24);
  unsubscribe();
});

it("defaults to a desktop workspace dropdown but preserves an explicit tabs preference", () => {
  expect(readPrefs().workspaceSwitchMode).toBe("dropdown");
  writePrefs({ workspaceSwitchMode: "tabs" });
  expect(readPrefs().workspaceSwitchMode).toBe("tabs");
  localStorage.setItem(storageKey, JSON.stringify({ tablePageSize: 24 }));
  expect(readPrefs().workspaceSwitchMode).toBe("dropdown");
});

it("stores motion locally, defaults legacy values and resets only appearance", () => {
  localStorage.setItem(storageKey, JSON.stringify({ motionPreference: "invalid", tablePageSize: 24 }));
  expect(readPrefs().motionPreference).toBe("standard");
  writePrefs({ motionPreference: "gentle", sidebarLayout: "floating" });
  expect(document.documentElement.dataset.motion).toBe("gentle");
  expect(readPrefs().motionPreference).toBe("gentle");
  writePrefs({ motionPreference: "off" });
  expect(document.documentElement.dataset.motion).toBe("off");
  writePrefs({ motionPreference: PREFS_DEFAULTS.motionPreference });
  expect(document.documentElement.dataset.motion).toBe("standard");
  expect(readPrefs()).toMatchObject({ motionPreference: "standard", sidebarLayout: "floating" });
  expect(JSON.parse(localStorage.getItem(storageKey) ?? "{}").tablePageSize).toBe(24);
});

it("normalizes custom HEX, rejects arbitrary CSS and keeps monochrome primary neutral", () => {
  writePrefs({ accentPreset: "custom", customAccent: "#ffee00", theme: "light", uiPreset: "gs" });
  expect(readPrefs().customAccent).toBe("#FFEE00");
  const style = document.documentElement.style;
  expect(style.getPropertyValue("--custom-accent")).not.toBe("#ffee00");
  const saved = readPrefs();
  writePrefs({ customAccent: "url(x)" });
  expect(readPrefs()).toEqual(saved);
  writePrefs({ uiPreset: "shadcn" });
  expect(style.getPropertyValue("--ui-primary")).toBe("240 6% 10%");
  writePrefs({ accentPreset: "violet" });
  expect(style.getPropertyValue("--custom-accent")).toBe("");
});

it("applies expanded appearance ranges including exact zero and maximum CSS variables", () => {
  writePrefs({ controlRadius: 0, glassBlur: 0, cardGlassOpacity: 0, shadowIntensity: 0 });
  const style = document.documentElement.style;
  expect(readPrefs()).toMatchObject({ controlRadius: 0, glassBlur: 0, cardGlassOpacity: 0, shadowIntensity: 0 });
  expect(style.getPropertyValue("--radius-control")).toBe("0px");
  expect(style.getPropertyValue("--surface-blur")).toBe("0px");
  expect(style.getPropertyValue("--card-glass-opacity")).toBe("0");
  writePrefs({ controlRadius: 24, glassBlur: 60, cardGlassOpacity: 1, shadowIntensity: 2.5 });
  expect(readPrefs()).toMatchObject({ controlRadius: 24, glassBlur: 60, cardGlassOpacity: 1, shadowIntensity: 2.5 });
  expect(style.getPropertyValue("--radius-control")).toBe("24px");
  expect(style.getPropertyValue("--surface-blur")).toBe("60px");
  expect(style.getPropertyValue("--card-glass-opacity")).toBe("1");
  expect(style.getPropertyValue("--shadow-intensity")).toBe("2.5");
});

it("preserves stored liquid preference but uses solid page surfaces", () => {
  writePrefs({ surfaceStyle: "liquid" });
  expect(readPrefs().surfaceStyle).toBe("liquid");
  expect(document.documentElement.dataset.surface).toBe("solid");
  expect(document.documentElement.dataset.surfaceStyle).toBe("liquid");
  writePrefs({ surfaceStyle: "solid" });
  expect(readPrefs().surfaceStyle).toBe("solid");
  expect(document.documentElement.dataset.surface).toBe("solid");
  expect(document.documentElement.dataset.surfaceStyle).toBe("solid");
});

it("defaults to an independent liquid phone dock and preserves the chosen page material", () => {
  expect(readMobileDockStyle()).toBe("liquid");
  for (const surfaceStyle of ["solid", "glass", "liquid"] as const) {
    writePrefs({ surfaceStyle });
    expect(document.documentElement.dataset.mobileDock).toBe("liquid");
    expect(document.documentElement.dataset.surfaceStyle).toBe(surfaceStyle);
    expect(document.documentElement.dataset.surface).toBe(surfaceStyle === "liquid" ? "solid" : surfaceStyle);
  }
  const before = localStorage.getItem(storageKey);
  const subscriber = vi.fn();
  const unsubscribe = subscribeMobileDockStyle(subscriber);
  expect(writeMobileDockStyle("flat")).toBe(true);
  expect(subscriber).toHaveBeenCalledOnce();
  expect(readMobileDockStyle()).toBe("flat");
  expect(document.documentElement.dataset.mobileDock).toBe("flat");
  expect(localStorage.getItem(storageKey)).toBe(before);
  writePrefs({ theme: "dark", surfaceStyle: "glass" });
  expect(document.documentElement.dataset.mobileDock).toBe("flat");
  expect(document.documentElement.dataset.surface).toBe("glass");
  expect(writeMobileDockStyle("liquid")).toBe(true);
  expect(document.documentElement.dataset.mobileDock).toBe("liquid");
  expect(document.documentElement.dataset.surface).toBe("glass");
  unsubscribe();
});
