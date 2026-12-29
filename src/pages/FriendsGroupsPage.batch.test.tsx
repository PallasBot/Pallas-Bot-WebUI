// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import FriendsGroupsPage from "@/pages/FriendsGroupsPage";

const api = vi.hoisted(() => ({
  fetchFriendList: vi.fn(),
  fetchGroupList: vi.fn(),
  fetchInstances: vi.fn(),
  fetchRequestOverview: vi.fn(),
  postRequestAction: vi.fn(),
  postRequestActionsBatch: vi.fn(),
}));

vi.mock("@/api/fullConsole", () => api);
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set() }) }));
vi.mock("@/hooks/useConsolePrefs", () => ({
  useConsolePrefs: () => ({ tablePageSize: 1, setTablePageSize: vi.fn() }),
}));
vi.mock("@/utils/botConnection", () => ({ accountHasNonebotBot: () => true }));
vi.mock("@/utils/botDisplay", () => ({
  botPickerRowsFromInstances: () => [{ self_id: "10001" }],
  botSelectDropdownLabel: (_nickname: string, id: string) => id,
  botSelectTriggerLabel: (_nickname: string, id: string) => id,
  botAccountFavoriteRank: () => 0,
}));
vi.mock("@/utils/consoleSocialCache", () => ({ requestOverviewToFriendOverview: (value: unknown) => value }));
vi.mock("@/components/BotAccountCombobox", () => ({
  default: ({ value, onValueChange, bots }: {
    value: string;
    onValueChange: (value: string) => void;
    bots: Array<{ id: string; nickname?: string }>;
  }) => (
    <select aria-label="当前 Bot 账号" value={value} onChange={(event) => onValueChange(event.target.value)}>
      <option value="__none__">请选择 Bot…</option>
      {bots.map((bot) => <option key={bot.id} value={bot.id}>{bot.nickname || bot.id}</option>)}
    </select>
  ),
}));

function renderPage(entry = "/friends-groups") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "*", element: <FriendsGroupsPage /> }], {
    initialEntries: [entry],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { queryClient, router };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it.each(["friend", "group"])("opens the dashboard Bot's %s requests", async (kind) => {
  api.fetchInstances.mockResolvedValue({ nonebot_bots: [], db_bot_configs: [{ account: 10001 }] });
  api.fetchFriendList.mockResolvedValue({ friends: [] });
  api.fetchGroupList.mockResolvedValue({ groups: [] });
  api.fetchRequestOverview.mockResolvedValue({ bots: [] });
  const panel = `friends-groups-${kind}-requests`;
  renderPage(`/friends-groups?self_id=10001#${panel}`);
  await waitFor(() => expect(api.fetchRequestOverview).toHaveBeenCalledWith({ selfId: 10001 }));
  expect(document.getElementById(panel)).not.toBeNull();
});

it("keeps cross-page request selection and explains it separately from list search", async () => {
  const user = userEvent.setup();
  api.fetchInstances.mockResolvedValue({ nonebot_bots: [], db_bot_configs: [{ account: 10001 }] });
  api.fetchFriendList.mockResolvedValue({ self_id: 10001, friends: [{ user_id: 33, nickname: "好友甲" }] });
  api.fetchGroupList.mockResolvedValue({ self_id: 10001, groups: [] });
  api.fetchRequestOverview.mockResolvedValue({
    bots: [{
      self_id: "10001",
      pending_friend_requests: [
        { user_id: 11, nickname: "申请者甲" },
        { user_id: 22, nickname: "申请者乙" },
      ],
      doubt_friend_requests: [],
      pending_group_requests: [],
    }],
  });
  api.postRequestActionsBatch.mockResolvedValue({ friends_ok: 0, friends_fail: 0, groups_ok: 0, groups_fail: 0 });
  renderPage();

  await user.selectOptions(screen.getByRole("combobox", { name: "当前 Bot 账号" }), "10001");
  await waitFor(() => expect(api.fetchRequestOverview).toHaveBeenCalled());
  const heading = screen.getByRole("heading", { name: "好友与群聊" });
  const masthead = heading.closest("header");
  expect(masthead).not.toBeNull();
  const refresh = within(masthead!).getByRole("button", { name: "刷新" });
  expect(within(masthead!).queryByRole("combobox", { name: "审批操作" })).toBeNull();
  await waitFor(() => expect((refresh as HTMLButtonElement).disabled).toBe(false));
  const overviewRequests = api.fetchRequestOverview.mock.calls.length;
  await user.click(refresh);
  await waitFor(() => expect(api.fetchRequestOverview.mock.calls.length).toBeGreaterThan(overviewRequests));
  const selectAll = await screen.findByRole("checkbox", { name: /全选当前 Bot 全部好友申请/ });
  await user.click(selectAll);

  expect(screen.getByText("全选所有页")).not.toBeNull();
  expect(screen.getByText(/已选 2 条/)).not.toBeNull();
  const search = screen.getByRole("searchbox", { name: "搜索好友…" });
  const kind = screen.getByRole("combobox", { name: "好友或群聊" });
  const approval = screen.getByRole("combobox", { name: "审批操作" });
  expect(search.compareDocumentPosition(kind) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(kind.compareDocumentPosition(approval) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  await user.click(within(document.getElementById("friends-groups-friend-requests")!).getByRole("button", { name: "下一页" }));
  expect(screen.getByText("申请者乙")).not.toBeNull();
  expect(screen.getByRole("checkbox", { name: "选择待确认好友申请 22" }).getAttribute("aria-checked")).toBe("true");

  await user.type(screen.getByRole("searchbox", { name: "搜索好友…" }), "无匹配好友");
  expect(screen.getByText("匹配 0 位 · 共 1 位")).toBeTruthy();
  expect(screen.getByText("申请者乙")).not.toBeNull();
  expect(screen.getByRole("checkbox", { name: "选择待确认好友申请 22" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByText(/已选 2 条/)).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "清除筛选" }));
  expect(screen.getByText("好友甲")).toBeTruthy();
  expect(screen.getByText(/已选 2 条/)).toBeTruthy();
});
