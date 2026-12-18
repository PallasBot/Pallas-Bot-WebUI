// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PrefsFontStatus from "./PrefsFontStatus";
import { applyFontPreference } from "@/theme/fontPreferences";

const props = { mode: "misans" as const, family: "", enabled: true, upgradeRequired: false, onChange: vi.fn() };
afterEach(() => {
  cleanup();
  applyFontPreference("system", "", true);
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "fonts");
});

it("recognizes the bundled font", async () => {
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [{}] } });
  applyFontPreference("misans", "", true);
  render(<PrefsFontStatus {...props} />);
  expect(await screen.findByText("WebUI 已加载")).toBeTruthy();
});

it("links to Xiaomi and recheck applies a newly available local face", async () => {
  let available = false;
  const add = vi.fn();
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [], add, delete: vi.fn() } });
  vi.stubGlobal("FontFace", class { async load() { if (!available) throw new Error(); return this; } });
  applyFontPreference("misans", "", true);
  render(<PrefsFontStatus {...props} />);
  expect(await screen.findByText("未检测到")).toBeTruthy();
  expect(screen.getByRole("link", { name: "官网下载" }).getAttribute("href"))
    .toBe("https://hyperos.mi.com/font/zh/download/");
  available = true;
  fireEvent.click(screen.getByRole("button", { name: "重新检测" }));
  expect(await screen.findByText("本机已加载")).toBeTruthy();
  expect(add).toHaveBeenCalledTimes(1);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain("Pallas Local UI Font");
});
