// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import RepeaterPage from "./RepeaterPage";
import RepeaterRecordsPanel from "@/pages/repeater/RepeaterRecordsPanel";
import { AiObservationScopeProvider } from "@/components/ai/AiObservationScopeContext";
import GroupDiagnostics from "@/components/GroupDiagnostics";

const get = vi.hoisted(() => vi.fn());
const post = vi.hoisted(() => vi.fn());
const instances = vi.hoisted(() => vi.fn());
const fetchConfig = vi.hoisted(() => vi.fn());
const saveConfig = vi.hoisted(() => vi.fn());
const copy = vi.hoisted(() => vi.fn().mockResolvedValue(true));
vi.mock("@/utils/clipboard", () => ({ copyTextToClipboard: copy }));
vi.mock("@/api/fullConsole", () => ({
  fetchInstances: instances,
  fetchPluginConfig: fetchConfig,
  putPluginConfig: saveConfig,
  fetchGroupList: async () => ({ groups: [{ group_id: 222, group_name: "测试群" }] }),
}));
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: new Set() }) }));
vi.mock("@/api/consoleOpenapiClient", () => ({ consoleOpenapiGet: get, consoleOpenapiPost: post }));
vi.mock("@/components/PluginConfigWorkspace", () => ({
  default: ({ pluginName }: { pluginName: string }) => <div>{pluginName} 表单</div>,
}));

const config = (enabled: boolean) => ({
  plugin: "repeater", module: "repeater",
  fields: [{ name: "diagnostic_message_preview", kind: "bool", current: enabled }],
  application: { saved: true, runtime_status: "applied" },
});
fetchConfig.mockResolvedValue({ fields: [] });

