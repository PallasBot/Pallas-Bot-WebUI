// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import PrefsFontStatus from "./PrefsFontStatus";
import { applyFontPreference, readFontState } from "@/theme/fontPreferences";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http } from "@/api/http";

vi.mock("@/api/http", () => ({ http: { get: vi.fn(), post: vi.fn() } }));

function show(status: unknown = { status: "idle" }) {
  vi.mocked(http.get).mockResolvedValue({ data: status });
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
  await waitFor(() => expect(readFontState().status).toBe("missing"));
  available = true;
  fireEvent.click(screen.getByRole("button", { name: "重新检测" }));
  expect(await screen.findByText("本机已加载")).toBeTruthy();
  expect(add).toHaveBeenCalledTimes(1);
  expect(document.documentElement.style.getPropertyValue("--font-sans")).toContain("Pallas Local UI Font");
});

it("shows actual downloaded bytes without fabricating a percentage", async () => {
  show({ status: "running", received: 217 * 1048576, percent: null });
  expect(await screen.findByText("Bot 下载中")).toBeTruthy();
  expect(screen.getByText("217 MiB")).toBeTruthy();
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.getByRole("button", { name: "重新检测" })).toBeTruthy();
});

it("shows determinate progress only when the Bot reports a percentage", async () => {
  show({ status: "running", received: 100 * 1048576, percent: 46 });
  expect((await screen.findByRole("progressbar", { name: "字体下载进度" })).getAttribute("aria-valuenow")).toBe("46");
  expect(screen.getByText("46%")).toBeTruthy();
});

it("keeps the download failure visible and allows another confirmed attempt", async () => {
  show({ status: "failed", received: 0 });
  expect((await screen.findByRole("alert")).textContent).toContain("下载失败");
  fireEvent.click(screen.getByRole("button", { name: "重试下载" }));
  expect(screen.getByRole("button", { name: "同意并下载" })).toBeTruthy();
});

it("automatically switches a local fallback to the newly installed hosted font", async () => {
  let installed = false;
  const add = vi.fn();
  Object.defineProperty(document, "fonts", { configurable: true, value: {
    load: async () => installed ? [{}] : [], add, delete: vi.fn(),
  } });
  vi.stubGlobal("FontFace", class { async load() { return this; } });
  applyFontPreference("misans", "", true);
  show();
  expect(await screen.findByText("本机已加载")).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "下载到 Bot" }));
  installed = true;
  vi.mocked(http.post).mockResolvedValue({ data: { status: "ready" } });
  fireEvent.click(screen.getByRole("button", { name: "同意并下载" }));
  expect(await screen.findByText("WebUI 已加载")).toBeTruthy();
  expect(readFontState().status).toBe("web");
  expect(add).toHaveBeenCalledTimes(1);
});
