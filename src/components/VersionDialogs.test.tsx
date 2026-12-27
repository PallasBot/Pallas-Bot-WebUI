// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import WebuiVersionDialog from "./WebuiVersionDialog";
import PluginVersionDialog from "./PluginVersionDialog";

const api = vi.hoisted(() => ({
  fetchWebuiVersions: vi.fn(),
  fetchPluginVersions: vi.fn(),
  fetchPluginVersionChangelog: vi.fn(),
  postUpdateApply: vi.fn(),
  updateOfficialExtensionAsync: vi.fn(),
}));
vi.mock("@/api/consoleApi", async (original) => ({
  ...(await original<typeof import("@/api/consoleApi")>()),
  ...api,
}));

function mount(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return render(node, { wrapper: Wrapper });
}
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function checkFooter(dialog: HTMLElement, actionLabel: string) {
  const footer = dialog.querySelector(".version-select-dialog__footer") as HTMLElement;
  const body = dialog.querySelector(".version-select-dialog__body") as HTMLElement;
  const actions = footer.querySelector(".version-select-dialog__actions") as HTMLElement;
  expect(body.nextElementSibling).toBe(footer);
  expect(within(actions).getAllByRole("button").map(button => button.textContent)).toEqual(["取消", actionLabel]);
  return footer;
}

it("keeps WebUI cancel and reinstall in one action group, with compatibility help outside the scrolling body", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockResolvedValue({
    repo: "test/webui", current_tag: "v1.0.1", versions: [
      {tag: "v1.0.1", compatible: true, current: true},
      {tag: "v1.0.0", compatible: true},
      {tag: "v0.1.0", compatible: false},
    ],
  });
  const close = vi.fn();
  mount(<WebuiVersionDialog open onOpenChange={close} />);
  await screen.findByRole("button", {name: "重新安装此版本"});
  const dialog = screen.getByRole("dialog");
  const footer = checkFooter(dialog, "重新安装此版本");
  expect(within(footer).getByText(/切换 WebUI 不会重启 Bot/)).toBeTruthy();
  expect(screen.queryByRole("radio", {name: /v0\.1\.0/})).toBeNull();
  await user.click(screen.getByRole("radio", {name: /v1\.0\.0/}));
  checkFooter(dialog, "切换至 v1.0.0");
  await user.click(within(footer).getByRole("button", {name: "取消"}));
  expect(close).toHaveBeenCalledWith(false);
  expect(api.postUpdateApply).not.toHaveBeenCalled();
});

it("keeps plugin lock and restart controls visible above the shared action group, retaining downgrade selection", async () => {
  const user = userEvent.setup();
  api.fetchPluginVersions.mockResolvedValue({
    installed: true, current_version: "4.0.30", bot_version: "4.6.0", versions: [
      {version: "4.0.30", installed: true, compatibility: "compatible"},
      {version: "4.0.29", downgrade: true, compatibility: "compatible"},
    ],
  });
  api.fetchPluginVersionChangelog.mockResolvedValue({markdown: "### 更新说明"});
  const close = vi.fn();
  mount(<PluginVersionDialog open onOpenChange={close} kind="official" id="test" title="测试插件" restartAvailable />);
  await screen.findByRole("button", {name: "重新安装 4.0.30"});
  const dialog = screen.getByRole("dialog");
  const footer = checkFooter(dialog, "重新安装 4.0.30");
  await user.click(screen.getByRole("radio", {name: /4\.0\.29/}));
  checkFooter(dialog, "降级至 4.0.29");
  expect(within(footer).getByRole("checkbox", {name: "安装后锁定此版本"}).getAttribute("aria-checked")).toBe("true");
  const restart = within(footer).getByRole("checkbox", {name: "完成后重启 Bot"});
  await user.click(restart);
  expect(restart.getAttribute("aria-checked")).toBe("true");
  await user.click(within(footer).getByRole("button", {name: "取消"}));
  expect(close).toHaveBeenCalledWith(false);
  expect(api.updateOfficialExtensionAsync).not.toHaveBeenCalled();
});

const devTag = "dev-0123456789abcdef0123456789abcdef01234567";
const oldDevTag = "dev-9876543210abcdef9876543210abcdef98765432";
const stableCatalog = {
  repo: "test/webui",
  current_tag: devTag,
  versions: [{ tag: "v1.0.2", compatible: true }],
};

