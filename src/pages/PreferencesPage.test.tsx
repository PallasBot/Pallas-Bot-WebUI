// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import PreferencesPage from "./PreferencesPage";

const { state, retry } = vi.hoisted(() => ({
  state: { mode: "server", busy: false, error: "", imageError: "", notice: "", hasImage: false, customAccentSupported: true, fontPreferencesSupported: true },
  retry: vi.fn(),
}));
vi.mock("@/hooks/useUiPreferencesSync", () => ({ useUiPreferencesSync: () => state }));
vi.mock("@/theme/uiPreferencesSync", () => ({ retryUiPreferences: retry }));
vi.mock("@/api/health", () => ({ fetchHealth: async () => ({ console: { pallas_webui_dev_mode: false } }) }));
vi.mock("@/hooks/useConsoleSetupStatus", () => ({
  useConsoleSetupStatus: () => ({ isSuccess: true, data: { requires_setup: false } }),
  isKnownSetupStatus: () => true,
}));

function show(overrides: Partial<typeof state> = {}, initialEntry = "/preferences") {
  localStorage.clear();
  Object.assign(state, { mode: "server", busy: false, error: "", imageError: "", notice: "", customAccentSupported: true, fontPreferencesSupported: true }, overrides);
  return render(<QueryClientProvider client={new QueryClient()}>
    <MemoryRouter initialEntries={[initialEntry]}><PreferencesPage /></MemoryRouter>
  </QueryClientProvider>);
}
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false }))));
afterEach(() => { cleanup(); retry.mockClear(); vi.unstubAllGlobals(); });

it("removes redundant page headings and puts sync status beside reset in appearance card", () => {
  show();
  expect(screen.queryByText("控制台偏好与密钥")).toBeNull();
  expect(screen.queryByText("控制台偏好")).toBeNull();
  expect(screen.queryByText("同一 Bot 所有客户端共享外观与偏好")).toBeNull();
  const header = screen.getByRole("heading", { name: "外观" }).closest("header")!;
  expect(within(header).getByText("已同步").getAttribute("title")).toContain("共享偏好");
  expect(within(header).getByRole("button", { name: "恢复默认外观" })).toBeTruthy();
  expect(screen.queryByRole("navigation", { name: "偏好分区" })).toBeNull();
  expect(screen.getByRole("heading", { name: "布局与导航" })).toBeTruthy();
  expect(screen.getByRole("heading", { name: "控制台密钥" })).toBeTruthy();
});
it("keeps security deep links working without redundant header navigation", () => {
  show({}, "/preferences#console-password");
  expect(document.activeElement?.id).toBe("console-password");
});
it.each([
  [{ mode: "checking", busy: true }, "连接中"],
  [{ mode: "server", busy: true }, "同步中"],
  [{ mode: "legacy" }, "仅本机"],
  [{ imageError: "背景图片加载失败" }, "同步失败"],
  [{ notice: "设置已在其他客户端修改" }, "同步冲突"],
])("renders compact status for %j", (overrides, label) => {
  show(overrides);
  const header = screen.getByRole("heading", { name: "外观" }).closest("header")!;
  expect(within(header).getByText(label)).toBeTruthy();
});
it("exposes retry after failure without repeating the raw error in the page", () => {
  show({ error: "偏好保存失败" });
  expect(screen.queryByText("偏好保存失败")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重试同步" }));
  expect(retry).toHaveBeenCalledTimes(1);
});

it("provides a validated custom color editor only on supported servers", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "自定义强调色" }));
  fireEvent.change(screen.getByRole("textbox", { name: "HEX 颜色" }), { target: { value: "invalid" } });
  expect(screen.getByRole("button", { name: "应用" }).hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByRole("textbox", { name: "HEX 颜色" }), { target: { value: "#123abc" } });
  fireEvent.click(screen.getByRole("button", { name: "应用" }));
  expect((screen.getByRole("textbox", { name: "HEX 颜色" }) as HTMLInputElement).value).toBe("#123ABC");
  cleanup();
  show({ customAccentSupported: false });
  expect(screen.getByRole("button", { name: "自定义强调色" }).hasAttribute("disabled")).toBe(true);
});

