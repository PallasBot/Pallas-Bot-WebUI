// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { useState } from "react";
import { DraftProtectionProvider, useDraftProtection } from "@/components/DraftProtection";
import AppShell from "@/layout/AppShell";
import { writePrefs, writeSidebarCollapsed } from "@/theme/applyShellTheme";
import { AI_OBSERVATION_SECTIONS } from "@/config/aiObservationSections";

const api = vi.hoisted(() => ({
  fetchHealth: vi.fn(),
  fetchCommunityPluginStore: vi.fn(),
  fetchOfficialExtensions: vi.fn(),
  fetchUpdateCheckAll: vi.fn(),
  fetchWebuiAutoUpdateStatus: vi.fn(),
  fetchAiInstallStatus: vi.fn(),
  fetchShardObservability: vi.fn(),
  fetchSystemRestartAvailability: vi.fn(),
  postSystemRestart: vi.fn(),
  fetchConfigIndex: vi.fn(),
}));

vi.mock("@/api/http", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/api/http")>();
  return { ...original, http: { ...original.http, get: (...args: unknown[]) => api.fetchConfigIndex(...args) } };
});
vi.mock("@/api/uiPreferences", () => ({ fetchUiPreferences: async () => { throw Object.assign(new Error("unsupported"), { isAxiosError: true, response: { status: 404 } }); } }));
vi.mock("@/api/health", () => ({ fetchHealth: api.fetchHealth }));
vi.mock("@/api/console", () => ({ fetchPlugins: async () => [], fetchAiInstallStatus: api.fetchAiInstallStatus }));
vi.mock("@/api/fullConsole", () => ({
  fetchCommunityPluginStore: api.fetchCommunityPluginStore,
  fetchOfficialExtensions: api.fetchOfficialExtensions,
  fetchUpdateCheckAll: api.fetchUpdateCheckAll,
  fetchWebuiAutoUpdateStatus: api.fetchWebuiAutoUpdateStatus,
  fetchShardObservability: api.fetchShardObservability,
  fetchSystemRestartAvailability: api.fetchSystemRestartAvailability,
  postSystemRestart: api.postSystemRestart,
}));
vi.mock("@/utils/prefetchConsoleShell", () => ({ prefetchConsoleShell: vi.fn() }));

let shellNarrow = true;
let dockVisible = true;
const mediaListeners = new Set<(event: MediaQueryListEvent) => void>();

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

HTMLElement.prototype.scrollIntoView = vi.fn();

function setDockVisible(next: boolean) {
  dockVisible = next;
  for (const listener of mediaListeners) {
    listener({ matches: next, media: "(width < 48rem) and (min-height: 540px)" } as MediaQueryListEvent);
  }
}

function setShellNarrow(next: boolean) {
  shellNarrow = next;
  for (const listener of mediaListeners) {
    listener({ matches: next, media: "(width < 64rem)" } as MediaQueryListEvent);
  }
}

function DirtyPluginsRoute() {
  const [dirty, setDirty] = useState(false);
  useDraftProtection(dirty);
  return (
    <>
      <h1>Plugins route</h1>
      <input aria-label="原页面输入框" />
      <button type="button" onClick={() => setDirty(true)}>标记草稿</button>
      {dirty ? <output>保留的草稿</output> : null}
    </>
  );
}

function renderShell(path = "/plugins") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{
      path: "/",
      element: <DraftProtectionProvider><AppShell /></DraftProtectionProvider>,
      children: [
        { path: "plugins", element: <DirtyPluginsRoute /> },
        { path: "plugins/:name", element: <h1>Plugin detail route</h1> },
        { path: "instances", element: <h1>Instances route</h1> },
        { path: "blacklist", element: <h1>Blacklist route</h1> },
        { path: "database", element: <h1>Database route</h1> },
        { path: "logs", element: <h1>Logs route</h1> },
        { path: "repeater", element: <h1>Repeater route</h1> },
        { path: "tasks", element: <h1>Tasks route</h1> },
        { path: "log-errors", element: <h1>Log errors route</h1> },
        { index: true, element: <h1>Dashboard route</h1> },
        { path: "ai/:section", element: <h1>AI observation route</h1> },
        { path: "ai/config/:section", element: <h1>AI configuration route</h1> },
      ],
    }],
    { initialEntries: [path] },
  );
  const result = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...result, queryClient, router };
}