it("shows pending versions before compatibility checks finish and blocks unverified installs", async () => {
  let finish!: (result: unknown) => void;
  api.fetchWebuiVersions.mockResolvedValueOnce({
    ...stableCatalog, next_batch: 0, versions: [{ tag: "v1.0.2", pending: true, compatible: false }],
  }).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  mount(<WebuiVersionDialog open onOpenChange={vi.fn()} />);
  const pending = await screen.findByRole("radio", { name: /v1\.0\.2/ });
  expect((pending as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByText("正在验证兼容性")).toBeTruthy();
  finish({ ...stableCatalog, next_batch: null });
  await screen.findByRole("button", { name: "切换至 v1.0.2" });
  expect(api.postUpdateApply).not.toHaveBeenCalled();
});

it("defaults to stable and can roll back from an installed development build without sending a channel", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockResolvedValue(stableCatalog);
  api.postUpdateApply.mockRejectedValue(new Error("测试终止安装"));
  mount(<WebuiVersionDialog open onOpenChange={vi.fn()} />);

  expect(screen.getByRole("tab", { name: "正式版" }).getAttribute("aria-selected")).toBe("true");
  await user.click(await screen.findByRole("button", { name: "切换至 v1.0.2" }));
  expect(screen.getByText("当前安装 开发版 01234567")).toBeTruthy();
  expect(api.fetchWebuiVersions).toHaveBeenCalledWith(20, "stable", -1);
  expect(api.postUpdateApply).toHaveBeenCalledWith("v1.0.2");
  await screen.findByText("测试终止安装");
});

