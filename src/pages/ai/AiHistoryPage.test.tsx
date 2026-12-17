// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AiHistoryPage from "./AiHistoryPage";
import { AiObservationChromeProvider } from "@/components/ai/AiObservationChromeContext";
import {
  AiObservationScopeProvider,
} from "@/components/ai/AiObservationScopeContext";

const {
  fetchLlmHistorySessions,
  fetchLlmHistorySession,
  fetchLlmBehaviorPatterns,
} = vi.hoisted(() => ({
  fetchLlmHistorySessions: vi.fn(),
  fetchLlmHistorySession: vi.fn().mockResolvedValue({ turns: [], behavior_runs: [] }),
  fetchLlmBehaviorPatterns: vi.fn().mockResolvedValue({ items: [] }),
}));

vi.mock("@/api/fullConsole", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/fullConsole")>()),
  fetchLlmHistorySessions,
  fetchLlmHistorySession,
  fetchLlmBehaviorPatterns,
  fetchInstances: vi.fn().mockResolvedValue({ nonebot_bots: [], db_bot_configs: [] }),
  fetchGroupList: vi.fn().mockResolvedValue({ groups: [{ group_id: 20002, group_name: "牛牛测试群" }] }),
}));

vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: [], toggleFavorite: vi.fn() }),
}));