beforeEach(() => {
  vi.stubGlobal("__WEBUI_VERSION__", "test-version");
  vi.stubGlobal("ResizeObserver", ResizeObserverMock);
  shellNarrow = true;
  dockVisible = true;
  mediaListeners.clear();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn((media: string) => ({
      media,
      get matches() { return media === "(width < 64rem)" ? shellNarrow : media === "(width < 48rem) and (min-height: 540px)" ? dockVisible : false; },
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => mediaListeners.add(listener),
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => mediaListeners.delete(listener),
    })),
  });
  api.fetchHealth.mockResolvedValue({ ok: true, version: "fixture" });
  api.fetchCommunityPluginStore.mockResolvedValue({ plugins: [] });
  api.fetchOfficialExtensions.mockResolvedValue([]);
  api.fetchUpdateCheckAll.mockResolvedValue({});
  api.fetchWebuiAutoUpdateStatus.mockResolvedValue({});
  api.fetchAiInstallStatus.mockResolvedValue({});
  api.fetchShardObservability.mockResolvedValue({ sharded: false });
  api.fetchSystemRestartAvailability.mockResolvedValue({ restart_available: true, deployment_mode: "venv" });
  api.postSystemRestart.mockResolvedValue({ message: "scheduled" });
  api.fetchConfigIndex.mockResolvedValue({ data: { ok: true, data: { complete: true, fields: [{
    scope: "plugin", source: "greeting", source_label: "牛牛欢迎", name: "enable_kick_ban", label: "被踢出群时加入黑名单",
    description: "被移出群后自动拉黑", env_key: "ENABLE_KICK_BAN", group: "", surface: "",
  }] } } });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("pauses regular notices on AI pages and resumes them when returning", async () => {
  const { router } = renderShell("/ai/learning");
  await waitFor(() => expect(api.fetchHealth).toHaveBeenCalled());
  expect(api.fetchWebuiAutoUpdateStatus).not.toHaveBeenCalled();
  expect(api.fetchAiInstallStatus).not.toHaveBeenCalled();

  await act(async () => { await router.navigate("/plugins"); });
  await waitFor(() => expect(api.fetchWebuiAutoUpdateStatus).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(api.fetchAiInstallStatus).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(api.fetchUpdateCheckAll).toHaveBeenCalledTimes(1), { timeout: 3_000 });
  expect(api.fetchCommunityPluginStore).toHaveBeenCalledTimes(1);
  expect(api.fetchOfficialExtensions).toHaveBeenCalledTimes(1);
});

it("traps menu focus, closes on Escape/backdrop, restores focus and releases modal effects on unmount", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const result = renderShell();
  const trigger = screen.getByRole("button", { name: "打开菜单" });

  await user.click(trigger);
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  expect(menu.contains(document.activeElement)).toBe(true);
  for (let i = 0; i < 20; i++) {
    await user.tab();
    expect(menu.contains(document.activeElement)).toBe(true);
  }

  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  expect(document.activeElement).toBe(trigger);
  expect(result.container.getAttribute("aria-hidden")).not.toBe("true");

  await user.click(trigger);
  await screen.findByRole("dialog", { name: "主导航" });
  await user.click(document.querySelector(".shell-mobile-nav__backdrop")!);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  expect(document.activeElement).toBe(trigger);

  await user.click(trigger);
  await screen.findByRole("dialog", { name: "主导航" });
  result.unmount();
  expect(document.body.style.pointerEvents).not.toBe("none");
  expect(result.container.getAttribute("aria-hidden")).not.toBe("true");
});

it("cleans up the open drawer when the shell crosses back to desktop width", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const result = renderShell();
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  await screen.findByRole("dialog", { name: "主导航" });

  setShellNarrow(false);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  expect(document.body.style.pointerEvents).not.toBe("none");
  expect(result.container.getAttribute("aria-hidden")).not.toBe("true");
});

