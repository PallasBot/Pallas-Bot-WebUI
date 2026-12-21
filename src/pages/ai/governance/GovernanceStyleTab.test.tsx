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
const fetchLlmRepeaterSemanticStyle = vi.fn().mockResolvedValue({
  enabled: true,
  collection_enabled: true,
  injection_enabled: true,
  direct_enabled: true,
  example_count: 3,
  profile_count: 2,
});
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
const postLlmRepeaterSemanticStyleManage = vi.fn().mockResolvedValue({
  enabled: true,
  collection_enabled: true,
  injection_enabled: true,
  example_count: 3,
  profile_count: 2,
});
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
  examples_summary: {
    profile_ref: "p",
    scene: "banter",
    sample_count: 5,
    direct_example_count: 2,
    direct_pair_count: 1,
    rewrite_seed_count: 3,
    intensity_counts: { low: 1 },
    form_counts: { question: 2 },
  },
  updated_at: "2026-01-01",
});
const fetchLlmPersonaSemanticStyleExamples = vi.fn().mockResolvedValue({
  total: 1,
  items: [{
    example_id: "42:100:7",
    created_at: 100,
    pair_relation: "quoted",
    trigger_text: "前句",
    reply_text: "接话",
    learning_type: "observed",
    label: {
      interaction_actions: ["接住"],
      semantic_relations: ["回应"],
      intensity: "soft",
      forms: ["短句"],
    },
    behavior_strategy: {
      scene: "轻松闲聊",
      action: "接住前句",
      outcome: "保持互动",
      learning_type: "observed",
      count: 1,
    },
  }],
});
const fetchLlmPersonaExport = vi.fn().mockResolvedValue({});
const fetchLlmPersonaSemanticStyleGroups = vi.fn().mockResolvedValue({
  total: 1,
  items: [{
    bot_id: 30003,
    group_id: 40004,
    scene: "group_chat",
    updated_at: 300,
    sample_count: 2,
    direct_example_count: 0,
    direct_pair_count: 1,
    rewrite_seed_count: 0,
    intensity_counts: { soft: 1 },
    form_counts: { short: 1 },
    rhythm_distribution: { single: 1 },
    style_anchor: "群聊里习惯顺着接一句",
    behavior_strategies: [{
      scene: "日常闲聊",
      action: "顺着接一句",
      outcome: "保持互动",
      learning_type: "observed",
      count: 2,
    }],
    behavior_patterns: [{
      interaction_action: "agree",
      semantic_relation: "agree",
      form: "short",
      intensity: "soft",
      count: 3,
      representative_triggers: ["今天好热"],
      injectable: true,
    }],
    continuation_patterns: [],
  }],
});
const putLlmPersonaSemanticStyleExample = vi.fn().mockResolvedValue({
  example_id: "42:100:7",
  created_at: 100,
  pair_relation: "quoted",
  trigger_text: "新前句",
  reply_text: "新接话",
  learning_type: "observed",
  label: { interaction_actions: [], semantic_relations: [], intensity: "neutral", forms: [] },
  behavior_strategy: null,
});
const deleteLlmPersonaSemanticStyleExample = vi.fn().mockResolvedValue({
  deleted: true,
  example_id: "42:100:7",
});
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
  fetchLlmRepeaterSemanticStyle,
  fetchLlmStickerLabelOverview,
  postGroupStyleGovernanceManage,
  postLlmRepeaterSemanticStyleManage,
  postLlmStickerLabelManage,
}));
vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchLlmPersonaGroupStyle,
  fetchLlmPersonaSemanticStyleExamples,
  fetchLlmPersonaSemanticStyleGroups,
  fetchLlmPersonaExport,
  putLlmPersonaSemanticStyleExample,
  deleteLlmPersonaSemanticStyleExample,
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

  it("pages loaded expression samples and returns to page one on source changes", async () => {
    const user = userEvent.setup();
    const baseline = await fetchLlmPersonaSemanticStyleExamples.getMockImplementation()?.();
    const first = baseline.items[0];
    fetchLlmPersonaSemanticStyleExamples.mockResolvedValueOnce({
      total: 20,
      items: Array.from({ length: 20 }, (_, i) => ({
        ...first, example_id: String(i + 1), created_at: 100 - i, trigger_text: `例句 ${i + 1}`,
        learning_type: i < 16 ? "observed" : "self_reflection",
      })),
    });
    renderRoute(fullScope);
    const list = await screen.findByRole("list", { name: "本群样本" }, { timeout: 5000 });
    const queries = fetchLlmPersonaSemanticStyleExamples.mock.calls.length;
    expect(within(list).getAllByRole("listitem")).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "下一页" }));
    expect(within(list).getByText("例句 13")).toBeTruthy();
    expect(within(list).queryByText("例句 1")).toBeNull();
    await user.click(screen.getByRole("tab", { name: "真人接话" }));
    expect(within(list).getByText("例句 1")).toBeTruthy();
    expect(screen.getByRole("spinbutton", { name: "跳转到页码" })).toHaveProperty("value", "1");
    expect(fetchLlmPersonaSemanticStyleExamples).toHaveBeenCalledTimes(queries);
  }, 15000);

  it("uses shared decorative icons on primary cards across all learning tabs", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    const tabs = await screen.findByRole("tablist", { name: "表达学习分区" }, { timeout: 5000 });

    for (const [tab, headings] of [
      ["表达样本", ["表达样本"]],
      ["群黑话", ["群黑话词条"]],
      ["回复习惯", ["回复习惯"]],
      ["学习设置", ["群风格画像", "语义风格"]],
      ["跨群浏览", ["群表达学习"]],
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

    expect(await screen.findByText("请在页头选择 Bot 和群号，以查看本群学到的表达", {}, { timeout: 5000 })).not.toBeNull();
    expect(screen.getByText("接话样本供 AI 回复时参考。")).toBeTruthy();
    expect(screen.queryByText(/搜索仅覆盖已载入的样本/)).toBeNull();
    expect(screen.queryByRole("heading", { name: "全局表情标签" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "维护" }));
    expect(screen.queryByRole("heading", { name: "全局表情标签" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "场景正反例" })).toBeNull();
    expect(screen.getByRole("heading", { name: "人设导出" })).not.toBeNull();
    expect(screen.queryByRole("heading", { name: "群风格" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "语义风格" })).toBeNull();

    expect(fetchGroupStyleGovernance).not.toHaveBeenCalled();
    expect(fetchLlmRepeaterSemanticStyle).not.toHaveBeenCalled();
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

  it("toggles direct_enabled through the semantic manage action", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "学习设置" }));
    await user.click(await screen.findByRole("checkbox", { name: "直给倾向" }));

    await waitFor(() => expect(postLlmRepeaterSemanticStyleManage).toHaveBeenCalledWith({
      action: "direct_enabled",
      directEnabled: false,
      botId: 10001,
      groupId: 20002,
      scene: "group_chat",
    }));
  });

  it("renders the production semantic style examples for a group scope", async () => {
    renderRoute(fullScope);

    expect((await screen.findAllByText("前句")).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("接话").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("引用接话")).not.toBeNull();
    const sample = within(screen.getByRole("list", { name: "本群样本" })).getByRole("listitem");
    expect(sample.textContent).toContain("真人接话");
    expect(sample.querySelector("time")?.dateTime).toBe(new Date(100 * 1000).toISOString());
    const rowActions = within(sample).getByRole("group", { name: "样本操作" });
    expect(within(rowActions).getByRole("button", { name: /编辑样本/ })).not.toBeNull();
    expect(within(rowActions).getByRole("button", { name: /删除样本/ })).not.toBeNull();
    expect(screen.getByRole("button", { name: "学习新样本", pressed: true })).not.toBeNull();
    expect(screen.getByRole("button", { name: "回复时参考", pressed: true })).not.toBeNull();
    expect(screen.queryByRole("button", { name: "清空数据…" })).toBeNull();
    expect(postLlmRepeaterSemanticStyleManage).not.toHaveBeenCalled();
    expect(fetchLlmPersonaSemanticStyleExamples).toHaveBeenCalledWith({
      botId: 10001,
      groupId: 20002,
      scene: "group_chat",
      limit: 20,
    });
  });

  it("toggles each learning option for the selected group without changing the other", async () => {
    const user = userEvent.setup();
    fetchLlmRepeaterSemanticStyle
      .mockResolvedValueOnce({ collection_enabled: true, injection_enabled: false })
      .mockResolvedValueOnce({ collection_enabled: false, injection_enabled: false })
      .mockResolvedValueOnce({ collection_enabled: false, injection_enabled: true });
    renderRoute(fullScope);

    const toolbar = await screen.findByRole("group", { name: "本群语义学习开关" }, { timeout: 5000 });
    const collection = await within(toolbar).findByRole("button", { name: "学习新样本", pressed: true });
    const injection = within(toolbar).getByRole("button", { name: "回复时参考", pressed: false });
    collection.focus();
    await user.keyboard("[Space]");
    expect(document.activeElement).toBe(collection);
    await waitFor(() => expect(postLlmRepeaterSemanticStyleManage).toHaveBeenNthCalledWith(1, {
      action: "set_governance", botId: 10001, groupId: 20002, scene: "group_chat",
      collectionEnabled: false, injectionEnabled: false,
    }));
    await waitFor(() => {
      expect(collection.getAttribute("aria-pressed")).toBe("false");
      expect(collection.getAttribute("aria-disabled")).toBe("false");
    });
    await user.click(injection);
    await waitFor(() => expect(postLlmRepeaterSemanticStyleManage).toHaveBeenNthCalledWith(2, {
      action: "set_governance", botId: 10001, groupId: 20002, scene: "group_chat",
      collectionEnabled: false, injectionEnabled: true,
    }));

    await user.click(screen.getByRole("tab", { name: "学习设置" }));
    const settings = await screen.findByRole("region", { name: "语义风格" });
    await waitFor(() => {
      expect((within(settings).getByRole("checkbox", { name: "继续学习" }) as HTMLInputElement).checked).toBe(false);
      expect((within(settings).getByRole("checkbox", { name: "参与注入" }) as HTMLInputElement).checked).toBe(true);
    });
  });

  it("does not write a guess when one learning flag is missing", async () => {
    const user = userEvent.setup();
    fetchLlmRepeaterSemanticStyle.mockResolvedValueOnce({ collection_enabled: false });
    renderRoute(fullScope);

    const collection = await screen.findByRole("button", { name: "学习新样本", pressed: false }, { timeout: 5000 });
    const injection = screen.getByRole("button", { name: "回复时参考" });
    expect(collection.getAttribute("aria-disabled")).toBe("true");
    expect(injection.getAttribute("aria-pressed")).toBeNull();
    await user.click(collection);
    expect(postLlmRepeaterSemanticStyleManage).not.toHaveBeenCalled();
  });

  it("filters only the already loaded samples without changing Bot or group", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    const list = await screen.findByRole("list", { name: "本群样本" });
    const count = fetchLlmPersonaSemanticStyleExamples.mock.calls.length;
    expect(list.textContent).toContain("接话");
    await user.click(screen.getByRole("tab", { name: "牛牛复盘" }));
    expect(await screen.findByText("没有匹配的样本")).not.toBeNull();
    await user.click(screen.getByRole("tab", { name: "全部" }));
    await user.type(screen.getByRole("searchbox", { name: "搜索已载入样本" }), "不存在");
    expect(await screen.findByText("没有匹配的样本")).not.toBeNull();
    expect(screen.getByText(/匹配 0 组/).getAttribute("role")).toBe("status");
    expect(screen.getByText("没有匹配的样本").getAttribute("role")).toBe("status");
    await user.click(screen.getByRole("button", { name: "清除筛选" }));
    const search = screen.getByRole("searchbox", { name: "搜索已载入样本" });
    expect((search as HTMLInputElement).value).toBe("");
    await user.type(search, "接话");
    expect(screen.getByText(/匹配 1 组/).getAttribute("role")).toBe("status");
    expect(screen.queryByText("没有匹配的样本")).toBeNull();
    expect(screen.getByRole("list", { name: "本群样本" }).querySelector("mark")?.textContent).toBe("接话");
    expect(fetchLlmPersonaSemanticStyleExamples).toHaveBeenCalledTimes(count);
    expect(postLlmRepeaterSemanticStyleManage).not.toHaveBeenCalled();
  });

  it("edits and deletes a sample in the group chosen at the top without opening cross-group browse", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    const list = await screen.findByRole("list", { name: "本群样本" }, { timeout: 5000 });
    const edit = within(list).getByRole("button", { name: "编辑样本：前句" });
    await user.click(edit);
    const editor = await screen.findByRole("dialog", { name: "编辑表达样本" });
    expect(within(editor).getByText(/群 20002/)).not.toBeNull();
    const field = within(editor).getByLabelText("接话");
    await user.clear(field);
    await user.type(field, "当前群的接话更正");
    await user.click(within(editor).getByRole("button", { name: "保存" }));
    await waitFor(() => expect(putLlmPersonaSemanticStyleExample).toHaveBeenCalledWith("42:100:7", {
      bot_id: 10001,
      group_id: 20002,
      scene: "group_chat",
      trigger_text: "前句",
      reply_text: "当前群的接话更正",
    }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(edit));

    const deleteButton = within(list).getByRole("button", { name: "删除样本：前句" });
    await user.click(deleteButton);
    const firstConfirm = await screen.findByRole("alertdialog");
    expect(within(firstConfirm).getByText(/群 20002/)).not.toBeNull();
    await user.click(within(firstConfirm).getByRole("button", { name: "取消" }));
    expect(deleteLlmPersonaSemanticStyleExample).not.toHaveBeenCalled();
    await user.click(deleteButton);
    const confirm = await screen.findByRole("alertdialog");
    await user.click(within(confirm).getByRole("button", { name: "删除样本" }));
    await waitFor(() => expect(deleteLlmPersonaSemanticStyleExample).toHaveBeenCalledWith("42:100:7", {
      botId: 10001,
      groupId: 20002,
      scene: "group_chat",
    }));
    expect(fetchLlmPersonaSemanticStyleGroups).not.toHaveBeenCalled();
  });

  it("runs the quality action and renders the quality view", async () => {
    postLlmRepeaterSemanticStyleManage.mockResolvedValueOnce({
      status: {
        enabled: true,
        collection_enabled: true,
        injection_enabled: true,
        example_count: 3,
        profile_count: 2,
      },
      label_version: 5,
      positive_bot_style_count: 1,
    });
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "学习设置" }));
    await user.click(await screen.findByRole("button", { name: "更多操作" }));
    await user.click(await screen.findByRole("menuitem", { name: "质量评价" }));

    await waitFor(() => expect(postLlmRepeaterSemanticStyleManage).toHaveBeenCalledWith({
      action: "quality",
      botId: 10001,
      groupId: 20002,
      scene: "group_chat",
    }));
    const qualityBlock = (await screen.findByText("质量评价结果")).parentElement?.parentElement;
    expect(qualityBlock).not.toBeNull();
    const exampleKv = (await within(qualityBlock ?? document.body).findByText("样例 / 画像")).closest("div");
    expect(exampleKv?.textContent ?? "").toContain("3 / 2");
    const versionKv = (await within(qualityBlock ?? document.body).findByText("标签版本")).closest("div");
    expect(versionKv?.textContent ?? "").toContain("5");
  });

  it("requires confirmation before clearing semantic style", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "学习设置" }));
    const clearButtons = await screen.findAllByRole("button", { name: "清空数据…" });
    await user.click(clearButtons[1]);

    expect(postLlmRepeaterSemanticStyleManage).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("清空语义风格")).not.toBeNull();
    expect(within(dialog).getByText(/此操作不能恢复/)).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: "清空并继续学习" }));

    await waitFor(() => expect(postLlmRepeaterSemanticStyleManage).toHaveBeenCalledWith({
      action: "clear",
      botId: 10001,
      groupId: 20002,
      scene: "group_chat",
      continueLearning: true,
    }));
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

  it("keeps the same top scope while switching from sample browsing to the reply profile", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    const tabs = await screen.findByRole("tablist", { name: "表达学习分区" });
    const scope = screen.getByRole("region", { name: "学习范围" });
    expect(screen.getByText(/接话样本供 AI 回复时参考。收录不代表已引用/)).toBeTruthy();
    expect(scope.closest("header")?.querySelector("h1")?.textContent).toBe("学习");
    expect(within(tabs).getAllByRole("tab").map(tab => tab.textContent)).toEqual(["表达样本", "群黑话", "回复习惯", "学习设置", "跨群浏览", "互通组", "维护"]);
    expect(within(tabs).queryByText("查看与设置", { exact: true })).toBeNull();
    expect(within(tabs).queryByText("浏览与维护", { exact: true })).toBeNull();
    expect(scope.compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await screen.findByRole("list", { name: "本群样本" })).not.toBeNull();
    expect(fetchLlmPersonaGroupStyle).not.toHaveBeenCalled();
    await user.click(within(tabs).getByRole("tab", { name: "回复习惯" }));
    expect(await screen.findByRole("heading", { name: "回复习惯" })).not.toBeNull();
    expect(await screen.findByRole("region", { name: "习惯概览" })).not.toBeNull();
    const rhythm = screen.getByRole("figure", { name: "回复节奏分布" });
    const legend = within(rhythm).getByRole("list", { name: "各节奏占比" });
    expect(legend.textContent).toContain("单条75%");
    expect(legend.textContent).toContain("多条25%");
    expect(rhythm.querySelectorAll(".ai-reply-profile__arc")).toHaveLength(2);
    const length = screen.getByRole("figure", { name: "回复片段字数" });
    expect(within(length).getByText("50 字符")).not.toBeNull();
    expect(within(length).getByText("120 字符")).not.toBeNull();
    expect(length.querySelectorAll(".ai-reply-profile__bar > span")[1]?.getAttribute("style")).toContain("100%");
    expect(screen.queryByRole("list", { name: "本群样本" })).toBeNull();
    expect(screen.getByRole("region", { name: "学习范围" })).toBe(scope);
    expect(screen.queryByRole("group", { name: "本群语义学习开关" })).toBeNull();
    await waitFor(() => expect(screen.getByText("回复时使用画像").parentElement?.textContent).toContain("开启"));
    expect(fetchGroupStyleGovernance).toHaveBeenCalledWith({ botId: 10001, groupId: 20002 });
    await user.click(screen.getByRole("button", { name: "调整学习设置" }));
    expect(await screen.findByRole("region", { name: "群风格画像" })).not.toBeNull();
  });

  it("keeps keyboard tab navigation across groups and only shows the scope where needed", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    const tabs = await screen.findByRole("tablist", { name: "表达学习分区" });
    const settings = within(tabs).getByRole("tab", { name: "学习设置" });
    await user.click(settings);
    await user.keyboard("{ArrowRight}");
    expect(within(tabs).getByRole("tab", { name: "跨群浏览", selected: true })).toBe(document.activeElement);
    expect(screen.queryByRole("region", { name: "学习范围" })).toBeNull();
    await user.keyboard("{ArrowLeft}");
    expect(within(tabs).getByRole("tab", { name: "学习设置", selected: true })).toBe(document.activeElement);
    expect(screen.getByRole("region", { name: "学习范围" }).closest("header")).not.toBeNull();
  });

  it("expands evidence into key numbers, labeled details and sample distributions", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);
    await user.click(await screen.findByRole("tab", { name: "回复习惯" }));
    expect(await screen.findByRole("figure", { name: "表达形式" })).not.toBeNull();
    await user.click(await screen.findByText("查看整理依据"));
    const highlights = screen.getByLabelText("样本概况");
    expect(highlights.tagName).toBe("DL");
    expect(highlights.textContent).toContain("纳入样本10");
    expect(highlights.textContent).toContain("回答率40.0%");
    expect(within(screen.getByRole("region", { name: "采样范围" })).getByText("100 / 40")).not.toBeNull();
    const forms = screen.getByRole("figure", { name: "表达形式" });
    expect(forms.textContent).toContain("提问2 次");
    expect(forms.querySelector(".ai-profile-evidence__segments")).not.toBeNull();
  });

  it("does not draw placeholder distributions and links back to this group's samples", async () => {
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
    await user.click(screen.getByRole("button", { name: "浏览本群表达样本" }));
    expect(await screen.findByRole("list", { name: "本群样本" })).not.toBeNull();
    expect(fetchLlmPersonaSemanticStyleExamples).toHaveBeenCalledWith({
      botId: 10001, groupId: 20002, scene: "group_chat", limit: 20,
    });
  });

  it("keeps actual semantic samples visible when the group profile fails", async () => {
    const user = userEvent.setup();
    fetchLlmPersonaGroupStyle.mockRejectedValueOnce(new Error("group profile unavailable"));
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "回复习惯" }));
    await waitFor(() => expect(fetchLlmPersonaGroupStyle).toHaveBeenCalled());
    await user.click(screen.getByRole("tab", { name: "表达样本" }));

    expect(await screen.findByRole("region", { name: "表达样本" })).not.toBeNull();
    expect((await screen.findAllByText("前句")).length).toBeGreaterThan(1);
    expect((await screen.findAllByText("接话")).length).toBeGreaterThan(1);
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

  it("browses group expression learning and edits then deletes a sample", async () => {
    const user = userEvent.setup();
    renderRoute(fullScope);

    await user.click(await screen.findByRole("tab", { name: "跨群浏览" }));
    expect(await screen.findByRole("heading", { name: "群表达学习" })).not.toBeNull();
    expect(screen.queryByRole("region", { name: "学习范围" })).toBeNull();
    const groupButton = await screen.findByRole("button", { name: /群 40004/ });
    await waitFor(() => expect(fetchLlmPersonaSemanticStyleGroups).toHaveBeenCalledWith({ query: "", limit: 100 }));
    await user.click(groupButton);

    expect(await screen.findByText("群聊里习惯顺着接一句")).not.toBeNull();
    expect(await screen.findByRole("heading", { name: "接话策略" })).not.toBeNull();
    expect(await screen.findByText("日常闲聊")).not.toBeNull();
    await waitFor(() => expect(fetchLlmPersonaSemanticStyleExamples).toHaveBeenCalledWith({
      botId: 30003,
      groupId: 40004,
      scene: "group_chat",
      limit: 50,
    }));
    const crossSamples = await screen.findByRole("list", { name: "跨群样本" });
    const row = within(crossSamples).getByRole("listitem");
    expect(row.querySelector("time")?.dateTime).toBe(new Date(100 * 1000).toISOString());
    const rowActions = within(row).getByRole("group", { name: "样本操作" });
    await user.click(within(rowActions).getByRole("button", { name: /编辑样本/ }));

    const editDialog = await screen.findByRole("dialog");
    const triggerField = within(editDialog).getByLabelText("前句");
    await user.clear(triggerField);
    await user.type(triggerField, "新前句");
    const replyField = within(editDialog).getByLabelText("接话");
    await user.clear(replyField);
    await user.type(replyField, "新接话");
    await user.click(within(editDialog).getByRole("button", { name: "保存" }));

    await waitFor(() => expect(putLlmPersonaSemanticStyleExample).toHaveBeenCalledWith("42:100:7", {
      bot_id: 30003,
      group_id: 40004,
      scene: "group_chat",
      trigger_text: "新前句",
      reply_text: "新接话",
    }));

    const deleteButtons = await screen.findAllByRole("button", { name: /删除样本/ });
    await user.click(deleteButtons[0]);
    const deleteDialog = await screen.findByRole("alertdialog");
    expect(within(deleteDialog).getByText("删除表达样本")).not.toBeNull();
    await user.click(within(deleteDialog).getByRole("button", { name: "删除样本" }));
    await waitFor(() => expect(deleteLlmPersonaSemanticStyleExample).toHaveBeenCalledWith("42:100:7", {
      botId: 30003,
      groupId: 40004,
      scene: "group_chat",
    }));
  });
});
