// @vitest-environment jsdom
import { lazy, Suspense } from "react";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { DraftProtectionProvider } from "@/components/DraftProtection";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const fetchMemoryGraphStats = vi.fn().mockResolvedValue({
  episode_count: 5,
  entity_count: 3,
  speaker_entity_count: 1,
  active_edge_count: 2,
  edge_count: 3,
  category_count: 2,
  scope_keys: ["bot_10001_group_20002"],
  scope_key: "bot_10001_group_20002",
});
const fetchMemoryGraph = vi.fn().mockResolvedValue({
  nodes: [],
  edges: [],
  total_nodes: 0,
  total_edges: 0,
  scope_key: "bot_10001_group_20002",
});
const fetchMemoryGraphEpisodes = vi.fn().mockResolvedValue({ items: [] });
const fetchMemoryGraphEntities = vi
  .fn()
  .mockResolvedValue({ items: [{ id: "e1", name: "老周", kind: "person", is_speaker: true }] });
const fetchMemoryGraphEdges = vi.fn().mockResolvedValue({ items: [] });
const fetchMemoryGraphScopes = vi.fn().mockResolvedValue({ items: [] });
const fetchMemoryGraphCategories = vi.fn().mockResolvedValue({ items: [], total: 0 });
const fetchMemoryGraphHierStatus = vi.fn().mockResolvedValue({
  max_layer: 2,
  last_rebuild_at: 1700000000,
  group_summary: "群摘要",
  entity_count_at_rebuild: 1,
});
const fetchMemoryGraphTrash = vi.fn().mockResolvedValue({ entities: [], edges: [], categories: [] });
const postMemoryGraphExtract = vi.fn().mockResolvedValue({ entities_upserted: 1, edges_upserted: 0, episodes: 0 });
const postMemoryGraphHierRebuild = vi.fn().mockResolvedValue({ max_layer: 2, categories: 1 });
const postMemoryGraphCategory = vi.fn().mockResolvedValue({});
const postMemoryGraphCategoryDelete = vi.fn().mockResolvedValue({});
const postMemoryGraphEntity = vi.fn().mockResolvedValue({});
const postMemoryGraphEntityDelete = vi.fn().mockResolvedValue({});
const postMemoryGraphEdge = vi.fn().mockResolvedValue({});
const postMemoryGraphEdgeDelete = vi.fn().mockResolvedValue({});
const postMemoryGraphEdgeRestore = vi.fn().mockResolvedValue({});
const postMemoryGraphSearch = vi.fn().mockResolvedValue({ query: "", episodes: [], entities: [], edges: [], count: 0 });
const postMemoryGraphTrashRestore = vi.fn().mockResolvedValue({});
const postMemoryGraphTrashPurge = vi.fn().mockResolvedValue({});
const postMemoryGraphImport = vi.fn().mockResolvedValue({ entities_upserted: 1, edges_upserted: 0, categories_upserted: 0 });
const postMemoryGraphClear = vi.fn().mockResolvedValue({ entities: 0, edges: 0, categories: 0 });
const fetchMemoryGraphExport = vi.fn().mockResolvedValue({ nodes: [], edges: [] });
const postConversationKernelMemory = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryDelete = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryCorrect = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryClear = vi.fn().mockResolvedValue({ deleted: 2 });
const postConversationKernelMemoryLifecycle = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryPreference = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryPreferenceDelete = vi.fn().mockResolvedValue({});
const postConversationKernelMidTermDelete = vi.fn().mockResolvedValue({});
const postConversationKernelMemoryRetrieve = vi.fn().mockResolvedValue({ hit_count: 0, hits: [], prompt_text: "" });
const fetchConversationKernelMemoryTrash = vi.fn().mockResolvedValue({ items: [], count: 0 });
const postConversationKernelMemoryTrashRestore = vi.fn().mockResolvedValue({ restored: true });
const postConversationKernelMemoryTrashPurge = vi.fn().mockResolvedValue({ purged: true });
const fetchConversationKernelMemoryPreferences = vi.fn().mockResolvedValue({ items: [] });
const fetchConversationKernelMemoryTimeline = vi.fn().mockResolvedValue({ items: [], count: 0, limit: 100 });
const fetchConversationKernelMidTerm = vi.fn().mockResolvedValue({ items: [] });

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchConversationKernelMemoryPreferences,
  fetchConversationKernelMidTerm,
  fetchConversationKernelMemoryTimeline,
  postConversationKernelMemory,
  postConversationKernelMemoryClear,
  postConversationKernelMemoryDelete,
  postConversationKernelMemoryCorrect,
  postConversationKernelMemoryLifecycle,
  postConversationKernelMemoryPreference,
  postConversationKernelMemoryPreferenceDelete,
  postConversationKernelMidTermDelete,
  postConversationKernelMemoryRetrieve,
  fetchConversationKernelMemoryTrash,
  postConversationKernelMemoryTrashRestore,
  postConversationKernelMemoryTrashPurge,
}));
vi.mock("@/api/memoryGraphApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/memoryGraphApi")>()),
  fetchMemoryGraph,
  fetchMemoryGraphCategories,
  fetchMemoryGraphEdges,
  fetchMemoryGraphEntities,
  fetchMemoryGraphEpisodes,
  fetchMemoryGraphExport,
  fetchMemoryGraphHierStatus,
  fetchMemoryGraphScopes,
  fetchMemoryGraphStats,
  fetchMemoryGraphTrash,
  postMemoryGraphCategory,
  postMemoryGraphCategoryDelete,
  postMemoryGraphClear,
  postMemoryGraphEdge,
  postMemoryGraphEdgeDelete,
  postMemoryGraphEdgeRestore,
  postMemoryGraphEntity,
  postMemoryGraphEntityDelete,
  postMemoryGraphExtract,
  postMemoryGraphHierRebuild,
  postMemoryGraphImport,
  postMemoryGraphSearch,
  postMemoryGraphTrashPurge,
  postMemoryGraphTrashRestore,
}));
vi.mock("@/api/agentPlatformApi", () => ({
  fetchObservations: vi.fn().mockResolvedValue([]),
  reviewObservation: vi.fn(),
}));
vi.mock("@/components/ai/MemoryForceGraph", () => ({
  default: () => <div data-testid="memory-force-graph" />,
  memoryNodeKindLabel: (kind: string) => kind,
}));
vi.mock("@/components/ConsoleSetupGuard", () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/layout/AppShell", () => ({ default: () => <Outlet /> }));
vi.mock("@/pages/ai/AiObservationLayout", () => ({
  default: () => (
    <>
      <button role="tab">统计</button>
      <Outlet />
    </>
  ),
}));
vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => <div /> }));

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
});