function openPage(tab = "overview") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/repeater?tab=${tab}`]}><RepeaterPage /></MemoryRouter>
  </QueryClientProvider>);
}

function openRecords(search = "") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10000 } } });
  render(<QueryClientProvider client={client}>
    <MemoryRouter initialEntries={[`/tasks?tab=repeater${search ? `&${search}` : ""}`]}>
      <AiObservationScopeProvider><RepeaterRecordsPanel /></AiObservationScopeProvider>
    </MemoryRouter>
  </QueryClientProvider>);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  get.mockReset();
  post.mockReset();
  fetchConfig.mockReset().mockResolvedValue({ fields: [] });
  saveConfig.mockReset();
});

it("按群消息计算入队比例，缺失值不当零", async () => {
  get.mockImplementation(async path => path === "/repeater-metrics" ? { group_messages: 80, day_key: "2026-12-20", counters: { learn_enqueued: 42 }, timings: {}, lanes: {},
    latency: { total: { count: 1, p50: 123, p95: 123, p99: 123 } },
    recent: [{ group_id: 222, bot_id: 111, message_id: -33, at: 100, total_ms: 123, outcome: "sent",
      steps: [{ stage: "typing", ms: 100, end_ms: 123 }] }],
  } : { stages: { learn: "enqueued" } });
  openPage();
  expect(await screen.findByText("52.5%")).toBeTruthy();
  expect(screen.queryByText("0%")).toBeNull();
  expect(get.mock.calls.filter(([path]) => path === "/repeater-metrics")).toHaveLength(1);
  expect(get.mock.calls.some(([path]) => path === "/repeater-metrics/trace")).toBe(false);
  expect(screen.getByRole("link", { name: "复读记录" }).getAttribute("href")).toBe("/tasks?tab=repeater");
  await userEvent.click(screen.getByText("复读配置"));
  expect(await screen.findByText("repeater 表单")).toBeTruthy();
});

it("窄屏将复读范围筛选移到分区标签之后，避免页头操作挤压", async () => {
  vi.stubGlobal("matchMedia", vi.fn((query: string) => ({
    matches: query === "(width < 48rem)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
  instances.mockResolvedValue({ nonebot_bots: [] });
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {}, recent: [] });

  openPage();

  const scope = await screen.findByRole("combobox", { name: "Bot 账号" });
  expect(scope.closest(".management-tabs")).toBeTruthy();
  expect(scope.closest(".page-masthead__actions")).toBeNull();
  expect(document.querySelector(".repeater-masthead__operations")).toBeTruthy();
});

it("选择 Bot 和群做群诊断并在复读记录中保留负消息 ID 筛选", async () => {
  instances.mockResolvedValue({ nonebot_bots: [{ self_id: "111" }, { self_id: "333" }] });
  get.mockResolvedValueOnce({ counters: {}, timings: {}, lanes: {} });
  get.mockImplementation(async path => path === "/repeater-metrics/group"
    ? { messages: 4, branches: 4, reasons: { reject_count: 3 }, offline: { messages: 4, hits: 2, replay: [2, 1, 0, 0] } }
    : { stages: { learn: "enqueued" } });
  openPage("overview");
  await userEvent.click(await screen.findByRole("combobox", { name: "Bot 账号" }));
  await userEvent.click(await screen.findByRole("option", { name: /111/ }));
  await userEvent.click(screen.getByRole("combobox", { name: "群聊" }));
  await userEvent.click(await screen.findByRole("option", { name: /测试群/ }));
  expect((await screen.findByRole("link", { name: "调整本群配置" })).getAttribute("href")).toContain("group=222");
  expect(screen.getByRole("link", { name: "复读记录" }).getAttribute("href")).toBe("/tasks?tab=repeater&bot=111&group=222");
  await userEvent.click(screen.getByRole("button", { name: "离线回放" }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("/repeater-metrics/group",
    expect.objectContaining({ params: { group_id: "222", replay: true } })));
  await userEvent.click(screen.getByRole("combobox", { name: "Bot 账号" }));
  await userEvent.click(await screen.findByRole("option", { name: /333/ }));
  expect(screen.getByRole("combobox", { name: "群聊" }).textContent).not.toContain("测试群");

  cleanup();
  openRecords("bot=111&group=222");
  fireEvent.change(await screen.findByLabelText("消息 ID"), { target: { value: "-33" } });
  expect(await screen.findByText("已入队")).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", expect.objectContaining({ params: { bot_id: "111", group_id: "222", message_id: "-33", include_content: true } }));
});

it("按群校准需确认，保留其他设置并按新版本撤销", async () => {
  const original = { "222": { repeat_threshold: 4 }, "333": { repeater_answer_enabled: false } };
  const presets = [
    { label: "安静", threshold: 4, weights: [5, 15, 80] },
    { label: "适中", threshold: 3, weights: [7, 23, 70] },
    { label: "活跃", threshold: 3, weights: [35, 45, 20] },
  ];
  const fields = [
    { name: "repeater_group_overrides", kind: "json", current: original, can_inherit: true },
    { name: "repeater_answer_enabled", kind: "bool", current: true },
    { name: "answer_threshold", kind: "int", current: 3, ui_widget: { kind: "answer_frequency", presets } },
    { name: "answer_threshold_weights", kind: "json", current: presets[2].weights },
  ];
  const zero = [0, 0, 0, 0];
  const sample = { messages: 200, hits: 60, repeats: 0, replay: [60, 30, 0, 0] };
  get.mockImplementation(async () => ({ messages: 200, reasons: {}, retained: zero, duplicates: zero, references: zero,
    replay: zero, offline: { ...sample } }));
  saveConfig.mockResolvedValue({ ...config(true), revision: "v2" });
  const client = new QueryClient();
  const view = (revision: string, inherited = false) => <QueryClientProvider client={client}><MemoryRouter>
    <GroupDiagnostics group="222" fields={fields.map(f => f.can_inherit && inherited ? { ...f, can_inherit: false } : f)}
      revision={revision} />
  </MemoryRouter></QueryClientProvider>;
  const { rerender } = render(view("v1"));
  const click = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));
  await click("离线回放");
  await click("应用建议");
  await click("取消");
  expect(saveConfig).not.toHaveBeenCalled();
  await click("应用建议");
  rerender(view("new"));
  expect(screen.queryByRole("button", { name: "确认应用到群 222" })).toBeNull();
  saveConfig.mockRejectedValueOnce(new Error("conflict"));
  await click("应用建议");
  await click("确认应用到群 222");
  await screen.findByRole("alert");
  expect(saveConfig).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "撤销本次调整" })).toBeNull();
  rerender(view("v1"));
  await click("应用建议");
  await click("确认应用到群 222");
  expect(saveConfig).toHaveBeenCalledWith("repeater", { repeater_group_overrides: {
    ...original, "222": { repeat_threshold: 4, answer_threshold: 3, answer_threshold_weights: [7, 23, 70] },
  } }, "v1");
  rerender(view("v2"));
  await click("撤销本次调整");
  await click("确认撤销");
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { repeater_group_overrides: original }, "v2");
  rerender(view("v3", true));
  await click("应用建议");
  await click("确认应用到群 222");
  rerender(view("v2"));
  await click("撤销本次调整");
  await click("确认撤销");
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { __inherit__: ["repeater_group_overrides"] }, "v2");
  sample.messages = 99;
  await click("重新回放");
  await screen.findByText(/样本偏少/);
  expect(screen.queryByRole("button", { name: "应用建议" })).toBeNull();
});

it("离线回放建议与在线实际接话率背离时给出提示", async () => {
  const presets = [
    { label: "安静", threshold: 4, weights: [5, 15, 80] },
    { label: "适中", threshold: 3, weights: [7, 23, 70] },
    { label: "活跃", threshold: 3, weights: [35, 45, 20] },
  ];
  const fields = [
    { name: "repeater_group_overrides", kind: "json", current: {}, can_inherit: true },
    { name: "repeater_answer_enabled", kind: "bool", current: true },
    { name: "answer_threshold", kind: "int", current: 3, ui_widget: { kind: "answer_frequency", presets } },
    { name: "answer_threshold_weights", kind: "json", current: presets[1].weights },
  ];
  const zero = [0, 0, 0, 0];
  get.mockResolvedValue({
    messages: 1961,
    branches: 1961,
    answers: 106,
    reasons: {},
    retained: zero,
    duplicates: zero,
    references: zero,
    replay: zero,
    offline: { messages: 256, hits: 30, repeats: 7, limited: true, replay: [30, 10, 0, 0] },
  });
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><MemoryRouter>
    <GroupDiagnostics group="948099992" fields={fields} revision="v1" />
  </MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("button", { name: "离线回放" }));
  expect(await screen.findByText(/在线实际接话率 5\.4%/)).toBeTruthy();
  expect(screen.getByText(/调高档位可能导致偏吵/)).toBeTruthy();
});

it("处理与主动等待分别按 P95 排序，刻度互不影响", async () => {
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {}, recent: [], latency: {
    total: { count: 91, p50: 4277, p95: 6340, p99: 7028 },
    db_find: { count: 84, p50: 16, p95: 268, p99: 375 },
    typing: { count: 91, p50: 3052, p95: 5036, p99: 5229 },
    protocol: { count: 91, p50: 242, p95: 545, p99: 765 },
    scrub: { count: 0, p50: 0, p95: 0, p99: 0 },
  } });
  openPage();
  const summary = await screen.findByText("今日群消息");
  const region = screen.getByRole("region", { name: "首段延迟排行" });
  expect(summary.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(region).getByText(/首段总延迟/)).toBeTruthy();
  const handling = within(region).getByRole("region", { name: "处理与排队" });
  const wait = within(region).getByRole("region", { name: "主动等待" });
  const rows = within(handling).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(rows[0].textContent).toContain("协议调用");
  expect(rows[1].textContent).toContain("语料检索");
  expect(handling.querySelector(".repeater-latency__axis")?.textContent).toContain("900 ms");
  expect(within(handling).queryByText("模拟打字")).toBeNull();
  expect(within(wait).getByText("模拟打字")).toBeTruthy();
  expect(within(wait).getByText("5.04 秒")).toBeTruthy();
  expect(wait.querySelector(".repeater-latency__axis")?.textContent).toContain("6 秒");
});

it("用排序条展示未接话原因，以占用率展示派发通道，同时保留明细", async () => {
  get.mockResolvedValue({
    day_key: "2026-12-21", recent: [], latency: {},
    counters: { reply_skip_recent: 7, bundle_stage_db_miss: 21, reply_skip_text: 2, bundle_reject_count: 4, bundle_reject_scope: 0 },
    timings: { bundle_ms_p50: 10, bundle_ms_p95: 25 },
    lanes: { chat: { in_use: 1, limit: 4, attempts: 9, wait_ms: 1200, timeouts: 0 } },
  });
  openPage();
  const today = await screen.findByRole("region", { name: "今日统计" });
  expect(within(today).getByRole("link", { name: "核对接话门槛与权重" }).getAttribute("href"))
    .toContain("/repeater?tab=config&field=answer_threshold");
  expect(within(today).queryByText("确认允许使用的语料范围")).toBeNull();
  expect(within(today).getByText("未找到语料").compareDocumentPosition(within(today).getByText("近期重复")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(today).getByText("25 ms")).toBeTruthy();
  const lanes = screen.getByRole("region", { name: "派发通道" });
  expect(within(lanes).getByText("1 / 4")).toBeTruthy();
  await userEvent.click(within(lanes).getByText("等待与占用明细"));
  expect(within(lanes).getByText("1.2 s")).toBeTruthy();
});

it("首屏精简记录，键盘进入独立详情、切换和返回列表，按累计耗时绘制阶段", async () => {
  const recent = Array.from({ length: 10 }, (_, i) => ({
    group_id: 222, bot_id: 111, message_id: 100 + i, at: 100 + i,
    outcome: i === 0 ? "sent" : "pending", total_ms: 1200, complete_origin: true,
    steps: [
      { stage: "ingress", ms: 300, end_ms: 300 },
      { stage: "stagger", ms: 100, end_ms: 600 },
      { stage: "typing", ms: 600, end_ms: 1200 },
    ],
  }));
  get.mockImplementation(async (path) => path === "/repeater-metrics"
    ? { recent, counters: {}, timings: {}, lanes: {} }
    : { stages: {} });
  openRecords();
  const list = await screen.findByRole("list", { name: "最近复读记录" });
  expect(list.querySelector('[data-task-scope="bot"] svg.lucide-bot')).toBeTruthy();
  expect(list.querySelector('[data-task-scope="group"] svg.lucide-users')).toBeTruthy();
  expect(list.querySelector('[data-task-scope="user"]')).toBeNull();
  expect(within(list).getAllByRole("button", { name: /查看详情/ })).toHaveLength(8);
  expect(get.mock.calls.some(([path]) => path === "/repeater-metrics/trace")).toBe(false);

  const first = within(list).getByRole("button", { name: /消息 ID 100/ });
  first.focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.queryByRole("list", { name: "最近复读记录" })).toBeNull();
  const workspace = screen.getByRole("region", { name: "复读详情" });
  expect(workspace.closest(".ai-task-detail-workspace")).not.toBeNull();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "返回列表" }));
  const detail = within(workspace).getByRole("region", { name: "耗时明细" });
  expect(within(detail).getByText("500 ms")).toBeTruthy();
  expect(within(detail).getByText("700 ms")).toBeTruthy();
  expect([...detail.querySelectorAll(".repeater-record-step__cumulative")].some(el => el.textContent === "600 ms")).toBe(true);
  const bar = within(detail).getByText("联动错峰").closest("li")?.querySelector("i");
  expect(parseFloat(bar?.style.insetInlineStart ?? "")).toBeCloseTo(41.67);
  expect(bar?.style.insetInlineEnd).toBe("50%");

  const navigation = workspace.parentElement!.querySelector("nav")!;
  const second = within(navigation).getByRole("button", { name: /消息 ID 101/, hidden: true });
  fireEvent.click(second);
  expect(second.getAttribute("aria-current")).toBe("true");
  expect(within(workspace).getAllByRole("region", { name: "耗时明细" })).toHaveLength(1);
  const before = within(navigation).getAllByRole("button", { hidden: true }).map(button => button.getAttribute("aria-label"));
  recent.unshift(recent.pop()!);
  const reads = get.mock.calls.filter(([path]) => path === "/repeater-metrics").length;
  await userEvent.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(get.mock.calls.filter(([path]) => path === "/repeater-metrics").length).toBeGreaterThan(reads));
  expect(within(navigation).getAllByRole("button", { hidden: true }).map(button => button.getAttribute("aria-label"))).toEqual(before);

  await userEvent.click(screen.getByRole("button", { name: "返回列表" }));
  const returned = screen.getByRole("list", { name: "最近复读记录" });
  expect(document.activeElement).toBe(within(returned).getByRole("button", { name: /消息 ID 100/ }));
  await userEvent.click(screen.getByRole("button", { name: "展开其余 2 条" }));
  expect(within(returned).getByRole("button", { name: /消息 ID 109/ })).toBeTruthy();
});

it("完整正文区分实际投递、未投递和非文本内容，并在过期后清除", async () => {
  get.mockImplementation(async (path, config) => {
    if (path !== "/repeater-metrics/trace") return {
      counters: {}, timings: {}, lanes: {},
      recent: ["miss", "sent"].map((outcome, i) => ({
        group_id: 222, bot_id: 111, message_id: 150 + i, at: 100, outcome, total_ms: 25, steps: [],
      })),
    };
    return {
      stages: {},
      preview_enabled: true,
      message_preview: {
        source: "群友原话 <em>按文本展示</em>",
        delivered: config.params.message_id === "150" ? [] : ["真正发出的句子", null],
        more: false,
        remaining_ms: 500,
      },
    };
  });
  openRecords();
  const first = await screen.findByRole("button", { name: /消息 ID 150/ });
  expect(screen.queryByText(/群友原话/)).toBeNull();
  await userEvent.click(first);
  let preview = await screen.findByRole("region", { name: "消息正文" });
  expect(within(preview).getByText("未投递")).toBeTruthy();
  expect(within(preview).getByText("群友原话 <em>按文本展示</em>")).toBeTruthy();
  expect(preview.querySelector("em")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "返回列表" }));
  await userEvent.click(screen.getByRole("button", { name: /查看详情：消息 ID 151/ }));
  preview = await screen.findByRole("region", { name: "消息正文" });
  expect(within(preview).getByText("真正发出的句子")).toBeTruthy();
  expect(within(preview).getByText("已投递非文本内容")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("真正发出的句子")).toBeNull(), { timeout: 1500 });
});

it("区分无纯文本与文本过短，保留已授权的单字正文", async () => {
  fetchConfig.mockResolvedValue(config(true));
  const recent = ["no_text", "short_text"].map((reason, i) => ({
    group_id: 222, bot_id: 111, message_id: 160 + i, at: 100, outcome: "skipped", total_ms: 25,
    steps: [{ stage: "candidate", reason, ms: 25, end_ms: 25 }],
    trigger_preview: i ? { text: "嗯", remaining_ms: 30000 } : null,
  }));
  get.mockImplementation(async (path, options) => path !== "/repeater-metrics/trace"
    ? { counters: {}, timings: {}, lanes: {}, recent }
    : {
      stages: {},
      preview_enabled: true,
      timeline: recent.find(row => String(row.message_id) === options.params.message_id),
      message_preview: { source: options.params.message_id === "160" ? null : "嗯", delivered: [], more: false, remaining_ms: 30000 },
    });
  openRecords();
  const list = await screen.findByRole("list", { name: "最近复读记录" });
  expect(within(list).getByText("无有效纯文本")).toBeTruthy();
  expect(await within(list).findByText("嗯")).toBeTruthy();
  expect(within(list).getByText("文本过短")).toBeTruthy();
  await userEvent.click(within(list).getByRole("button", { name: /消息 ID 160/ }));
  let preview = await screen.findByRole("region", { name: "消息正文" });
  expect(within(preview).getByText("无可展示的纯文本")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "返回列表" }));
  await userEvent.click(screen.getByRole("button", { name: /查看详情：消息 ID 161/ }));
  preview = await screen.findByRole("region", { name: "消息正文" });
  expect(within(preview).getByText("嗯")).toBeTruthy();
});

it("页头和主标签不进入正文滚动区，查询入口在复读记录中明确按消息 ID", async () => {
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {} });
  openPage();
  const header = screen.getByRole("heading", { name: "复读与接话" });
  const tabs = screen.getByRole("tablist", { name: "复读分区" });
  const summary = await screen.findByText("今日群消息");
  const body = summary.closest(".page-viewport__body");
  expect(body).toBeTruthy();
  expect(body?.contains(header)).toBe(false);
  expect(body?.contains(tabs)).toBe(false);
  expect(header.closest("header")?.contains(screen.getByRole("combobox", { name: "Bot 账号" }))).toBe(true);
  expect(screen.getByRole("combobox", { name: "Bot 账号" }).textContent).toContain("全部 Bot");
  expect(screen.getByRole("combobox", { name: "群聊" }).textContent).toContain("全部群聊");
  await userEvent.click(screen.getByRole("tab", { name: "复读配置" }));
  expect(body?.contains(screen.getByText("repeater 表单"))).toBe(true);

  cleanup();
  openRecords();
  expect(await screen.findByRole("search", { name: "按消息 ID 查询" })).toBeTruthy();
  expect(screen.getByLabelText("消息 ID")).toBeTruthy();
});

it("开启和关闭正文无需手动刷新，保留已展开记录并重新查询对应权限", async () => {
  let enabled = false;
  fetchConfig.mockImplementation(async () => config(enabled));
  saveConfig.mockImplementation(async (_, values) => {
    enabled = values.diagnostic_message_preview;
    return config(enabled);
  });
  get.mockImplementation(async (path, request) => {
    const include = enabled && request?.params?.include_content;
    return path === "/repeater-metrics" ? {
      counters: {}, timings: {}, lanes: {},
      recent: [{ bot_id: 111, group_id: 222, message_id: -33, at: 100, outcome: "sent", total_ms: 25, steps: [],
        trigger_preview: include ? { text: "触发消息标题", remaining_ms: 60000 } : null }],
    } : { stages: {}, preview_enabled: enabled,
      message_preview: include ? { source: "仅详情正文", delivered: ["实际回复"], more: false, remaining_ms: 60000 } : null };
  });
  openRecords();
  const toggle = await screen.findByRole("checkbox", { name: "记录复读正文" }) as HTMLInputElement;
  expect(toggle.checked).toBe(false);
  await userEvent.click(await screen.findByRole("button", { name: /消息 ID -33/ }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", expect.objectContaining({ params: expect.objectContaining({ include_content: false }) })));
  expect(screen.queryByText("仅详情正文")).toBeNull();
  await userEvent.click(toggle);
  await waitFor(() => expect(toggle.checked).toBe(true));
  expect(await within(screen.getByRole("region", { name: "复读详情" })).findByText("触发消息标题")).toBeTruthy();
  expect(await screen.findByText("仅详情正文")).toBeTruthy();
  expect(screen.getByText("实际回复")).toBeTruthy();
  expect(screen.getByRole("region", { name: "复读详情" })).toBeTruthy();
  expect(get).toHaveBeenCalledWith("/repeater-metrics", expect.objectContaining({ params: { include_content: true } }));
  expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", expect.objectContaining({ params: expect.objectContaining({ include_content: true }) }));
  expect(saveConfig).toHaveBeenNthCalledWith(1, "repeater", { diagnostic_message_preview: true });
  await waitFor(() => expect(toggle.disabled).toBe(false));
  await userEvent.click(toggle);
  await waitFor(() => expect(screen.queryByText("仅详情正文")).toBeNull());
  await waitFor(() => expect(toggle.checked).toBe(false));
  expect(screen.queryByText("触发消息标题")).toBeNull();
  expect(screen.queryByText("实际回复")).toBeNull();
  expect(saveConfig).toHaveBeenNthCalledWith(2, "repeater", { diagnostic_message_preview: false });
  expect(screen.getByRole("region", { name: "复读详情" })).toBeTruthy();
});

it("旧 Bot 没有正文开关时不假装可用，保存失败时保留服务端状态", async () => {
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {} });
  openRecords();
  await screen.findByRole("heading", { name: /最近复读/ });
  expect(screen.queryByRole("checkbox", { name: "记录复读正文" })).toBeNull();
  cleanup();
  fetchConfig.mockResolvedValue(config(false));
  saveConfig.mockRejectedValue(new Error("write failed"));
  openRecords();
  const toggle = await screen.findByRole("checkbox", { name: "记录复读正文" }) as HTMLInputElement;
  await userEvent.click(toggle);
  expect(await screen.findByText("未能确认保存结果，请重试")).toBeTruthy();
  expect(toggle.checked).toBe(false);
});

it("汇总下按负消息 ID 找最近记录，歧义时不盲查多个群", async () => {
  get.mockImplementation(async (path) => path === "/repeater-metrics" ? {
    counters: {}, timings: {}, lanes: {},
    recent: [111, 333].map(bot_id => ({ bot_id, group_id: 222, message_id: -33, at: 100, outcome: "sent", total_ms: 25, steps: [] })),
  } : { stages: { learn: "enqueued" } });
  openRecords();
  await screen.findByRole("heading", { name: /最近复读/ });
  const input = screen.getByRole("searchbox", { name: "消息 ID" });
  fireEvent.change(input, { target: { value: "-33" } });
  expect(await screen.findByText(/多条同 ID/)).toBeTruthy();
  expect(get.mock.calls.some(([path]) => path === "/repeater-metrics/trace")).toBe(false);
  await userEvent.click(screen.getByRole("button", { name: "Bot 333 · 群 222" }));
  expect(await screen.findByText("已入队")).toBeTruthy();
  expect(get.mock.calls.filter(([path]) => path === "/repeater-metrics/trace")).toHaveLength(1);
  expect(get).toHaveBeenCalledWith("/repeater-metrics/trace", expect.objectContaining({ params: { bot_id: "333", group_id: "222", message_id: "-33", include_content: true } }));
  await userEvent.click(screen.getByRole("button", { name: "清除查询" }));
  expect((input as HTMLInputElement).value).toBe("");
  fireEvent.change(input, { target: { value: "900" } });
  expect(await screen.findByText(/最近复读中未找到此消息 ID/)).toBeTruthy();
  expect(get.mock.calls.filter(([path]) => path === "/repeater-metrics/trace")).toHaveLength(1);
});

it("仅在明确开启时请求有时限的触发标题，过期或关闭后退回诊断原因", async () => {
  fetchConfig.mockResolvedValue(config(true));
  saveConfig.mockImplementation(async (_, values) => config(values.diagnostic_message_preview));
  get.mockImplementation(async (path, config) => path === "/repeater-metrics" ? {
    counters: {}, timings: {}, lanes: {},
    recent: [150, 151].map((message_id, i) => ({
      group_id: 222, bot_id: 111, message_id, at: 100, outcome: "miss", total_ms: 25,
      steps: [{ stage: "candidate", reason: "none", ms: 25, end_ms: 25 }],
      trigger_preview: config?.params.include_content ? { text: i ? "关闭即隐藏" : "限时触发标题", remaining_ms: i ? 60000 : 30000 } : null,
    })),
  } : { stages: {} });
  openRecords();
  const title = await screen.findByText("限时触发标题");
  const list = await screen.findByRole("list", { name: "最近复读记录" });
  const row = within(list).getByRole("button", { name: /消息 ID 150/ }).closest("li")!;
  expect(row.contains(title)).toBeTruthy();
  expect(within(row).getByText("未命中")).toBeTruthy();
  expect(within(row).getByText("候选筛选")).toBeTruthy();
  expect(row.textContent).toContain("原因：无候选");
  // Drive the visibility refresh at expiry, independent of machine load/real timers.
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31000);
  try {
    fireEvent(document, new Event("visibilitychange"));
    await waitFor(() => expect(within(list).queryByText("限时触发标题")).toBeNull());
  } finally {
    now.mockRestore();
  }
  expect(within(row).getByText("无候选")).toBeTruthy();
  expect(within(list).getByText("关闭即隐藏")).toBeTruthy();
  await userEvent.click(screen.getByRole("checkbox", { name: "记录复读正文" }));
  await waitFor(() => expect(screen.queryByText("关闭即隐藏")).toBeNull());
  expect(await screen.findAllByText("无候选")).toHaveLength(2);
  expect(get).toHaveBeenCalledWith("/repeater-metrics", expect.objectContaining({ params: { include_content: false } }));
});


it("本地归档可按关键词和消息 ID 跨页查询，关闭立即移除正文", async () => {
  const archiveConfig = (enabled: boolean) => ({
    ...config(false), fields: [...config(false).fields, { name: "diagnostic_message_archive", kind: "bool", current: enabled }],
  });
  fetchConfig.mockResolvedValue(archiveConfig(true));
  saveConfig.mockResolvedValue(archiveConfig(false));
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {}, recent: [] });
  post.mockResolvedValue({ archive_enabled: true, has_more: true, recent: [{
    bot_id: 111, group_id: 222, message_id: -33, at: 100, total_ms: 25, outcome: "miss", steps: [],
    trigger_preview: { text: "归档关键词正文", remaining_ms: 60000 },
  }] });
  openRecords();
  const input = await screen.findByRole("searchbox", { name: "消息 ID 或关键词" });
  fireEvent.change(input, { target: { value: "关键词" } });
  expect(await screen.findByText("归档关键词正文")).toBeTruthy();
  const archiveHeading = screen.getByRole("heading", { name: /最近复读.*本地归档/ });
  const returnLive = screen.getByRole("button", { name: "返回实时" });
  expect(archiveHeading.closest(".ui-surface-card")).toBe(returnLive.closest(".ui-surface-card"));
  expect(screen.queryByRole("button", { name: "查询" })).toBeNull();
  await userEvent.click(within(screen.getByRole("list", { name: "归档记录" })).getByRole("button", { name: "复制 ID" }));
  expect(copy).toHaveBeenCalledWith("-33");
  expect(screen.queryByRole("region", { name: "复读详情" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: /查看详情：消息 ID -33/ }));
  expect(screen.getByRole("region", { name: "复读详情" })).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "返回列表" }));
  expect(screen.getByRole("list", { name: "归档记录" })).toBeTruthy();
  expect(post).toHaveBeenCalledWith("/repeater-metrics/search", { keyword: "关键词", offset: 0, limit: 24 }, expect.anything());
  fireEvent.change(input, { target: { value: "-33" } });
  await waitFor(() => expect(post).toHaveBeenCalledWith("/repeater-metrics/search", { message_id: "-33", offset: 0, limit: 24 }, expect.anything()));
  await screen.findByText("归档关键词正文");
  await userEvent.click(screen.getByRole("combobox", { name: "记录复读正文" }));
  await userEvent.click(await screen.findByRole("option", { name: "关闭" }));
  await userEvent.click(await screen.findByRole("button", { name: "关闭并清除" }));
  await waitFor(() => expect(screen.queryByText("归档关键词正文")).toBeNull());
  expect(saveConfig).toHaveBeenCalledWith("repeater", { diagnostic_message_archive: false, diagnostic_message_preview: false });
});

it("成功时以真实已投递正文作为第二行，过期预览不展示", async () => {
  fetchConfig.mockResolvedValue(config(true));
  get.mockImplementation(async path => path === "/repeater-metrics" ? {
    counters: {}, timings: {}, lanes: {},
    recent: [
      { group_id: 222, bot_id: 111, message_id: 150, at: 100, outcome: "sent", total_ms: 25,
        steps: [{ stage: "repeater_delivery", reason: "sent", ms: 25, end_ms: 25 }],
        trigger_preview: { text: "触发消息", reply_text: "实际发出的复读", remaining_ms: 60000 } },
      { group_id: 222, bot_id: 111, message_id: 151, at: 101, outcome: "sent", total_ms: 25, steps: [],
        trigger_preview: { text: "", reply_text: "过期回复不可见", remaining_ms: 0 } },
    ],
  } : { stages: {} });
  openRecords();
  const list = await screen.findByRole("list", { name: "最近复读记录" });
  expect(list.textContent).toContain("回复：实际发出的复读");
  expect(list.textContent).not.toContain("原因：发送成功");
  expect(list.textContent).not.toContain("过期回复不可见");
});

it("复读任务统计仅计算当前 Bot/群聊的近期有限样本，并区分总量与发送状态", async () => {
  fetchConfig.mockResolvedValue({ ...config(false), fields: [...config(false).fields, { name: "diagnostic_message_archive", kind: "bool", current: false }] });
  get.mockResolvedValue({ counters: { learn_enqueued: 999 }, group_messages: 9999, timings: {}, lanes: {}, recent: [
    ...["sent", "pending", "miss", "send_failed"].map((outcome, i) => ({ bot_id: 111, group_id: 222, message_id: 100+i, outcome, at: 100, total_ms: 25, steps: [] })),
    { bot_id: 111, group_id: 333, message_id: 200, outcome: "sent", at: 100, total_ms: 25, steps: [] },
    { bot_id: 333, group_id: 222, message_id: 300, outcome: "sent", at: 100, total_ms: 25, steps: [] },
  ] });
  openRecords("bot=111&group=222");
  const summary = await screen.findByRole("region", { name: /复读记录统计/ });
  expect(summary.textContent).toContain("近期复读（采样）4");
  expect(summary.textContent).toContain("已成功1");
  expect(summary.textContent).toContain("处理中1");
  expect(summary.textContent).toContain("未发送 / 失败2");
  const bodySwitch = await screen.findByRole("combobox", { name: "记录复读正文" });
  const refresh = screen.getByRole("button", { name: "刷新" });
  expect(bodySwitch.closest("[data-task-record-controls]")?.contains(refresh)).toBe(true);
  expect(bodySwitch.textContent).toContain("关闭");
});

it("三种正文模式严格互斥，归档开启与清除均需确认，按后端 revision 保存", async () => {
  const buildConfig = (preview: boolean, archive: boolean) => ({
    ...config(preview), revision: "current-revision",
    fields: [...config(preview).fields, { name: "diagnostic_message_archive", kind: "bool", current: archive }],
  });
  let actual = buildConfig(false, false);
  fetchConfig.mockImplementation(async () => actual);
  saveConfig.mockImplementation(async (_, values) => {
    actual = buildConfig(values.diagnostic_message_preview, values.diagnostic_message_archive);
    return actual;
  });
  get.mockResolvedValue({ counters: {}, timings: {}, lanes: {}, recent: [] });
  openRecords();
  const mode = await screen.findByRole("combobox", { name: "记录复读正文" });
  const choose = async (name: string) => {
    await waitFor(() => expect(mode.getAttribute("data-disabled")).toBeNull());
    await userEvent.click(mode);
    await userEvent.click(await screen.findByRole("option", { name }));
  };
  await choose("归档 24 小时");
  await userEvent.click(await screen.findByRole("button", { name: "取消" }));
  expect(saveConfig).not.toHaveBeenCalled();
  expect(mode.textContent).toContain("关闭");
  await choose("实时 2 分钟");
  await waitFor(() => expect(mode.textContent).toContain("实时 2 分钟"));
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { diagnostic_message_preview: true, diagnostic_message_archive: false }, "current-revision");
  await choose("归档 24 小时");
  await userEvent.click(await screen.findByRole("button", { name: "开启归档" }));
  await waitFor(() => expect(mode.textContent).toContain("归档 24 小时"));
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { diagnostic_message_preview: false, diagnostic_message_archive: true }, "current-revision");
  await choose("实时 2 分钟");
  await userEvent.click(await screen.findByRole("button", { name: "取消" }));
  expect(mode.textContent).toContain("归档 24 小时");
  await choose("实时 2 分钟");
  await userEvent.click(await screen.findByRole("button", { name: "关闭并清除" }));
  await waitFor(() => expect(mode.textContent).toContain("实时 2 分钟"));
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { diagnostic_message_preview: true, diagnostic_message_archive: false }, "current-revision");
  await choose("关闭");
  await userEvent.click(await screen.findByRole("button", { name: "关闭并清除" }));
  await waitFor(() => expect(mode.textContent).toContain("关闭"));
  expect(saveConfig).toHaveBeenLastCalledWith("repeater", { diagnostic_message_preview: false, diagnostic_message_archive: false }, "current-revision");
});

it("归档搜索自动防抖，中文输入法完成前不查询，清空回到实时", async () => {
  fetchConfig.mockResolvedValue({ ...config(false), fields: [...config(false).fields,
    { name: "diagnostic_message_archive", kind: "bool", current: true }] });
  get.mockResolvedValue({ counters: {}, recent: [], timings: {}, lanes: {} });
  post.mockResolvedValue({ archive_enabled: true, recent: [], has_more: false });
  openRecords();
  const input = await screen.findByRole("searchbox", { name: "消息 ID 或关键词" });
  fireEvent.compositionStart(input);
  fireEvent.change(input, { target: { value: "guan" } });
  await new Promise(resolve => setTimeout(resolve, 460));
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "归档" } });
  fireEvent.compositionEnd(input);
  fireEvent.change(input, { target: { value: "归档关键词" } });
  await waitFor(() => expect(post).toHaveBeenCalledWith("/repeater-metrics/search",
    { keyword: "归档关键词", offset: 0, limit: 24 }, expect.anything()));
  expect(post).toHaveBeenCalledTimes(1);
  await userEvent.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(await screen.findByRole("combobox", { name: "筛选复读结果" })).toBeTruthy();
  expect((input as HTMLInputElement).value).toBe("");
  fireEvent.submit(screen.getByRole("search", { name: "搜索本地归档" }));
  await waitFor(() => expect(post).toHaveBeenCalledWith("/repeater-metrics/search",
    { keyword: "", offset: 0, limit: 24 }, expect.anything()));
});
