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
  return render(<QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>{node}</QueryClientProvider>);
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