const App = lazy(() => import("@/App"));

function renderRoute(entry: string, protectDraft = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: "*", element: <Suspense fallback={null}>{protectDraft ? <DraftProtectionProvider><App /></DraftProtectionProvider> : <App />}</Suspense> }],
    { initialEntries: [entry] },
  );
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { ...view, client, router };
}

async function selectMemoryPage(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(await screen.findByRole("link", { name: label }));
}

const selectMemoryTool = selectMemoryPage;

function expectMemoryPage(label: string) {
  expect(screen.getByRole("link", { name: label, current: "page" })).not.toBeNull();
}

const fullScope = "/ai/memory?bot=10001&group=20002&scene=group_chat";
const botOnlyScope = "/ai/memory?bot=10001&scene=group_chat";

describe("GovernanceMemoryTab", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("pages loaded memory without extra fetches and resets after filtering", async () => {
    const user = userEvent.setup();
    const items = Array.from({ length: 43 }, (_, i) => ({ id: String(i + 1), content: `记忆 ${i + 1}` }));
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({ items });
    renderRoute(fullScope);
    const list = await screen.findByRole("list", { name: "记忆条目" }, { timeout: 15000 });
    const queries = fetchMemoryGraphEpisodes.mock.calls.length;
    expect(within(list).getAllByRole("listitem")).toHaveLength(20);
    await user.click(screen.getByRole("button", { name: "下一页" }));
    expect(within(list).getByRole("button", { name: "查看记忆条目 21" })).toBeTruthy();
    expect(within(list).queryByRole("button", { name: "查看记忆条目 1" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "下一页" }));
    expect(within(list).getAllByRole("listitem")).toHaveLength(3);
    expect(fetchMemoryGraphEpisodes).toHaveBeenCalledTimes(queries);
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({ items: items.slice(0, 21) });
    await user.type(screen.getByRole("searchbox", { name: "筛选记忆条目" }), "忆");
    await waitFor(() => expect(screen.getByRole("spinbutton", { name: "跳转到页码" })).toHaveProperty("value", "1"));
    expect(await screen.findByRole("button", { name: "查看记忆条目 1" })).toBeTruthy();
  }, 20000);

  it("keeps the write action beside search and uses icons only on visible primary card headings", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    const form = await screen.findByRole("search", { name: "记忆查询" }, { timeout: 15000 });
    const query = within(form).getByRole("searchbox", { name: "筛选记忆条目" });
    const write = within(form).getByRole("button", { name: "写入记忆" });
    expect(write.parentElement?.contains(query)).toBe(true);
    expect(screen.getByRole("heading", { name: "记忆条目" }).classList.contains("sr-only")).toBe(true);
    expect(screen.queryByRole("heading", { name: "记忆查询" })).toBeNull();
    const icon = async (name: string) => {
      expect((await screen.findByRole("heading", { name }))
        .querySelector('svg.panel__title-ico[aria-hidden="true"]')).toBeTruthy();
    };
    await icon("记忆范围");
    await icon("群聊发现");
    for (const [nav, headings] of [
      ["变更记录", ["记忆变更"]],
      ["对话约束与回顾", ["对话约束", "个人会话回顾"]],
      ["知识图谱", ["知识图谱"]],
      ["分类", ["分类"]],
      ["记忆检修", ["当前范围", "分层分类"]],
      ["检索调优", ["检索调优"]],
      ["回收站", ["回收站", "批量清理"]],
      ["导入导出", ["记忆范围", "导入 JSON", "导出"]],
    ] as const) {
      await selectMemoryPage(user, nav);
      for (const heading of headings) await icon(heading);
    }
  }, 20000);

  it("exposes the five memory sections with one selected page", async () => {
    const { router } = renderRoute(fullScope + "&view=maintenance&panel=trash");
    const nav = await screen.findByRole("navigation", { name: "记忆页面" }, { timeout: 15000 });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "记忆查询", "变更记录", "对话约束与回顾", "知识图谱", "记忆检修",
    ]);
    expect(within(nav).getAllByRole("link", { current: "page" })).toHaveLength(1);
    expectMemoryPage("记忆检修");
    const picker = screen.getByRole("combobox", { name: "记忆页面" });
    await userEvent.setup().click(picker);
    await userEvent.setup().click(await screen.findByRole("option", { name: "知识图谱" }));
    await waitFor(() => expectMemoryPage("知识图谱"));
    expect(router.state.location.search).toContain("group=20002");
    await act(() => router.navigate(-1));
    await waitFor(() => expectMemoryPage("记忆检修"));
    expect(router.state.location.search).toContain("panel=trash");
    expect(await screen.findByRole("link", { name: "回收站", current: "page" }, { timeout: 15000 })).not.toBeNull();
  }, 20000);


  it("prefers recorded changes and keeps snapshots available through the original timeline link", async () => {
    const user = userEvent.setup();
    const audit = { id: "1", source: "audit", title: "修正了旧约定", category: "memory", action: "corrected" };
    const snapshot = { id: "2", source: "state", title: "当前记住的约定", category: "memory", action: "updated" };
    // Older Bot returns the combined response even with changesOnly requested.
    fetchConversationKernelMemoryTimeline.mockResolvedValueOnce({ items: [snapshot, audit], count: 2, limit: 100 })
      .mockResolvedValueOnce({ items: [snapshot, audit], count: 2, limit: 100 });
    renderRoute(fullScope + "&view=timeline");
    expect(await screen.findByText(audit.title, {}, { timeout: 15000 })).not.toBeNull();
    expect(screen.queryByText(snapshot.title)).toBeNull();
    expectMemoryPage("变更记录");
    expect(fetchConversationKernelMemoryTimeline).toHaveBeenCalledWith(expect.objectContaining({
      changesOnly: true, botId: 10001, groupId: 20002,
    }));
    await user.click(screen.getByRole("combobox", { name: "显示范围" }));
    await user.click(await screen.findByRole("option", { name: "含状态快照" }));
    expect(await screen.findByText(snapshot.title)).not.toBeNull();
    expect(screen.getByText("状态快照", { exact: true })).not.toBeNull();
    expect(fetchConversationKernelMemoryTimeline).toHaveBeenLastCalledWith(expect.objectContaining({ changesOnly: false }));
  }, 20000);

  it("retains a memory draft when canceling a section change and discards after confirming", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope, true);
    await user.click(await screen.findByRole("button", { name: "写入记忆" }, { timeout: 15000 }));
    await user.type(screen.getByRole("textbox", { name: "记忆内容" }), "仍未保存的草稿");
    await selectMemoryPage(user, "知识图谱");
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "取消" }));
    expectMemoryPage("记忆查询");
    expect(screen.getByRole("textbox", { name: "记忆内容" })).toHaveProperty("value", "仍未保存的草稿");
    await selectMemoryPage(user, "知识图谱");
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "不保存并离开" }));
    await waitFor(() => expectMemoryPage("知识图谱"));
    await selectMemoryPage(user, "记忆查询");
    await user.click(await screen.findByRole("button", { name: "写入记忆" }));
    expect(screen.getByRole("textbox", { name: "记忆内容" })).toHaveProperty("value", "");
    expect(postConversationKernelMemory).not.toHaveBeenCalled();
  }, 20000);

  it("asks for a Bot before rendering memory controls", async () => {
    renderRoute("/ai/memory?scene=group_chat");

    expect(await screen.findByText("请先选择机器人", {}, { timeout: 15000 })).not.toBeNull();
    expect(fetchMemoryGraphStats).not.toHaveBeenCalled();
  }, 20000);

  it("uses global scope when only Bot is selected", async () => {
    renderRoute(botOnlyScope);

    expect(await screen.findByText(/^全部群聊及全局记忆/, {}, { timeout: 15000 })).not.toBeNull();
    await waitFor(() =>
      expect(fetchMemoryGraphStats).toHaveBeenCalledWith({ botId: 10001, groupId: null }),
    );
  }, 20000);

  it("warns that clearing episodes without a group removes every group", async () => {
    const user = userEvent.setup();
    renderRoute(botOnlyScope);
    await selectMemoryTool(user, "记忆检修");
    await user.click(await screen.findByRole("link", { name: "回收站" }));
    await user.click(screen.getByRole("button", { name: "清空记忆条目" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/包括所有群聊和全局记忆/)).toBeTruthy();
    expect(postConversationKernelMemoryClear).not.toHaveBeenCalled();
  });

  it("opens the searchable memory list first and only loads the graph on demand", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    expect(await screen.findByRole("heading", { name: "记忆条目" })).not.toBeNull();
    await waitFor(() =>
      expect(fetchMemoryGraphStats).toHaveBeenCalledWith({ botId: 10001, groupId: 20002 }),
    );
    expect(fetchMemoryGraph).not.toHaveBeenCalled();

    await user.type(screen.getByRole("searchbox", { name: "筛选记忆条目" }), "周末");
    await waitFor(() =>
      expect(fetchMemoryGraphEpisodes).toHaveBeenLastCalledWith({
        botId: 10001,
        groupId: 20002,
        query: "周末",
        limit: 50,
      }),
    );

    await selectMemoryTool(user, "知识图谱");
    expect(await screen.findByTestId("memory-force-graph")).not.toBeNull();
  });

  it("restores deep-linked panels through browser history", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(fullScope + "&view=maintenance&panel=trash");

    expect(await screen.findByRole("link", { name: "回收站", current: "page" })).not.toBeNull();
    await waitFor(() =>
      expect(fetchMemoryGraphTrash).toHaveBeenCalledWith({ botId: 10001, groupId: 20002, limit: 100 }),
    );
    await selectMemoryTool(user, "知识图谱");
    expect(await screen.findByRole("link", { name: "图谱视图", current: "page" })).not.toBeNull();
    await act(() => router.navigate(-1));
    expect(await screen.findByRole("link", { name: "回收站", current: "page" })).not.toBeNull();
  });

  it("places graph settings inside the active card and retains the scope", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope + "&view=graph");
    const nav = await screen.findByRole("navigation", { name: "图谱分区" });
    const graph = await screen.findByRole("region", { name: "图谱视图" });
    const settings = within(graph).getByRole("link", { name: "图谱设置" });
    expect(settings.getAttribute("href")).toContain("bot=10001&group=20002&scene=group_chat#graph");
    expect(settings.closest(".ui-surface-card")).toBeTruthy();
    expect(within(nav).queryByRole("link", { name: "图谱设置" })).toBeNull();
    fetchMemoryGraphCategories.mockResolvedValueOnce({ items: [
      { id: "1", name: "兴趣", summary: "音乐", layer: 1 },
      { id: "2", name: "地点", layer: 2 },
    ], total: 2 });
    await user.click(within(nav).getByRole("link", { name: "分类" }));
    const categories = await screen.findByRole("region", { name: "图谱分类" });
    expect(within(categories).getByRole("link", { name: "图谱设置" }).closest(".ui-surface-card")).toBeTruthy();
    await within(categories).findByText("地点");
    await user.type(within(categories).getByRole("searchbox", { name: "筛选已加载分类" }), "音乐");
    expect(within(categories).queryByText("地点")).toBeNull();
    expect(within(categories).getByText("兴趣")).not.toBeNull();
  });

  it("returns to the previous maintenance tab after one panel change", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(fullScope + "&view=maintenance");

    expect(await screen.findByRole("link", { name: "索引与抽取", current: "page" })).not.toBeNull();
    await user.click(await screen.findByRole("link", { name: "回收站" }));
    expect(await screen.findByRole("link", { name: "回收站", current: "page" })).not.toBeNull();

    await act(() => router.navigate(-1));
    expect(await screen.findByRole("link", { name: "索引与抽取", current: "page" })).not.toBeNull();
  });

  it("shows the maintenance tools and folds the scope inventory into transfers", async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(fullScope + "&view=maintenance");
    const nav = await screen.findByRole("navigation", { name: "维护工具" });
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "索引与抽取",
      "检索调优",
      "回收站",
      "导入导出",
    ]);
    await user.click(within(nav).getByRole("link", { name: "导入导出" }));
    expect(fetchMemoryGraphScopes).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "查看范围" }));
    expect(await screen.findByRole("button", { name: "收起范围", expanded: true })).not.toBeNull();
    await waitFor(() => expect(fetchMemoryGraphScopes).toHaveBeenCalledWith({ botId: 10001 }));
    expect(within(nav).getByRole("link", { name: "导入导出", current: "page" })).not.toBeNull();
    await act(() => router.navigate(-1));
    expect(await screen.findByRole("button", { name: "查看范围", expanded: false })).not.toBeNull();
    expect(postMemoryGraphClear).not.toHaveBeenCalled();
  });

  it("opens old scopes and graph-entity deep links in their new groups without losing scope", async () => {
    const { router } = renderRoute(fullScope + "&view=maintenance&panel=scopes");
    expect(await screen.findByRole("button", { name: "收起范围", expanded: true })).not.toBeNull();
    expect(screen.getByRole("link", { name: "导入导出", current: "page" })).not.toBeNull();
    await act(() => router.navigate(fullScope + "&view=graph&panel=entities"));
    expect(await screen.findByText("老周")).not.toBeNull();
    expectMemoryPage("记忆查询");
    expect(fetchMemoryGraphEntities).toHaveBeenCalledWith({ botId: 10001, groupId: 20002, query: "", limit: 80 });
  });

  it("filters loaded relations without moving them to maintenance", async () => {
    fetchMemoryGraphEdges.mockResolvedValueOnce({ items: [
      { id: "edge-one", source_entity_id: "e1", target_entity_id: "e2", fact: "老周喜欢奶茶" },
      { id: "edge-two", source_entity_id: "e1", target_entity_id: "e3", fact: "老周周末有空" },
    ] });
    const user = userEvent.setup();
    renderRoute(fullScope);
    await user.click(await screen.findByRole("combobox", { name: "记录类型" }));
    await user.click(await screen.findByRole("option", { name: "关系" }));
    expect(await screen.findByText("老周喜欢奶茶")).not.toBeNull();
    const toolbar = screen.getByRole("search", { name: "记忆查询" });
    await user.click(within(toolbar).getByRole("button", { name: "新建关系" }));
    expect(screen.getByRole("textbox", { name: "关系说明" })).toBeTruthy();
    await user.click(within(toolbar).getByRole("button", { name: "收起" }));
    expect(screen.queryByRole("textbox", { name: "关系说明" })).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "筛选已加载关系" }), "奶茶");
    expect(screen.queryByText("老周周末有空")).toBeNull();
    expectMemoryPage("记忆查询");
  });

  it("submits one cross-type search field with Enter", async () => {
    postMemoryGraphSearch.mockResolvedValueOnce({
      query: "周末",
      episodes: [{ id: "7", content: "周末记忆结果" }],
      entities: [],
      edges: [],
      count: 1,
    });
    const user = userEvent.setup();
    const { router } = renderRoute(fullScope);

    const typePicker = await screen.findByRole("combobox", { name: "记录类型" });
    typePicker.focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("option", { name: "全部记录" }));
    const input = screen.getByRole("searchbox", { name: "跨类型搜索关键词" });
    await user.type(input, "周末{Enter}");
    await user.click(await screen.findByText("周末记忆结果"));
    expect(within(await screen.findByRole("dialog")).getByRole("button", { name: "更正内容" })).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(postMemoryGraphSearch).toHaveBeenCalledWith(
      { botId: 10001, groupId: 20002, query: "周末" },
      expect.anything(),
    );

    await act(() => router.navigate("/ai/memory?bot=10001&group=20003&scene=group_chat"));
    expectMemoryPage("记忆查询");
    expect(screen.queryByText("周末记忆结果")).toBeNull();
  });

  it("keeps scoped clearing in maintenance and requires confirmation", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    expectMemoryPage("记忆查询");
    expect(screen.queryByRole("button", { name: "清空记忆条目" })).toBeNull();
    await selectMemoryTool(user, "记忆检修");
    await user.click(await screen.findByRole("link", { name: "回收站" }));
    await user.click(screen.getByRole("button", { name: "清空记忆条目" }));
    expect(postConversationKernelMemoryClear).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("清空群 20002 的记忆条目？")).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "确认清空" }));
    await waitFor(() =>
      expect(postConversationKernelMemoryClear).toHaveBeenCalledWith(
        { botId: 10001, groupId: 20002 },
        expect.anything(),
      ),
    );
  });

  it("writes a memory episode and clears the draft", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("button", { name: "写入记忆" }));
    await waitFor(() =>
      expect(fetchMemoryGraphEpisodes).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
        query: "",
        limit: 50,
      }),
    );

    await user.type(screen.getByRole("textbox", { name: "记忆内容" }), "大家常在周末约饭");
    await user.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(postConversationKernelMemory).toHaveBeenCalledWith(
        {
          botId: 10001,
          groupId: 20002,
          content: "大家常在周末约饭",
        },
        expect.anything(),
      ),
    );
  });

  it("reads a full record without mutating it and keeps the reader scoped to the current group", async () => {
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({
      items: [{ id: "42", content: "第一行记忆\n第二行是完整内容", source: "群聊摘要", group_id: 20002, keywords: "周末" }],
    });
    const user = userEvent.setup();
    const { router } = renderRoute(fullScope);

    const overview = await screen.findByRole("complementary", { name: "记忆范围概况" });
    expect(within(overview).getByText("群 20002")).not.toBeNull();
    const trigger = await screen.findByRole("button", { name: "查看记忆条目 42" });
    trigger.focus();
    await user.keyboard("{Enter}");
    const reader = await screen.findByRole("dialog", { name: "记忆条目" });
    expect(within(reader).getByText(/第二行是完整内容/)).not.toBeNull();
    expect(within(reader).getByText("关键词：周末")).not.toBeNull();
    expect(postConversationKernelMemoryLifecycle).not.toHaveBeenCalled();
    expect(postConversationKernelMemoryDelete).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    await user.click(trigger);
    await screen.findByRole("dialog");
    await act(() => router.navigate("/ai/memory?bot=10001&group=20003&scene=group_chat"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "查看记忆条目 42" })).toBeNull();
  });

  it("keeps memory lifecycle actions in the accessible per-row menu", async () => {
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({
      items: [{ id: "42", content: "周末一起测试牛牛", source: "群聊", group_id: 20002 }],
    });
    const user = userEvent.setup();
    renderRoute(fullScope);

    const rowActions = await screen.findByRole("button", { name: "条目 42 的操作" });
    rowActions.focus();
    await user.keyboard("{Enter}");
    await user.click(await screen.findByRole("menuitem", { name: "冻结" }));
    await waitFor(() =>
      expect(postConversationKernelMemoryLifecycle).toHaveBeenCalledWith(
        { id: 42, action: "freeze" },
        expect.anything(),
      ),
    );
  });

  it("adds and deletes an entity", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("combobox", { name: "记录类型" }));
    await user.click(await screen.findByRole("option", { name: "实体" }));
    expect(await screen.findByText("老周")).not.toBeNull();
    expectMemoryPage("记忆查询");
    expect(screen.queryByRole("navigation", { name: "维护工具" })).toBeNull();
    await user.click(within(screen.getByRole("search", { name: "记忆查询" })).getByRole("button", { name: "新建实体" }));
    await user.type(screen.getByPlaceholderText("实体名称"), "奶茶店");
    await user.click(screen.getByRole("button", { name: "添加" }));
    await waitFor(() =>
      expect(postMemoryGraphEntity).toHaveBeenCalledWith(
        {
          botId: 10001,
          groupId: 20002,
          name: "奶茶店",
        },
        expect.anything(),
      ),
    );

    await user.click(screen.getByRole("button", { name: "删除" }));
    expect(postMemoryGraphEntityDelete).not.toHaveBeenCalled();
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "删除实体" }));
    await waitFor(() =>
      expect(postMemoryGraphEntityDelete).toHaveBeenCalledWith(
        { id: "e1", botId: 10001 },
        expect.anything(),
      ),
    );
  });

  it("moves the current graph to trash only after scope confirmation", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await selectMemoryTool(user, "记忆检修");
    await user.click(await screen.findByRole("link", { name: "回收站" }));
    await user.click(screen.getByRole("button", { name: "清空当前图谱" }));

    expect(postMemoryGraphClear).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/群 20002.*不会删除记忆条目/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "移至回收站" }));
    await waitFor(() =>
      expect(postMemoryGraphClear).toHaveBeenCalledWith(
        { botId: 10001, groupId: 20002, hard: false },
        expect.anything(),
      ),
    );
  });

  it("requires confirmation before purging an entity from trash", async () => {
    fetchMemoryGraphTrash.mockResolvedValueOnce({
      entities: [{ id: "e1", name: "废弃实体" }],
      edges: [],
      categories: [],
    });
    const user = userEvent.setup();
    renderRoute(fullScope);

    await selectMemoryTool(user, "记忆检修");
    await user.click(await screen.findByRole("link", { name: "回收站" }));
    expect(await screen.findByText("废弃实体")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "彻底删除" }));
    expect(postMemoryGraphTrashPurge).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("此操作不可恢复")).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "彻底删除" }));

    await waitFor(() =>
      expect(postMemoryGraphTrashPurge).toHaveBeenCalledWith(
        { kind: "entity", id: "e1", botId: 10001 },
        expect.anything(),
      ),
    );
  });

  it("edits a memory episode through the correction API", async () => {
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({
      items: [{
        id: "11",
        content: "旧群记忆内容",
        source: "teach",
        group_id: 20002,
        created_at: 1,
        updated_at: 1,
      }],
    });
    const user = userEvent.setup();
    renderRoute(fullScope);

    expect(await screen.findByText("旧群记忆内容", {}, { timeout: 5000 })).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "条目 11 的操作" }));
    await user.click(await screen.findByRole("menuitem", { name: "编辑" }));
    const dialog = await screen.findByRole("dialog", { name: "编辑记忆条目" });
    const field = within(dialog).getByLabelText("记忆内容");
    await user.clear(field);
    await user.type(field, "新群记忆内容");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    expect(within(confirmDialog).getByText(/图谱影响/)).not.toBeNull();
    await user.click(within(confirmDialog).getByRole("button", { name: "确认更正" }));
    await waitFor(() =>
      expect(postConversationKernelMemoryCorrect).toHaveBeenCalledWith({
        id: 11,
        botId: 10001,
        content: "新群记忆内容",
      }, expect.anything()),
    );
    expect(postConversationKernelMemoryCorrect).toHaveBeenCalledWith({
      id: 11,
      botId: 10001,
      content: "新群记忆内容",
      dryRun: true,
    });
  });

  it("corrects from the reader without losing the draft on failure", async () => {
    fetchMemoryGraphEpisodes.mockResolvedValueOnce({
      items: [{ id: "11", content: "原始记忆", group_id: 20002, keywords: "原始" }],
    });
    postConversationKernelMemoryCorrect.mockRejectedValueOnce(new Error("暂时无法更正"));
    const user = userEvent.setup();
    renderRoute(fullScope);

    const row = await screen.findByRole("button", { name: "查看记忆条目 11" });
    await user.click(row);
    const reader = await screen.findByRole("dialog", { name: "记忆条目" });
    await user.click(within(reader).getByRole("button", { name: "更正内容" }));
    const editor = await screen.findByRole("dialog", { name: "编辑记忆条目" });
    expect(editor).toBe(reader);
    const field = within(editor).getByRole("textbox", { name: "记忆内容" });
    expect(document.activeElement).toBe(field);
    const save = within(editor).getByRole("button", { name: "保存" });
    expect((save as HTMLButtonElement).disabled).toBe(true);

    await user.clear(field);
    await user.type(field, "更正后的记忆");
    await user.click(save);
    expect(await within(editor).findByRole("alert")).not.toBeNull();
    expect((field as HTMLTextAreaElement).value).toBe("更正后的记忆");
    await user.click(save);
    const confirmDialog = await screen.findByRole("alertdialog");
    await user.click(within(confirmDialog).getByRole("button", { name: "确认更正" }));
    const updated = await screen.findByRole("dialog", { name: "记忆条目" });
    expect(updated).toBe(reader);
    expect(within(updated).getByText("更正后的记忆")).not.toBeNull();
    expect(within(updated).queryByText("关键词：原始")).toBeNull();
  });

  it("adds a dialogue constraint and toggles it", async () => {
    fetchConversationKernelMemoryPreferences.mockResolvedValue({
      items: [{ id: "p1", rule: "反复提考试", polarity: "dont", is_active: true }],
      count: 1,
    });
    const user = userEvent.setup();
    renderRoute(fullScope);

    await selectMemoryPage(user, "对话约束与回顾");
    await waitFor(() =>
      expect(fetchConversationKernelMemoryPreferences).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
      }),
    );

    await user.type(screen.getByRole("textbox", { name: "约束内容" }), "少提考试");
    await user.click(screen.getByRole("button", { name: "添加约束" }));
    await waitFor(() =>
      expect(postConversationKernelMemoryPreference).toHaveBeenCalledWith(
        {
          botId: 10001,
          groupId: 20002,
          rule: "少提考试",
          polarity: "dont",
        },
        expect.anything(),
      ),
    );
    await user.click(await screen.findByRole("button", { name: "停用" }));
    await waitFor(() =>
      expect(postConversationKernelMemoryPreference).toHaveBeenCalledWith(
        {
          botId: 10001,
          groupId: 20002,
          id: "p1",
          rule: "反复提考试",
          polarity: "dont",
          context: "",
          isActive: false,
        },
        expect.anything(),
      ),
    );
  });

  it("deletes a personal session summary", async () => {
    fetchConversationKernelMidTerm.mockResolvedValue({
      items: [{ user_id: 42, group_id: 20002, message_id: "77", created_at: 1700000000, summary: "约好周五开黑" }],
      count: 1,
    });
    const user = userEvent.setup();
    renderRoute(fullScope);
    await selectMemoryPage(user, "对话约束与回顾");
    expect(await screen.findByText("约好周五开黑")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "删除用户 42 的会话回顾" }));
    await user.click(await screen.findByRole("button", { name: "确认删除" }));
    await waitFor(() =>
      expect(postConversationKernelMidTermDelete).toHaveBeenCalledWith({
        botId: 10001,
        groupId: 20002,
        userId: 42,
        messageId: "77",
      }),
    );
  });
});