it.each([true, false])("honors the current Bot visual range capability (%s)", (supported) => {
  show({customAccentSupported:supported});
  expect(document.getElementById("prefs-control-radius")?.getAttribute("min")).toBe(supported ? "0" : "4");
  expect(document.getElementById("prefs-control-radius")?.getAttribute("max")).toBe(supported ? "24" : "20");
  expect(document.getElementById("prefs-card-opacity")?.getAttribute("max")).toBe(supported ? "100" : "88");
  expect(document.getElementById("wallpaper-blur")?.getAttribute("max")).toBe(supported ? "48" : "24");
  expect(document.getElementById("wallpaper-scrim")?.getAttribute("min")).toBe(supported ? "0" : "75");
  expect(document.getElementById("wallpaper-scrim")?.getAttribute("max")).toBe(supported ? "100" : "95");
});

it("applies a named font, resets appearance and disables old-server font edits", () => {
  show();
  const font = screen.getByRole("group", { name: "界面字体" });
  fireEvent.click(within(font).getByRole("button", { name: "自定义" }));
  fireEvent.change(screen.getByRole("textbox", { name: "本机字体名称" }), { target: { value: "思源黑体" } });
  fireEvent.click(screen.getByRole("button", { name: "应用字体" }));
  expect(within(font).getByRole("button", { name: "自定义" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "恢复默认外观" }));
  expect(within(font).getByRole("button", { name: "MiSans" }).getAttribute("aria-pressed")).toBe("true");
  cleanup();
  show({ fontPreferencesSupported: false });
  expect(within(screen.getByRole("group", { name: "界面字体" })).getByRole("button", { name: "自定义" }).hasAttribute("disabled")).toBe(true);
});

it("keeps only dock tuning in localized liquid mode and restores ordinary panel controls in glass mode", () => {
  show();
  const surfaceGroup = screen.getByRole("group", { name: "界面风格" });
  const liquidBtn = within(surfaceGroup).getByRole("button", { name: "局部液态" });
  fireEvent.click(liquidBtn);
  expect(liquidBtn.getAttribute("aria-pressed")).toBe("true");
  expect(document.documentElement.dataset.surface).toBe("solid");
  expect(document.documentElement.dataset.surfaceStyle).toBe("liquid");
  expect(document.getElementById("prefs-glass-blur")?.getAttribute("max")).toBe("26");
  expect(document.getElementById("prefs-card-opacity")).toBeNull();
  expect(document.getElementById("prefs-liquid-refraction")).toBeTruthy();
  fireEvent.click(within(surfaceGroup).getByRole("button", { name: "毛玻璃" }));
  expect(document.documentElement.dataset.surface).toBe("glass");
  expect(document.getElementById("prefs-card-opacity")).toBeTruthy();
  expect(document.getElementById("prefs-liquid-refraction")).toBeTruthy();
});

it("keeps the mobile dock preference independent from the shared panel style, with a flat escape hatch", () => {
  show();
  const mobileGroup = screen.getByRole("group", { name: "手机底栏（本机）" });
  const surfaceGroup = screen.getByRole("group", { name: "界面风格" });
  expect(within(mobileGroup).getByRole("button", { name: "悬浮液态" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(within(surfaceGroup).getByRole("button", { name: "纯色" }));
  expect(document.documentElement.dataset.surface).toBe("solid");
  expect(document.documentElement.dataset.mobileDock).toBe("liquid");
  fireEvent.click(within(mobileGroup).getByRole("button", { name: "贴边" }));
  expect(document.documentElement.dataset.mobileDock).toBe("flat");
  expect(document.documentElement.dataset.surface).toBe("solid");
  expect(document.getElementById("prefs-liquid-refraction")).toBeNull();
  expect(document.getElementById("prefs-glass-blur")).toBeNull();
  fireEvent.click(within(surfaceGroup).getByRole("button", { name: "毛玻璃" }));
  expect(document.documentElement.dataset.mobileDock).toBe("flat");
  expect(document.getElementById("prefs-card-opacity")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "恢复默认布局" }));
  expect(document.documentElement.dataset.mobileDock).toBe("liquid");
  expect(document.documentElement.dataset.surface).toBe("glass");
  expect(document.getElementById("prefs-liquid-refraction")).toBeTruthy();
});
