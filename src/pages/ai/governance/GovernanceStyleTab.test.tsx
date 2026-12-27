// @vitest-environment jsdom
import { lazy, Suspense } from "react";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchGroupStyleGovernance = vi
  .fn()
  .mockResolvedValue({ collection_enabled: true, injection_enabled: true });
const fetchLlmStickerLabelOverview = vi.fn().mockResolvedValue({
  labels: { total: 10, sticker: 5, not_sticker: 5, low_confidence: 2, current_version: 3 },
  jobs: { pending: 1, failed: 0 },
  lazy_labels_paused: false,
  label_circuit_open: false,
  vlm_refine_avoided: 4,
  vlm_refine_actual: 3,
  send_hits: 2,
});
const postGroupStyleGovernanceManage = vi.fn().mockResolvedValue({});
const postLlmStickerLabelManage = vi.fn().mockResolvedValue({});
const fetchLlmPersonaGroupStyle = vi.fn().mockResolvedValue({
  aggregate: {
    sample_count: 10,
    window_hours: 24,
    message_count: 100,
    answer_count: 40,
    distinct_answer_keywords: 5,
    active_hour_count: 8,
    messages_per_active_hour: 12.5,
    message_length: { p50: 30, p90: 80 },
    answer_ratio: 0.4,
    repetition_rate: 0.1,
    forced_teach_weight: 0.5,
    contamination_skipped_messages: 0,
    contamination_skipped_answers: 0,
  },
  reply_shape: {
    length_pref: "medium",
    bubble_count_p50: 1,
    bubble_count_p90: 3,
    segment_char_length_p50: 50,
    segment_char_length_p90: 120,
    rhythm_distribution: { single: 3, multi: 1 },
  },
  updated_at: "2026-01-01",
});
const fetchLlmPersonaExport = vi.fn().mockResolvedValue({});
const jargonEntry = {
  entry_id: "j-1",
  term: "开黑",
  meaning: "群里组队玩游戏",
  group_id: 20002,
  status: "pending",
  confidence: 0.7,
  count: 3,
  evidence: [{ message_id: 101, text: "今晚开黑吗", group_id: 20002 }],
  allow_update: true,
  revision: 2,
  created_at: 100,
  updated_at: 200,
};
const fetchJargonEntries = vi.fn().mockResolvedValue({ count: 1, items: [jargonEntry] });
const createJargonEntry = vi.fn().mockResolvedValue({ ...jargonEntry, entry_id: "j-2", term: "联动", status: "active" });
const updateJargonEntry = vi.fn().mockResolvedValue({ ...jargonEntry, status: "active", revision: 3 });
const deleteJargonEntry = vi.fn().mockResolvedValue({ deleted: true, entry_id: "j-1" });
const sharingGroup = {
  group_id: "sg-1",
  name: "联动组",
  color: "#39845A",
  note: "运营与联动群",
  enabled: true,
  member_group_ids: [100, 200],
  capabilities: { corpus: true, jargon: false, memory: false },
  revision: 3,
  created_at: 100,
  updated_at: 200,
};
const fetchSharingGroups = vi.fn().mockResolvedValue({
  count: 1,
  capabilities: [
    { id: "corpus", label: "接话语料" },
    { id: "jargon", label: "黑话" },
    { id: "memory", label: "群记忆" },
  ],
  items: [sharingGroup],
});
const createSharingGroup = vi.fn().mockResolvedValue({ ...sharingGroup, group_id: "sg-2" });
const updateSharingGroup = vi.fn().mockResolvedValue({ ...sharingGroup, revision: 4 });
const deleteSharingGroup = vi.fn().mockResolvedValue({ deleted: true, group_id: "sg-1" });

vi.mock("@/api/stickerLabels", () => ({
  fetchStickerLabelItems: vi.fn().mockResolvedValue({ items: [], has_more: false }),
  fetchStickerLabelPreview: vi.fn(),
}));
vi.mock("@/api/console", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/console")>()),
  fetchGroupStyleGovernance,
  fetchLlmStickerLabelOverview,
  postGroupStyleGovernanceManage,
  postLlmStickerLabelManage,
}));
vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaExport,
  fetchJargonEntries,
  createJargonEntry,
  updateJargonEntry,
  deleteJargonEntry,
  fetchSharingGroups,
  createSharingGroup,
  updateSharingGroup,
  deleteSharingGroup,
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
  return { ...view, client, router };
}

const fullScope = "/ai/governance?bot=10001&group=20002&scene=group_chat&tab=style";
const botOnlyScope = "/ai/governance?bot=10001&scene=group_chat&tab=style";

