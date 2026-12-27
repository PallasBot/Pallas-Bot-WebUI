// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import MiSansUpdateOffer from "./MiSansUpdateOffer";
import { NAVIGATION_NOTICE_SEEN_KEY } from "@/utils/navigationNotice";

const mocks = vi.hoisted(() => ({
  fetchMiSansStatus: vi.fn(),
  installMiSans: vi.fn(),
  pushConsoleToast: vi.fn(),
  applyFontPreference: vi.fn(),
}));
vi.mock("@/api/uiPreferences", () => ({
  fetchMiSansStatus: mocks.fetchMiSansStatus,
  installMiSans: mocks.installMiSans,
  miSansDownloadSize: (bytes?: number) => `约 ${bytes ? Math.round(bytes / 1_000_000) : 228} MB`,
}));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: mocks.pushConsoleToast }));
vi.mock("@/theme/fontPreferences", () => {
  const state = { mode: "misans", status: "local", family: "", actual: "MiSans" };
  return { readFontState: () => state, subscribeFontState: () => () => {}, applyFontPreference: mocks.applyFontPreference };
});

function mount(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><MiSansUpdateOffer enabled={enabled} /></QueryClientProvider>);
}
beforeEach(() => {
  localStorage.removeItem(NAVIGATION_NOTICE_SEEN_KEY);
  mocks.fetchMiSansStatus.mockResolvedValue({ status: "idle" });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("offers the license once, never starts a download on dismissal, and remembers the choice", async () => {
  const user = userEvent.setup();
  const view = mount();
  await screen.findByRole("dialog", { name: "安装 MiSans 字体" });
  expect(screen.getByText("约 228 MB")).toBeTruthy();
  expect(screen.getByRole("link", { name: /MiSans 字体许可协议/ }).getAttribute("href")).toContain("hyperos.mi.com");
  await user.click(screen.getByRole("button", { name: "暂不下载" }));
  expect(mocks.installMiSans).not.toHaveBeenCalled();
  view.unmount();
  mount();
  await waitFor(() => expect(mocks.fetchMiSansStatus).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("starts an optional independent job and dismisses the prompt before a slow request completes", async () => {
  const user = userEvent.setup();
  mocks.fetchMiSansStatus.mockResolvedValue({ status: "idle", download_bytes_estimate: 15_000_000 });
  let finish!: (value: unknown) => void;
  mocks.installMiSans.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  mount();
  await screen.findByText("约 15 MB");
  await user.click(await screen.findByRole("button", { name: "同意并后台下载" }));
  await waitFor(() => expect(mocks.installMiSans).toHaveBeenCalledOnce());
  expect(screen.queryByRole("dialog")).toBeNull();
  finish({ status: "running", received: 0 });
  await waitFor(() => expect(mocks.pushConsoleToast).toHaveBeenCalledWith("字体将在后台下载，可继续更新控制台", "ok"));
});

it.each(["ready", "running"] as const)("does not prompt when the Bot reports %s", async status => {
  mocks.fetchMiSansStatus.mockResolvedValue({ status });
  mount();
  await waitFor(() => expect(mocks.fetchMiSansStatus).toHaveBeenCalledOnce());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mocks.installMiSans).not.toHaveBeenCalled();
});

it("does not convert a failed font request into an update error", async () => {
  const user = userEvent.setup();
  mocks.installMiSans.mockRejectedValue(new Error("network"));
  mount();
  await user.click(await screen.findByRole("button", { name: "同意并后台下载" }));
  await waitFor(() => expect(mocks.pushConsoleToast).toHaveBeenCalledWith("未能启动字体下载，可在偏好页重试", "err"));
  expect(screen.queryByRole("dialog")).toBeNull();
});
