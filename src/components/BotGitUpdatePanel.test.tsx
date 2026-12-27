// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BotGitUpdatePanel from "./BotGitUpdatePanel";
import DockerImageUpdateGuide from "./DockerImageUpdateGuide";

const mocks = vi.hoisted(() => ({
  status: vi.fn(),
  historyLimit: 10,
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
  useConsolePrefs: () => ({ botGitHistoryLimit: mocks.historyLimit, setBotGitHistoryLimit: vi.fn() }),
}));
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: mocks.copy }));
vi.mock("@/utils/consoleToast", () => ({ pushConsoleToast: mocks.toast }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.historyLimit = 10;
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
  fireEvent.click(screen.getByRole("button", { name: "覆盖并重启" }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    mode: "release", branch: "", ref: "", strategy: "safe", restart: true,
  }));
});
it("retains historical rollback without automatic restart", async () => {
  const { apply, confirm } = panel();
  await screen.findByText("v4.5.0");
  fireEvent.click(screen.getByRole("button", { name: "查看全部 3 条版本记录" }));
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
  fireEvent.click(screen.getByRole("button", { name: "复制立即更新命令" }));
  await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith("bash update.sh"));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Windows" }), { button: 0, ctrlKey: false });
  const windows = await screen.findByRole("button", { name: "复制启用定时更新（默认每天 04:00）命令" });
  fireEvent.click(windows);
  await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith(".\\update.ps1 -InstallAuto"));
});
it("preserves source deployment controls and force operations", async () => {
  mocks.status.mockResolvedValue({
    deployment_mode: "dev_clone", git_available: true, update_track: "release",
  });
  panel("dev_clone");
  await screen.findByText("v4.5.0");
  expect(screen.getByRole("button", { name: "查看 版本操作 说明" })).toBeTruthy();
  expect(screen.queryByText("强制操作可能丢失本地改动")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "显示强制操作" }));
  expect(screen.getByText("强制操作可能丢失本地改动")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "隐藏强制操作" }));
  expect(screen.queryByText("强制操作可能丢失本地改动")).toBeNull();
  expect(screen.getByText("正式版本")).toBeTruthy();
  const historyLimit = screen.getByRole("combobox", { name: "显示条数" });
  expect(historyLimit.textContent).toContain("近 10 条");
  expect(historyLimit.getAttribute("title")).toBe("近 10 条");
});

it("waits for the new history before saying that the current commit is outside the limit", async () => {
  const head = { tag: "v4.4.9", short_sha: "12ef10d" };
  mocks.status.mockResolvedValue({
    deployment_mode: "docker", git_available: false, update_track: "release", head,
  });
  const entries = [
    { kind: "release", ref: "v4.5.0", short_ref: "v4.5.0", is_latest: true },
    { kind: "release", ref: "v4.4.9", short_ref: "v4.4.9", is_head: true },
  ];
  let finish!: (payload: unknown) => void;
  mocks.history.mockImplementation(({ limit }) => limit === 50
    ? new Promise(resolve => { finish = resolve; })
    : Promise.resolve({ mode: "release", items: entries, head }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const draw = () => <QueryClientProvider client={client}>
    <BotGitUpdatePanel expectedDeploymentMode="docker" onApply={vi.fn()} confirm={vi.fn()} />
  </QueryClientProvider>;
  const view = render(draw());
  await screen.findByText("v4.4.9");
  mocks.historyLimit = 50;
  view.rerender(draw());
  await screen.findByText(/加载历史/);
  expect(screen.queryByText(/不在近 50 条内/)).toBeNull();

  await act(async () => finish({ mode: "release", items: entries.slice(0, 1), head }));
  expect(await screen.findByText(/不在近 50 条内/)).toBeTruthy();
});

it("puts actions beside commits and only labels proven ancestry as update or rollback", async () => {
  mocks.status.mockResolvedValue({
    deployment_mode: "dev_clone", git_available: true, update_track: "branch", update_branch: "dev",
    current_branch: "dev", restart_available: true,
  });
  mocks.history.mockImplementation(({ mode }) => Promise.resolve(mode === "release"
    ? { mode: "release", items: [] }
    : { mode: "commit", branch: "dev", items: [
      { kind: "commit", ref: "aaaaaaa", short_ref: "aaaaaaa", relation: "descendant", is_latest: true, message: "latest" },
      { kind: "commit", ref: "bbbbbbb", short_ref: "bbbbbbb", relation: "descendant", message: "newer" },
      { kind: "commit", ref: "ccccccc", short_ref: "ccccccc", relation: "current", is_head: true, message: "current" },
      { kind: "commit", ref: "ddddddd", short_ref: "ddddddd", relation: "unknown", message: "other" },
      { kind: "commit", ref: "eeeeeee", short_ref: "eeeeeee", relation: "ancestor", message: "older" },
    ] }));
  const { apply, confirm } = panel("dev_clone");
  const timeline = await screen.findByRole("list", { name: "提交历史" });
  const toggle = screen.getByRole("button", { name: "查看全部 5 条版本记录" });
  expect(toggle.compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(toggle);
  expect(screen.getByRole("button", { name: "收起版本历史" })).toBe(toggle);
  const row = (hash: string) => within(within(timeline).getByText(hash).closest("li")!);
  expect(row("ccccccc").queryByRole("button")).toBeNull();
  expect(row("bbbbbbb").getByRole("button", { name: "更新到此" })).toBeTruthy();
  expect(row("ddddddd").getByRole("button", { name: "切换到此提交" })).toBeTruthy();
  fireEvent.click(row("eeeeeee").getByRole("button", { name: "回退到此" }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    mode: "commit", branch: "dev", ref: "eeeeeee", strategy: "safe", restart: false,
  }));
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ subtitle: expect.stringContaining("保留原有分支") }));
  fireEvent.click(row("aaaaaaa").getByRole("button", { name: "更新并重启" }));
  await waitFor(() => expect(apply).toHaveBeenCalledWith({
    mode: "commit", branch: "dev", ref: "", strategy: "safe", restart: true,
  }));
});

it("uses neutral actions when the backend does not know graph ancestry or a different branch is selected", async () => {
  mocks.status.mockResolvedValue({
    deployment_mode: "dev_clone", git_available: true, update_track: "branch", update_branch: "dev",
    current_branch: "main", restart_available: true,
  });
  mocks.history.mockImplementation(({ mode }) => Promise.resolve(mode === "release"
    ? { mode: "release", items: [] }
    : { mode: "commit", branch: "dev", items: [
      { kind: "commit", ref: "aaaaaaa", short_ref: "aaaaaaa", relation: "descendant", is_latest: true },
      { kind: "commit", ref: "bbbbbbb", short_ref: "bbbbbbb" },
    ] }));
  panel("dev_clone");
  await screen.findByText("aaaaaaa");
  fireEvent.click(screen.getByRole("button", { name: "查看全部 2 条版本记录" }));
  expect(screen.getAllByRole("button", { name: "切换到此提交" })).toHaveLength(2);
  expect(screen.queryByRole("button", { name: "回退到此" })).toBeNull();
});
