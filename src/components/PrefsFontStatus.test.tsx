// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PrefsFontStatus from "./PrefsFontStatus";
import { applyFontPreference } from "@/theme/fontPreferences";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http } from "@/api/http";

vi.mock("@/api/http", () => ({ http: { get: vi.fn(), post: vi.fn() } }));

function show() {
  vi.mocked(http.get).mockResolvedValue({ data: { status: "idle" } });
  render(<QueryClientProvider client={new QueryClient()}><PrefsFontStatus {...props} /></QueryClientProvider>);
}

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
  show();
  expect(await screen.findByText("WebUI 已加载")).toBeTruthy();
});

it("installs on the Bot only after confirmation and keeps local recheck available", async () => {
  let available = false;
  const add = vi.fn();
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: async () => [], add, delete: vi.fn() } });
  vi.stubGlobal("FontFace", class { async load() { if (!available) throw new Error(); return this; } });
  applyFontPreference("misans", "", true);
  show();
  expect(await screen.findByText("未检测到")).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "下载到 Bot" }));
  expect(http.post).not.toHaveBeenCalled();
  vi.mocked(http.post).mockResolvedValue({ data: { status: "ready" } });
  fireEvent.click(screen.getByRole("button", { name: "同意并下载" }));
  expect(await screen.findByText("Bot 已安装")).toBeTruthy();
  expect(http.post).toHaveBeenCalledWith("/preferences/misans", { accepted: true });
  available = true;
  fireEvent.click(screen.getByRole("button", { name: "重新检测" }));
  expect(await screen.findByText("本机已加载")).toBeTruthy();
  expect(add).toHaveBeenCalledTimes(1);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain("Pallas Local UI Font");
});
