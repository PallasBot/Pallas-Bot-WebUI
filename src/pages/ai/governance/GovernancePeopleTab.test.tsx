// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lazy, Suspense, type ReactNode } from "react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
beforeAll(() => {
  globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
});

const apiMocks = vi.hoisted(() => ({
  fetchAgentPersonFacts: vi.fn(),
  saveAgentPersonFact: vi.fn(),
  fetchFriendList: vi.fn(),
  fetchConversationKernelRelationshipNotes: vi.fn(),
  postConversationKernelRelationshipNoteSetContent: vi.fn(),
  postConversationKernelRelationshipNoteSetAffinity: vi.fn(),
  postConversationKernelRelationshipNoteDelete: vi.fn(),
}));

vi.mock("@/api/agentPlatformApi", () => apiMocks);
vi.mock("@/api/console", () => apiMocks);
vi.mock("@/components/ConsoleSetupGuard", () => ({
  default: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("@/layout/AppShell", () => ({ default: () => <Outlet /> }));
vi.mock("@/pages/ai/AiObservationLayout", () => ({
  default: () => <main>观测占位</main>,
}));
vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => <div /> }));

const App = lazy(() => import("@/App"));

function renderRoute(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: "*", element: <Suspense fallback={null}><App /></Suspense> }],
    { initialEntries: [entry] },
  );
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, client };
}

const fullScope = "/ai/governance?bot=10001&group=20002&scene=group_chat&tab=people";
const botOnlyScope = "/ai/governance?bot=10001&scene=group_chat&tab=people";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("GovernancePeopleTab", () => {
  it("hides group-scoped sections and skips group queries when no group selected", async () => {
    renderRoute(botOnlyScope);

    await screen.findByText("请在顶部选择群号，以查看群内人物资料。", {}, { timeout: 5000 });
    expect(apiMocks.fetchAgentPersonFacts).not.toHaveBeenCalled();
    expect(apiMocks.fetchConversationKernelRelationshipNotes).not.toHaveBeenCalled();
  });

  it("loads person facts with current bot and group", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({
      items: [{ fact_id: "f1", content: "叫小明", user_id: 90001, scope: "group", status: "active" }],
      count: 1,
    });
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [{ user_id: 90001, nickname: "友人" }] });

    renderRoute(fullScope);

    expect(await screen.findByText("叫小明")).not.toBeNull();
    expect(apiMocks.fetchAgentPersonFacts).toHaveBeenCalledWith({ botId: 10001, groupId: 20002 });
  });

  it("filters visible people facts without fetching a new scope", async () => {
    const user = userEvent.setup();
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({
      items: [
        { fact_id: "one", user_id: 90001, content: "叫小明", scope: "group", status: "active" },
        { fact_id: "two", user_id: 90002, content: "在学排水", scope: "group", status: "active" },
      ],
    });
    renderRoute(fullScope);
    expect(await screen.findByText("叫小明")).not.toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "搜索人物资料" }), "90002");
    expect(screen.queryByText("叫小明")).toBeNull();
    expect(screen.getByText("在学排水")).not.toBeNull();
    expect(apiMocks.fetchAgentPersonFacts).toHaveBeenCalledTimes(1);
  });

  it("hides the save button when no bot selected", async () => {
    renderRoute("/ai/governance?scene=group_chat&tab=people");
    await screen.findByText("请先选择 Bot QQ。");
    expect(apiMocks.fetchAgentPersonFacts).not.toHaveBeenCalled();
  });

  it("saves a person fact via the write form with validation", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [] });
    apiMocks.saveAgentPersonFact.mockResolvedValue({ ok: true });
    const user = userEvent.setup();

    renderRoute(fullScope);

    await screen.findByText("还没有人物资料。");
    expect(apiMocks.fetchFriendList).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "新增资料" }));
    await user.click(screen.getByRole("combobox", { name: "用户 QQ" }));
    const searchInput = await screen.findByPlaceholderText("搜索好友昵称 / QQ…");
    await user.type(searchInput, "90003{Enter}");
    const contentInput = await screen.findByPlaceholderText("例如：希望被叫作小明");
    await user.type(contentInput, "喜欢被叫大佬");
    await user.click(screen.getByRole("button", { name: "添加人物资料" }));

    await waitFor(() => {
      expect(apiMocks.saveAgentPersonFact).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
        userId: 90003,
        content: "喜欢被叫大佬",
      });
    });
  });

  it("does not show the disconnected observations queue", async () => {
    renderRoute(fullScope);

    expect(await screen.findByText("人物资料")).not.toBeNull();
    expect(screen.queryByText("待整理观察")).toBeNull();
  });

  it("renders relationship notes with editing, affinity save and delete", async () => {
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({
      items: [{ id: 1, user_id: 90001, content: "老朋友", affinity: 0.6 }],
    });
    apiMocks.postConversationKernelRelationshipNoteSetAffinity.mockResolvedValue({ affinity: 0.6 });
    apiMocks.postConversationKernelRelationshipNoteDelete.mockResolvedValue({ id: 1 });
    const user = userEvent.setup();

    renderRoute(fullScope);

    expect(await screen.findByText("老朋友")).not.toBeNull();
    expect(screen.getByText("朋友")).not.toBeNull();

    const affinityInput = screen.getByRole("spinbutton", { name: "QQ 90001 的好感度" });
    await user.type(affinityInput, "0.8");
    await user.click(screen.getByRole("button", { name: "保存好感度" }));
    await waitFor(() => {
      expect(apiMocks.postConversationKernelRelationshipNoteSetAffinity).toHaveBeenCalled();
    });

    await user.click(screen.getByRole("button", { name: /^删除$/ }));
    expect(apiMocks.postConversationKernelRelationshipNoteDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => {
      expect(apiMocks.postConversationKernelRelationshipNoteDelete).toHaveBeenCalledWith({
        id: 1,
        botId: 10001,
      });
    });
    expect(apiMocks.postConversationKernelRelationshipNoteSetContent).not.toHaveBeenCalled();
  });
});