it("keeps one usable dirty-route confirmation when leaving from the drawer", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell();
  await user.click(screen.getByRole("button", { name: "标记草稿" }));
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(menu).getByRole("link", { name: "数据库实例" }));

  const confirm = await screen.findByRole("alertdialog");
  expect(confirm.textContent).toContain("有未保存的配置草稿");
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  for (let i = 0; i < 4; i++) {
    await user.tab();
    expect(confirm.contains(document.activeElement)).toBe(true);
  }
  await user.click(within(confirm).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(router.state.location.pathname).toBe("/plugins");
  expect(screen.getByText("保留的草稿")).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const reopened = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(reopened).getByRole("link", { name: "数据库实例" }));
  await user.click(await screen.findByRole("button", { name: "不保存并离开" }));
  await screen.findByRole("heading", { name: "Instances route" });
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("closes the drawer before the restart confirmation", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { queryClient } = renderShell();
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(menu).getByRole("button", { name: "重启 Bot" }));

  const confirm = await screen.findByRole("alertdialog");
  expect(confirm.textContent).toContain("重启 Bot");
  expect(menu.isConnected).toBe(false);
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  for (let i = 0; i < 4; i++) {
    await user.tab();
    expect(confirm.contains(document.activeElement)).toBe(true);
  }
  await user.click(within(confirm).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull();
  expect(api.postSystemRestart).not.toHaveBeenCalled();
  queryClient.clear();
});

it("marks stale successful health data as expired after a background failure and recovers", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  api.fetchHealth
    .mockResolvedValueOnce({ ok: true, version: "fixture" })
    .mockRejectedValueOnce(new Error("503 fixture"))
    .mockResolvedValueOnce({ ok: true, version: "fixture" });
  const { queryClient } = renderShell();
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  let menu = await screen.findByRole("dialog", { name: "主导航" });
  await within(menu).findByText("已连接");

  await queryClient.refetchQueries({ queryKey: ["health"] });
  await within(menu).findByText("连接状态未知");
  expect(queryClient.getQueryData<{ ok: boolean }>(["health"])?.ok).toBe(true);

  await queryClient.refetchQueries({ queryKey: ["health"] });
  menu = screen.getByRole("dialog", { name: "主导航" });
  await within(menu).findByText("已连接");
});

it("opens searchable navigation with Ctrl+K and restores the mobile entry after routing", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell();
  const trigger = screen.getByRole("button", { name: "打开菜单" });
  trigger.focus();

  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const dialog = await screen.findByRole("dialog", { name: "全局搜索" });
  const search = within(dialog).getByRole("combobox", { name: "全局搜索" });
  await user.type(search, "数据库");
  // Exact page names are ranked first.
  await user.keyboard("{Enter}");

  await waitFor(() => expect(router.state.location.pathname).toBe("/database"));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "全局搜索" })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

it.each(["input", "textarea", "select", "contenteditable"])(
  "does not steal Ctrl+K from an editable %s",
  (kind) => {
    const { container } = renderShell();
    let editor: HTMLElement;
    if (kind === "input") {
      editor = screen.getByRole("textbox", { name: "原页面输入框" });
    } else {
      editor = document.createElement(kind === "textarea" ? "textarea" : kind === "select" ? "select" : "div");
      if (kind === "contenteditable") editor.setAttribute("contenteditable", "true");
      container.append(editor);
    }
    editor.focus();

    const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
    editor.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(screen.queryByRole("dialog", { name: "全局搜索" })).toBeNull();
  },
);

it.each(["dialog", "alertdialog"])(
  "does not steal Ctrl+K while another %s is open with body focus",
  (role) => {
    const { container } = renderShell();
    const otherDialog = document.createElement("div");
    otherDialog.setAttribute("role", role);
    otherDialog.setAttribute("aria-modal", "true");
    container.append(otherDialog);
    document.body.focus();

    const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(screen.queryByRole("dialog", { name: "全局搜索" })).toBeNull();
  },
);

it.each(["Ctrl+K", "Escape"])("restores the original focus target after quick-nav closes with %s", async (closeKey) => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  const trigger = screen.getByRole("button", { name: "打开菜单" });
  trigger.focus();

  fireEvent.keyDown(trigger, { key: "k", ctrlKey: true });
  const search = await screen.findByRole("combobox", { name: "全局搜索" });
  expect(document.activeElement).toBe(search);

  if (closeKey === "Ctrl+K") {
    fireEvent.keyDown(search, { key: "k", ctrlKey: true });
  } else {
    await user.keyboard("{Escape}");
  }

  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(screen.queryByRole("combobox", { name: "全局搜索" })).toBeNull();
});