describe("GovernanceStyleTab", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("uses shared decorative icons on primary cards across all learning tabs", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    const tabs = await screen.findByRole("tablist", { name: "表达学习分区" }, { timeout: 5000 });

    for (const [tab, headings] of [
      ["群黑话", ["群黑话词条"]],
      ["回复习惯", ["回复习惯"]],
      ["学习设置", ["群风格画像"]],
      ["互通组", ["互通组管理"]],
      ["维护", ["人设导出"]],
    ] as const) {
      await user.click(within(tabs).getByRole("tab", { name: tab }));
      for (const name of headings) {
        const heading = await screen.findByRole("heading", { name });
        expect(heading.querySelector('svg.panel__title-ico[aria-hidden="true"]')).not.toBeNull();
      }
    }
  }, 10000);

  it("keeps group cards hidden and Bot export available when only a Bot is set", async () => {
    const user = userEvent.setup();
    renderRoute(botOnlyScope);

    expect(await screen.findByText("请选择 Bot 和群号，再查看本群的回复习惯", {}, { timeout: 5000 })).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "全局表情标签" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "维护" }));
    expect(screen.queryByRole("heading", { name: "全局表情标签" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "场景正反例" })).toBeNull();
    expect(screen.getByRole("heading", { name: "人设导出" })).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "群风格" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "语义风格" })).toBeNull();

    expect(fetchGroupStyleGovernance).not.toHaveBeenCalled();
    expect(fetchLlmPersonaGroupStyle).not.toHaveBeenCalled();
  });

  it("loads global emoji labeling directly without requiring Bot or group", async () => {
    renderRoute("/ai/sticker-labels");
    expect(await screen.findByRole("heading", { name: "表情标注" })).not.toBeNull();
    expect(await screen.findByText("表情占 50%")).not.toBeNull();
    expect(fetchLlmStickerLabelOverview).toHaveBeenCalledTimes(1);
    expect(fetchGroupStyleGovernance).not.toHaveBeenCalled();
    expect(fetchLlmPersonaExport).not.toHaveBeenCalled();
  });

  it("only loads Bot export when its maintenance disclosure is opened", async () => {
    const user = userEvent.setup();
    renderRoute(botOnlyScope);

    await user.click(await screen.findByRole("tab", { name: "维护" }));
    expect(fetchLlmStickerLabelOverview).not.toHaveBeenCalled();
    expect(fetchLlmPersonaExport).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "展开人设导出" }));
    await waitFor(() => expect(fetchLlmPersonaExport).toHaveBeenCalledWith({ botId: 10001, groupId: null, plainText: undefined }));
  });

  it("submits sticker label requeue and pause actions", async () => {
    const user = userEvent.setup();
    renderRoute("/ai/sticker-labels");

    await user.click(await screen.findByText("统计与管理"));
    expect(screen.getByText("当前后端暂未提供选取明细")).toBeTruthy();
    await user.click(await screen.findByRole("button", { name: "过期标签重新排队" }));
    await waitFor(() => expect(postLlmStickerLabelManage).toHaveBeenLastCalledWith(
      { action: "requeue" },
    ));

    const pause = await screen.findByRole("button", { name: "暂停按需标注" });
    await waitFor(() => expect((pause as HTMLButtonElement).disabled).toBe(false));
    await user.click(pause);
    await waitFor(() => expect(postLlmStickerLabelManage).toHaveBeenLastCalledWith(
      { action: "pause", paused: true },
    ));
  });

  it("sends the group id with persona export when a group is selected", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "维护" }));
    await user.click(await screen.findByRole("button", { name: "展开人设导出" }));
    await waitFor(() => expect(fetchLlmPersonaExport).toHaveBeenCalledWith({
      botId: 10001,
      groupId: 20002,
      plainText: undefined,
    }));
  });

  it("keeps keyboard tab navigation across groups and only shows the scope where needed", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    const tabs = await screen.findByRole("tablist", { name: "表达学习分区" });
    const settings = within(tabs).getByRole("tab", { name: "学习设置" });
    await user.click(settings);
    await user.keyboard("{ArrowRight}");
    expect(within(tabs).getByRole("tab", { name: "互通组", selected: true })).toBe(document.activeElement);
    expect(screen.queryByRole("region", { name: "学习范围" })).toBeNull();
    await user.keyboard("{ArrowLeft}");
    expect(within(tabs).getByRole("tab", { name: "学习设置", selected: true })).toBe(document.activeElement);
    expect(screen.getByRole("region", { name: "学习范围" }).closest("header")).not.toBeNull();
  });

  it("expands evidence into key numbers, labeled details and sample distributions", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    await user.click(await screen.findByRole("tab", { name: "回复习惯" }));
    await user.click(await screen.findByText("查看整理依据"));
    const highlights = screen.getByLabelText("样本概况");
    expect(highlights.tagName).toBe("DL");
    expect(highlights.textContent).toContain("纳入样本10");
    expect(highlights.textContent).toContain("回答率40.0%");
    expect(within(screen.getByRole("region", { name: "采样范围" })).getByText("100 / 40")).not.toBeNull();
  });

  it("does not draw placeholder distributions", async () => {
    const user = userEvent.setup();
    const current = await fetchLlmPersonaGroupStyle.getMockImplementation()?.();
    fetchLlmPersonaGroupStyle.mockResolvedValueOnce({
      ...current,
      reply_shape: { length_pref: "any", segment_char_length_p50: 0, rhythm_distribution: {} },
    });
    renderRoute(fullScope);
    await user.click(await screen.findByRole("tab", { name: "回复习惯" }));
    expect(await screen.findByText("还没有足够的节奏数据")).not.toBeNull();
    expect(screen.getByText("还没有可展示的片段字数")).not.toBeNull();
    expect(screen.getByText(/样本较少/)).not.toBeNull();
    expect(screen.getByRole("figure", { name: "回复节奏分布" }).querySelector("svg")).toBeNull();
    expect(screen.getByRole("figure", { name: "回复片段字数" }).querySelector(".ai-reply-profile__bar")).toBeNull();
  });

  it("reviews jargon entries and supports approve, edit and delete", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "群黑话" }));
    await waitFor(() => expect(fetchJargonEntries).toHaveBeenCalledWith({
      groupId: 20002,
      status: undefined,
      query: "",
    }));
    const term = await screen.findByRole("heading", { name: "开黑" });
    const time = term.parentElement?.querySelector("time");
    expect(time?.getAttribute("dateTime")).toBe(new Date(jargonEntry.updated_at * 1000).toISOString());
    const actions = screen.getByRole("group", { name: "词条编辑与删除" });
    expect(within(actions).getByRole("button", { name: "编辑" })).not.toBeNull();
    expect(within(actions).getByRole("button", { name: "删除" })).not.toBeNull();
    expect(screen.getByText("群里组队玩游戏")).not.toBeNull();
    expect(screen.getByText("证据 1 条")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "通过" }));
    await waitFor(() => expect(updateJargonEntry).toHaveBeenCalledWith("j-1", {
      revision: 2,
      status: "active",
    }));

    await user.click(screen.getByRole("button", { name: "编辑" }));
    const editDialog = await screen.findByRole("dialog");
    const meaningField = within(editDialog).getByLabelText("释义");
    await user.clear(meaningField);
    await user.type(meaningField, "新的群内释义");
    await user.click(within(editDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(updateJargonEntry).toHaveBeenLastCalledWith("j-1", {
      revision: 2,
      meaning: "新的群内释义",
      status: "pending",
      confidence: 0.7,
      allow_update: true,
    }));

    await user.click(screen.getByRole("button", { name: "删除" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    expect(within(confirmDialog).getByText("删除黑话词条")).not.toBeNull();
    await user.click(within(confirmDialog).getByRole("button", { name: "删除词条" }));
    await waitFor(() => expect(deleteJargonEntry).toHaveBeenCalledWith("j-1", 2));
  });

  it("creates a jargon entry from the review dialog", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "群黑话" }));
    await screen.findByText("开黑");
    await user.click(screen.getByRole("button", { name: "新增词条" }));
    const dialog = await screen.findByRole("dialog");
    await user.clear(within(dialog).getByLabelText("群号"));
    await user.type(within(dialog).getByLabelText("群号"), "30003");
    await user.type(within(dialog).getByLabelText("词条"), "联动");
    await user.type(within(dialog).getByLabelText("释义"), "跨群一起玩");
    await user.click(within(dialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(createJargonEntry).toHaveBeenCalledWith({
      group_id: 30003,
      term: "联动",
      meaning: "跨群一起玩",
      status: "active",
      confidence: 1,
      allow_update: true,
    }));
  });

  it("manages sharing groups create, edit and delete", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "互通组" }));
    expect(await screen.findByText("联动组")).not.toBeNull();
    expect(screen.getByText("群 100")).not.toBeNull();
    expect(screen.getByText("接话语料")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: "新建互通组" }));
    const createDialog = await screen.findByRole("dialog");
    await user.type(within(createDialog).getByLabelText("名称"), "新互通组");
    await user.type(within(createDialog).getByLabelText("成员群"), "300, 400");
    await user.click(within(createDialog).getByRole("checkbox", { name: "黑话" }));
    await user.click(within(createDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(createSharingGroup).toHaveBeenCalledWith({
      name: "新互通组",
      color: "#39845A",
      note: "",
      enabled: true,
      member_group_ids: [300, 400],
      capabilities: { corpus: false, jargon: true, memory: false },
    }));

    await user.click(screen.getByRole("button", { name: "编辑" }));
    const editDialog = await screen.findByRole("dialog");
    const nameField = within(editDialog).getByLabelText("名称");
    await user.clear(nameField);
    await user.type(nameField, "联动组改");
    await user.click(within(editDialog).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(updateSharingGroup).toHaveBeenCalledWith("sg-1", {
      name: "联动组改",
      color: "#39845A",
      note: "运营与联动群",
      enabled: true,
      member_group_ids: [100, 200],
      capabilities: { corpus: true, jargon: false, memory: false },
      revision: 3,
    }));

    await user.click(screen.getByRole("button", { name: "删除" }));
    const confirmDialog = await screen.findByRole("alertdialog");
    expect(within(confirmDialog).getByRole("heading", { name: "删除互通组" })).not.toBeNull();
    await user.click(within(confirmDialog).getByRole("button", { name: "删除互通组" }));
    await waitFor(() => expect(deleteSharingGroup).toHaveBeenCalledWith("sg-1", 3));
  });

});