it("does not offer an install if an old Bot silently ignores the development channel", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockResolvedValue(stableCatalog);
  mount(<WebuiVersionDialog open onOpenChange={vi.fn()} />);
  await screen.findByRole("radio", { name: /v1\.0\.2/ });
  await user.click(screen.getByRole("tab", { name: "开发版" }));
  expect((await screen.findByRole("alert")).textContent).toContain("当前 Bot 不支持开发版频道");
  expect(api.fetchWebuiVersions).toHaveBeenLastCalledWith(20, "dev", -1);
  expect(screen.queryByRole("radio")).toBeNull();
  expect((screen.getByRole("button", { name: "选择版本" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.postUpdateApply).not.toHaveBeenCalled();
});

it("uses compact development labels, sends the full immutable tag and resets selections between channels", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockImplementation((_limit, channel) => Promise.resolve(
    channel === "dev" ? {
      ...stableCatalog,
      channel: "dev",
      current_tag: "v1.0.2",
      versions: [
        { tag: devTag, compatible: true, published_at: "2026-12-21T02:33:00Z" },
        { tag: oldDevTag, compatible: true },
        { tag: "dev-latest", compatible: true },
        { tag: "v1.0.1", compatible: true },
        { tag: "dev-cccccccccccccccccccccccccccccccccccccccc", compatible: false, reason: "需要更新 Bot" },
      ],
    } : { ...stableCatalog, current_tag: "v1.0.2" },
  ));
  api.postUpdateApply.mockRejectedValue(new Error("测试终止安装"));
  const close = vi.fn();
  const view = mount(<WebuiVersionDialog open onOpenChange={close} />);
  await screen.findByRole("button", { name: "切换至 v1.0.2" });
  await user.click(screen.getByRole("tab", { name: "开发版" }));
  const devRow = await screen.findByRole("radio", { name: /01234567/ });
  expect(devRow.textContent).toMatch(/2026-12-21.*兼容当前 Bot/);
  expect(screen.getAllByRole("radio")).toHaveLength(2);
  expect(screen.queryByText(devTag)).toBeNull();
  const incompatibleOnly = screen.getByRole("checkbox", { name: "仅显示兼容版本" });
  await user.click(incompatibleOnly);
  expect((screen.getByRole("radio", { name: /cccccccc/ }) as HTMLButtonElement).disabled).toBe(true);

  await user.click(screen.getByRole("radio", { name: /98765432/ }));
  await user.click(screen.getByRole("tab", { name: "正式版" }));
  await screen.findByRole("button", { name: "切换至 v1.0.2" });
  expect(screen.queryByRole("radio", { name: /98765432/ })).toBeNull();

  await user.click(screen.getByRole("tab", { name: "开发版" }));
  await user.click(await screen.findByRole("button", { name: "切换至 开发版 01234567" }));
  expect(api.postUpdateApply).toHaveBeenCalledExactlyOnceWith(devTag, "dev");
  await screen.findByText("测试终止安装");
  view.rerender(<WebuiVersionDialog open={false} onOpenChange={close} />);
  view.rerender(<WebuiVersionDialog open onOpenChange={close} />);
  expect(await screen.findByRole("tab", { name: "正式版", selected: true })).toBeTruthy();
});

it("expands only the clicked WebUI version inline without applying the update", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockResolvedValue({
    ...stableCatalog,
    versions: [
      { tag: "v1.0.2", compatible: true, notes: "## 新版改进\n\n- 修正列表" },
      { tag: "v1.0.1", compatible: true, notes: "> [!IMPORTANT]\n> 先更新 Bot" },
      { tag: "v1.0.0", compatible: false, reason: "需要更新 Bot", notes: "旧版说明" },
      { tag: "v0.9.9", compatible: true, notes: "  " },
    ],
  });
  mount(<WebuiVersionDialog open onOpenChange={vi.fn()} />);
  const latest = await screen.findByRole("radio", { name: /v1\.0\.2/ });
  const expand = screen.getByRole("button", { name: "v1.0.2 更新内容" });
  expect(expand.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("新版改进")).toBeNull();

  await user.click(latest);
  const heading = await screen.findByRole("heading", { name: "新版改进" });
  const notes = document.getElementById(expand.getAttribute("aria-controls")!);
  expect(notes?.contains(heading)).toBe(true);
  expect(notes?.parentElement?.contains(latest)).toBe(true);
  expect(expand.getAttribute("aria-expanded")).toBe("true");

  await user.click(screen.getByRole("radio", { name: /v1\.0\.1/ }));
  const alertText = await screen.findByText("先更新 Bot");
  expect(alertText.closest(".readme-alert--important")).not.toBeNull();
  expect(screen.queryByText("新版改进")).toBeNull();
  const footer = checkFooter(screen.getByRole("dialog"), "切换至 v1.0.1");

  const compatible = screen.getByRole("checkbox", { name: "仅显示兼容版本" });
  await user.click(compatible);
  expect((screen.getByRole("radio", { name: /v1\.0\.0/ }) as HTMLButtonElement).disabled).toBe(true);
  const oldNotes = screen.getByRole("button", { name: "v1.0.0 更新内容" });
  await user.click(oldNotes);
  expect(await screen.findByText("旧版说明")).toBeTruthy();
  expect(within(footer).getByRole("button", { name: "切换至 v1.0.1" })).toBeTruthy();
  await user.click(compatible);
  expect(screen.queryByText("旧版说明")).toBeNull();
  await user.click(screen.getByRole("button", { name: "v0.9.9 更新内容" }));
  expect(screen.getByText("暂无更新说明")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "v0.9.9 更新内容" }));
  expect(screen.queryByText("暂无更新说明")).toBeNull();
  expect(api.fetchWebuiVersions).toHaveBeenCalledTimes(1);
  expect(api.postUpdateApply).not.toHaveBeenCalled();
});

it("shows the correct development release notes and closes them when switching channels", async () => {
  const user = userEvent.setup();
  api.fetchWebuiVersions.mockImplementation((_limit, channel) => Promise.resolve(
    channel === "dev" ? {
      ...stableCatalog,
      channel: "dev",
      versions: [{ tag: devTag, compatible: true, notes: "本次开发版提交" }],
    } : stableCatalog,
  ));
  mount(<WebuiVersionDialog open onOpenChange={vi.fn()} />);
  await screen.findByRole("radio", { name: /v1\.0\.2/ });
  await user.click(screen.getByRole("tab", { name: "开发版" }));
  await user.click(await screen.findByRole("radio", { name: /01234567/ }));
  expect(await screen.findByText("本次开发版提交")).toBeTruthy();
  await user.click(screen.getByRole("tab", { name: "正式版" }));
  await user.click(screen.getByRole("tab", { name: "开发版" }));
  expect((await screen.findByRole("button", { name: "开发版 01234567 更新内容" })).getAttribute("aria-expanded")).toBe("false");
  expect(api.postUpdateApply).not.toHaveBeenCalled();
});