it("uses the current quick-navigation trigger if its original focus target disappears", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  const mobileTrigger = screen.getByRole("button", { name: "打开菜单" });
  mobileTrigger.focus();

  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  await screen.findByRole("combobox", { name: "全局搜索" });
  act(() => setShellNarrow(false));
  const desktopTrigger = document.querySelector<HTMLButtonElement>(".shell__quick-nav-trigger");
  if (!desktopTrigger) throw new Error("Desktop quick-navigation trigger was not rendered");
  expect(mobileTrigger.isConnected).toBe(false);

  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(desktopTrigger));
});

it("keeps a dirty config draft behind quick-nav route confirmation", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell();
  await user.click(screen.getByRole("button", { name: "标记草稿" }));

  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const search = await screen.findByRole("combobox", { name: "全局搜索" });
  await user.type(search, "数据库");
  await user.keyboard("{ArrowDown}{Enter}");

  const confirm = await screen.findByRole("alertdialog");
  expect(router.state.location.pathname).toBe("/plugins");
  expect(confirm.textContent).toContain("有未保存的配置草稿");
  await user.click(within(confirm).getByRole("button", { name: "取消" }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(router.state.location.pathname).toBe("/plugins");
  expect(screen.getByText("保留的草稿")).toBeTruthy();
});

it("offers exactly one global search in the dock and retains the drawer shortcut", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  const menuButton = screen.getByRole("button", { name: "打开菜单" });
  const searchEntry = screen.getByRole("button", { name: "全局搜索" });
  expect(screen.getByRole("navigation", { name: "底部导航" }).contains(searchEntry)).toBe(true);
  expect(document.querySelector('.shell__mobile-topbar [aria-label="全局搜索"]')).toBeNull();
  expect(screen.queryByRole("button", { name: "打开快速导航" })).toBeNull();
  await user.click(menuButton);
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(menu).getByRole("button", { name: "打开快速导航" }));
  await screen.findByRole("combobox", { name: "全局搜索" });
  expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(menuButton));
});

it("moves search back to the top bar on tablets and short landscape and restores the dock after resizing", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  const bottom = screen.getByRole("button", { name: "全局搜索" });
  await user.click(bottom);
  await screen.findByRole("combobox", { name: "全局搜索" });
  act(() => setDockVisible(false));
  expect(screen.queryByRole("navigation", { name: "底部导航" })).toBeNull();
  await user.keyboard("{Escape}");
  const top = screen.getByRole("button", { name: "全局搜索" });
  expect(top.closest(".shell__mobile-topbar")).not.toBeNull();
  await user.click(top);
  await screen.findByRole("combobox", { name: "全局搜索" });
  await user.keyboard("{Escape}");
  act(() => setDockVisible(true));
  expect(screen.getByRole("navigation", { name: "底部导航" }).contains(screen.getByRole("button", { name: "全局搜索" }))).toBe(true);
});

it("offers a visible desktop quick-navigation entry", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  act(() => setShellNarrow(false));
  const trigger = await screen.findByRole("button", { name: "打开快速导航" });

  await user.click(trigger);
  expect(await screen.findByRole("combobox", { name: "全局搜索" })).not.toBeNull();
});

it("offers three direct shortcuts, More and independent search", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell();
  const nav = within(screen.getByRole("navigation", { name: "底部导航" }));
  expect(nav.getAllByRole("link").map((link) => link.textContent)).toEqual(["仪表盘", "任务", "AI 观测"]);
  const more = nav.getByRole("button", { name: "更多" });
  expect(more.getAttribute("aria-current")).toBe("location");
  expect(nav.queryByRole("link", { name: "插件列表" })).toBeNull();
  expect(nav.queryByRole("link", { name: "日志" })).toBeNull();

  for (const [label, path] of [["任务", "/tasks"], ["AI 观测", "/ai/overview"], ["仪表盘", "/"]]) {
    const link = nav.getByRole("link", { name: label });
    await user.click(link);
    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(more.getAttribute("aria-current")).toBeNull();
  }
});