function renderPage(sessions: object[], search = "?bot=10001&group=20002") {
  fetchLlmHistorySessions.mockResolvedValueOnce({ items: sessions });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/ai/history${search}`]}>
        <AiObservationScopeProvider>
          <AiObservationChromeProvider>
            <Link to="/ai/session?bot=10002">换账号</Link>
            <AiHistoryPage />
          </AiObservationChromeProvider>
        </AiObservationScopeProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

describe("AiHistoryPage", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    fetchLlmHistorySessions.mockReset();
  });

  it("keeps detail navigation keyboard-accessible and returns to the new list when the account changes", async () => {
    const user = userEvent.setup();
    renderPage([
      { session_key: "bot-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
    ]);
    fetchLlmHistorySessions.mockResolvedValueOnce({ items: [] });
    await user.click(await screen.findByTitle(/用户 30001/));
    const turnsTab = screen.getByRole("tab", { name: "对话", selected: true });
    turnsTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "评价", selected: true })).toBeTruthy();
    expect(screen.getByRole("tabpanel", { name: "评价" })).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "换账号" }));
    expect(await screen.findByText("当前范围没有会话")).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "评价" })).toBeNull();
  });

  it("keeps source messages and reply ratings distinct", async () => {
    const user = userEvent.setup();
    fetchLlmHistorySession.mockResolvedValueOnce({
      turns: [],
      behavior_runs: [{ request_id: "run-1", user_text: "测试原消息", reply_text: "测试回复", manual_labels: ["像人"] }],
    });
    renderPage([{ session_key: "bot-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 }]);
    await user.click(await screen.findByTitle(/用户 30001/));
    expect(screen.queryByRole("tab", { name: "纠错" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: /^评价/ }));
    expect(await screen.findByText("测试回复")).toBeTruthy();
    expect(screen.getByRole("button", { name: "像人" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("combobox", { name: "回复评价结果" })).toBeTruthy();
    await user.click(screen.getByText("原消息", { exact: true }));
    expect(screen.getByText("测试原消息").closest("details")?.open).toBe(true);
  });

  it("keeps the manual account field focused as each digit changes the URL", async () => {
    const user = userEvent.setup();
    renderPage([], "");
    fetchLlmHistorySessions.mockResolvedValue({ items: [] });
    const account = await screen.findByRole("textbox", { name: "会话账号" });
    await user.type(account, "20003");
    expect((account as HTMLInputElement).value).toBe("20003");
    expect(document.activeElement).toBe(account);
    expect(fetchLlmHistorySessions).toHaveBeenLastCalledWith(
      { botId: 20003, limit: 40 },
    );
  });

  it("shows the list-only filter and lets the user clear it", async () => {
    const user = userEvent.setup();
    renderPage([
      { session_key: "bot-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
    ]);
    await screen.findByTitle(/用户 30001/);
    await user.type(screen.getByRole("searchbox", { name: "筛选会话" }), "不匹配");
    expect(screen.getByText("没有匹配的会话")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(screen.getByTitle(/用户 30001/)).toBeTruthy();
  });

  it("filters loaded group and private sessions even when an old URL still has a group", async () => {
    const user = userEvent.setup();
    renderPage([
      { session_key: "group-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
      { session_key: "private-1", bot_id: 10001, group_id: 0, user_id: 30002, turn_count: 1 },
    ]);
    expect(fetchLlmHistorySessions).toHaveBeenCalledWith({ botId: 10001, limit: 40 });
    expect(screen.queryByPlaceholderText("群号可空")).toBeNull();
    expect(screen.queryByText("Bot", { exact: true })).toBeNull();
    const privateButton = await screen.findByRole("button", { name: /^私聊$/ });
    await user.click(privateButton);
    expect(privateButton.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByTitle(/用户 30001/)).toBeNull();
    await user.click(screen.getByTitle(/用户 30002/));
    expect(screen.queryByRole("tab", { name: "纠错" })).toBeNull();
  });

  it("finds a loaded group session by the selected account’s group name", async () => {
    const user = userEvent.setup();
    renderPage([
      { session_key: "group-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
      { session_key: "group-2", bot_id: 10001, group_id: 20003, user_id: 30002, turn_count: 1 },
    ]);
    await screen.findByTitle(/用户 30001/);
    await user.type(screen.getByRole("searchbox", { name: "筛选会话" }), "牛牛测试群");
    expect(await screen.findByTitle(/用户 30001/)).toBeTruthy();
    expect(screen.queryByTitle(/用户 30002/)).toBeNull();
  });

  it("adds dates and keeps context maintenance closed until requested", async () => {
    const user = userEvent.setup();
    fetchLlmHistorySession.mockResolvedValueOnce({
      turns: [
        { role: "user", content: "昨天的约定", created_at: 1750000000 },
        { role: "assistant", content: "今天的补充", created_at: 1750090000 },
      ],
      behavior_runs: [],
    });
    renderPage([{ session_key: "bot-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 2 }]);
    await user.click(await screen.findByTitle(/用户 30001/));
    const messages = await screen.findByRole("list", { name: "对话消息" });
    expect(messages.querySelectorAll("time")).toHaveLength(2);
    expect(messages.textContent).toMatch(/2025年6月/);
    expect(screen.queryByRole("textbox", { name: "追加上下文" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "上下文维护" }));
    expect(screen.getByRole("textbox", { name: "追加上下文" })).toBeTruthy();
    expect(screen.getByText(/不会发送群聊或私聊消息/)).toBeTruthy();
  });

  it("renders the session list given sessions", async () => {
    renderPage([
      { session_key: "bot-1", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
    ]);
    expect(await screen.findByTitle(/用户 30001/)).toBeTruthy();
  });
  it("closes detail when the selected session is excluded by a list filter", async () => {
    const user = userEvent.setup();
    renderPage([
      { session_key: "a", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
      { session_key: "b", bot_id: 10001, user_id: 30002, turn_count: 1 },
    ]);
    await user.click(await screen.findByTitle(/用户 30001/));
    expect(screen.getByRole("tab", { name: "对话" })).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "筛选会话" }), "30002");
    expect(screen.queryByRole("tab", { name: "对话" })).toBeNull();
    expect(screen.getByTitle(/用户 30002/)).toBeTruthy();
  });

  it("does not show a late detail response from a previous selection", async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: unknown) => void;
    fetchLlmHistorySession.mockResolvedValue({ turns: [], behavior_runs: [] });
    fetchLlmHistorySession.mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; }));
    fetchLlmHistorySession.mockResolvedValueOnce({ turns: [{ role: "assistant", content: "第二会话" }], behavior_runs: [] });
    renderPage([
      { session_key: "a", bot_id: 10001, group_id: 20002, user_id: 30001, turn_count: 1 },
      { session_key: "b", bot_id: 10001, group_id: 20002, user_id: 30002, turn_count: 1 },
    ]);
    await user.click(await screen.findByTitle(/用户 30001/));
    await user.click(screen.getByTitle(/用户 30002/));
    expect(await screen.findByText("第二会话")).toBeTruthy();
    resolveFirst({ turns: [{ role: "assistant", content: "第一会话迟到" }], behavior_runs: [] });
    expect(screen.queryByText("第一会话迟到")).toBeNull();
  });

});
