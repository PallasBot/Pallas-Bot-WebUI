// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BotGitUpdatePanel from "./BotGitUpdatePanel";
import DockerImageUpdateGuide from "./DockerImageUpdateGuide";

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  history: vi.fn(),
  config: vi.fn(),
  copy: vi.fn(async () => true),
  toast: vi.fn(),
}));
vi.mock("@/api/fullConsole", async (original) => ({
  ...(await original<typeof import("@/api/fullConsole")>()),
  fetchBotGitStatus: mocks.status,
  fetchBotGitHistory: mocks.history,
  putPluginConfig: mocks.config,
}));
vi.mock("@/hooks/useConsolePrefs", () => ({
  useConsolePrefs: () => ({ botGitHistoryLimit: 10, setBotGitHistoryLimit: vi.fn() }),
}));
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: mocks.copy }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: mocks.toast }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.status.mockResolvedValue({
    deployment_mode: "docker", git_available: false, update_track: "branch", restart_available: true, container_overlay_update: false,
  });
  mocks.history.mockResolvedValue({ mode: "release", items: [
    { kind: "release", ref: "v4.5.0", short_ref: "v4.5.0", date: "", message: "", is_latest: true },
    { kind: "release", ref: "v4.4.9", short_ref: "v4.4.9", date: "", message: "", is_head: true },
    { kind: "release", ref: "v4.4.8", short_ref: "v4.4.8", date: "", message: "" },
  ] });
});
afterEach(cleanup);

function panel(expectedDeploymentMode = "docker") {
  const apply = vi.fn(async () => {});
  const confirm = vi.fn(async () => true);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BotGitUpdatePanel expectedDeploymentMode={expectedDeploymentMode} onApply={apply} confirm={confirm}/>
  </QueryClientProvider>);
  return { apply, confirm };
}

it("uses release-only history and safe in-container update", async () => {
  const { apply } = panel();
  await screen.findByText("v4.5.0");
  expect(mocks.history).toHaveBeenCalledWith({ mode: "release", branch: "", limit: 10 });
  expect(screen.queryByText("分支提交")).toBeNull();
  expect(screen.queryByText("显示强制操作")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "更新并重启" }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    mode: "release", branch: "", ref: "", strategy: "safe", restart: true,
  }));
});
it("retains historical rollback without automatic restart", async () => {
  const { apply, confirm } = panel();
  await screen.findByText("v4.5.0");
  fireEvent.click(screen.getByText("查看全部 3 条版本记录"));
  fireEvent.click(screen.getByText("回退到此"));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    mode: "release", branch: "", ref: "v4.4.8", strategy: "safe", restart: false,
  }));
  expect(confirm.mock.calls[0]).toBeDefined();
});
it("blocks actions if deployment status differs", async () => {
  mocks.status.mockResolvedValue({ deployment_mode: "dev_clone", git_available: true });
  panel();
  await screen.findByText("部署状态不一致，重新检查版本后再更新");
  expect(screen.queryByText("更新到最新")).toBeNull();
  expect(mocks.history).not.toHaveBeenCalled();
});
it("copies Linux commands and switches to Windows commands", async () => {
  render(<DockerImageUpdateGuide />);
  fireEvent.click(screen.getByRole("button", { name: "复制立即更新" }));
  await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith("bash update.sh"));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Windows" }), { button: 0, ctrlKey: false });
  const windows = await screen.findByRole("button", { name: "复制PowerShell 安装定时更新（默认每天 04:00）" });
  fireEvent.click(windows);
  await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith(".\\update.ps1 -InstallAuto"));
});
it("preserves source deployment controls and force operations", async () => {
  mocks.status.mockResolvedValue({
    deployment_mode: "dev_clone", git_available: true, update_track: "release",
  });
  panel("dev_clone");
  await screen.findByText("v4.5.0");
  expect(screen.getByRole("button", { name: "显示强制操作" })).toBeTruthy();
  expect(screen.getByText("正式版本")).toBeTruthy();
  const historyLimit = screen.getByRole("combobox", { name: "显示条数" });
  expect(historyLimit.textContent).toContain("近 10 条");
  expect(historyLimit.classList.contains("min-w-[8rem]")).toBe(true);
  expect(historyLimit.classList.contains("shrink-0")).toBe(true);
});