it("selects AI observation without also selecting the independent Tasks shortcut", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/tasks?bot=10001&group=20002&scene=group_chat");
  const nav = within(screen.getByRole("navigation", { name: "底部导航" }));
  const task = nav.getByRole("link", { name: "任务" });
  const observation = nav.getByRole("link", { name: "AI 观测" });
  const more = nav.getByRole("button", { name: "更多" });
  expect(task.getAttribute("aria-current")).toBe("page");
  expect(observation.getAttribute("aria-current")).toBeNull();
  await user.click(observation);
  expect(router.state.location.pathname + router.state.location.search).toBe("/ai/overview");
  expect(task.getAttribute("aria-current")).toBeNull();
  expect(observation.getAttribute("aria-current")).toBe("page");

  for (const path of ["/ai/logs", "/ai/statistics", "/ai/session", "/ai/diagnostics"]) {
    await act(async () => { await router.navigate(path); });
    expect(observation.getAttribute("aria-current")).toBe("location");
    expect(task.getAttribute("aria-current")).toBeNull();
    expect(more.getAttribute("aria-current")).toBeNull();
  }
  await user.click(more);
  const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
  await user.click(drawer.getByRole("link", { name: "运行日志" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/logs"));
  expect(observation.getAttribute("aria-current")).toBeNull();
  expect(more.getAttribute("aria-current")).toBe("location");
});

it("opens the same navigation drawer from More and restores keyboard focus to More", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell("/ai/learning");
  const more = within(screen.getByRole("navigation", { name: "底部导航" })).getByRole("button", { name: "更多" });
  expect(more.getAttribute("aria-current")).toBe("location");
  more.focus();
  await user.keyboard("{Enter}");
  const drawer = await screen.findByRole("dialog", { name: "主导航" });
  expect(more.getAttribute("aria-expanded")).toBe("true");
  expect(within(drawer).getByRole("link", { name: "插件列表" })).toBeTruthy();
  expect(within(drawer).getByRole("link", { name: "AI 工作区" })).toBeTruthy();
  expect(within(drawer).getByRole("link", { name: "回复诊断" })).toBeTruthy();
  expect(within(drawer).getByRole("link", { name: "运行日志" })).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(more));
  expect(more.getAttribute("aria-expanded")).toBe("false");

  await user.click(more);
  const reopened = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(reopened).getByRole("link", { name: "插件列表" }));
  await screen.findByRole("heading", { name: "Plugins route" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  await user.click(more);
  const regular = within(await screen.findByRole("dialog", { name: "主导航" }));
  expect(regular.getAllByRole("link", { name: "插件列表" })).toHaveLength(1);
  expect(regular.getAllByRole("link", { name: "运行日志" })).toHaveLength(1);
  await user.click(regular.getByRole("link", { name: "AI 工作区" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  expect(more.getAttribute("aria-current")).toBe("location");
});

it("returns from quick navigation to More when the drawer was opened by More", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell();
  const more = within(screen.getByRole("navigation", { name: "底部导航" })).getByRole("button", { name: "更多" });
  await user.click(more);
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  await user.click(within(menu).getByRole("button", { name: "打开快速导航" }));
  await screen.findByRole("combobox", { name: "全局搜索" });
  await user.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(more));
});

it("keeps the current AI scope on the Tasks shortcut", async () => {
  const user = userEvent.setup();
  const { router } = renderShell("/ai/learning?bot=10001&group=20002&scene=group_chat");
  const nav = within(screen.getByRole("navigation", { name: "底部导航" }));
  await user.click(nav.getByRole("link", { name: "任务" }));
  expect(router.state.location.pathname).toBe("/tasks");
  expect(router.state.location.search).toBe("?bot=10001&group=20002&scene=group_chat");
  expect(nav.getByRole("link", { name: "任务" }).getAttribute("aria-current")).toBe("page");
});

it("hides the mobile bottom tab bar on desktop width", async () => {
  renderShell();
  expect(screen.getByRole("navigation", { name: "底部导航" })).toBeTruthy();
  act(() => setShellNarrow(false));
  await waitFor(() => expect(screen.queryByRole("navigation", { name: "底部导航" })).toBeNull());
});

it("updates document.title to follow the current navigation entry", async () => {
  renderShell("/plugins");
  await waitFor(() => expect(document.title).toBe("插件列表 · 控制台"));
});

it.each(AI_OBSERVATION_SECTIONS.filter(({ id }) => id !== "tasks"))("reuses the AI workspace navigation for $id in the drawer and on desktop", async ({ id, label, path }) => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell(path);
  const linkLabel = id === "session" ? "会话记录" : id === "logs" ? "运行概览" : label;
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const mobile = within(await screen.findByRole("dialog", { name: "主导航" }));
  const ai = within(mobile.getByRole("navigation", { name: "AI 工作区" }));
  expect(ai.getByRole("link", { name: linkLabel }).getAttribute("aria-current")).toBe("page");
  expect(mobile.getByRole("link", { name: "常规" })).toBeTruthy();
  expect(ai.queryByRole("link", { name: "插件列表" })).toBeNull();

  act(() => setShellNarrow(false));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
  expect(within(screen.getByRole("navigation", { name: "AI 工作区" })).getByRole("link", {
    name: linkLabel,
  }).getAttribute("aria-current")).toBe("page");
});

it("opens the independent Tasks entry in the regular workspace menu", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/repeater");
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
  await user.click(drawer.getByRole("link", { name: "任务" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/tasks"));
});

it("switches AI workspace sections and returns to the normal menu", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/ai/config/dialogue?panel=search");
  const open = async () => {
    await user.click(screen.getByRole("button", { name: "打开菜单" }));
    const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
    return within(drawer.getByRole("navigation", { name: "AI 工作区" }));
  };
  let ai = await open();
  expect(ai.getByRole("link", { name: "AI 配置" }).getAttribute("aria-current")).toBe("page");
  await user.click(ai.getByRole("link", { name: "学习" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/ai/learning"));
  expect(router.state.location.search).toBe("");
  expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull();
  ai = await open();
  expect(ai.getByRole("link", { name: "学习" }).getAttribute("aria-current")).toBe("page");
  await user.click(screen.getByRole("link", { name: "常规" }));
  await screen.findByRole("heading", { name: "Dashboard route" });
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
  const nav = within(drawer.getByRole("navigation", { name: "主导航" }));
  expect(nav.getByRole("link", { name: "插件列表" })).toBeTruthy();
  expect(nav.queryByRole("link", { name: "AI 配置" })).toBeNull();
});

it("carries the account without a stale group from the sessions page", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/ai/session?bot=10001&group=20002&scene=group_chat&debug=old");
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const dialog = within(await screen.findByRole("dialog", { name: "主导航" }));
  await user.click(dialog.getByRole("link", { name: "回复诊断" }));
  expect(router.state.location.pathname).toBe("/ai/diagnostics");
  expect(router.state.location.search).toBe("?bot=10001");
});


it("opens learning from sessions without inheriting a stale group", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/ai/session?bot=10001&group=20002&scene=group_chat");
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
  await user.click(drawer.getByRole("link", { name: "学习" }));
  expect(router.state.location.pathname).toBe("/ai/learning");
  expect(router.state.location.search).toBe("?bot=10001");
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const nav = within(await screen.findByRole("dialog", { name: "主导航" }));
  expect(nav.getByRole("link", { name: "学习" }).getAttribute("aria-current")).toBe("page");
  expect(nav.getByRole("link", { name: "回复诊断" }).getAttribute("aria-current")).toBeNull();
  await user.click(nav.getByRole("link", { name: "记忆" }));
  expect(router.state.location.pathname).toBe("/ai/memory");
  expect(router.state.location.search).toBe("?bot=10001");
});


it("keeps desktop sidebar fold and expand actions available with the paired panel icons", async () => {
  const user = userEvent.setup();
  setShellNarrow(false);
  writeSidebarCollapsed(false);
  renderShell();
  try {
    const collapse = await screen.findByRole("button", { name: "收起侧边栏" });
    expect(collapse.querySelector("svg")).not.toBeNull();
    expect(collapse.getAttribute("aria-expanded")).toBe("true");
    collapse.focus();
    for (let i = 0; i < 10; i++) {
      await user.keyboard("{Enter}");
      expect(screen.getByRole("button", { name: i % 2 === 0 ? "展开侧边栏" : "收起侧边栏" })).toBe(collapse);
      expect(collapse.getAttribute("aria-expanded")).toBe(i % 2 === 0 ? "false" : "true");
      expect(document.activeElement).toBe(collapse);
    }
    expect(collapse.querySelector("svg")).not.toBeNull();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "展开侧边栏" })).toBe(collapse);
    act(() => setShellNarrow(true));
    act(() => setShellNarrow(false));
    expect(await screen.findByRole("button", { name: "展开侧边栏" })).not.toBeNull();
  } finally {
    writeSidebarCollapsed(false);
  }
});

