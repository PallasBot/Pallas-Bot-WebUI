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
beforeAll(async () => {
  globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver;
  // Keep route and Suspense behavior under test, but do not charge lazy module
  // transformation time to the semantic UI queries on a cold CI worker.
  await import("@/App");
  await import("@/pages/ai/AiGrowthWorkspace");
  await import("./GovernancePeopleTab");
}, 30_000);

const apiMocks = vi.hoisted(() => ({
  fetchAgentPersonFacts: vi.fn(),
  saveAgentPersonFact: vi.fn(),
  forgetAgentPersonFact: vi.fn(),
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

const fullScope = "/ai/memory?bot=10001&group=20002&scene=group_chat&view=people";
const botOnlyScope = "/ai/memory?bot=10001&scene=group_chat&view=people";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("GovernancePeopleTab", () => {
  it("hides group-scoped sections and skips group queries when no group selected", async () => {
    renderRoute(botOnlyScope);

    await screen.findByText("请在顶部选择群号，以查看群内人物资料", {}, { timeout: 5000 });
    expect(apiMocks.fetchAgentPersonFacts).not.toHaveBeenCalled();
    expect(apiMocks.fetchConversationKernelRelationshipNotes).not.toHaveBeenCalled();
  });

  it("loads person facts with current bot and group and merges them with relationship notes", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({
      items: [{ fact_id: "f1", content: "叫小明", user_id: 90001, scope: "group", status: "active", source: "conversation" }],
      count: 1,
    });
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({
      items: [{ id: 1, user_id: 90001, content: "老朋友", affinity: 0.6 }],
    });
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [{ user_id: 90001, nickname: "友人" }] });

    renderRoute(fullScope);

    expect(await screen.findByText("友人（QQ 90001）")).not.toBeNull();
    expect(screen.getByText("老朋友")).not.toBeNull();
    expect(screen.getByText("叫小明")).not.toBeNull();
    expect(screen.getByText("朋友")).not.toBeNull();
    expect(apiMocks.fetchAgentPersonFacts).toHaveBeenCalledWith({ botId: 10001, groupId: 20002, limit: 500 });
    expect(apiMocks.fetchConversationKernelRelationshipNotes).toHaveBeenCalledWith({
      botId: 10001,
      groupId: 20002,
      limit: 200,
    });
  });

  it("hides empty relationship rows and supports search", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchConversationKernelRelationshipNotes.mockImplementation(({ query }: { query?: string }) =>
      Promise.resolve({
        items: query
          ? [{ id: 2, user_id: 90002, content: "喜欢打篮球", affinity: 0.4 }]
          : [
              { id: 1, user_id: 90001, content: "", affinity: 0 },
              { id: 2, user_id: 90002, content: "喜欢打篮球", affinity: 0.4 },
            ],
      }),
    );
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [] });
    const user = userEvent.setup();

    renderRoute(fullScope);

    expect(await screen.findByText("喜欢打篮球")).not.toBeNull();
    expect(screen.queryByText("QQ 90001")).toBeNull();

    await user.type(screen.getByRole("searchbox", { name: "搜索人物档案" }), "90002");
    expect(await screen.findByText("喜欢打篮球")).not.toBeNull();
    expect(screen.queryByText("QQ 90001")).toBeNull();
    await waitFor(() =>
      expect(apiMocks.fetchConversationKernelRelationshipNotes).toHaveBeenLastCalledWith({
        botId: 10001,
        groupId: 20002,
        query: "90002",
        limit: 200,
      }),
    );
  });

  it("hides the save button when no bot selected", async () => {
    renderRoute("/ai/memory?scene=group_chat&view=people");
    await screen.findByText("请先选择 Bot QQ");
    expect(apiMocks.fetchAgentPersonFacts).not.toHaveBeenCalled();
  });

  it("saves a person fact via the write form with validation", async () => {
    apiMocks.fetchAgentPersonFacts
      .mockResolvedValueOnce({ items: [], count: 0 })
      .mockResolvedValue({
        items: [{ fact_id: "new-fact", user_id: 90003, content: "喜欢明日方舟", scope: "group", status: "active" }],
        count: 1,
      });
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [] });
    apiMocks.saveAgentPersonFact.mockResolvedValue({ ok: true });
    const user = userEvent.setup();

    renderRoute(fullScope);

    await screen.findByText("还没有稳定偏好或关系备注");
    await user.click(screen.getByRole("button", { name: "新增偏好" }));
    await user.click(screen.getByRole("combobox", { name: "用户 QQ" }));
    const searchInput = await screen.findByPlaceholderText("搜索好友昵称 / QQ…");
    await user.type(searchInput, "90003{Enter}");
    const contentInput = await screen.findByPlaceholderText("例如：喜欢明日方舟；雷点：剧透");
    await user.type(contentInput, "喜欢明日方舟");
    await user.click(screen.getByRole("button", { name: "添加稳定偏好" }));

    await waitFor(() => {
      expect(apiMocks.saveAgentPersonFact).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
        userId: 90003,
        content: "喜欢明日方舟",
      });
    });
    expect(await screen.findByText("喜欢明日方舟")).not.toBeNull();
    expect(screen.getByText("QQ 90003")).not.toBeNull();
  });

  it("places the relationship settings action inside the profile card and keeps scope", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchFriendList.mockResolvedValue({ friends: [] });

    renderRoute(fullScope);

    const link = await screen.findByRole("link", { name: "人物与好感度设置" });
    expect(link.getAttribute("href")).toBe(
      "/ai/config/memory?bot=10001&group=20002&scene=group_chat#relationship",
    );
    expect(link.closest(".ui-surface-card")).not.toBeNull();
  });

  it("does not show the disconnected observations queue", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({ items: [], count: 0 });
    renderRoute(fullScope);

    expect(await screen.findByText("稳定偏好")).not.toBeNull();
    expect(screen.queryByText("待整理观察")).toBeNull();
  });

  it("renders relationship notes with editing, affinity save and delete", async () => {
    apiMocks.fetchAgentPersonFacts.mockResolvedValue({ items: [], count: 0 });
    apiMocks.fetchConversationKernelRelationshipNotes.mockResolvedValue({
      items: [{ id: 1, user_id: 90001, content: "老朋友", affinity: 0.6 }],
    });
    apiMocks.postConversationKernelRelationshipNoteSetAffinity.mockResolvedValue({ affinity: 0.6 });
    apiMocks.postConversationKernelRelationshipNoteSetContent.mockResolvedValue({});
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

    await user.click(screen.getByRole("button", { name: "编辑备注" }));
    const noteInput = await screen.findByRole("textbox", { name: "QQ 90001 的关系备注" });
    await user.clear(noteInput);
    await user.type(noteInput, "新备注");
    await user.click(screen.getByRole("button", { name: "保存备注" }));
    await waitFor(() => {
      expect(apiMocks.postConversationKernelRelationshipNoteSetContent).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
        userId: 90001,
        content: "新备注",
      });
    });

    await user.click(screen.getByRole("button", { name: "删除" }));
    expect(apiMocks.postConversationKernelRelationshipNoteDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "确认删除" }));
    await waitFor(() => {
      expect(apiMocks.postConversationKernelRelationshipNoteDelete).toHaveBeenCalledWith({
        id: 1,
        botId: 10001,
      });
    });
  });
});