it("always exposes one AI workspace entry in the drawer and restores the previous page in each workspace", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/plugins?filter=saved");
  const open = async () => {
    await user.click(screen.getByRole("button", { name: "打开菜单" }));
    return within(await screen.findByRole("dialog", { name: "主导航" }));
  };
  let drawer = await open();
  let mode = within(drawer.getByRole("group", { name: "切换工作区" }));
  expect(mode.getByRole("link", { name: "常规" }).getAttribute("aria-current")).toBe("location");
  expect(drawer.queryByRole("link", { name: "AI 观测" })).toBeNull();
  expect(drawer.getByRole("link", { name: "媒体" })).toBeTruthy();
  await user.click(mode.getByRole("link", { name: "AI 工作区" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/ai/config/provider"));
  drawer = await open();
  mode = within(drawer.getByRole("group", { name: "切换工作区" }));
  expect(mode.getByRole("link", { name: "AI 工作区" }).getAttribute("aria-current")).toBe("location");
  await user.click(drawer.getByRole("link", { name: "学习" }));
  drawer = await open();
  await user.click(drawer.getByRole("link", { name: "常规" }));
  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/plugins?filter=saved"));
  drawer = await open();
  await user.click(drawer.getByRole("link", { name: "AI 工作区" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/ai/learning"));
});

it("finds AI workspace pages and existing model names from quick navigation", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell("/ai/session?bot=10001&group=20002&scene=group_chat");
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const dialog = within(await screen.findByRole("dialog", { name: "全局搜索" }));
  const search = dialog.getByRole("combobox", { name: "全局搜索" });
  await user.type(search, "大模型配置");
  expect(dialog.getByRole("option", { name: /AI 配置/ })).toBeTruthy();
  await user.clear(search);
  await user.type(search, "学习");
  await user.click(dialog.getByRole("option", { name: /^学习 / }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/ai/learning"));
  expect(router.state.location.search).toBe("?bot=10001");
});

it("keeps global config and workspace links clean while returning to the last group", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const selection = "?bot=10001&group=20002&scene=group_chat";
  const { router } = renderShell(`/ai/learning${selection}&tab=jargon`);
  const open = async () => {
    await user.click(screen.getByRole("button", { name: "打开菜单" }));
    return within(await screen.findByRole("dialog", { name: "主导航" }));
  };
  let drawer = await open();
  await user.click(drawer.getByRole("link", { name: "AI 配置" }));
  expect(router.state.location.pathname + router.state.location.search).toBe("/ai/config/provider");
  drawer = await open();
  await user.click(drawer.getByRole("link", { name: "常规" }));
  drawer = await open();
  await user.click(drawer.getByRole("link", { name: "AI 工作区" }));
  expect(router.state.location.pathname + router.state.location.search).toBe("/ai/config/provider");
  drawer = await open();
  await user.click(drawer.getByRole("link", { name: "记忆" }));
  expect(router.state.location.pathname + router.state.location.search).toBe(`/ai/memory${selection}`);
});


it("keeps the logs area selected on a direct error archive link without a duplicate menu entry", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell("/log-errors");
  const bottom = screen.getByRole("navigation", { name: "底部导航" });
  expect(within(bottom).getByRole("button", { name: "更多" }).getAttribute("aria-current")).toBe("location");
  expect(document.title).toBe("日志报错 · 控制台");

  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const menu = await screen.findByRole("dialog", { name: "主导航" });
  expect(within(menu).queryByRole("link", { name: "日志报错" })).toBeNull();
  expect(within(menu).getByRole("link", { name: "运行日志" }).getAttribute("aria-current")).toBe("location");
  await user.keyboard("{Escape}");

  act(() => setShellNarrow(false));
  const desktop = await screen.findByRole("navigation", { name: "主导航" });
  expect(within(desktop).queryByRole("link", { name: "日志报错" })).toBeNull();
  expect(within(desktop).getByRole("link", { name: "运行日志" }).getAttribute("aria-current")).toBe("location");
});

it("updates sidebar layout instantly and preserves the last route with bottom switch", async () => {
  const user = userEvent.setup();
  setShellNarrow(false);
  const { router } = renderShell("/plugins?filter=saved");
  act(() => writePrefs({ sidebarLayout: "floating", sidebarWidth: "wide", workspaceSwitchMode: "bottom" }));
  try {
    const shell = document.querySelector(".shell");
    expect(shell?.getAttribute("data-sidebar-layout")).toBe("floating");
    expect(shell?.getAttribute("data-sidebar-width")).toBe("wide");
    await user.click(screen.getByRole("link", { name: "进入 AI 工作区" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/ai/config/provider"));
    await user.click(screen.getByRole("link", { name: "返回常规" }));
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/plugins?filter=saved"));
    act(() => setShellNarrow(true));
    await user.click(screen.getByRole("button", { name: "打开菜单" }));
    const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
    expect(drawer.getByRole("group", { name: "切换工作区" })).toBeTruthy();
  } finally {
    act(() => writePrefs({ sidebarLayout: "docked", sidebarWidth: "default", workspaceSwitchMode: "tabs" }));
  }
});

it("supports keyboard selection in the workspace dropdown", async () => {
  const user = userEvent.setup();
  setShellNarrow(false);
  writePrefs({ sidebarLayout: "line", workspaceSwitchMode: "dropdown" });
  const { router } = renderShell("/plugins");
  try {
    const trigger = screen.getByRole("button", { name: "切换工作区：常规" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const ai = await screen.findByRole("menuitem", { name: "AI 工作区" });
    expect(ai.classList.contains("gap-[8px]")).toBe(true);
    expect(screen.getByRole("menuitem", { name: "常规" }).classList.contains("gap-[8px]")).toBe(true);
    await user.click(ai);
    await waitFor(() => expect(router.state.location.pathname).toBe("/ai/config/provider"));
    expect(screen.getByRole("button", { name: "切换工作区：AI 工作区" })).toBeTruthy();
  } finally {
    act(() => writePrefs({ sidebarLayout: "docked", workspaceSwitchMode: "tabs" }));
  }
});


it("closes the mobile menu when the current page is selected again", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  renderShell("/plugins");
  await user.click(screen.getByRole("button", { name: "打开菜单" }));
  const drawer = within(await screen.findByRole("dialog", { name: "主导航" }));
  await user.click(drawer.getByRole("link", { name: "插件列表" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "主导航" })).toBeNull());
});

it("searches installed configuration metadata and routes to the relocated automatic blacklist rule", async () => {
  const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
  const { router } = renderShell();
  const entry = screen.getByRole("button", { name: "全局搜索" });
  await user.click(entry);
  const dialog = await screen.findByRole("dialog", { name: "全局搜索" });
  const search = within(dialog).getByRole("combobox", { name: "全局搜索" });
  expect(document.activeElement).toBe(search);
  await user.type(search, "被踢");
  const option = await within(dialog).findByRole("option", { name: /被踢出群时加入黑名单/ });
  expect(option.textContent).toContain("自动规则");
  expect(api.fetchConfigIndex.mock.calls.filter(([path]) => path === "/config-search-index")).toHaveLength(1);
  await user.click(option);
  await waitFor(() => expect(router.state.location.pathname).toBe("/blacklist"));
  expect(router.state.location.search).toBe("?tab=rules&field=enable_kick_ban");
});

it("switches theme without navigating and opens live logs from quick actions", async () => {
  writePrefs({ theme: "light" });
  const { router } = renderShell();
  fireEvent.keyDown(window, { key: "k", metaKey: true });
  fireEvent.click(await screen.findByText("切换到深色主题"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(router.state.location.pathname).toBe("/plugins");
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  fireEvent.click(await screen.findByText("打开实时日志"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/logs"));
});

it("finds cached installed plugins by display name and opens the plugin route", async () => {
  const { queryClient, router } = renderShell("/");
  queryClient.setQueryData(["plugins"], [{ name: "weather", metadata: { name: "天气预报" } }]);
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  fireEvent.change(await screen.findByRole("combobox"), { target: { value: "天气" } });
  fireEvent.click(await screen.findByText("天气预报"));
  await waitFor(() => expect(router.state.location.pathname).toBe("/plugins/weather"));
});

it("shows the full config match count and suggests narrowing capped results", async () => {
  const { queryClient } = renderShell();
  queryClient.setQueryData(["config-search-index"], {
    complete: true,
    fields: Array.from({ length: 81 }, (_, index) => ({
      scope: "core", source: "core", source_label: "核心", name: "field_" + index, label: "匹配字段" + index,
      description: "", env_key: "", group: "", surface: "",
    })),
  });
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  fireEvent.change(await screen.findByRole("combobox"), { target: { value: "匹配字段" } });
  expect(await screen.findByText("配置 · 81")).toBeTruthy();
  expect(screen.getAllByRole("option")).toHaveLength(80);
  expect(screen.getByText(/继续输入关键词缩小范围/)).toBeTruthy();
});
